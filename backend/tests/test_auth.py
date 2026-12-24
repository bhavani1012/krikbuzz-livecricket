from sqlalchemy import select

from app.core.security import verify_password
from app.models.user import User


def test_root_and_health_endpoints(client):
    root_res = client.get("/")
    assert root_res.status_code == 200
    assert root_res.json() == {
        "status": "ok",
        "message": "Krikbuzz Live backend is running",
    }

    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_cors_allows_production_vercel_origin(client):
    origin = "https://krikbuzz-livecricket.vercel.app"

    preflight = client.options(
        "/api/matches",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Authorization, Content-Type",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers.get("access-control-allow-origin") == origin
    assert preflight.headers.get("access-control-allow-credentials") is None
    allow_methods = preflight.headers.get("access-control-allow-methods", "")
    for method in ("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"):
        assert method in allow_methods

    get_res = client.get("/api/health", headers={"Origin": origin})
    assert get_res.status_code == 200
    assert get_res.headers.get("access-control-allow-origin") == origin

    # Untrusted origin must NOT receive Access-Control-Allow-Origin
    blocked = client.get("/api/health", headers={"Origin": "https://evil.example.com"})
    assert blocked.headers.get("access-control-allow-origin") is None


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


def test_case_insensitive_email_signup_and_login(client, db):
    signup_res = client.post(
        "/api/auth/signup",
        json={
            "name": "Mixed Case User",
            "email": "  MixedCase.User@Example.COM  ",
            "password": "Valid@123",
        },
    )
    assert signup_res.status_code == 201
    assert signup_res.json()["user"]["email"] == "mixedcase.user@example.com"

    # Stored email in DB is normalized lowercase
    stored = db.scalar(select(User).where(User.email == "mixedcase.user@example.com"))
    assert stored is not None
    assert stored.password_hash != "Valid@123"
    assert verify_password("Valid@123", stored.password_hash) is True

    # Duplicate signup with different casing must return 409
    dup_res = client.post(
        "/api/auth/signup",
        json={
            "name": "Duplicate User",
            "email": "MIXEDCASE.USER@example.com",
            "password": "Another@456",
        },
    )
    assert dup_res.status_code == 409

    # Login with different casing succeeds
    login_res = client.post(
        "/api/auth/login",
        json={
            "email": "MIXEDCASE.USER@EXAMPLE.COM",
            "password": "Valid@123",
        },
    )
    assert login_res.status_code == 200
    assert login_res.json()["user"]["email"] == "mixedcase.user@example.com"


def test_signup_password_complexity_validation(client):
    invalid_passwords = [
        ("Ab1@x", "at least 6"),          # too short
        ("123456@", "letter"),            # missing alphabet
        ("Abcdef@", "number"),            # missing digit
        ("Abcdef1", "special character"), # missing special character
    ]
    for idx, (bad_pw, expected_hint) in enumerate(invalid_passwords):
        res = client.post(
            "/api/auth/signup",
            json={
                "name": f"Bad Pass {idx}",
                "email": f"badpass{idx}@example.com",
                "password": bad_pw,
            },
        )
        assert res.status_code == 422, f"Expected 422 for password '{bad_pw}', got {res.status_code}"
        detail_text = str(res.json()).lower()
        assert expected_hint in detail_text, f"Expected '{expected_hint}' in {detail_text}"

    # Valid boundary password (exact 6 chars with letter, number, special char)
    ok_res = client.post(
        "/api/auth/signup",
        json={
            "name": "Valid User",
            "email": "valid6@example.com",
            "password": "Ab1@cd",
        },
    )
    assert ok_res.status_code == 201


def test_admin_registered_users_endpoint_permissions_and_safety(client, fan_auth, admin_auth):
    # Create an additional fan so we can verify newest-first ordering and count
    second_fan = client.post(
        "/api/auth/signup",
        json={
            "name": "Newest Fan",
            "email": "newest@example.com",
            "password": "Newest@123",
        },
    )
    assert second_fan.status_code == 201

    # Unauthenticated -> 401
    unauth = client.get("/api/admin/users")
    assert unauth.status_code == 401

    # Fan -> 403
    fan_res = client.get("/api/admin/users", headers=fan_auth["headers"])
    assert fan_res.status_code == 403

    # Admin -> 200
    admin_res = client.get("/api/admin/users", headers=admin_auth["headers"])
    assert admin_res.status_code == 200
    body = admin_res.json()

    # Never expose password_hash or bcrypt hash strings anywhere in response
    raw_text = admin_res.text
    assert "password_hash" not in raw_text
    assert "password" not in raw_text.lower()
    assert "$2" not in raw_text

    assert body["total_users"] == 3
    users = body["users"]
    assert len(users) == 3

    expected_keys = {"id", "name", "email", "role", "created_at"}
    for u in users:
        assert set(u.keys()) == expected_keys
        assert u["created_at"]

    # Newest registered user appears first
    assert users[0]["email"] == "newest@example.com"
    assert users[0]["name"] == "Newest Fan"
    assert users[0]["role"] == "fan"
    assert any(u["email"] == "admin@example.com" and u["role"] == "admin" for u in users)
    assert any(u["email"] == "fan@example.com" and u["role"] == "fan" for u in users)
