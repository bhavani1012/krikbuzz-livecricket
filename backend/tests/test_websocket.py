from app.simulator.ball_generator import GeneratedDelivery
from app.simulator.match_simulator import step_match


def test_websocket_live_broadcast_and_reconnect_replay(client, db, admin_auth):
    # Pre-seed 3 balls before any client connects
    for runs in [1, 4, 0]:
        step_match(
            db,
            "demo",
            delivery_override=GeneratedDelivery(
                "single" if runs == 1 else "four" if runs == 4 else "dot",
                runs,
                0,
                None,
                runs,
                True,
                False,
                None,
            ),
        )

    # Client 1 connects with since=0 -> must receive seq 1, 2, 3 in ascending order
    # Client 2 connects simultaneously with since=1 -> must receive seq 2, 3 only
    with client.websocket_connect("/ws?matchId=demo&since=0") as ws1, client.websocket_connect(
        "/ws?matchId=demo&since=1"
    ) as ws2:
        ws1_initial = [ws1.receive_json() for _ in range(3)]
        ws2_initial = [ws2.receive_json() for _ in range(2)]

        assert [m["type"] for m in ws1_initial] == ["ball", "ball", "ball"]
        assert [m["seq"] for m in ws1_initial] == [1, 2, 3]
        assert [m["seq"] for m in ws2_initial] == [2, 3]

        # Trigger live ball via admin endpoint -> BOTH clients receive seq 4
        step_res = client.post(
            "/api/matches/demo/simulate",
            json={"action": "step"},
            headers=admin_auth["headers"],
        )
        assert step_res.status_code == 200
        assert step_res.json()["last_seq"] == 4

        live1 = ws1.receive_json()
        live2 = ws2.receive_json()
        assert live1["type"] == "ball" and live1["seq"] == 4
        assert live2["type"] == "ball" and live2["seq"] == 4

    # Simulate reconnect: client disconnected after seq=2, missed 3 & 4
    client.post("/api/matches/demo/simulate", json={"action": "step"}, headers=admin_auth["headers"])
    with client.websocket_connect("/ws?matchId=demo&since=2") as ws_reconnect:
        replayed = [ws_reconnect.receive_json() for _ in range(3)]
        assert [m["type"] for m in replayed] == ["ball", "ball", "ball"]
        assert [m["seq"] for m in replayed] == [3, 4, 5]


def test_websocket_chat_broadcast(client, fan_auth):
    with client.websocket_connect("/ws?matchId=demo&since=0") as ws:
        res = client.post(
            "/api/matches/demo/chat",
            json={"text": "What a cover drive!"},
            headers=fan_auth["headers"],
        )
        assert res.status_code == 201
        event = ws.receive_json()
        assert event["type"] == "chat"
        assert event["message"]["text"] == "What a cover drive!"
        assert event["message"]["user_name"] == "Test Fan"


def test_websocket_and_rest_recovery_with_commentary_and_no_duplicates(client, db):
    from app.services.ai_service import persist_ball_commentary

    # Seed initial deliveries 1 & 2 with saved commentary
    for idx, runs in enumerate([1, 4], start=1):
        step_match(
            db,
            "demo",
            delivery_override=GeneratedDelivery(
                "single" if runs == 1 else "four",
                runs,
                0,
                None,
                runs,
                True,
                False,
                None,
            ),
        )
        persist_ball_commentary(db, "demo", idx, f"Saved commentary for ball {idx}")

    # Client receives balls 1 & 2, then disconnects (simulated outage)
    with client.websocket_connect("/ws?matchId=demo&since=0") as ws:
        initial = [ws.receive_json(), ws.receive_json()]
        assert [m["seq"] for m in initial] == [1, 2]
        assert initial[0]["ball"]["commentary"] == "Saved commentary for ball 1"
        assert initial[1]["ball"]["commentary"] == "Saved commentary for ball 2"

    # Outage window: deliveries 3, 4, 5 committed & commented while client is offline
    for idx, delivery in enumerate(
        [
            GeneratedDelivery("dot", 0, 0, None, 0, True, False, None),
            GeneratedDelivery("six", 6, 0, None, 6, True, False, None),
            GeneratedDelivery("wicket", 0, 0, None, 0, True, True, "bowled"),
        ],
        start=3,
    ):
        step_match(db, "demo", delivery_override=delivery)
        persist_ball_commentary(db, "demo", idx, f"Saved commentary for ball {idx}")

    # Reconnect from last received seq=2 -> replays exactly [3, 4, 5] with commentary
    with client.websocket_connect("/ws?matchId=demo&since=2") as ws_re:
        replayed = [ws_re.receive_json() for _ in range(3)]
        assert [m["type"] for m in replayed] == ["ball", "ball", "ball"]
        assert [m["seq"] for m in replayed] == [3, 4, 5]
        assert [m["ball"]["commentary"] for m in replayed] == [
            "Saved commentary for ball 3",
            "Saved commentary for ball 4",
            "Saved commentary for ball 5",
        ]

    # REST recovery endpoints reflect exact latest saved score, wickets, overs, and commentary
    detail = client.get("/api/matches/demo")
    assert detail.status_code == 200
    d = detail.json()
    assert d["last_seq"] == 5
    assert d["scoreboard"]["runs"] == 11  # 1 + 4 + 0 + 6 + 0
    assert d["scoreboard"]["wickets"] == 1
    assert d["scoreboard"]["legal_balls"] == 5
    assert d["scoreboard"]["overs"] == "0.5"

    missed = client.get("/api/matches/demo/balls?since=2").json()["balls"]
    assert [b["seq"] for b in missed] == [3, 4, 5]
    assert [b["commentary"] for b in missed] == [
        "Saved commentary for ball 3",
        "Saved commentary for ball 4",
        "Saved commentary for ball 5",
    ]

    # Reconnecting at latest seq=5 emits ZERO duplicate balls (pong arrives immediately)
    with client.websocket_connect("/ws?matchId=demo&since=5") as ws_caught_up:
        ws_caught_up.send_text("ping")
        reply = ws_caught_up.receive_json()
        assert reply == {"type": "pong"}
