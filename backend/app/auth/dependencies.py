from typing import Optional
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.database.session import get_db
from app.models import User

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        payload = decode_access_token(credentials.credentials)
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please log in again.",
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token",
        )

    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token payload")

    user = db.query(User).filter(User.id == int(user_id), User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive")
    return user


def require_citizen(user: User = Depends(get_current_user)) -> User:
    if user.role != "citizen" or not user.citizen_profile:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Citizen portal access required",
        )
    return user


def require_officer(user: User = Depends(get_current_user)) -> User:
    if user.role not in ("officer", "admin") or not user.employee_profile:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Government welfare officer access required",
        )
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != "admin" or not user.employee_profile:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access required",
        )
    return user


def can_officer_access_district(user: User, district: str) -> bool:
    if user.role == "admin":
        return True
    emp = user.employee_profile
    if not emp:
        return False
    return emp.district == "ALL" or emp.district.lower() == district.lower()


def officer_district_scope(user: User) -> Optional[str]:
    """Return assigned district for district_officer, or None if unrestricted (admin)."""
    if user.role == "admin" or (user.employee_profile and user.employee_profile.district == "ALL"):
        return None
    return user.employee_profile.district if user.employee_profile else None
