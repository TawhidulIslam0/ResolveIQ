from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import AuthContext, get_auth_context
from app.core.security import hash_password
from app.db.session import get_db
from app.schemas.auth import (
    LoginRequest,
    LogoutResponse,
    RefreshRequest,
    RegisterRequest,
    SwitchOrgRequest,
    TokenPairResponse,
)
from app.services.auth_service import (
    login_user,
    logout_refresh_token,
    register_user,
    revoke_user_sessions,
    rotate_refresh_token,
    switch_organization,
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenPairResponse, status_code=201)
async def register(
    payload: RegisterRequest,
    db: AsyncSession = Depends(get_db),
) -> TokenPairResponse:
    data = await register_user(
        db,
        email=payload.email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name,
        organization_name=payload.organization_name,
        organization_slug=payload.organization_slug,
    )
    return TokenPairResponse(**data)


@router.post("/login", response_model=TokenPairResponse)
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_db)) -> TokenPairResponse:
    data = await login_user(
        db,
        email=payload.email,
        password=payload.password,
        organization_slug=payload.organization_slug,
    )
    return TokenPairResponse(**data)


@router.post("/refresh", response_model=TokenPairResponse)
async def refresh(payload: RefreshRequest, db: AsyncSession = Depends(get_db)) -> TokenPairResponse:
    data = await rotate_refresh_token(db, raw_refresh_token=payload.refresh_token)
    return TokenPairResponse(**data)


@router.post("/logout", response_model=LogoutResponse)
async def logout(payload: RefreshRequest, db: AsyncSession = Depends(get_db)) -> LogoutResponse:
    await logout_refresh_token(db, raw_refresh_token=payload.refresh_token)
    return LogoutResponse(revoked=True)


@router.post("/revoke-all", response_model=LogoutResponse)
async def revoke_all(
    auth: AuthContext = Depends(get_auth_context),
    db: AsyncSession = Depends(get_db),
) -> LogoutResponse:
    await revoke_user_sessions(db, user_id=auth.user_id)
    return LogoutResponse(revoked=True)


@router.post("/switch-org", response_model=TokenPairResponse)
async def switch_org(
    payload: SwitchOrgRequest,
    auth: AuthContext = Depends(get_auth_context),
    db: AsyncSession = Depends(get_db),
) -> TokenPairResponse:
    data = await switch_organization(
        db,
        user_id=auth.user_id,
        target_organization_id=payload.organization_id,
    )
    return TokenPairResponse(**data)