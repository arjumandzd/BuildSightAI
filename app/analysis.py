"""Geometry-only point cloud registration and deviation analysis."""
from pathlib import Path

import numpy as np
import open3d as o3d


class PointCloudError(ValueError):
    pass


def load_cloud(path: str | Path, voxel_size: float) -> o3d.geometry.PointCloud:
    cloud = o3d.io.read_point_cloud(str(path))
    if cloud.is_empty():
        raise PointCloudError("PLY has no readable points")
    points = np.asarray(cloud.points)
    finite = np.isfinite(points).all(axis=1)
    if not finite.all():
        cloud = cloud.select_by_index(np.flatnonzero(finite))
    if len(cloud.points) < 20:
        raise PointCloudError("At least 20 finite points are required")
    if voxel_size > 0:
        cloud = cloud.voxel_down_sample(voxel_size)
    if len(cloud.points) < 20:
        raise PointCloudError("Too few points remain after preprocessing; reduce voxel_size_m")
    return cloud


def compare_clouds(baseline_path: str | Path, comparison_path: str | Path,
                   threshold_m: float, voxel_size_m: float,
                   max_visualization_points: int = 3000,
                   comparison_labels: list[str] | None = None) -> dict:
    """Align baseline to comparison with point-to-point ICP, then measure distances.

    Distances are nearest-neighbour geometric differences after alignment. ICP assumes
    sufficient overlap and a reasonably close starting pose; this is not damage diagnosis.
    """
    baseline = load_cloud(baseline_path, voxel_size_m)
    comparison = load_cloud(comparison_path, voxel_size_m)
    source = baseline
    target = comparison
    if not source.has_normals():
        source.estimate_normals(o3d.geometry.KDTreeSearchParamHybrid(radius=voxel_size_m * 3, max_nn=30))
    if not target.has_normals():
        target.estimate_normals(o3d.geometry.KDTreeSearchParamHybrid(radius=voxel_size_m * 3, max_nn=30))
    max_corr = max(threshold_m * 4, voxel_size_m * 3)
    registration = o3d.pipelines.registration.registration_icp(
        source, target, max_corr, np.eye(4),
        o3d.pipelines.registration.TransformationEstimationPointToPlane(),
        o3d.pipelines.registration.ICPConvergenceCriteria(max_iteration=80),
    )
    if not np.isfinite(registration.transformation).all():
        raise PointCloudError("ICP did not produce a valid transformation")
    aligned = source.transform(registration.transformation)
    aligned_points = np.asarray(aligned.points)
    target_points = np.asarray(target.points)
    tree = o3d.geometry.KDTreeFlann(target)
    distances = np.empty(len(aligned_points), dtype=float)
    nearest = np.empty(len(aligned_points), dtype=int)
    for i, point in enumerate(aligned_points):
        _, indices, squared = tree.search_knn_vector_3d(point, 1)
        nearest[i] = indices[0]
        distances[i] = np.sqrt(squared[0])
    changed = distances >= threshold_m
    labels = {}
    if comparison_labels:
        raw_target = o3d.io.read_point_cloud(str(comparison_path))
        raw_points = np.asarray(raw_target.points)
        if len(comparison_labels) == len(raw_points):
            raw_tree = o3d.geometry.KDTreeFlann(raw_target)
            for point in aligned_points[changed]:
                _, indices, _ = raw_tree.search_knn_vector_3d(point, 1)
                label = str(comparison_labels[indices[0]])[:80]
                labels[label] = labels.get(label, 0) + 1
    viz_indices = np.flatnonzero(changed)
    if max_visualization_points and len(viz_indices) > max_visualization_points:
        viz_indices = np.linspace(0, len(viz_indices) - 1, max_visualization_points, dtype=int)
        viz_indices = np.flatnonzero(changed)[viz_indices]
    visualization = [
        {"position_m": [round(float(v), 4) for v in aligned_points[i]],
         "deviation_m": round(float(distances[i]), 4)}
        for i in viz_indices
    ]
    return {
        "algorithm": "Open3D point-to-plane ICP + nearest-neighbour distance",
        "units": "meters",
        "baseline_points_used": int(len(aligned_points)),
        "comparison_points_used": int(len(target_points)),
        "registration": {
            "fitness": round(float(registration.fitness), 5),
            "inlier_rmse_m": round(float(registration.inlier_rmse), 5),
            "transformation_4x4": np.round(registration.transformation, 6).tolist(),
        },
        "deviation": {
            "threshold_m": threshold_m,
            "changed_point_count": int(changed.sum()),
            "changed_point_fraction": round(float(changed.mean()), 5),
            "mean_m": round(float(distances.mean()), 5),
            "median_m": round(float(np.median(distances)), 5),
            "p95_m": round(float(np.percentile(distances, 95)), 5),
            "max_m": round(float(distances.max()), 5),
        },
        "affected_components": [{"label": k, "changed_points": v} for k, v in sorted(labels.items(), key=lambda x: -x[1])],
        "visualization": {"color_rule": "deviation_m >= threshold_m is flagged", "flagged_points": visualization},
        "interpretation": "Geometric differences only. This result does not establish structural damage or safety.",
    }
