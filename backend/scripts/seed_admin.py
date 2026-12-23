"""
Secure CLI script to create or promote an admin user account.

Usage (from backend/ directory):
    $env:ADMIN_NAME="Match Admin"
    $env:ADMIN_EMAIL="admin@krikbuzz.local"
    $env:ADMIN_PASSWORD="StrongPassword@123"
    python scripts/seed_admin.py
"""
import getpass
import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import SessionLocal, init_db
from app.services.auth_service import seed_admin_account


def main() -> None:
    init_db()
    name = os.getenv("ADMIN_NAME", "").strip() or input("Admin name [Admin]: ").strip() or "Admin"
    email = os.getenv("ADMIN_EMAIL", "").strip() or input("Admin email: ").strip()
    password = os.getenv("ADMIN_PASSWORD", "").strip() or getpass.getpass("Admin password: ").strip()

    if not email or "@" not in email:
        print("Error: A valid email address is required.", file=sys.stderr)
        sys.exit(1)
    if len(password) < 8:
        print("Error: Admin password must be at least 8 characters long.", file=sys.stderr)
        sys.exit(1)

    db = SessionLocal()
    try:
        user = seed_admin_account(db, name=name, email=email, password=password)
        print(f"Admin account ready: id={user.id}, email={user.email}, role={user.role}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
