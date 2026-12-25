import { PLYLoader } from "three/examples/jsm/loaders/PLYLoader.js";
import { PCDLoader } from "three/examples/jsm/loaders/PCDLoader.js";

const widths: Record<string, number> = {
  char: 1,
  uchar: 1,
  int8: 1,
  uint8: 1,
  short: 2,
  ushort: 2,
  int16: 2,
  uint16: 2,
  int: 4,
  uint: 4,
  int32: 4,
  uint32: 4,
  float: 4,
  float32: 4,
  double: 8,
  float64: 8,
};

// Split the common fixed-stride binary PLY before Three.js allocates its JS arrays.
export async function* geometryChunks(file: File) {
  if (/\.pcd$/i.test(file.name)) {
    yield new PCDLoader().parse(await file.arrayBuffer()).geometry;
    return;
  }
  const loader = new PLYLoader();
  const prefix = new Uint8Array(await file.slice(0, 65536).arrayBuffer());
  const text = new TextDecoder("latin1").decode(prefix);
  const header = text.match(/^[\s\S]*?\bend_header[ \t]*\r?\n/)?.[0];
  if (!header) throw Error("Missing PLY header.");
  const first = header.match(/^element\s+(\w+)\s+(\d+)/m);
  if (!header.includes("format binary_") || first?.[1] !== "vertex") {
    yield loader.parse(await file.arrayBuffer());
    return;
  }
  const total = Number(first[2]);
  const lines = header.slice(first.index).split(/\r?\n/);
  const properties = [];
  let stride = 0;
  for (const line of lines.slice(1)) {
    const [key, type] = line.trim().split(/\s+/);
    if (key === "element" || key === "end_header") break;
    if (key === "property") {
      if (!widths[type]) throw Error("Unsupported vertex layout.");
      stride += widths[type];
      properties.push(line);
    }
  }
  if (!stride || header.length + stride * total > file.size)
    throw Error("Invalid vertex count.");
  const format = header.match(/^format .*$/m)?.[0];
  const chunkSize = Math.max(1, Math.min(50000, Math.floor(4000000 / stride)));
  for (let i = 0; i < total; i += chunkSize) {
    const n = Math.min(chunkSize, total - i);
    const start = header.length + i * stride;
    const chunk = new Blob([
      "ply\n" +
        format +
        "\nelement vertex " +
        n +
        "\n" +
        properties.join("\n") +
        "\nend_header\n",
      file.slice(start, start + n * stride),
    ]);
    yield loader.parse(await chunk.arrayBuffer());
  }
}
