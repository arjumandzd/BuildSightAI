import struct
import numpy as np
import open3d as o3d
from plyfile import PlyData, PlyParseError
from .validator import inspect_header
from .schemas import ScanError


def read_vertices(path):
    # Parse PLY before calling native code. Some Windows readers fail on ASCII inf.
    vertices = PlyData.read(str(path), mmap=False)["vertex"].data
    names = vertices.dtype.names

    def vectors(keys, scale=1):
        values = np.column_stack([vertices[k] for k in keys]).astype(float)
        values /= scale
        return o3d.utility.Vector3dVector(values)

    cloud = o3d.geometry.PointCloud()
    cloud.points = vectors("xyz")
    for rgb in (("red","green","blue"), ("r","g","b")):
        if set(rgb).issubset(names):
            dtype = vertices[rgb[0]].dtype
            scale = np.iinfo(dtype).max if dtype.kind == "u" else 1
            if scale == 1 and any(np.max(vertices[k]) > 1 for k in rgb):
                scale = 255
            cloud.colors = vectors(rgb, scale)
            break
    if {"nx","ny","nz"}.issubset(names):
        cloud.normals = vectors(("nx","ny","nz"))
    return cloud


def load(path):
    try:
        count, mesh = inspect_header(path)
        cloud = (read_vertices(path) if path.suffix == ".ply" else
                 o3d.io.read_point_cloud(str(path), remove_nan_points=False,
                                         remove_infinite_points=False))
        if cloud.is_empty() or len(cloud.points) != count:
            raise ValueError
        return cloud, mesh
    except (ValueError, KeyError, IndexError, RuntimeError, TypeError,
            OverflowError, struct.error, PlyParseError) as exc:
        raise ScanError("corrupt", "Invalid or truncated scan. Check format and export again.") from exc
