# BuildSight AI Inspection

The supplied React, JavaScript, Vite, Axios and Three.js frontend now serves the browser and Capacitor Android app. See [the team guide](../../README.md) for the setup, API and test procedure.

Run npm ci and npm run dev from this folder. The browser uses http://127.0.0.1:8000 by default. Set VITE_API_BASE_URL at build time, or use Server to override the address for this device. The saved value has priority. The original Vite /api proxy remains available to development builds configured with /api.

Upload Scan uses a worker to validate PLY headers, read vertex batches and sample the display. The browser sends the original File in a multipart request. The viewer reads uploaded files through the same API client. Server analysis uses metres and preserves the original axes.

Reports download as plain text on the web. Android writes a temporary copy to the app cache and opens the native share sheet. Select a file storage app to retain a copy. Debug builds permit local HTTP. Use a trusted HTTPS endpoint for release builds.