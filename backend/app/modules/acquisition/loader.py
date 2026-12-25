import struct
import open3d as o3d
from .validator import inspect_header
from .schemas import ScanError


def load(path):
    try:
        count, mesh = inspect_header(path)
        cloud = o3d.io.read_point_cloud(str(path), remove_nan_points=False,
                                        remove_infinite_points=False)
        if cloud.is_empty() or len(cloud.points) != count:
            raise ValueError
        return cloud, mesh
    except (ValueError, KeyError, IndexError, RuntimeError, OverflowError, struct.error) as exc:
        raise ScanError("corrupt", "Invalid or truncated scan. Check format and export again.") from exc
