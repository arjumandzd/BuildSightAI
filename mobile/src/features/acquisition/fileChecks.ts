export const size = (bytes: number) =>
  bytes < 1000000
    ? (bytes / 1000).toFixed(1) + " KB"
    : (bytes / 1000000).toFixed(2) + " MB";
export async function checkFile(file: File) {
  if (!/\.(ply|pcd)$/i.test(file.name))
    throw Error("Choose a PLY or PCD point cloud.");
  if (!file.size) throw Error("The file is empty.");
  const header = new TextDecoder().decode(
    await file.slice(0, 65536).arrayBuffer(),
  );
  if (/\.ply$/i.test(file.name)) {
    if (!/^ply\s/.test(header) || !header.includes("end_header"))
      throw Error("Invalid PLY header.");
    if (
      /^property\s+\w+\s+(f_dc_|opacity|scale_)/m.test(
        header.split("end_header")[0],
      )
    )
      throw Error("Gaussian splat detected. Export a point cloud.");
  } else if (!/^FIELDS\s/im.test(header) || !/^DATA\s/im.test(header))
    throw Error("Invalid PCD header.");
}
