import time
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import UUID, uuid4
from app import config
from .schemas import Metadata, ScanError
from .validator import extension
from .loader import load
from .metadata import describe
from .normalizer import normalize


def _file(scan_id, name):
    try:
        path = config.SCAN_ROOT / str(UUID(str(scan_id))) / name
        if path.is_file():
            return path
    except ValueError:
        pass
    raise ScanError("not_found", "Scan not found.", 404)


def get_scan_path(scan_id):
    return _file(scan_id, "processed.ply")


def get_scan_metadata(scan_id):
    return Metadata.model_validate_json(_file(scan_id, "metadata.json").read_bytes())


def store(upload, fields):
    fmt = extension(upload.filename or "")
    scan_id = uuid4()
    root = config.SCAN_ROOT
    root.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=root) as tmp:
        folder = Path(tmp) / str(scan_id)
        folder.mkdir()
        original = folder / f"original.{fmt}"
        size = 0
        with original.open("wb") as out:
            while chunk := upload.file.read(1024 * 1024):
                size += len(chunk)
                if size > config.MAX_BYTES:
                    raise ScanError("too_large", f"Limit is {config.MAX_BYTES:,} bytes.", 413)
                out.write(chunk)
        if not size:
            raise ScanError("empty", "The uploaded file is empty.")
        cloud, mesh = load(original)
        points, removed = normalize(cloud, fields.source_up_axis, folder / "processed.ply")
        meta = describe(points, removed, cloud, mesh, scan_id=scan_id,
                        original_filename=upload.filename, original_format=fmt,
                        file_size_bytes=size, **fields.model_dump())
        (folder / "metadata.json").write_text(meta.model_dump_json(indent=2), encoding="utf8")
        # Windows indexers can hold a just-written file open briefly.
        for delay in (0.05, 0.1, 0.25, 0.5, 1, 0):
            try:
                folder.rename(root / str(scan_id))
                break
            except PermissionError:
                if not delay:
                    raise
                time.sleep(delay)
        return meta
