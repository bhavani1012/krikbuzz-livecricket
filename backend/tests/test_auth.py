from sqlalchemy import select

from app.core.security import verify_password
from app.models.user import User


def test_health_endpoint(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_signup_and_login_flow(client, db):
    signup_res = client.post(
        "/api/auth/signup",
        json={"name": "Test User", "email": "test@example.com", "password": "Test@123"},
    )
    assert signup_res.status_code == 201
    signup_body = signup_res.json()
    assert "token" in signup_body and len(signup_body["token"]) > 20
    assert signup_body["user"]["name"] == "Test User"
    assert signup_body["user"]["email"] == "test@example.com"
    assert signup_body["user"]["role"] == "fan"

    # Password must be securely hashed (never stored in plaintext)
    stored_user = db.scalar(select(User).where(User.email == "test@example.com"))
    assert stored_user is not None
    assert stored_user.password_hash != "Test@123"
    assert stored_user.password_hash.startswith("$2")
    assert verify_password("Test@123", stored_user.password_hash) is True
    assert verify_password("WrongPass", stored_user.password_hash) is False

    # Login returns exact required contract
    login_res = client.post(
        "/api/auth/login",
        json={"email": "test@example.com", "password": "Test@123"},
    )
    assert login_res.status_code == 200
    login_body = login_res.json()
    assert "token" in login_body
    assert login_body["user"] == {
        "id": stored_user.id,
        "name": "Test User",
        "email": "test@example.com",
        "role": "fan",
    }

    # Authenticated /me endpoint works with JWT
    me_res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {login_body['token']}"})
    assert me_res.status_code == 200
    assert me_res.json()["email"] == "test@example.com"


def test_duplicate_signup_and_invalid_login(client):
    payload = {"name": "Alice", "email": "alice@example.com", "password": "Password@1"}
    assert client.post("/api/auth/signup", json=payload).status_code == 201
    dup = client.post("/api/auth/signup", json=payload)
    assert dup.status_code == 409

    bad_login = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "WrongPassword"},
    )
    assert bad_login.status_code == 401


def test_admin_role_cannot_be_assigned_on_public_signup(client):
    res = client.post(
        "/api/auth/signup",
        json={
            "name": "Sneaky User",
            "email": "sneaky@example.com",
            "password": "Password@1",
            "role": "admin",
        },
    )
    assert res.status_code == 422


def test_simulator_permissions_fan_vs_admin(client, fan_auth, admin_auth):
    # Unauthenticated -> 401
    unauth = client.post("/api/matches/demo/simulate", json={"action": "step"})
    assert unauth.status_code == 401

    # Fan -> 403
    fan_res = client.post(
        "/api/matches/demo/simulate",
        json={"action": "step"},
        headers=fan_auth["headers"],
    )
    assert fan_res.status_code == 403

    # Admin -> 200
    admin_res = client.post(
        "/api/matches/demo/simulate",
        json={"action": "step"},
        headers=admin_auth["headers"],
    )
    assert admin_res.status_code == 200
    body = admin_res.json()
    assert body["match_id"] == "demo"
    assert body["last_seq"] == 1
    assert body["ball"]["seq"] == 1
