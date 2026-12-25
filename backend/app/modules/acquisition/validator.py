import struct
from pathlib import Path
from .schemas import ScanError


def extension(name):
    fmt = Path(name).suffix.lower()[1:]
    if fmt not in {"ply", "pcd"}:
        raise ScanError("extension", "Choose a .ply or .pcd file.", 400)
    return fmt


def inspect_header(path):
    """Bound header parsing and check declared counts before native allocation."""
    with path.open("rb") as stream:
        ply = path.suffix == ".ply"
        header = {}
        fields = []
        mesh = False
        element = None
        count = 0
        while True:
            line = stream.readline(65537)
            if not line or stream.tell() > 65536:
                raise ValueError
            words = line.decode("ascii").strip().split()
            if not words or words[0].startswith("#"):
                continue
            key = words[0].lower()
            if ply:
                if element is None and not header and words != ["ply"]:
                    raise ValueError
                if key == "element":
                    element = words[1]
                    n = int(words[2])
                    if n < 0 or n > path.stat().st_size:
                        raise ValueError
                    if element == "vertex":
                        count = n
                    if element == "face" and n:
                        mesh = True
                if key == "property" and element == "vertex":
                    fields.append(words[-1])
                if key == "end_header":
                    break
            header[key] = words[1:]
            if not ply and key == "data":
                break

        remaining = path.stat().st_size - stream.tell()
        if ply:
            if header["format"][0] not in {"ascii", "binary_little_endian", "binary_big_endian"}:
                raise ValueError
            if any(f.startswith(("f_dc_", "scale_", "opacity")) for f in fields):
                raise ScanError("splat", "Gaussian splat detected. Export a point cloud instead.")
            if count > remaining // 3:
                raise ValueError
        else:
            fields = header["fields"]
            width, height = int(header["width"][0]), int(header["height"][0])
            count = int(header["points"][0])
            sizes = list(map(int, header["size"]))
            counts = list(map(int, header.get("count", ["1"] * len(fields))))
            if (width <= 0 or height <= 0 or width * height != count or
                    not len(sizes) == len(fields) == len(counts) == len(header["type"]) or
                    any(s not in (1,2,4,8) for s in sizes) or min(counts) < 1):
                raise ValueError
            expected = count * sum(s*c for s,c in zip(sizes, counts))
            mode = header["data"][0]
            if expected > 512_000_000:
                raise ValueError
            if mode == "binary_compressed":
                compressed, raw = struct.unpack("<II", stream.read(8))
                if raw != expected or compressed != remaining - 8:
                    raise ValueError
            elif mode == "binary":
                if remaining != expected:
                    raise ValueError
            elif mode == "ascii":
                rows = 0
                for row in stream:
                    values = row.split()
                    if not values:
                        continue
                    if len(values) != sum(counts):
                        raise ValueError
                    for value in values:
                        float(value)
                    rows += 1
                if rows != count:
                    raise ValueError
            else:
                raise ValueError
        if not set("xyz").issubset(fields):
            raise ScanError("missing_xyz", "The scan needs x, y and z coordinates.")
        if count <= 0:
            raise ScanError("empty", "No points found.")
        return count, mesh
