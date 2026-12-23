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
