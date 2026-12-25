"""Create two tiny synthetic PLY room scans for a presentation walkthrough."""
from pathlib import Path
import numpy as np
import open3d as o3d

out = Path("demo_scans")
out.mkdir(exist_ok=True)
rng = np.random.default_rng(7)

# Three perpendicular room surfaces; all coordinates are in metres.
u = np.linspace(0, 4, 55)
v = np.linspace(0, 3, 45)
uu, vv = np.meshgrid(u, v)
floor = np.c_[uu.ravel(), vv.ravel(), np.zeros(uu.size)]
wall_x = np.c_[np.zeros(uu.size), uu.ravel() * 0.75, vv.ravel()]
wall_y = np.c_[uu.ravel(), np.zeros(uu.size), vv.ravel()]
points = np.vstack([floor, wall_x, wall_y])
points += rng.normal(0, 0.001, points.shape)

# In scan 2, add a small 4 cm geometric offset in one rectangular wall patch.
changed = points.copy()
patch = (changed[:, 0] < 0.015) & (changed[:, 1] > 1.2) & (changed[:, 1] < 2.8) & (changed[:, 2] > 0.8) & (changed[:, 2] < 2.2)
changed[patch, 0] += 0.04

for name, xyz in [("baseline.ply", points), ("comparison.ply", changed)]:
    cloud = o3d.geometry.PointCloud(o3d.utility.Vector3dVector(xyz))
    o3d.io.write_point_cloud(str(out / name), cloud, write_ascii=True)
    print(f"Wrote {out / name}: {len(xyz)} points")
