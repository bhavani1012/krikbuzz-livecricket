from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.permissions import UserRole
from app.core.security import create_access_token, hash_password, verify_password
from app.models.user import User
from app.schemas.auth import (
    AdminUserItem,
    AdminUsersResponse,
    AuthResponse,
    LoginRequest,
    SignupRequest,
    UserResponse,
)


def _build_auth_response(user: User) -> AuthResponse:
    token = create_access_token(
        subject=user.id,
        email=user.email,
        role=user.role,
    )
    return AuthResponse(
        token=token,
        user=UserResponse(
            id=user.id,
            name=user.name,
            email=user.email,
            role=user.role,
        ),
    )


def register_user(db: Session, payload: SignupRequest) -> AuthResponse:
    """Register a new fan account. Admin role cannot be assigned through public signup."""
    normalized_email = payload.email.strip().lower()
    existing = db.scalar(
        select(User).where(func.lower(User.email) == normalized_email)
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        name=payload.name.strip(),
        email=normalized_email,
        password_hash=hash_password(payload.password),
        role=UserRole.FAN.value,  # Always fan on public signup
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        ) from exc
    db.refresh(user)
    return _build_auth_response(user)


def authenticate_user(db: Session, payload: LoginRequest) -> AuthResponse:
    """Authenticate a user by email and password and issue a JWT token."""
    normalized_email = payload.email.strip().lower()
    user = db.scalar(
        select(User).where(func.lower(User.email) == normalized_email)
    )
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    return _build_auth_response(user)


def seed_admin_account(db: Session, name: str, email: str, password: str) -> User:
    """Idempotently create or update an admin account from trusted server configuration."""
    normalized_email = email.strip().lower()
    user = db.scalar(select(User).where(func.lower(User.email) == normalized_email))
    if user is None:
        user = User(
            name=name.strip() or "Admin",
            email=normalized_email,
            password_hash=hash_password(password),
            role=UserRole.ADMIN.value,
        )
        db.add(user)
    else:
        user.role = UserRole.ADMIN.value
        user.name = name.strip() or user.name
        user.password_hash = hash_password(password)
    db.commit()
    db.refresh(user)
    return user


def list_registered_users(db: Session) -> AdminUsersResponse:
    """Return registered users (safe columns only, never password_hash) newest first."""
    rows = db.execute(
        select(
            User.id,
            User.name,
            User.email,
            User.role,
            User.created_at,
        ).order_by(User.created_at.desc(), User.id.desc())
    ).all()
    users = [
        AdminUserItem(
            id=row.id,
            name=row.name,
            email=row.email,
            role=row.role,
            created_at=row.created_at,
        )
        for row in rows
    ]
    return AdminUsersResponse(total_users=len(users), users=users)
