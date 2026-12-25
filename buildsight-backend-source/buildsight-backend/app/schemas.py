from datetime import datetime
from pydantic import BaseModel, Field


class BuildingCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    address: str | None = Field(default=None, max_length=300)
    notes: str | None = None


class BuildingOut(BaseModel):
    id: int
    name: str
    address: str | None
    notes: str | None
    created_at: datetime

    model_config = {"from_attributes": True}


class ScanOut(BaseModel):
    id: int
    building_id: int
    filename: str
    captured_at: datetime | None
    uploaded_at: datetime
    point_count: int
    file_size_bytes: int
    download_url: str


class InspectionRequest(BaseModel):
    baseline_scan_id: int
    comparison_scan_id: int
    deviation_threshold_m: float = Field(default=0.03, gt=0, le=1.0)
    voxel_size_m: float = Field(default=0.02, gt=0, le=0.5)
    max_visualization_points: int = Field(default=3000, ge=0, le=10000)


class Dimensions(BaseModel):
    x: float = Field(gt=0, allow_inf_nan=False)
    y: float = Field(gt=0, allow_inf_nan=False)
    z: float = Field(gt=0, allow_inf_nan=False)


class AnalysisRequest(BaseModel):
    voxel_size_m: float = Field(default=0.02, gt=0, le=0.5)
    plane_tolerance_m: float = Field(default=0.01, gt=0, le=1)
    reference_dimensions_m: Dimensions | None = None