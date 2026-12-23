from app.simulator.ball_generator import GeneratedDelivery
from app.simulator.match_simulator import step_match


def _signup(client, name: str, email: str):
    res = client.post(
        "/api/auth/signup",
        json={"name": name, "email": email, "password": "Password@1"},
    )
    return {"Authorization": f"Bearer {res.json()['token']}"}


def test_leaderboard_ranking_and_points_accumulation(client, db):
    h_alice = _signup(client, "Alice", "alice@lb.com")
    h_bob = _signup(client, "Bob", "bob@lb.com")
    h_charlie = _signup(client, "Charlie", "charlie@lb.com")

    # Over 1 predictions (actual = 6 runs -> "6-10")
    client.post("/api/matches/demo/predictions", json={"innings": 1, "over": 1, "bucket": "6-10"}, headers=h_alice)  # 10
    client.post("/api/matches/demo/predictions", json={"innings": 1, "over": 1, "bucket": "0-5"}, headers=h_bob)     # 3
    client.post("/api/matches/demo/predictions", json={"innings": 1, "over": 1, "bucket": "11+"}, headers=h_charlie) # 3

    # Over 2 predictions (actual = 2 runs -> "0-5")
    client.post("/api/matches/demo/predictions", json={"innings": 1, "over": 2, "bucket": "0-5"}, headers=h_bob)     # +10 = 13
    client.post("/api/matches/demo/predictions", json={"innings": 1, "over": 2, "bucket": "11+"}, headers=h_alice)   # +0 = 10
    client.post("/api/matches/demo/predictions", json={"innings": 1, "over": 2, "bucket": "6-10"}, headers=h_charlie)# +3 = 6

    # Bowl over 1 (6 singles = 6 runs)
    for _ in range(6):
        step_match(db, "demo", delivery_override=GeneratedDelivery("single", 1, 0, None, 1, True, False, None))
    # Bowl over 2 (2 singles + 4 dots = 2 runs)
    for r in [1, 0, 1, 0, 0, 0]:
        step_match(
            db,
            "demo",
            delivery_override=GeneratedDelivery("single" if r == 1 else "dot", r, 0, None, r, True, False, None),
        )

    res = client.get("/api/matches/demo/leaderboard")
    assert res.status_code == 200
    lb = res.json()["leaderboard"]
    assert len(lb) == 3

    assert lb[0]["name"] == "Bob" and lb[0]["rank"] == 1 and lb[0]["total_points"] == 13
    assert lb[1]["name"] == "Alice" and lb[1]["rank"] == 2 and lb[1]["total_points"] == 10
    assert lb[2]["name"] == "Charlie" and lb[2]["rank"] == 3 and lb[2]["total_points"] == 6
