from uuid import UUID
from fastapi import APIRouter, Form, UploadFile
from fastapi.responses import FileResponse
from pydantic import ValidationError
from .schemas import Axis, Metadata, ScanError, ScanInput
from .storage import store, get_scan_metadata, get_scan_path

router = APIRouter(prefix="/api/scans")


@router.post("", status_code=201)
def upload(file: UploadFile, building_id: str = Form(...), scan_name: str = Form(...),
           source_app: str = Form("SiteScape"), device: str = Form("iPhone 18 Pro"),
           source_up_axis: Axis = Form("Y")) -> Metadata:
    try:
        fields = ScanInput(building_id=building_id, scan_name=scan_name, source_app=source_app,
                           device=device, source_up_axis=source_up_axis)
    except ValidationError as exc:
        raise ScanError("invalid_fields", "Check required fields and text lengths.") from exc
    return store(file, fields)


@router.get("/{scan_id}")
def metadata(scan_id: UUID) -> Metadata:
    return get_scan_metadata(scan_id)


@router.get("/{scan_id}/file")
def download(scan_id: UUID):
    return FileResponse(get_scan_path(scan_id), filename="processed.ply",
                        media_type="application/octet-stream")
