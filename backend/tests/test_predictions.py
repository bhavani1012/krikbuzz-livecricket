from app.simulator.ball_generator import GeneratedDelivery
from app.simulator.match_simulator import step_match


def _make_user(client, name: str, email: str):
    res = client.post(
        "/api/auth/signup",
        json={"name": name, "email": email, "password": "Password@1"},
    )
    assert res.status_code == 201
    token = res.json()["token"]
    return {"Authorization": f"Bearer {token}"}, res.json()["user"]


def test_prediction_submission_duplicate_prevention_and_locking(client, db, fan_auth):
    # Submit prediction for innings 1, over 1 before over starts
    res = client.post(
        "/api/matches/demo/predictions",
        json={"innings": 1, "over": 1, "bucket": "6-10"},
        headers=fan_auth["headers"],
    )
    assert res.status_code == 201
    assert res.json()["bucket"] == "6-10"
    assert res.json()["status"] == "pending"

    # Duplicate prediction for same user/innings/over is blocked
    dup = client.post(
        "/api/matches/demo/predictions",
        json={"innings": 1, "over": 1, "bucket": "0-5"},
        headers=fan_auth["headers"],
    )
    assert dup.status_code == 409

    # Invalid bucket rejected
    invalid = client.post(
        "/api/matches/demo/predictions",
        json={"innings": 1, "over": 2, "bucket": "15-20"},
        headers=fan_auth["headers"],
    )
    assert invalid.status_code == 422

    # Start over 1 with a wide (illegal ball) -> over 1 MUST already be locked
    step_match(db, "demo", delivery_override=GeneratedDelivery("wide", 0, 1, "wide", 1, False, False, None))

    other_headers, _ = _make_user(client, "Late Fan", "late@example.com")
    locked = client.post(
        "/api/matches/demo/predictions",
        json={"innings": 1, "over": 1, "bucket": "0-5"},
        headers=other_headers,
    )
    assert locked.status_code == 409

    # Over 2 has not started yet, so it is still open
    over2 = client.post(
        "/api/matches/demo/predictions",
        json={"innings": 1, "over": 2, "bucket": "11+"},
        headers=other_headers,
    )
    assert over2.status_code == 201


def test_prediction_scoring_exact_adjacent_and_wrong(client, db):
    u_exact_h, _ = _make_user(client, "Exact User", "exact@example.com")
    u_adj_h, _ = _make_user(client, "Adjacent User", "adj@example.com")
    u_wrong_h, _ = _make_user(client, "Wrong User", "wrong@example.com")

    # Actual over 1 will be 12 runs -> bucket "11+"
    client.post(
        "/api/matches/demo/predictions",
        json={"innings": 1, "over": 1, "bucket": "11+"},
        headers=u_exact_h,
    )
    client.post(
        "/api/matches/demo/predictions",
        json={"innings": 1, "over": 1, "bucket": "6-10"},
        headers=u_adj_h,
    )
    client.post(
        "/api/matches/demo/predictions",
        json={"innings": 1, "over": 1, "bucket": "0-5"},
        headers=u_wrong_h,
    )

    # 6 legal deliveries totaling 12 runs (six twos)
    for _ in range(6):
        step_match(db, "demo", delivery_override=GeneratedDelivery("double", 2, 0, None, 2, True, False, None))

    exact_preds = client.get("/api/matches/demo/predictions/me", headers=u_exact_h).json()
    adj_preds = client.get("/api/matches/demo/predictions/me", headers=u_adj_h).json()
    wrong_preds = client.get("/api/matches/demo/predictions/me", headers=u_wrong_h).json()

    assert exact_preds[0]["actual_runs"] == 12
    assert exact_preds[0]["actual_bucket"] == "11+"
    assert exact_preds[0]["points_awarded"] == 10
    assert exact_preds[0]["status"] == "scored"

    assert adj_preds[0]["points_awarded"] == 3
    assert wrong_preds[0]["points_awarded"] == 0
