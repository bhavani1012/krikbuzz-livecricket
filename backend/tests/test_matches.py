from app.services.scoring_service import calculate_run_rate, format_overs
from app.simulator.ball_generator import GeneratedDelivery
from app.simulator.match_simulator import step_match


def test_demo_match_is_available(client):
    res = client.get("/api/matches")
    assert res.status_code == 200
    matches = res.json()["matches"]
    demo = next((m for m in matches if m["id"] == "demo"), None)
    assert demo is not None
    assert demo["title"] == "India vs Australia"
    assert demo["team_a"] == "India"
    assert demo["team_b"] == "Australia"
    assert demo["scoreboard"]["overs"] == "0.0"


def test_legal_ball_over_and_run_rate_calculations():
    assert format_overs(0) == "0.0"
    assert format_overs(1) == "0.1"
    assert format_overs(5) == "0.5"
    assert format_overs(6) == "1.0"
    assert format_overs(7) == "1.1"
    assert format_overs(12) == "2.0"

    assert calculate_run_rate(0, 0) == 0.0
    assert calculate_run_rate(6, 6) == 6.0
    assert calculate_run_rate(10, 6) == 10.0
    assert calculate_run_rate(7, 3) == 14.0


def test_sequence_persistence_and_extras_do_not_count_as_legal_balls(client, db):
    deliveries = [
        GeneratedDelivery("four", 4, 0, None, 4, True, False, None),       # legal 1 -> 0.1
        GeneratedDelivery("wide", 0, 1, "wide", 1, False, False, None),    # illegal! still 0.1
        GeneratedDelivery("noball", 2, 1, "noball", 3, False, False, None),  # illegal! still 0.1
        GeneratedDelivery("single", 1, 0, None, 1, True, False, None),     # legal 2 -> 0.2
        GeneratedDelivery("bye", 0, 2, "bye", 2, True, False, None),       # legal 3 -> 0.3
        GeneratedDelivery("legbye", 0, 1, "legbye", 1, True, False, None), # legal 4 -> 0.4
        GeneratedDelivery("wicket", 0, 0, None, 0, True, True, "bowled"),  # legal 5 -> 0.5
        GeneratedDelivery("six", 6, 0, None, 6, True, False, None),        # legal 6 -> 1.0
        GeneratedDelivery("double", 2, 0, None, 2, True, False, None),     # legal 7 -> 1.1
    ]

    for idx, d in enumerate(deliveries, start=1):
        result = step_match(db, "demo", delivery_override=d)
        assert result.ball["seq"] == idx

    # Verify balls API with since parameter
    all_balls = client.get("/api/matches/demo/balls?since=0").json()["balls"]
    assert len(all_balls) == 9
    assert [b["seq"] for b in all_balls] == [1, 2, 3, 4, 5, 6, 7, 8, 9]

    after_five = client.get("/api/matches/demo/balls?since=5").json()["balls"]
    assert [b["seq"] for b in after_five] == [6, 7, 8, 9]

    # Verify scoreboard totals and exact legal-ball over calculation
    match_data = client.get("/api/matches/demo").json()
    sb = match_data["scoreboard"]
    # Runs: 4 + 1 + 3 + 1 + 2 + 1 + 0 + 6 + 2 = 20
    assert sb["runs"] == 20
    assert sb["wickets"] == 1
    assert sb["legal_balls"] == 7
    assert sb["overs"] == "1.1"
    assert sb["wides"] == 1
    assert sb["no_balls"] == 1
    assert sb["byes"] == 2
    assert sb["leg_byes"] == 1
    assert sb["extras"] == 5
    assert sb["run_rate"] == calculate_run_rate(20, 7)

    # Verify next ball after simulated restart continues at seq=10 (no duplicates)
    next_step = step_match(db, "demo", delivery_override=GeneratedDelivery("dot", 0, 0, None, 0, True, False, None))
    assert next_step.ball["seq"] == 10
