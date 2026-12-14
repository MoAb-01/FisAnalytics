"""
FişAnalytics — Layer 2 Organization Profile Routes (Admin Post-Sign-In Onboarding)
Allows the workspace admin to configure their organization name, industry / what they
work for, team size, short description, and optional VKN / Tax ID after signing in.
"""

from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, Depends

from app.auth import get_current_user, require_admin
from app.database import get_conn
from app.schemas import (
    OrganizationProfile,
    OrganizationStatusResponse,
    OrganizationUpsertRequest,
)

router = APIRouter(prefix="/api/v1/organization", tags=["Organization"])


def _row_to_org(row: Dict[str, Any]) -> OrganizationProfile:
    return OrganizationProfile(
        id=row["id"],
        organization_name=row["organization_name"],
        industry=row["industry"],
        team_size=row["team_size"],
        business_description=row["business_description"],
        tax_id=row["tax_id"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


@router.get("", response_model=OrganizationStatusResponse)
def get_organization_status(
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> OrganizationStatusResponse:
    """
    Returns the active organization profile.
    When an administrator signs in and no organization profile exists yet,
    `needs_onboarding` is True so Layer 1 presents the Organization Setup modal.
    """
    is_admin = current_user.get("role") == "admin"

    with get_conn() as conn:
        # Single-query lookup prioritizing user's own org, falling back to primary workspace org (P2-4)
        row = conn.execute(
            """
            SELECT *
            FROM organizations
            ORDER BY (owner_user_id = %s) DESC, created_at ASC
            LIMIT 1
            """,
            (current_user["id"],),
        ).fetchone()

    org = _row_to_org(row) if row else None
    return OrganizationStatusResponse(
        organization=org,
        needs_onboarding=bool(is_admin and org is None),
        can_edit=is_admin,
    )


@router.put("", response_model=OrganizationStatusResponse)
def upsert_organization(
    payload: OrganizationUpsertRequest,
    admin_user: Dict[str, Any] = Depends(require_admin),
) -> OrganizationStatusResponse:
    """Admin-only creation or update of the organization profile."""
    with get_conn() as conn:
        with conn.transaction():
            existing = conn.execute(
                "SELECT id FROM organizations WHERE owner_user_id = %s FOR UPDATE",
                (admin_user["id"],),
            ).fetchone()

            if existing:
                row = conn.execute(
                    """
                    UPDATE organizations
                    SET organization_name = %s,
                        industry = %s,
                        team_size = %s,
                        business_description = %s,
                        tax_id = %s
                    WHERE id = %s
                    RETURNING *
                    """,
                    (
                        payload.organization_name,
                        payload.industry,
                        payload.team_size,
                        payload.business_description,
                        payload.tax_id,
                        existing["id"],
                    ),
                ).fetchone()
            else:
                row = conn.execute(
                    """
                    INSERT INTO organizations (
                        owner_user_id, organization_name, industry, team_size, business_description, tax_id
                    )
                    VALUES (%s, %s, %s, %s, %s, %s)
                    RETURNING *
                    """,
                    (
                        admin_user["id"],
                        payload.organization_name,
                        payload.industry,
                        payload.team_size,
                        payload.business_description,
                        payload.tax_id,
                    ),
                ).fetchone()

    return OrganizationStatusResponse(
        organization=_row_to_org(row),
        needs_onboarding=False,
        can_edit=True,
    )
