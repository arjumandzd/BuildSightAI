from datetime import datetime, timezone
from .schemas import Metadata


def describe(points, removed, cloud, mesh, **fields):
    low = points.min(axis=0).astype(float)
    high = points.max(axis=0).astype(float)
    size = high - low
    warnings = []
    if mesh:
        warnings.append("Mesh detected. Only vertices were retained.")
    if not cloud.has_colors():
        warnings.append("No colour found. Neutral grey was added.")
    if len(points) < 50000:
        warnings.append("Fewer than 50,000 points. Check scan coverage.")
    if len(points) < 4096:
        warnings.append("The current AI model needs at least 4,096 points.")
    if min(size) < 0.5 or max(size) > 100:
        warnings.append("Unusual dimensions. Check export units are metres.")
    if removed:
        warnings.append(f"Removed {removed:,} nonfinite points.")
    return Metadata(**fields, uploaded_at=datetime.now(timezone.utc),
                    point_count=len(points), removed_invalid_points=removed,
                    has_color=cloud.has_colors(), has_normals=cloud.has_normals(),
                    bounds=dict(min=low.tolist(), max=high.tolist()),
                    dimensions_m=dict(zip(("width", "depth", "height"), size)),
                    warnings=warnings)
