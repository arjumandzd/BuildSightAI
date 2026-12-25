# Scan handoff v1

POST /api/scans (multipart) requires file (.ply or .pcd), building_id and scan_name. Optional fields source_app, device and source_up_axis default to SiteScape, iPhone 18 Pro and Y. Select Z for Z-up exports. Input must be metres. Y-up becomes (x,-z,y). We never infer scale. Review unexpected dimensions before analysis.

201 and GET /api/scans/{scan_id} return the same metadata as data/scans/{scan_id}/metadata.json. Example for a Z-up room (illustrative byte count)

```json
{
  "scan_id": "a695a204-fd22-420e-b8d6-9bcb1a788d13",
  "building_id": "B1",
  "scan_name": "Room 1",
  "uploaded_at": "2026-12-25T09:00:00Z",
  "source_app": "SiteScape",
  "device": "iPhone 18 Pro",
  "original_filename": "room.ply",
  "original_format": "ply",
  "file_size_bytes": 900180,
  "point_count": 60000,
  "removed_invalid_points": 0,
  "has_color": true,
  "has_normals": false,
  "units": "m",
  "up_axis": "Z",
  "source_up_axis": "Z",
  "bounds": {
    "min": [
      0,
      0,
      0
    ],
    "max": [
      5,
      4,
      3
    ]
  },
  "dimensions_m": {
    "width": 5,
    "depth": 4,
    "height": 3
  },
  "warnings": []
}
```

GET /api/scans/{scan_id}/file returns processed.ply. Binary little-endian, packed float32 x,y,z then uint8 red,green,blue (15 bytes/vertex). No faces or normals. has_normals and has_color describe the source. Missing RGB becomes (128,128,128). Only nonfinite XYZ points are dropped. Dimensions are axis-aligned extents in metres. original.ply or original.pcd preserves the upload privately on disk.

At least 1000 valid points required. The current predictor needs 4096. Below 50000, check coverage. GET /api/health returns {"status":"ok"}. Errors use {"error":{"code":"...","message":"..."}} with 400 malformed, 404 missing, 413 oversized or 422 invalid data.
