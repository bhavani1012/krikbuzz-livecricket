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


def _seed_completed_match(
    db,
    match_id: str,
    title: str,
    team_a: str,
    team_b: str,
    runs_a: int,
    wickets_a: int,
    runs_b: int,
    wickets_b: int,
    *,
    is_demo: bool = False,
    match_status: str = "completed",
    inn1_status: str = "completed",
    inn2_status: str = "completed",
    inn1_number: int = 1,
    inn2_number: int = 2,
    extra_ball_on_inn1: bool = False,
    seq_start: int = 1,
):
    from datetime import datetime, timedelta, timezone

    from app.models.ball import Ball
    from app.models.innings import Innings
    from app.models.match import Match

    match = db.get(Match, match_id)
    if match is None:
        match = Match(
            id=match_id,
            title=title,
            team_a=team_a,
            team_b=team_b,
            format="T20",
            overs_limit=20,
            status=match_status,
            current_innings=inn2_number,
            venue="Test Stadium",
            is_demo=is_demo,
        )
        db.add(match)
        db.flush()

    base_ts = datetime.now(timezone.utc) + timedelta(minutes=inn2_number)
    inn1 = Innings(
        match_id=match_id,
        innings_number=inn1_number,
        batting_team=team_a,
        bowling_team=team_b,
        total_runs=runs_a,
        wickets=wickets_a,
        legal_balls=1,
        extras=0,
        status=inn1_status,
        created_at=base_ts,
        updated_at=base_ts,
    )
    inn2 = Innings(
        match_id=match_id,
        innings_number=inn2_number,
        batting_team=team_b,
        bowling_team=team_a,
        total_runs=runs_b,
        wickets=wickets_b,
        legal_balls=1,
        extras=0,
        target=runs_a + 1,
        status=inn2_status,
        created_at=base_ts + timedelta(seconds=30),
        updated_at=base_ts + timedelta(seconds=30),
    )
    db.add_all([inn1, inn2])
    db.flush()

    seq = seq_start
    b1 = Ball(
        match_id=match_id,
        innings_id=inn1.id,
        innings_number=inn1_number,
        seq=seq,
        over_number=1,
        ball_in_over=1,
        over_label="0.1",
        batsman="Batter A1",
        non_striker="Batter A2",
        bowler="Bowler B1",
        runs_off_bat=runs_a,
        extra_runs=0,
        total_runs=runs_a,
        is_legal=True,
        is_wicket=(wickets_a > 0),
        wicket_type="bowled" if wickets_a > 0 else None,
        dismissed_player="Batter A1" if wickets_a > 0 else None,
        event_type="wicket" if wickets_a > 0 else "four",
        commentary=f"Commentary for {match_id} inn {inn1_number} ball 1",
    )
    seq += 1
    db.add(b1)

    if extra_ball_on_inn1:
        db.add(
            Ball(
                match_id=match_id,
                innings_id=inn1.id,
                innings_number=inn1_number,
                seq=seq,
                over_number=1,
                ball_in_over=1,
                over_label="0.1",
                batsman="Batter A1",
                non_striker="Batter A2",
                bowler="Bowler B1",
                runs_off_bat=4,
                extra_runs=0,
                total_runs=4,
                is_legal=True,
                is_wicket=False,
                event_type="four",
                commentary="Duplicate ball anomaly",
            )
        )
        seq += 1

    b2 = Ball(
        match_id=match_id,
        innings_id=inn2.id,
        innings_number=inn2_number,
        seq=seq,
        over_number=1,
        ball_in_over=1,
        over_label="0.1",
        batsman="Batter B1",
        non_striker="Batter B2",
        bowler="Bowler A1",
        runs_off_bat=runs_b,
        extra_runs=0,
        total_runs=runs_b,
        is_legal=True,
        is_wicket=(wickets_b > 0),
        wicket_type="caught" if wickets_b > 0 else None,
        dismissed_player="Batter B1" if wickets_b > 0 else None,
        event_type="wicket" if wickets_b > 0 else "single",
        commentary=f"Commentary for {match_id} inn {inn2_number} ball 1",
    )
    db.add(b2)
    db.commit()
    return inn1, inn2


def test_completed_match_history_empty_and_route_precedence(client):
    # Ensure /api/matches/history is NOT swallowed by /api/matches/{match_id}
    res = client.get("/api/matches/history")
    assert res.status_code == 200
    assert res.json() == {"total": 0, "matches": []}

    # Invalid history ID returns 404
    missing = client.get("/api/matches/history/nonexistent-match")
    assert missing.status_code == 404


