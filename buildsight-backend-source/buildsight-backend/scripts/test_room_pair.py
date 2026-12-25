"""Standalone test fixture generator. No uploads or database writes."""
from pathlib import Path
import numpy as np
import open3d as o3d


def generate(folder):
    folder.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(64)
    surfaces = []
    for i, extent in enumerate([5, 4, 3]):
        for value in [0, extent]:
            face = rng.random((8000, 3)) * [5, 4, 3]
            face[:, i] = value
            surfaces.append(face)
    xyz = np.vstack(surfaces)
    changed = xyz.copy()
    mask = (xyz[:, 0] == 0) & (xyz[:, 1] > 1) & (xyz[:, 1] < 3) & (xyz[:, 2] > 1) & (xyz[:, 2] < 2)
    changed[mask, 0] += 0.03
    rotation = o3d.geometry.get_rotation_matrix_from_xyz((0.001, -0.002, 0.003))
    changed = changed @ rotation.T + [0.012, -0.009, 0.005]
    for name, coords in [('before', xyz), ('after', changed)]:
        cloud = o3d.geometry.PointCloud(o3d.utility.Vector3dVector(coords))
        cloud.colors = o3d.utility.Vector3dVector(xyz / [5,4,3])
        if not o3d.io.write_point_cloud(str(folder / (name+'.ply')), cloud):
            raise RuntimeError("Could not write test room")
    return int(mask.sum())


if __name__ == '__main__':
    print('Moved points:', generate(Path('data/test-room')))