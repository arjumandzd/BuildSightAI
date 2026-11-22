import json
import uuid
from datetime import datetime
from pathlib import Path

from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from .analysis import PointCloudError, compare_clouds
from .db import Base, DATA_DIR, engine, get_db
from .models import Building, Inspection, Scan
from .schemas import BuildingCreate, BuildingOut, InspectionRequest, ScanOut

Base.metadata.create_all(bind=engine)
(DATA_DIR / "scans").mkdir(parents=True, exist_ok=True)
MAX_UPLOAD_BYTES = 500 * 1024 * 1024

app = FastAPI(title="BuildSight AI Inspection API", version="1.0.0",
              description="MVP backend for PLY scan storage and geometry-only scan comparison.")


def scan_out(scan: Scan) -> ScanOut:
    return ScanOut(id=scan.id, building_id=scan.building_id, filename=scan.filename,
                   captured_at=scan.captured_at, uploaded_at=scan.uploaded_at,
                   point_count=scan.point_count, file_size_bytes=scan.file_size_bytes,
                   download_url=f"/scans/{scan.id}/file")


@app.get("/health")
def health():
    return {"status": "ok", "service": "BuildSight AI Inspection API"}


@app.post("/buildings", response_model=BuildingOut, status_code=201)
def create_building(payload: BuildingCreate, db: Session = Depends(get_db)):
    building = Building(**payload.model_dump())
    db.add(building)
    db.commit()
    db.refresh(building)
    return building


@app.get("/buildings", response_model=list[BuildingOut])
def list_buildings(db: Session = Depends(get_db)):
    return list(db.scalars(select(Building).order_by(Building.id.desc())))


@app.get("/buildings/{building_id}", response_model=BuildingOut)
def get_building(building_id: int, db: Session = Depends(get_db)):
    building = db.get(Building, building_id)
    if not building:
        raise HTTPException(404, "Building not found")
    return building


@app.get("/buildings/{building_id}/scans", response_model=list[ScanOut])
def list_scans(building_id: int, db: Session = Depends(get_db)):
    if not db.get(Building, building_id):
        raise HTTPException(404, "Building not found")
    return [scan_out(s) for s in db.scalars(select(Scan).where(Scan.building_id == building_id).order_by(Scan.uploaded_at.desc()))]


@app.post("/buildings/{building_id}/scans", response_model=ScanOut, status_code=201)
async def upload_scan(building_id: int, file: UploadFile = File(...), captured_at: datetime | None = Form(None),
                      component_labels: str | None = Form(None), db: Session = Depends(get_db)):
    building = db.get(Building, building_id)
    if not building:
        raise HTTPException(404, "Building not found")
    if Path(file.filename or "").suffix.lower() != ".ply":
        raise HTTPException(400, "Only .ply point-cloud files are accepted")
    parsed_labels = None
    if component_labels:
        try:
            parsed_labels = json.loads(component_labels)
            if not isinstance(parsed_labels, list) or any(not isinstance(x, str) for x in parsed_labels):
                raise ValueError
        except (json.JSONDecodeError, ValueError):
            raise HTTPException(400, "component_labels must be a JSON array of strings, one per raw PLY point")
    target = DATA_DIR / "scans" / f"{uuid.uuid4().hex}.ply"
    size = 0
    try:
        with target.open("wb") as out:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_UPLOAD_BYTES:
                    raise HTTPException(413, "PLY exceeds the 500 MB upload limit")
                out.write(chunk)
        import open3d as o3d
        cloud = o3d.io.read_point_cloud(str(target))
        if cloud.is_empty():
            raise HTTPException(400, "The uploaded file is not a readable PLY point cloud")
        count = len(cloud.points)
    except HTTPException:
        target.unlink(missing_ok=True)
        raise
    except Exception as exc:
        target.unlink(missing_ok=True)
        raise HTTPException(400, f"Could not read PLY: {exc}") from exc
    scan = Scan(building_id=building_id, filename=Path(file.filename).name, stored_path=str(target),
                captured_at=captured_at, point_count=count, file_size_bytes=size,
                component_labels=parsed_labels)
    db.add(scan)
    db.commit()
    db.refresh(scan)
    return scan_out(scan)


