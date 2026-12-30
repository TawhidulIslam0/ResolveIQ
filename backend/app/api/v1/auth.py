from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import AuthContext, get_auth_context
from app.db.session import get_db
from app.schemas.auth import (
    LoginRequest,
    LogoutResponse,
    RefreshRequest,
    SwitchOrgRequest,
    TokenPairResponse,
)
from app.services.auth_service import (
    login_user,
    logout_refresh_token,
    rotate_refresh_token,
    switch_organization,
)

router = APIRouter(prefix="/auth", tags=["auth"])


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