"""Authentication, session management, demo account seeding, and Plus access checks."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import secrets
from typing import Any

from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.user import User, UserSession

SESSION_TTL_DAYS = 30
MAX_FREE_PERSONAL_PLACES = 1

DEMO_FREE_EMAIL = "demo-free@mahallen.app"
DEMO_PLUS_EMAIL = "demo-plus@mahallen.app"
DEMO_PLUS_DEFAULT_PROFILE: dict[str, Any] = {
    "schema_version": 1,
    "label": "Köpekli Remote Çalışan",
    "household": "couple",
    "child_ages": [],
    "pets": ["dog"],
    "commute_mode": "remote_hybrid",
    "housing": {
        "room_type": "2+1",
        "budget_sensitivity": "balanced",
        "monthly_budget_tl": 38000,
    },
    "atmosphere": "quiet",
    "priorities": ["air_quality", "sports_outdoors"],
    "dealbreakers": ["nightlife_noise"],
    "daily_destination": None,
}


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1, dklen=32)
    return f"scrypt${salt.hex()}${derived.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, salt_hex, expected_hex = stored_hash.split("$", 2)
        if scheme != "scrypt":
            return False
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(expected_hex)
    except (ValueError, TypeError):
        return False
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1, dklen=32)
    return hmac.compare_digest(derived, expected)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def normalize_email(email: str) -> str:
    return email.strip().casefold()


def public_user(user: User) -> dict[str, Any]:
    trials = list(user.trial_place_ids or [])
    remaining = max(0, MAX_FREE_PERSONAL_PLACES - len(trials)) if user.plan != "plus" else None
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "plan": user.plan,
        "is_demo": bool(user.is_demo),
        "free_trials_remaining": remaining,
        "trial_place_ids": trials,
        "personal_profile": user.personal_profile,
    }


def create_session(db: Session, user: User) -> str:
    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    session = UserSession(
        token_hash=hash_token(token),
        user_id=user.id,
        expires_at=now + timedelta(days=SESSION_TTL_DAYS),
        created_at=now,
    )
    db.add(session)
    db.commit()
    return token


def revoke_session(db: Session, token: str | None) -> None:
    if not token:
        return
    entry = db.get(UserSession, hash_token(token))
    if entry is not None:
        db.delete(entry)
        db.commit()


def extract_bearer_token(request: Request) -> str | None:
    auth = request.headers.get("Authorization") or ""
    if not auth.lower().startswith("bearer "):
        return None
    token = auth[7:].strip()
    return token or None


def resolve_user_from_token(db: Session, token: str | None) -> User | None:
    if not token:
        return None
    session = db.get(UserSession, hash_token(token))
    if session is None:
        return None
    expires = session.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if expires < datetime.now(timezone.utc):
        db.delete(session)
        db.commit()
        return None
    return db.get(User, session.user_id)


def get_optional_user(request: Request, db: Session = Depends(get_db)) -> User | None:
    return resolve_user_from_token(db, extract_bearer_token(request))


def require_user(request: Request, db: Session = Depends(get_db)) -> User:
    user = get_optional_user(request, db)
    if user is None:
        raise HTTPException(
            status_code=401,
            detail={
                "code": "auth_required",
                "message": "Bu işlem için giriş yapman gerekiyor.",
            },
        )
    return user


def authorize_personal_access(
    db: Session,
    user: User | None,
    place_id: str,
    *,
    consume_trial: bool = True,
) -> dict[str, Any]:
    """Enforce Free (1 trial place) vs. MahallEN Plus (unlimited) access on M5 endpoints."""
    if not settings.PLUS_AUTH_ENFORCED:
        return {"plan": "plus", "mode": "unrestricted", "free_trials_remaining": None}

    if user is None:
        raise HTTPException(
            status_code=401,
            detail={
                "code": "auth_required",
                "message": "Sana özel raporu açmak için giriş yap veya tek tıkla Demo hesabıyla dene.",
            },
        )

    if user.plan == "plus":
        return {"plan": "plus", "mode": "full", "free_trials_remaining": None}

    used = list(user.trial_place_ids or [])
    if place_id in used:
        return {
            "plan": "free",
            "mode": "trial",
            "free_trials_remaining": max(0, MAX_FREE_PERSONAL_PLACES - len(used)),
        }

    if len(used) < MAX_FREE_PERSONAL_PLACES:
        if consume_trial:
            user.trial_place_ids = [*used, place_id]
            db.add(user)
            db.commit()
            db.refresh(user)
        remaining = max(0, MAX_FREE_PERSONAL_PLACES - len(user.trial_place_ids or []))
        return {
            "plan": "free",
            "mode": "trial",
            "free_trials_remaining": remaining,
        }

    raise HTTPException(
        status_code=403,
        detail={
            "code": "plus_required",
            "message": (
                "Ücretsiz 1 mahalle kişisel değerlendirme hakkını kullandın. "
                "Tüm mahallelerde sınırsız M5 · Sana Özel, kişisel karşılaştırma ve AI karar brifingi için MahallEN Plus'a geç."
            ),
            "used_places": len(used),
        },
    )


def seed_demo_accounts(db: Session) -> None:
    """Seed one-click Demo Free and Demo Plus accounts when DEMO_AUTH_ENABLED is active."""
    if not settings.DEMO_AUTH_ENABLED:
        return
    if db.query(User).filter_by(email=DEMO_FREE_EMAIL).first() is None:
        db.add(
            User(
                email=DEMO_FREE_EMAIL,
                name="Demo Free",
                password_hash=hash_password("demo-free-mahallen"),
                plan="free",
                personal_profile=None,
                trial_place_ids=[],
                is_demo=True,
            )
        )
    if db.query(User).filter_by(email=DEMO_PLUS_EMAIL).first() is None:
        db.add(
            User(
                email=DEMO_PLUS_EMAIL,
                name="Demo Plus",
                password_hash=hash_password("demo-plus-mahallen"),
                plan="plus",
                personal_profile=DEMO_PLUS_DEFAULT_PROFILE,
                trial_place_ids=[],
                is_demo=True,
            )
        )
    db.commit()
