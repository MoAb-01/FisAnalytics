"""
FişAnalytics — Layer 2 Pydantic v2 Request / Response Schemas (Strict Bounds & FiniteFloat)
"""

from __future__ import annotations

import re
from datetime import date, datetime
from typing import Annotated, Any, Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, FiniteFloat, field_validator

ReceiptCategory = Literal[
    "Grocery",
    "Dining",
    "Fuel",
    "Retail",
    "Transport",
    "Pharmacy",
    "Other",
]

TeamSizeOption = Literal["1-5", "6-20", "21-50", "51-200", "200+"]

MoneyAmount = Annotated[FiniteFloat, Field(ge=0.0, le=99_999_999.99)]
QuantityAmount = Annotated[FiniteFloat, Field(gt=0.0, le=9_999_999.999)]
VatRateAmount = Annotated[FiniteFloat, Field(ge=0.0, le=100.0)]
ConfidenceAmount = Annotated[FiniteFloat, Field(ge=0.0, le=1.0)]

_TAX_ID_RE = re.compile(r"^\d{10,11}$")


# --- Auth Schemas ---

class RegisterRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class UserProfile(BaseModel):
    id: UUID
    email: str
    full_name: str
    role: str
    is_active: bool
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in_seconds: int
    inactivity_timeout_minutes: int
    user: UserProfile


class AdminRevokeRequest(BaseModel):
    deactivate_account: bool = False
    reason: str = Field(default="admin_revocation", max_length=64)


# --- Organization Profile Schemas ---

class OrganizationUpsertRequest(BaseModel):
    organization_name: str = Field(..., min_length=2, max_length=120)
    industry: str = Field(..., min_length=2, max_length=120)
    team_size: TeamSizeOption = "1-5"
    business_description: Optional[str] = Field(default=None, max_length=280)
    tax_id: Optional[str] = Field(default=None, max_length=16)

    @field_validator("organization_name", "industry", mode="before")
    @classmethod
    def strip_required_text(cls, v: Any) -> str:
        return str(v or "").strip()

    @field_validator("business_description", mode="before")
    @classmethod
    def clean_description(cls, v: Any) -> Optional[str]:
        if v is None:
            return None
        s = str(v).strip()
        return s or None

    @field_validator("tax_id", mode="before")
    @classmethod
    def validate_tax_id(cls, v: Any) -> Optional[str]:
        if v is None:
            return None
        digits = re.sub(r"\D+", "", str(v).strip())
        if not digits:
            return None
        if not _TAX_ID_RE.match(digits):
            raise ValueError("Tax ID / VKN must be 10 digits (corporate VKN) or 11 digits (TCKN).")
        return digits


class OrganizationProfile(BaseModel):
    id: UUID
    organization_name: str
    industry: str
    team_size: str
    business_description: Optional[str] = None
    tax_id: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class OrganizationStatusResponse(BaseModel):
    organization: Optional[OrganizationProfile] = None
    needs_onboarding: bool
    can_edit: bool


# --- Receipt Schemas ---

class ReceiptItemSchema(BaseModel):
    id: Optional[UUID] = None
    description: Optional[str] = None
    quantity: float = 1.0
    unit_price: Optional[float] = None
    line_total: Optional[float] = None
    vat_rate: Optional[float] = None
    bbox: Optional[List[int]] = None
    confidence: Optional[float] = None


class ReceiptSummary(BaseModel):
    id: UUID
    file_hash: str
    merchant_name: Optional[str] = None
    category: Optional[str] = None
    receipt_date: Optional[datetime] = None
    subtotal: Optional[float] = None
    vat_total: Optional[float] = None
    grand_total: Optional[float] = None
    min_confidence: Optional[float] = None
    math_check_passed: Optional[bool] = None
    status: str
    created_at: datetime
    updated_at: datetime


class ReceiptDetail(ReceiptSummary):
    # Internal S3 URI intentionally omitted from public API responses (L-4)
    field_bboxes: Dict[str, List[int]] = Field(default_factory=dict)
    field_confidences: Dict[str, float] = Field(default_factory=dict)
    verification_reasons: List[str] = Field(default_factory=list)
    preprocessing: Dict[str, Any] = Field(default_factory=dict)
    items: List[ReceiptItemSchema] = Field(default_factory=list)


class ReceiptItemUpdate(BaseModel):
    description: str = Field(..., min_length=1, max_length=500)
    quantity: QuantityAmount = 1.0
    unit_price: Optional[MoneyAmount] = None
    line_total: MoneyAmount
    vat_rate: Optional[VatRateAmount] = None
    bbox: Optional[List[int]] = Field(default=None, min_length=4, max_length=4)
    confidence: Optional[ConfidenceAmount] = 1.0

    @field_validator("bbox")
    @classmethod
    def validate_bbox_coords(cls, v: Optional[List[int]]) -> Optional[List[int]]:
        if v is None:
            return None
        if any(coord < 0 or coord > 1000 for coord in v):
            raise ValueError("Bounding box coordinates must be integers in [0, 1000].")
        return v


class ReceiptPatchRequest(BaseModel):
    merchant_name: Optional[str] = Field(default=None, max_length=255)
    category: Optional[ReceiptCategory] = None
    receipt_date: Optional[datetime] = None
    subtotal: Optional[MoneyAmount] = None
    vat_total: Optional[MoneyAmount] = None
    grand_total: Optional[MoneyAmount] = None
    mark_verified: bool = True
    items: Optional[List[ReceiptItemUpdate]] = Field(default=None, max_length=200)


# --- Analytics Schemas ---

class OverviewMetrics(BaseModel):
    receipt_count: int
    verified_count: int
    needs_review_count: int
    total_spent: float
    total_vat: float
    average_receipt: float


class CategorySpendingRow(BaseModel):
    category: str
    month: Optional[date] = None
    receipt_count: int
    subtotal_sum: float
    vat_total_sum: float
    grand_total_sum: float
    verified_count: int
    review_count: int


class VatSummaryRow(BaseModel):
    vat_rate: float
    vat_total: float
    grand_total: float
    entry_count: int
