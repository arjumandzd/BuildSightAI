import { PLYLoader } from "three/examples/jsm/loaders/PLYLoader.js";
import { PCDLoader } from "three/examples/jsm/loaders/PCDLoader.js";
import type { Axis } from "../../types/scan";

self.onmessage = async ({ data }: { data: { file: File; axis: Axis } }) => {
  try {
    const { file, axis } = data;
    const bytes = await file.arrayBuffer();
    const geom = /\.ply$/i.test(file.name)
      ? new PLYLoader().parse(bytes)
      : new PCDLoader().parse(bytes).geometry;
    const pos = geom.getAttribute("position"),
      rgb = geom.getAttribute("color");
    if (!pos?.count) throw Error("No points available.");
    const cap = Math.min(pos.count, 500000);
    const points = new Float32Array(cap * 3),
      colors = rgb ? new Float32Array(cap * 3) : undefined;
    let count = 0;
    let minX = Infinity,
      minY = Infinity,
      minZ = Infinity,
      maxX = -Infinity,
      maxY = -Infinity,
      maxZ = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = axis === "Y" ? -pos.getZ(i) : pos.getY(i),
        z = axis === "Y" ? pos.getY(i) : pos.getZ(i);
      if (!Number.isFinite(x + y + z)) continue;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
      // Reservoir sampling keeps display memory bounded across the full room.
      const slot =
        count < cap ? count : Math.floor(Math.random() * (count + 1));
      count++;
      if (slot >= cap) continue;
      const offset = slot * 3;
      points[offset] = x;
      points[offset + 1] = y;
      points[offset + 2] = z;
      if (colors) {
        colors[offset] = rgb.getX(i);
        colors[offset + 1] = rgb.getY(i);
        colors[offset + 2] = rgb.getZ(i);
      }
    }
    if (!count) throw Error("No finite points to preview.");
    const warnings: string[] = [];
    if (count < 1000)
      warnings.push("At least 1,000 valid points are required.");
    else if (count < 50000)
      warnings.push("Fewer than 50,000 points. Check coverage.");
    if (!rgb) warnings.push("No colour detected. Preview uses grey.");
    const dimensions_m = {
      width: maxX - minX,
      depth: maxY - minY,
      height: maxZ - minZ,
    };
    if (Object.values(dimensions_m).some((n) => n < 0.5 || n > 100))
      warnings.push("Check scale. Export in metres.");
    self.postMessage(
      {
        points,
        colors,
        info: {
          point_count: count,
          dimensions_m,
          has_color: !!rgb,
          file_size_bytes: file.size,
          warnings,
        },
      },
      { transfer: colors ? [points.buffer, colors.buffer] : [points.buffer] },
    );
  } catch (e) {
    self.postMessage({
      error: (e as Error).message || "Could not read points.",
    });
  }
};