def test_completed_match_history_results_detail_and_exclusions(client, db):
    from app.models.innings import Innings
    from app.models.match import Match

    # Remove initial empty demo innings created by fixture? No, update it cleanly in isolated test DB
    demo_inn1 = db.query(Innings).filter(Innings.match_id == "demo", Innings.innings_number == 1).first()
    demo_inn1.status = "completed"
    demo_inn1.total_runs = 150
    demo_inn1.wickets = 4
    demo_inn1.legal_balls = 120
    db.flush()

    from app.models.ball import Ball
    db.add(
        Ball(
            match_id="demo",
            innings_id=demo_inn1.id,
            innings_number=1,
            seq=1,
            over_number=1,
            ball_in_over=1,
            over_label="0.1",
            batsman="Rohit Sharma",
            non_striker="Yashasvi Jaiswal",
            bowler="Mitchell Starc",
            runs_off_bat=150,
            extra_runs=0,
            total_runs=150,
            is_legal=True,
            is_wicket=False,
            event_type="six",
            commentary="Demo inn 1 recorded ball",
        )
    )
    # Pair innings 2 -> Australia won by 7 wickets (151/3 vs 150/4)
    demo_inn2 = Innings(
        match_id="demo",
        innings_number=2,
        batting_team="Australia",
        bowling_team="India",
        total_runs=151,
        wickets=3,
        legal_balls=100,
        extras=0,
        target=151,
        status="completed",
    )
    db.add(demo_inn2)
    db.flush()
    db.add(
        Ball(
            match_id="demo",
            innings_id=demo_inn2.id,
            innings_number=2,
            seq=2,
            over_number=1,
            ball_in_over=1,
            over_label="0.1",
            batsman="Travis Head",
            non_striker="Mitchell Marsh",
            bowler="Jasprit Bumrah",
            runs_off_bat=151,
            extra_runs=0,
            total_runs=151,
            is_legal=True,
            is_wicket=False,
            event_type="four",
            commentary="Demo inn 2 winning hit",
        )
    )
    # Add an unpaired live innings 3 on demo -> MUST be excluded
    db.add(
        Innings(
            match_id="demo",
            innings_number=3,
            batting_team="India",
            bowling_team="Australia",
            total_runs=45,
            wickets=1,
            legal_balls=24,
            extras=0,
            status="live",
        )
    )
    db.commit()

    # Non-demo match: run win (England won by 1 run) + data_warning anomaly on inn1
    _seed_completed_match(
        db, "eng-sa", "England vs South Africa", "England", "South Africa",
        180, 0, 179, 0, extra_ball_on_inn1=True,
    )
    # Non-demo match: exact tie
    _seed_completed_match(
        db, "nz-pak", "New Zealand vs Pakistan", "New Zealand", "Pakistan",
        160, 0, 160, 0,
    )
    # Non-demo match: incomplete (inn2 still live) -> MUST be excluded
    _seed_completed_match(
        db, "sl-wi", "Sri Lanka vs West Indies", "Sri Lanka", "West Indies",
        140, 0, 90, 0, match_status="live", inn2_status="live",
    )
    # Non-demo match with status=completed but 3 innings -> MUST be excluded (requires exactly 2)
    _seed_completed_match(
        db, "ban-afg", "Bangladesh vs Afghanistan", "Bangladesh", "Afghanistan",
        130, 0, 120, 0,
    )
    db.add(
        Innings(
            match_id="ban-afg",
            innings_number=3,
            batting_team="Bangladesh",
            bowling_team="Afghanistan",
            total_runs=10,
            wickets=0,
            legal_balls=6,
            extras=0,
            status="completed",
        )
    )
    db.commit()

    # Non-demo match: status=completed with only 1 innings -> MUST be excluded
    one_inn = Match(
        id="only-one",
        title="Solo vs Team",
        team_a="Solo",
        team_b="Team",
        format="T20",
        overs_limit=20,
        status="completed",
        current_innings=1,
        is_demo=False,
    )
    db.add(one_inn)
    db.flush()
    db.add(
        Innings(
            match_id="only-one",
            innings_number=1,
            batting_team="Solo",
            bowling_team="Team",
            total_runs=100,
            wickets=2,
            legal_balls=60,
            status="completed",
        )
    )
    db.commit()

    list_res = client.get("/api/matches/history")
    assert list_res.status_code == 200
    body = list_res.json()
    assert body["total"] == 3
    by_id = {m["history_id"]: m for m in body["matches"]}
    assert set(by_id.keys()) == {"demo-m1", "eng-sa", "nz-pak"}

    assert by_id["demo-m1"]["result"] == "Australia won by 7 wickets"
    assert by_id["demo-m1"]["winner"] == "Australia"
    assert by_id["demo-m1"]["match_number"] == 1

    assert by_id["eng-sa"]["result"] == "England won by 1 run"
    assert by_id["eng-sa"]["winner"] == "England"
    assert by_id["eng-sa"]["has_data_warning"] is True

    assert by_id["nz-pak"]["result"] == "Match tied"
    assert by_id["nz-pak"]["winner"] is None
    assert by_id["nz-pak"]["has_data_warning"] is False

    # Excluded incomplete/invalid matches return 404 on detail endpoint
    assert client.get("/api/matches/history/sl-wi").status_code == 404
    assert client.get("/api/matches/history/ban-afg").status_code == 404
    assert client.get("/api/matches/history/only-one").status_code == 404

    # Detail endpoint returns full scorecards, balls & commentary ascending, plus transparent warning
    eng_detail = client.get("/api/matches/history/eng-sa")
    assert eng_detail.status_code == 200
    d = eng_detail.json()
    assert d["result"] == "England won by 1 run"  # Uses stored innings totals
    assert d["data_warning"] is not None
    assert "differ from recorded ball sums" in d["data_warning"]
    assert len(d["innings"]) == 2
    assert len(d["innings"][0]["batting"]) >= 1
    assert len(d["innings"][0]["bowling"]) >= 1
    assert d["innings"][0]["balls"][0]["commentary"] == "Commentary for eng-sa inn 1 ball 1"
    assert [b["seq"] for b in d["innings"][0]["balls"]] == sorted(
        b["seq"] for b in d["innings"][0]["balls"]
    )
    assert d["innings"][1]["data_warning"] is None
