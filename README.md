# BuildSight AI Inspection

Use the two supplied projects in this directory. The browser and Android app use the same React frontend. Run commands below from PREMADE in separate Windows PowerShell windows. Local dependencies, databases, scan data, build products and original archives are excluded from Git.

## Backend

Python 3.12 x64 is the tested runtime. First-time setup and startup

```powershell
Set-Location buildsight-backend-source/buildsight-backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

On later runs use the last command from that backend directory. For a physical phone on trusted Wi-Fi replace 127.0.0.1 with 0.0.0.0. Keep the laptop awake. The app has no authentication. Use a trusted network and non-sensitive scans for the demo. Never expose the debug API publicly. Interactive API documentation is at http://127.0.0.1:8000/docs. SQLite and uploads live under backend-relative data/. Back up the database and scan directory together.

## Web and Android

Use Node 24, JDK 21, SDK 36, Build Tools 35.0.0 and Platform Tools. Configure ANDROID_HOME or the ignored android/local.properties. This machine uses its existing SDK via local.properties.

```powershell
Set-Location BuildSightAI-Frontend-Updated/BuildSightAI-Frontend
npm.cmd ci
npm.cmd run dev -- --host localhost --port 5173
```

Open http://localhost:5173. The saved Server field overrides VITE_API_BASE_URL and the http://127.0.0.1:8000 default. On Android use Server and enter the laptop Wi-Fi IPv4 address with http:// and :8000, without /api. Check the current IP using ipconfig. The emulator uses http://10.0.2.2:8000. Only the debug build permits HTTP. Use HTTPS for release.

After web testing, run these commands in the frontend directory

```powershell
npm.cmd run lint
npm.cmd run build
npx.cmd cap sync android
Set-Location android
.\gradlew.bat assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

The app ID is ai.buildsight.inspection. Use BuildSight AI Inspection instead of the older acquisition-only app. Android reports open the system share sheet for saving an exported TXT file.

## Reproduce the demo

1. In the backend directory run .\.venv\Scripts\python.exe scripts/test_room_pair.py. This only writes data/test-room/before.ply and after.ply. It creates a 5 × 4 × 3 m room and moves part of one wall 30 mm, then applies a small rotation and translation.
2. Register a building. Upload both scans to that building separately. Verify each filename, preview dimensions, RGB and 48,000 vertices. Confirm each returned scan ID. No fixtures are inserted into the application database automatically.
3. Open a scan in 3D Viewer. Test rotation, pan, zoom and reset. In Geometric Analysis use before.ply with optional reference XYZ lengths 5, 4, 3. The bounding box uses processed points. Plane statistics describe absolute distances of RANSAC inliers only. The selected dominant plane may vary.
4. In Scan Comparison select before then after. Set threshold 0.020 m and voxel size 0.020 m. The default 0.030 m threshold can miss most of this 30 mm patch after ICP. Check alignment quality and coverage before interpreting results. Rounding, voxelization and registration affect discrepancy counts.
5. Reload and open Inspection Reports. Check the saved statistics against the downloaded UTF-8 report. Export to a storage app on Android.
6. Repeat on a real Android device using an actual SiteScape PLY exported in metres. Verify axes and scale against tape measurements. Source coordinates are preserved. Y-up and Z-up inputs may fail to align. No orientation inference or automatic scale correction is performed. Check large files and interrupted Wi-Fi on the target hardware.

## Automated checks

In the backend directory run .\.venv\Scripts\python.exe -m pytest -q. For browser tests generate the test pair above first. From the frontend run npx.cmd playwright test with Chrome installed. The test app uses port 5173 and a separate backend on 8018 with its own data/browser-tests directory. The tests perform real uploads and downloads. No physical device is emulated beyond browser viewport and touch configuration.

## API handoff

- GET /health and GET or POST /buildings. GET /buildings/{id} retrieves one building.
- GET or POST /buildings/{id}/scans. Upload multipart file with optional captured_at and component_labels. The server retains the original PLY with a 500 MiB limit. GET /scans/{id} returns metadata. GET /scans/{id}/file returns the original bytes. Person 2 must preserve raw vertex order for component labels.
- POST /scans/{id}/analysis accepts voxel_size_m, plane_tolerance_m and optional reference_dimensions_m with positive x, y, z. Defaults are 0.02 and 0.01 m. Output uses metres for bounds and millimetres for residuals and reference differences.
- POST /buildings/{id}/inspections retains the team's point-to-plane ICP. It compares baseline to comparison using one-way nearest-neighbour distances. Person 3 can use result.visualization.flagged_points. A zero visualization limit returns no points. It does not suppress statistics.
- GET /inspections optionally filters by building_id. GET /inspections/{id} returns full saved results. GET /inspections/{id}/report returns text. Person 4 can index the existing JSON results. No migration is required.

## Screening policy

These are configurable demo bands for geometric changes, not engineering safety limits. Classification uses the percentage of processed baseline points at or above the user-selected distance threshold. Below 1% is Low, 1% to below 5% Moderate, 5% to below 15% High and 15% or more Very high. The backend stores cutoffs, label and recommendation at inspection time. Override BUILDSIGHT_SCREENING_PERCENT with three comma-separated ascending percentages before starting the API. Invalid values disable classification. Older inspections without policy fields show Data unavailable. The client never assigns or recalculates labels.

ICP fitness alone cannot validate registration. In the original three-surface demo, a 40 mm shift of 609 raw points produced 2,479 flagged processed points at a 20 mm threshold. Sparse sampling, overlap, normals and pose affect results. Review actual geometry before drawing conclusions. This system cannot establish structural safety.