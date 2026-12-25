# BuildSight AI — Person 4 backend

A first-project-friendly FastAPI MVP for building records, PLY scan storage, Open3D alignment and geometry comparison, and downloadable inspection summaries. It runs locally on your Mac and uses SQLite by default.

**Important:** the comparison reports geometric differences only. A changed point region is not a structural damage diagnosis and does not establish whether a building is safe.

## Integrated inspection features

See [the team guide](../../README.md) for Windows, Android, test setup and screening configuration. POST /scans/{scan_id}/analysis returns bounding extents and dominant plane measurements. GET /inspections returns saved summaries and accepts an optional building_id. The comparison response also has optional screening_classification and recommendation fields. The original walkthrough below uses the legacy demo pair. Generate those files locally because scan data is excluded from Git.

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