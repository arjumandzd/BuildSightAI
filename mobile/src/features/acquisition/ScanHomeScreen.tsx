import { useEffect, useState } from "react";
import {
  ArrowUpFromLine,
  ChevronRight,
  Box,
  Settings2,
  Layers,
} from "lucide-react";
import type { Scan } from "../../types/scan";
import { get } from "../../api/client";
import { size } from "./fileChecks";

function Room() {
  return (
    <svg viewBox="0 0 340 154" aria-hidden="true">
      <defs>
        <pattern id="dots" width="4" height="4" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".85" fill="#8dffee" />
        </pattern>
      </defs>
      <g stroke="#5dd6ce" strokeWidth=".7" fill="url(#dots)">
        <path d="M34 96L159 51L303 94L183 143Z" opacity=".56" />
        <path d="M34 96V46L159 5V51L122 65V32L97 41V74Z" />
        <path
          d="M159 5L303 47V94L159 51Z M205 30V48L258 64V46Z"
          fillRule="evenodd"
          opacity=".8"
        />
        <path d="M183 143V94L303 47V94Z" opacity=".25" />
        <path d="M34 46L183 94V143L34 96Z" opacity=".2" />
        <path d="M92 115V92L147 72V96Z M147 72L181 83V106L147 96Z" />
      </g>
      <path
        d="M15 31V14H32M307 14H324V31M15 122V139H32M307 139H324V122"
        stroke="#abeee5"
        strokeWidth="1.5"
        fill="none"
      />
    </svg>
  );
}
export function ScanHomeScreen({
  base,
  save,
  start,
  open,
  scans,
}: {
  base: string;
  save: (v: string) => void;
  start: () => void;
  open: (s: Scan) => void;
  scans: Scan[];
}) {
  const [status, set] = useState("Checking");
  const [editing, edit] = useState(false);
  const [url, change] = useState(base);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    set("Checking");
    const t = setTimeout(() => c.abort(), 5000);
    get(base, "health", c.signal)
      .then((r) => r.json())
      .then((r) => set(r.status === "ok" ? "Connected" : "Offline"))
      .catch(() => set("Offline"));
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [base, attempt]);
  return (
    <>
      <header>
        <div className="brand">
          <Layers /> BuildSight <em>AI</em>
        </div>
        <button
          aria-label="Settings"
          className="icon"
          onClick={() => edit(!editing)}
        >
          <Settings2 />
        </button>
      </header>
      {editing && (
        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            save(url.trim().replace(/\/+$/, ""));
            edit(false);
            retry(attempt + 1);
          }}
        >
          <label>
            API base URL
            <input
              type="url"
              pattern="https?://.+"
              required
              value={url}
              onChange={(e) => change(e.target.value)}
            />
          </label>
          <p>
            Use your laptop’s LAN IP on Wi-Fi or 10.0.2.2 on the emulator.
            Include port 8000.
          </p>
          <button>Save and test</button>
        </form>
      )}
      <h1>Scan building</h1>
      <button className={"status " + status} onClick={() => retry(attempt + 1)}>
        Server · {status}
      </button>
      <section className="hero">
        <Room />
        <h2>Import a point cloud</h2>
        <p>
          Scan with SiteScape, export in metres and transfer the PLY or PCD file
          to this phone.
        </p>
        <button onClick={start}>
          <ArrowUpFromLine size={19} />
          Import scan file
        </button>
      </section>
      <div className="row">
        <h2>On this device</h2>
        <small>{scans.length} uploaded</small>
      </div>
      {scans.length === 0 ? (
        <div className="card empty">
          <Box />
          <strong>No uploads yet</strong>
          <small>Scans uploaded to this server will appear here.</small>
        </div>
      ) : (
        scans.map((s) => (
          <button className="item" key={s.scan_id} onClick={() => open(s)}>
            <Box />
            <span>
              {s.scan_name}
              <small>
                {s.building_id} · {size(s.file_size_bytes)} ·{" "}
                {new Date(s.uploaded_at).toLocaleDateString()}
              </small>
            </span>
            <ChevronRight />
          </button>
        ))
      )}
    </>
  );
}
