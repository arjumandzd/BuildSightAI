import { useRef, useState } from "react";
import { FileBox, ArrowRight } from "lucide-react";
import type { Fields } from "../../types/scan";
import { checkFile, size } from "./fileChecks";
export function UploadScreen({
  previous,
  values,
  next,
}: {
  previous?: File;
  values: Fields;
  next: (file: File, f: Fields) => void;
}) {
  const [file, set] = useState(previous);
  const [fields, update] = useState(values);
  const [error, warn] = useState("");
  const seq = useRef(0);
  async function pick(f: File) {
    const id = ++seq.current;
    set(undefined);
    warn("");
    try {
      await checkFile(f);
      if (id === seq.current) {
        set(f);
        update((v) => ({ ...v, scan_name: f.name.replace(/\.[^.]+$/, "") }));
      }
    } catch (e) {
      if (id === seq.current) warn((e as Error).message);
    }
  }
  function field(key: keyof Fields, label: string, max = 100) {
    return (
      <label>
        {label}
        <input
          required
          maxLength={max}
          pattern=".*\S.*"
          value={fields[key]}
          onChange={(e) => update({ ...fields, [key]: e.target.value })}
        />
      </label>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (file) next(file, fields);
      }}
    >
      <h1>Import scan</h1>
      <label className="picker">
        <FileBox />
        {file ? file.name : "Choose a file"}
        <small>
          {file
            ? size(file.size) + " · Tap to change"
            : "PLY or PCD · 200 MB default limit"}
        </small>
        <input
          type="file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void pick(f);
            e.target.value = "";
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {field("building_id", "Building ID")}
      {field("scan_name", "Scan name", 160)}
      <label>Source up axis</label>
      <div className="axes">
        {(["Y", "Z"] as const).map((axis) => (
          <button
            key={axis}
            type="button"
            aria-pressed={fields.source_up_axis === axis}
            onClick={() => update({ ...fields, source_up_axis: axis })}
          >
            {axis} up
          </button>
        ))}
      </div>
      <p>
        Check the export orientation. Choose Y for ARKit or Z for a Z-up scan.
        Units must be metres.
      </p>
      <details>
        <summary>Source and device</summary>
        {field("source_app", "Source app")}
        {field("device", "Device")}
      </details>
      <button disabled={!file}>
        Review scan <ArrowRight size={18} />
      </button>
    </form>
  );
}
