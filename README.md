# BuildSight AI — Person 4 backend

A first-project-friendly FastAPI MVP for building records, PLY scan storage, Open3D alignment and geometry comparison, and downloadable inspection summaries. It runs locally on your Mac and uses SQLite by default.

**Important:** the comparison reports geometric differences only. A changed point region is not a structural damage diagnosis and does not establish whether a building is safe.

## Start here (Mac, first time)

1. **Get this folder onto your Mac.** In Codex, open `outputs/buildsight-backend` in Finder (or use the folder link in the chat). Keep this project folder together.
2. **Open Terminal.** Press `Command + Space`, type `Terminal`, and press Return.
3. **Move Terminal into this project.** Type `cd ` (include the space), drag the `buildsight-backend` folder from Finder into Terminal, then press Return.
4. **Check Python.** Run `python3 --version`. Use Python 3.10–3.13. If the command is missing or gives an older version, install a current Python 3 from [python.org](https://www.python.org/downloads/macos/) and reopen Terminal.
5. **Create a private environment for this project** (copy one line at a time):

   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   python -m pip install --upgrade pip
   pip install -r requirements.txt
   ```

   Installation can take a few minutes because Open3D is a large 3D library. If installation fails, copy the last 15 lines of the Terminal error; don't delete the project.

6. **Start the API:**

   ```bash
   uvicorn app.main:app --reload
   ```

   Keep this Terminal window open while presenting. You should see a message that the server is running at `http://127.0.0.1:8000`.
7. **Open the interactive API page:** visit [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs). This page lets you try each endpoint with forms; you don't need to write frontend code to demonstrate the backend.
8. **Stop the server when finished:** click Terminal and press `Control + C`. The uploaded PLY files and SQLite database stay in the project's `data/` folder.

## Your first demo (no scanner files needed)

Use a second Terminal tab/window for these commands. First go to the same project folder with `cd ` plus drag-and-drop again, then activate the environment with `source .venv/bin/activate`.

1. Make two sample PLY scans. This creates a simple synthetic room and a second version with a small 4 cm surface offset:

   ```bash
   python scripts/make_demo_scans.py
   ```

2. Open `/docs`, expand **POST /buildings**, click **Try it out**, enter:

   ```json
   {"name":"Demo Building","address":"College demonstration","notes":"Synthetic room scans"}
   ```

   Click **Execute** and note the returned building `id` (usually `1`).
3. Expand **POST /buildings/{building_id}/scans**. Enter that building ID and upload `demo_scans/baseline.ply`. Click **Execute**; note its scan ID.
4. Repeat the upload with `demo_scans/comparison.ply`; note the second scan ID.
5. Expand **POST /buildings/{building_id}/inspections**. Enter the same building ID and request body, replacing the example IDs:

   ```json
   {"baseline_scan_id":1,"comparison_scan_id":2,"deviation_threshold_m":0.02,"voxel_size_m":0.02,"max_visualization_points":1000}
   ```

   Click **Execute**. The response includes ICP alignment quality, deviation statistics, and up to 1,000 flagged 3D points for Person 3's viewer.
6. Note the inspection ID. Open **GET /inspections/{inspection_id}/report**, enter it, and execute to download a short `.txt` report. Use **GET /inspections/{inspection_id}** to retrieve the full JSON result again.

The generated sample is for the API walkthrough only. In a real scan pair, ICP needs overlapping scans in reasonably similar starting poses. Poor overlap or large pose differences can give misleading alignment; check the reported ICP fitness and RMSE.

## API contracts for the other modules

All requests and responses use JSON except the PLY file upload and text report. OpenAPI's live request examples are at `/docs`.

| Route | Purpose | Contract |
|---|---|---|
| `POST /buildings` | Create building | JSON `{name, address?, notes?}` → building with integer `id` |
| `GET /buildings` | List buildings | → array of building records |
| `POST /buildings/{building_id}/scans` | **Person 1** uploads scan | multipart: `file` (`.ply`), optional ISO `captured_at`; response includes `id`, `point_count`, `download_url` |
| `GET /buildings/{building_id}/scans` | List a building's scans | → array of scan metadata |
| `GET /scans/{scan_id}/file` | **Person 3** downloads original PLY | → original PLY bytes |
| `POST /buildings/{building_id}/inspections` | **Person 4** compare scans | JSON `{baseline_scan_id, comparison_scan_id, deviation_threshold_m?, voxel_size_m?, max_visualization_points?}` → saved result |
| `GET /inspections/{inspection_id}` | **Person 3** gets viewer data | → full JSON result, including `result.visualization.flagged_points` with `position_m` and `deviation_m` |
| `GET /inspections/{inspection_id}/report` | Download concise report | → `text/plain` attachment |

### Person 2 component labels (optional)

Person 2 can attach segmentation labels when Person 1 uploads a scan: multipart field `component_labels` must be a JSON array of strings, one label per raw PLY point, in the exact point order. Example: `["wall","floor","column"]`. If scan preprocessing changes point count or order, omit this field until the modules agree on a mapping. The result groups flagged points by nearest label when the mapping length matches the original PLY.

### Result shape (summary)

```json
{
  "registration": {"fitness": 0.91, "inlier_rmse_m": 0.01, "transformation_4x4": []},
  "deviation": {"threshold_m": 0.02, "changed_point_count": 0, "changed_point_fraction": 0.0, "mean_m": 0.0, "median_m": 0.0, "p95_m": 0.0, "max_m": 0.0},
  "affected_components": [],
  "visualization": {"color_rule": "deviation_m >= threshold_m is flagged", "flagged_points": []},
  "interpretation": "Geometric differences only. This result does not establish structural damage or safety."
}
```

## Stored data and limits

- SQLite database: `data/buildsight.db`; original uploaded scans: `data/scans/`.
- Upload limit: 500 MB per PLY. Only readable PLY point clouds are accepted.
- API is local and unauthenticated for a college demo; don't expose it to the public internet as-is.
- PostgreSQL can be selected with `DATABASE_URL`, for example `postgresql+psycopg://user:password@localhost/buildsight`; install a PostgreSQL driver separately if you choose that optional path.
- No automatic wall/door/window classifier is included. Component labels come from Person 2 when available.

## Quick verification

With the environment active and the server running, visit `/health`; expected JSON is `{"status":"ok","service":"BuildSight AI Inspection API"}`. Then follow the demo above. For a clean demo database, stop the server and remove `data/buildsight.db` and `data/scans/` before restarting (this permanently deletes saved local demo records/files).
# BuildSight AI | Scan acquisition

Person 1 imports PLY and PCD files, previews points on Android, validates uploads and stores metric Z-up clouds. The existing model and training scripts remain under models/ and src/. Running acquisition does not require PyTorch or the training dataset.

[Scan and export guide](docs/scanning-guide.md) · [Data contract](docs/data-contract.md)

## Setup on Windows

Run from the repository root with Python 3.12 x64 and Node 24. Use separate PowerShell terminals for the API and the app.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe backend/scripts/make_sample_room.py
Set-Location mobile
npm.cmd ci
```

The generator writes four untracked coloured scans in data/samples. Each filename ends in the input up axis. All normalize to 5 × 4 × 3 m.

Configuration is optional. Copy .env.example to .env at the root to customize MAX_UPLOAD_MB (decimal MB), SCAN_ROOT (use an absolute path) or VITE_API_URL. Only use public settings in VITE_ variables. Restart the server and rebuild Android after configuration changes. The app’s saved URL overrides the build default.

## Run

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000/docs for interactive API documentation. For a phone on trusted Wi-Fi, replace 127.0.0.1 with 0.0.0.0 in the command. Restrict inbound TCP 8000 to your private network. This development API has no authentication. Avoid public exposure and sensitive data over HTTP.

```powershell
Set-Location mobile
npm.cmd run dev -- --host 127.0.0.1 --port 5173
```

Open http://127.0.0.1:5173. In settings choose http://127.0.0.1:8000 for desktop, http://10.0.2.2:8000 for the Android emulator or http://YOUR_LAPTOP_IPV4:8000 on the same Wi-Fi. Find the laptop address with ipconfig. Omit /api. Use the refreshable server status to check connectivity.

Choose a room file, enter the building ID, confirm the name and axis, review the scan and upload. Drag to orbit, pinch or scroll to zoom and use reset to restore the view. The local history stores metadata per server in this app installation. Reopening a scan needs the API and downloads the processed PLY. Clearing app storage removes local history.

## Android

Use JDK 21, Android Studio, SDK Platform 36, corresponding Build Tools and Platform Tools. Review and accept Google's SDK terms in SDK Manager. Set ANDROID_HOME to your SDK folder or configure mobile/android/local.properties locally. The Capacitor project is already generated.

```powershell
Set-Location mobile
npm.cmd run sync
Set-Location android
.\gradlew.bat assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Alternatively run npx.cmd cap open android from mobile and use Android Studio. Enable USB debugging on your test phone. Resync after web changes. HTTP is enabled in debug only. Configure a trusted HTTPS API for release.

## Tests

Generate the sample files first. From the repository root, with Chrome installed and ports 5173 and 8017 free, run

```powershell
Set-Location backend
..\.venv\Scripts\python.exe -m pytest -q
Set-Location ../mobile
npm.cmd run build
npx.cmd playwright test
```

Browser tests use a separate data/e2e store. Physical phone checks, actual SiteScape orientation, large-file memory use and tape measurements are covered in the scanning guide. Common binary PLY vertex records are parsed in batches. Other layouts and PCD may need the whole file in memory before display sampling.

## Team handoff

The API stores data/scans/{scan_id}/original.ply or original.pcd, processed.ply and metadata.json. Keep these and environment files outside Git. Files persist on local disk. Use a persistent volume when deploying.

- Person 2 can run the existing predictor from the repo root in the AI environment with python src/predict.py --input data/scans/SCAN_ID/processed.ply. Replace SCAN_ID and use at least 4,096 points. Existing prediction output names are shared, so save each result separately before starting another run.
- Person 3 can fetch GET /api/scans/{scan_id} for bounds, warnings and source colour availability, then GET /api/scans/{scan_id}/file for Three.js PLYLoader. Configure Z-up.
- Person 4 can extend backend/app/main.py, index scan IDs and add inspection and reporting independently. The storage helpers are shared with Person 2. From backend/ with the virtual environment active, verify a saved scan in Python as follows.

```python
from app.modules.acquisition.storage import get_scan_path, get_scan_metadata
import open3d as o3d

scan_id = input("Scan UUID: ").strip()
meta = get_scan_metadata(scan_id)
cloud = o3d.io.read_point_cloud(str(get_scan_path(scan_id)))
assert len(cloud.points) == meta.point_count
print(meta.dimensions_m, cloud.get_axis_aligned_bounding_box().get_extent())
```
