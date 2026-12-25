
from pathlib import Path

import numpy as np
import open3d as o3d


def analyze_single_scan(
    ply_path,
    voxel_size=0.005,
    plane_distance=0.02,
    reference_width=None,
    reference_height=None,
):
    """
    Analyse one LiDAR point cloud.

    Measures:
    - Point count
    - Approximate XYZ dimensions
    - Dominant plane
    - Surface deviation from the fitted plane
    - Optional comparison with reference dimensions

    Assumes the PLY coordinates are in metres.
    """

    ply_path = Path(ply_path)

    if not ply_path.exists():
        raise FileNotFoundError(f"Scan file not found: {ply_path}")

    cloud = o3d.io.read_point_cloud(str(ply_path))

    if cloud.is_empty():
        raise ValueError("The uploaded point cloud is empty.")

    points = np.asarray(cloud.points)

    # Remove invalid coordinates
    points = points[np.isfinite(points).all(axis=1)]

    if len(points) < 100:
        raise ValueError("Not enough valid points for reliable analysis.")

    cloud.points = o3d.utility.Vector3dVector(points)

    # Downsample to reduce processing time
    if voxel_size and voxel_size > 0:
        cloud = cloud.voxel_down_sample(voxel_size)

    points = np.asarray(cloud.points)

    if len(points) < 100:
        raise ValueError("Not enough points after downsampling.")

    # Approximate dimensions in scan coordinate directions
    minimum = points.min(axis=0)
    maximum = points.max(axis=0)
    dimensions = maximum - minimum

    # Find the dominant plane
    plane_model, inliers = cloud.segment_plane(
        distance_threshold=plane_distance,
        ransac_n=3,
        num_iterations=1000,
    )

    if len(inliers) < 100:
        raise ValueError("Could not identify a sufficiently large plane.")

    a, b, c, d = plane_model

    normal_length = np.sqrt(a*a + b*b + c*c)

    if normal_length == 0:
        raise ValueError("Invalid reference plane.")

    # Distance of every point from the fitted plane
    plane_points = points[inliers]
    distances = np.abs(
        a * plane_points[:, 0]
        + b * plane_points[:, 1]
        + c * plane_points[:, 2]
        + d
    ) / normal_length

    # Surface deviation statistics
    mean_deviation = float(np.mean(distances))
    median_deviation = float(np.median(distances))
    percentile_95 = float(np.percentile(distances, 95))
    maximum_deviation = float(np.max(distances))

    # Optional reference dimension comparison
    width_difference = None
    height_difference = None

    if reference_width is not None:
        width_difference = float(dimensions[0] - reference_width)

    if reference_height is not None:
        height_difference = float(dimensions[2] - reference_height)

    return {
        "status": "success",
        "scan_points": int(len(points)),
        "dimensions_metres": {
            "x": float(dimensions[0]),
            "y": float(dimensions[1]),
            "z": float(dimensions[2]),
        },
        "plane_inlier_points": int(len(inliers)),
        "surface_deviation_mm": {
            "mean": mean_deviation * 1000,
            "median": median_deviation * 1000,
            "percentile_95": percentile_95 * 1000,
            "maximum": maximum_deviation * 1000,
        },
        "reference_comparison": {
            "width_difference_metres": width_difference,
            "height_difference_metres": height_difference,
        },
        "note": (
            "Geometric screening only. Results do not establish "
            "structural damage or building safety."
        ),
    }
