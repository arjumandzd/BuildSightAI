"""Generate six coloured surfaces, exactly 5 x 4 x 3 metres."""
from pathlib import Path
import numpy as np
import open3d as o3d


def room(axis="Z"):
    rng = np.random.default_rng(42)
    xyz = rng.random((6, 10000, 3)) * [5, 4, 3]
    for i, extent in enumerate((5, 4, 3)):
        xyz[2*i, :, i] = 0
        xyz[2*i+1, :, i] = extent
    xyz = xyz.reshape(-1, 3)
    if axis == "Y":
        xyz = xyz[:, [0, 2, 1]] * [1, 1, -1]
    cloud = o3d.geometry.PointCloud()
    cloud.points = o3d.utility.Vector3dVector(xyz)
    palette = [[65,130,172],[108,177,169],[210,160,94],
               [185,206,222],[127,108,99],[241,239,227]]
    cloud.colors = o3d.utility.Vector3dVector(np.repeat(palette, 10000, axis=0)/255)
    return cloud


if __name__ == "__main__":
    out = Path(__file__).resolve().parents[2] / "data" / "samples"
    out.mkdir(parents=True, exist_ok=True)
    for axis in ("Y", "Z"):
        for fmt in ("ply", "pcd"):
            path = out / f"room-{axis}.{fmt}"
            assert o3d.io.write_point_cloud(str(path), room(axis))
            check = o3d.io.read_point_cloud(str(path))
            assert len(check.points) == 60000 and check.has_colors()
            size = check.get_axis_aligned_bounding_box().get_extent()
            np.testing.assert_allclose(size, [5,4,3] if axis == "Z" else [5,3,4])
            print(path, size)
