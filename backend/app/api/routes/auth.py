"""Authentication, profile persistence, and simulated MahallEN Plus plan endpoints."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.user import User
from app.schemas.personal import PersonalProfile
from app.services import auth_service

router = APIRouter(tags=["Account & Plus"])


class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=255)
    password: str = Field(min_length=6, max_length=128)


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=128)


class DemoLoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    tier: Literal["free", "plus"]
    reset_trial: bool = False


class PlanUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    plan: Literal["free", "plus"]
    reset_trial: bool = False


@router.post("/auth/register", status_code=201)
def register(body: RegisterRequest, db: Session = Depends(get_db)):
    email = auth_service.normalize_email(body.email)
    if "@" not in email or "." not in email.split("@", 1)[-1]:
        raise HTTPException(400, "Geçerli bir e-posta adresi gir.")
    if db.query(User).filter_by(email=email).first() is not None:
        raise HTTPException(409, "Bu e-posta adresi zaten kayıtlı. Giriş yapmayı dene.")
    user = User(
        email=email,
        name=body.name.strip(),
        password_hash=auth_service.hash_password(body.password),
        plan="free",
        personal_profile=None,
        trial_place_ids=[],
        is_demo=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = auth_service.create_session(db, user)
    return {"token": token, "user": auth_service.public_user(user)}


@router.post("/auth/login")
def login(body: LoginRequest, db: Session = Depends(get_db)):
    email = auth_service.normalize_email(body.email)
    user = db.query(User).filter_by(email=email).first()
    if user is None or not auth_service.verify_password(body.password, user.password_hash):
        raise HTTPException(401, "E-posta veya şifre hatalı.")
    token = auth_service.create_session(db, user)
    return {"token": token, "user": auth_service.public_user(user)}


@router.post("/auth/demo")
def demo_login(body: DemoLoginRequest, db: Session = Depends(get_db)):
    if not settings.DEMO_AUTH_ENABLED:
        raise HTTPException(404, "Demo girişi bu ortamda kapalı.")
    auth_service.seed_demo_accounts(db)
    target_email = (
        auth_service.DEMO_PLUS_EMAIL if body.tier == "plus" else auth_service.DEMO_FREE_EMAIL
    )
    user = db.query(User).filter_by(email=target_email).first()
    if user is None:
        raise HTTPException(500, "Demo hesabı hazırlanamadı.")
    if body.tier == "free" and (body.reset_trial or user.plan != "free"):
        user.plan = "free"
        user.trial_place_ids = []
        db.add(user)
        db.commit()
        db.refresh(user)
    elif body.tier == "plus" and user.plan != "plus":
        user.plan = "plus"
        if not user.personal_profile:
            user.personal_profile = auth_service.DEMO_PLUS_DEFAULT_PROFILE
        db.add(user)
        db.commit()
        db.refresh(user)
    token = auth_service.create_session(db, user)
    return {"token": token, "user": auth_service.public_user(user)}


@router.post("/auth/logout")
def logout(request: Request, db: Session = Depends(get_db)):
    auth_service.revoke_session(db, auth_service.extract_bearer_token(request))
    return {"ok": True}


@router.get("/auth/me")
def get_me(user: User = Depends(auth_service.require_user)):
    return {"user": auth_service.public_user(user)}


@router.put("/me/profile")
def update_my_profile(
    profile: PersonalProfile,
    user: User = Depends(auth_service.require_user),
    db: Session = Depends(get_db),
):
    user.personal_profile = profile.model_dump(mode="json")
    db.add(user)
    db.commit()
    db.refresh(user)
    return {"user": auth_service.public_user(user)}


@router.delete("/me/profile")
def delete_my_profile(
    user: User = Depends(auth_service.require_user),
    db: Session = Depends(get_db),
):
    user.personal_profile = None
    db.add(user)
    db.commit()
    db.refresh(user)
    return {"user": auth_service.public_user(user)}


@router.post("/me/plan")
def update_my_plan(
    body: PlanUpdateRequest,
    user: User = Depends(auth_service.require_user),
    db: Session = Depends(get_db),
):
    """Simulated MahallEN Plus upgrade / demo plan switch (no payment collection)."""
    user.plan = body.plan
    if body.plan == "free" and body.reset_trial:
        user.trial_place_ids = []
    db.add(user)
    db.commit()
    db.refresh(user)
    return {"user": auth_service.public_user(user)}