@app.get("/scans/{scan_id}", response_model=ScanOut)
def get_scan(scan_id: int, db: Session = Depends(get_db)):
    scan = db.get(Scan, scan_id)
    if not scan:
        raise HTTPException(404, "Scan not found")
    return scan_out(scan)


@app.get("/scans/{scan_id}/file")
def download_scan(scan_id: int, db: Session = Depends(get_db)):
    scan = db.get(Scan, scan_id)
    if not scan or not Path(scan.stored_path).is_file():
        raise HTTPException(404, "Scan file not found")
    return FileResponse(scan.stored_path, media_type="application/octet-stream", filename=scan.filename)


@app.post("/buildings/{building_id}/inspections", status_code=201)
def create_inspection(building_id: int, request: InspectionRequest, db: Session = Depends(get_db)):
    building = db.get(Building, building_id)
    baseline = db.get(Scan, request.baseline_scan_id)
    comparison = db.get(Scan, request.comparison_scan_id)
    if not building:
        raise HTTPException(404, "Building not found")
    if not baseline or not comparison:
        raise HTTPException(404, "One or both scans were not found")
    if baseline.id == comparison.id:
        raise HTTPException(400, "Choose two different scans")
    if baseline.building_id != building_id or comparison.building_id != building_id:
        raise HTTPException(400, "Both scans must belong to this building")
    try:
        result = compare_clouds(baseline.stored_path, comparison.stored_path,
                                request.deviation_threshold_m, request.voxel_size_m,
                                request.max_visualization_points, comparison.component_labels)
    except PointCloudError as exc:
        raise HTTPException(422, str(exc)) from exc
    except Exception as exc:
        raise HTTPException(422, f"Scan comparison failed: {exc}") from exc
    inspection = Inspection(building_id=building_id, baseline_scan_id=baseline.id,
                            comparison_scan_id=comparison.id, threshold_m=request.deviation_threshold_m,
                            result_json=result)
    db.add(inspection)
    db.commit()
    db.refresh(inspection)
    return {"id": inspection.id, "building_id": building_id,
            "baseline_scan_id": baseline.id, "comparison_scan_id": comparison.id,
            "created_at": inspection.created_at, "result": result}


@app.get("/inspections/{inspection_id}")
def get_inspection(inspection_id: int, db: Session = Depends(get_db)):
    inspection = db.get(Inspection, inspection_id)
    if not inspection:
        raise HTTPException(404, "Inspection not found")
    return {"id": inspection.id, "building_id": inspection.building_id,
            "baseline_scan_id": inspection.baseline_scan_id,
            "comparison_scan_id": inspection.comparison_scan_id,
            "created_at": inspection.created_at, "result": inspection.result_json}


@app.get("/inspections/{inspection_id}/report")
def inspection_report(inspection_id: int, db: Session = Depends(get_db)):
    inspection = db.get(Inspection, inspection_id)
    if not inspection:
        raise HTTPException(404, "Inspection not found")
    result = inspection.result_json
    dev = result["deviation"]
    registration = result["registration"]
    lines = [
        f"BuildSight AI — Inspection {inspection.id}",
        f"Building ID: {inspection.building_id}",
        f"Baseline scan: {inspection.baseline_scan_id} | Comparison scan: {inspection.comparison_scan_id}",
        f"Created: {inspection.created_at.isoformat()}",
        "",
        f"Geometric deviation threshold: {dev['threshold_m']:.3f} m",
        f"Flagged points: {dev['changed_point_count']} ({dev['changed_point_fraction']:.1%})",
        f"Mean / median / 95th percentile / max: {dev['mean_m']:.3f} / {dev['median_m']:.3f} / {dev['p95_m']:.3f} / {dev['max_m']:.3f} m",
        f"ICP fitness: {registration['fitness']:.3f}; alignment RMSE: {registration['inlier_rmse_m']:.3f} m",
        "",
        "This report describes geometric differences only. It does not determine structural damage or building safety.",
    ]
    return Response(
        content="\n".join(lines), media_type="text/plain",
        headers={"Content-Disposition": f'attachment; filename="buildsight-inspection-{inspection.id}.txt"'})
