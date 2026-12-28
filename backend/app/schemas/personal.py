"""Pydantic v2 schemas for MahallEN Plus personalized survey profile and response."""
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator


RoomType = Literal["any", "1+0", "1+1", "2+0", "2+1", "3+1", "4+1"]
BudgetSensitivity = Literal["strict", "balanced", "flexible_quality"]
HouseholdType = Literal["solo", "couple", "roommates", "family_with_kids"]
ChildAgeGroup = Literal["preschool", "primary_middle", "high_school"]
PetType = Literal["none", "dog", "cat"]
CommuteMode = Literal["remote_hybrid", "public_transit", "private_car"]
AtmospherePreference = Literal["quiet", "balanced", "lively", "upscale"]
PriorityTag = Literal[
    "earthquake",
    "air_quality",
    "healthcare_elderly",
    "sports_outdoors",
    "walkable_daily",
]
DealbreakerTag = Literal[
    "over_budget",
    "high_earthquake_risk",
    "poor_air_quality",
    "nightlife_noise",
]


class HousingPreference(BaseModel):
    model_config = ConfigDict(extra="ignore")

    room_type: RoomType = "any"
    budget_sensitivity: BudgetSensitivity = "balanced"
    monthly_budget_tl: Optional[int] = Field(default=None, ge=1000, le=2_000_000)


class PersonalProfile(BaseModel):
    model_config = ConfigDict(extra="ignore")

    schema_version: int = Field(default=1, ge=1, le=5)
    label: Optional[str] = Field(default=None, max_length=80)
    household: HouseholdType = "solo"
    child_ages: list[ChildAgeGroup] = Field(default_factory=list)
    pets: list[PetType] = Field(default_factory=list)
    commute_mode: CommuteMode = "public_transit"
    housing: HousingPreference = Field(default_factory=HousingPreference)
    atmosphere: AtmospherePreference = "balanced"
    priorities: list[PriorityTag] = Field(default_factory=list, max_length=3)
    dealbreakers: list[DealbreakerTag] = Field(default_factory=list, max_length=2)
    daily_destination: Optional[str] = Field(default=None, max_length=80)

    @field_validator("child_ages", mode="after")
    @classmethod
    def _clean_child_ages(cls, value: list[ChildAgeGroup]) -> list[ChildAgeGroup]:
        return list(dict.fromkeys(value))

    @field_validator("pets", mode="after")
    @classmethod
    def _clean_pets(cls, value: list[PetType]) -> list[PetType]:
        deduped = list(dict.fromkeys(value))
        if "none" in deduped and len(deduped) > 1:
            deduped = [p for p in deduped if p != "none"]
        return deduped

    @field_validator("priorities", mode="after")
    @classmethod
    def _clean_priorities(cls, value: list[PriorityTag]) -> list[PriorityTag]:
        return list(dict.fromkeys(value))[:3]

    @field_validator("dealbreakers", mode="after")
    @classmethod
    def _clean_dealbreakers(cls, value: list[DealbreakerTag]) -> list[DealbreakerTag]:
        return list(dict.fromkeys(value))[:2]

    @field_validator("daily_destination", mode="before")
    @classmethod
    def _strip_destination(cls, value):
        if value is None:
            return None
        cleaned = str(value).strip()
        return cleaned or None
