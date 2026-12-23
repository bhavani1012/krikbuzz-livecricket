from enum import Enum
from fastapi import HTTPException, status


class UserRole(str, Enum):
    FAN = "fan"
    ADMIN = "admin"


def is_admin(role: str | None) -> bool:
    return role == UserRole.ADMIN.value


def ensure_admin(role: str | None) -> None:
    """Raise HTTP 403 if the user does not have admin privileges."""
    if not is_admin(role):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin privileges required to perform this action.",
        )


def ensure_authenticated_role(role: str | None) -> None:
    if role not in {UserRole.FAN.value, UserRole.ADMIN.value}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid user role.",
        )
