from datetime import datetime
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field

Axis = Literal["Y", "Z"]
Vector = tuple[float, float, float]


class ScanInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    building_id: str = Field(min_length=1, max_length=100)
    scan_name: str = Field(min_length=1, max_length=160)
    source_app: str = Field(default="SiteScape", min_length=1, max_length=100)
    device: str = Field(default="iPhone 18 Pro", min_length=1, max_length=100)
    source_up_axis: Axis = "Y"


class Bounds(BaseModel):
    min: Vector
    max: Vector


class Dimensions(BaseModel):
    width: float
    depth: float
    height: float


class Metadata(ScanInput):
    scan_id: UUID
    uploaded_at: datetime
    original_filename: str
    original_format: Literal["ply", "pcd"]
    file_size_bytes: int
    point_count: int
    removed_invalid_points: int
    has_color: bool
    has_normals: bool
    units: Literal["m"] = "m"
    up_axis: Literal["Z"] = "Z"
    bounds: Bounds
    dimensions_m: Dimensions
    warnings: list[str]


class ScanError(Exception):
    def __init__(self, code, message, status=422):
        self.status = status
        self.detail = {"error": {"code": code, "message": message}}
