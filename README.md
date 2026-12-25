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
