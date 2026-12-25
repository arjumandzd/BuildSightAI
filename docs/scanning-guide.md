# Scan a room for BuildSight AI

1. Measure the room’s width, depth and floor-to-ceiling height with a tape. Record the building ID, room, date and measurement points.
2. In SiteScape on the LiDAR iPhone, start a point-cloud scan. Move slowly and overlap adjacent views. Include the floor, ceiling and corners. Avoid people and moving objects.
3. Review coverage and export a PLY point cloud in metres, with RGB when available. Avoid Gaussian splats. Record the export’s up axis if shown. The Y-up default is provisional until checked on your actual export.
4. Transfer the original file via a private Drive folder or cable. Download it to Android’s Files app if the cloud picker cannot open it.
5. On a trusted network, configure the API address in BuildSight settings. Check for Connected. Choose Import scan file, select the file, enter the building ID and scan name, and confirm the source up axis.
6. Review the preview. Check that the ceiling is above the floor and that height resembles your tape measurement. If depth and height are swapped, return to Edit details and check Y/Z. If all dimensions are off by a large factor, verify metre units at export. The app never guesses units.
7. Upload and reopen the saved scan. Compare reported dimensions with the tape measures. Axis-aligned bounds can overestimate width and depth in a rotated room. Outliers and missing walls can also affect extents. Record the differences for each axis and retain the scan ID.
8. Repeat with a large scan and test cancelling during transfer, retrying and reopening after an app restart. Cancelling after all bytes have arrived may leave a completed upload on the server.

For a dry run, use data/samples/room-Y.ply with Y or room-Z.pcd with Z. Expect 60,000 points, RGB, 5 × 4 × 3 m and no warnings.
