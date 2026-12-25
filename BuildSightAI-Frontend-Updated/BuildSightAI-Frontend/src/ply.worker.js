import { PLYLoader } from "three/examples/jsm/loaders/PLYLoader.js";

const widths = {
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
async function* blocks(file, offset, count, stride) {
  if (stride) {
    if (offset + count * stride > file.size)
      throw Error("Truncated binary PLY.");
    const step = Math.min(40000, Math.max(1, Math.floor(4000000 / stride)));
    for (let i = 0; i < count; i += step) {
      const n = Math.min(step, count - i);
      yield [n, file.slice(offset + i * stride, offset + (i + n) * stride)];
    }
    return;
  }
  let tail = "",
    rows = [];
  for (let i = offset; i < file.size; i += 1048576) {
    const lines = (tail + (await file.slice(i, i + 1048576).text())).split(
      /\r?\n/,
    );
    tail = i + 1048576 < file.size ? lines.pop() : "";
    if (tail.length > 65536) throw Error("Invalid ASCII vertex row.");
    for (const line of lines) {
      if (!line.trim()) continue;
      rows.push(line);
      if (!--count || rows.length === 30000) {
        yield [rows.length, rows.join("\n") + "\n"];
        rows = [];
      }
      if (!count) return;
    }
  }
  throw Error("Truncated ASCII PLY.");
}

self.onmessage = async ({ data: file }) => {
  try {
    if (!file.size) throw Error("This file is empty.");
    if (file.size > 500 * 1024 * 1024)
      throw Error("The server limit is 500 MiB.");
    const head = new TextDecoder("latin1")
      .decode(await file.slice(0, 65536).arrayBuffer())
      .match(/^[\s\S]*?^end_header[ \t]*\r?\n/m)?.[0];
    if (!head || !/^ply\r?\n/.test(head))
      throw Error("Unreadable PLY header. Export a PLY point cloud.");
    if (/^property\s+\w+\s+(f_dc_\d+|scale_\d+|opacity)\s*$/m.test(head))
      throw Error("Gaussian splat detected. Export a point cloud instead.");
    const format = head.match(
      /^format (ascii|binary_little_endian|binary_big_endian) 1\.0$/m,
    )?.[1];
    const first = head.match(/^element\s+(\w+)\s+(\d+)/m);
    const count = Number(first?.[2]);
    if (!format || first?.[1] !== "vertex" || !count || count > file.size)
      throw Error("Expected a nonempty PLY with vertices first.");
    const props = head.slice(first.index).split(/\r?\n/).slice(1);
    let stride = 0;
    const names = [],
      fields = [];
    for (const line of props) {
      const [key, type, name] = line.trim().split(/\s+/);
      if (key === "element" || key === "end_header") break;
      if (key === "property") {
        if (!Object.hasOwn(widths, type) || !name)
          throw Error("Unsupported vertex property.");
        stride += widths[type];
        names.push(name);
        fields.push(line.trim());
      }
    }
    if (!["x", "y", "z"].every((k) => names.includes(k)))
      throw Error("Missing XYZ coordinates.");
    const limit = Math.min(count, 500000),
      points = new Float32Array(limit * 3);
    const min = [Infinity, Infinity, Infinity],
      max = [-Infinity, -Infinity, -Infinity];
    const loader = new PLYLoader();
    let colors,
      valid = 0;
    for await (const [n, body] of blocks(
      file,
      head.length,
      count,
      format === "ascii" ? 0 : stride,
    )) {
      const part = new Blob([
        "ply\nformat " +
          format +
          " 1.0\nelement vertex " +
          n +
          "\n" +
          fields.join("\n") +
          "\nend_header\n",
        body,
      ]);
      const g = loader.parse(await part.arrayBuffer());
      const { position, color } = g.attributes;
      if (position?.count !== n)
        throw Error("Could not read all PLY vertices.");
      if (color && !colors) colors = new Float32Array(limit * 3);
      for (let i = 0; i < n; i++) {
        const xyz = position.array.subarray(i * 3, i * 3 + 3);
        if (!xyz.every(Number.isFinite)) continue;
        for (let j = 0; j < 3; j++) {
          min[j] = Math.min(min[j], xyz[j]);
          max[j] = Math.max(max[j], xyz[j]);
        }
        // Reservoir sample only the display buffers. Statistics use all finite vertices.
        const slot =
          valid < limit ? valid : Math.floor(Math.random() * (valid + 1));
        valid++;
        if (slot < limit) {
          points.set(xyz, slot * 3);
          if (color)
            colors.set(color.array.subarray(i * 3, i * 3 + 3), slot * 3);
        }
      }
      g.dispose();
    }
    if (!valid) throw Error("No finite points to preview.");
    self.postMessage(
      {
        count,
        valid,
        points,
        colors,
        dimensions: max.map((v, i) => v - min[i]),
      },
      colors ? [points.buffer, colors.buffer] : [points.buffer],
    );
  } catch (e) {
    self.postMessage({ error: e.message || "Unreadable PLY file." });
  }
};
