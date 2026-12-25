
"""Preliminary floor and ceiling geometry assessment for BuildSight AI."""

from pathlib import Path

import numpy as np
import open3d as o3d


def assess_room_geometry(
    ply_path: str,
    occupancy: str = "residential",
    voxel_size: float = 0.01,
):
    """
    Estimate floor-to-ceiling height from a single-room PLY scan.

    Assumes Z is the vertical axis and coordinates are in metres.
    Detected planes are candidates and require visual confirmation.
    """

    path = Path(ply_path)

    if not path.exists():
        raise ValueError(f"PLY file not found: {path}")

    cloud = o3d.io.read_point_cloud(str(path))

    if cloud.is_empty():
        raise ValueError("PLY file contains no readable points")

    points = np.asarray(cloud.points)
    points = points[np.isfinite(points).all(axis=1)]

    if len(points) < 100:
        raise ValueError("Insufficient points for room analysis")

    cloud = o3d.geometry.PointCloud()
    cloud.points = o3d.utility.Vector3dVector(points)

    if voxel_size > 0:
        cloud = cloud.voxel_down_sample(voxel_size)

    remaining = cloud
    horizontal_planes = []

    # Detect candidate horizontal surfaces using RANSAC.
    for _ in range(12):
        if len(remaining.points) < 100:
            break

        plane, inliers = remaining.segment_plane(
            distance_threshold=max(voxel_size * 2, 0.015),
            ransac_n=3,
            num_iterations=1000,
        )

        a, b, c, d = plane
        normal_length = np.linalg.norm([a, b, c])

        if normal_length == 0:
            break

        vertical_alignment = abs(c) / normal_length

        if vertical_alignment >= 0.90 and len(inliers) >= 100:
            surface = np.asarray(remaining.points)[inliers]
            elevation = float(np.median(surface[:, 2]))

            horizontal_planes.append({
                "elevation_m": elevation,
                "point_count": len(inliers),
                "plane": plane,
            })

        remaining = remaining.select_by_index(
            inliers, invert=True
        )

    if len(horizontal_planes) < 2:
        return {
            "status": "insufficient_surfaces",
            "message": (
                "Could not reliably identify both floor "
                "and ceiling planes."
            ),
            "detected_horizontal_planes": len(horizontal_planes),
        }

    # Find plausible floor/ceiling pairs.
    horizontal_planes.sort(key=lambda p: p["elevation_m"])

    candidates = []

    for i, floor in enumerate(horizontal_planes):
        for ceiling in horizontal_planes[i + 1:]:
            height = ceiling["elevation_m"] - floor["elevation_m"]

            if 2.0 <= height <= 5.0:
                support = (
                    floor["point_count"] + ceiling["point_count"]
                )
                candidates.append((support, floor, ceiling))

    if not candidates:
        return {
            "status": "no_plausible_room_pair",
            "message": (
                "No floor and ceiling candidate pair "
                "with a height between 2 and 5 metres."
            ),
        }

    _, floor, ceiling = max(candidates, key=lambda x: x[0])

    measured_height = (
        ceiling["elevation_m"] - floor["elevation_m"]
    )

    # Preliminary reference for a residential habitable room.
    references = {
        "residential": 2.75,
        "air_conditioned": 2.40,
    }

    if occupancy not in references:
        raise ValueError(
            "Choose residential or air_conditioned occupancy"
        )

    required_height = references[occupancy]

    return {
        "status": "measurement_available",
        "units": "meters",
        "floor": {
            "elevation_m": round(floor["elevation_m"], 4),
            "points_used": floor["point_count"],
        },
        "ceiling": {
            "elevation_m": round(ceiling["elevation_m"], 4),
            "points_used": ceiling["point_count"],
        },
        "clear_height": {
            "measured_m": round(measured_height, 3),
            "reference_m": required_height,
            "difference_m": round(
                measured_height - required_height, 3
            ),
            "assessment": (
                "MEETS_REFERENCE"
                if measured_height >= required_height
                else "BELOW_REFERENCE"
            ),
        },
        "regulation": {
            "source": "BBMP Building Bye-Laws 2003",
            "clause": "20.1",
            "description": (
                "Minimum 2.75 m clear height for "
                "habitable rooms."
                if occupancy == "residential"
                else "2.40 m reference for air-conditioned rooms."
            ),
        },
        "limitations": [
            "Assumes Z is the vertical axis.",
            "Assumes scan coordinates are in metres.",
            "Requires a single-room scan.",
            "Detected planes require visual confirmation.",
            "Does not verify beams or local low-clearance points.",
            "Preliminary assessment, not official certification.",
        ],
    }
