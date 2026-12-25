import numpy as np
from plyfile import PlyData, PlyElement
from .schemas import ScanError


def normalize(cloud, axis, destination):
    xyz = np.asarray(cloud.points)
    valid = np.isfinite(xyz).all(axis=1)
    count = int(valid.sum())
    if count < 1000:
        raise ScanError("too_few_points", "At least 1,000 finite XYZ points are required.")
    points = xyz[valid]
    if np.abs(points).max() > np.finfo("f4").max:
        raise ScanError("range", "Coordinates exceed float32 range.")
    if axis == "Y":
        points = points[:, [0, 2, 1]]
        points[:, 1] *= -1
    points = points.astype("<f4")
    rows = np.empty(count, dtype=[(key, "<f4") for key in "xyz"] +
                    [(key, "u1") for key in ("red", "green", "blue")])
    for key, values in zip("xyz", points.T):
        rows[key] = values
    if cloud.has_colors():
        rgb = np.asarray(cloud.colors)[valid]
        if not np.isfinite(rgb).all():
            raise ScanError("invalid_rgb", "Colour values must be finite.")
        rgb = np.rint(rgb.clip(0, 1) * 255)
        for key, values in zip(("red", "green", "blue"), rgb.T):
            rows[key] = values
    else:
        rows["red"] = rows["green"] = rows["blue"] = 128
    PlyData([PlyElement.describe(rows, "vertex")], byte_order="<").write(str(destination))
    return points, len(xyz) - count
