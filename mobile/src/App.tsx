import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import type { Fields, Scan } from "./types/scan";
import { initialURL } from "./api/client";
import { ScanHomeScreen } from "./features/acquisition/ScanHomeScreen";
import { UploadScreen } from "./features/acquisition/UploadScreen";
import { PreviewScreen } from "./features/acquisition/PreviewScreen";

const defaults: Fields = {
  building_id: "",
  scan_name: "",
  source_up_axis: "Y",
  source_app: "SiteScape",
  device: "iPhone 18 Pro",
};
export default function App() {
  const [base, setBase] = useState<string>(initialURL);
  const [screen, go] = useState<"home" | "import" | "preview">("home");
  const [file, pick] = useState<File>();
  const [fields, edit] = useState(defaults);
  const [scan, select] = useState<Scan>();
  const [busy, lock] = useState(false);
  const [notice, setNotice] = useState("");
  const key = "uploads:" + base;
  const scans: Scan[] = JSON.parse(localStorage.getItem(key) || "[]");
  function open(s: Scan) {
    select(s);
    go("preview");
    pick(undefined);
  }
  function done(s: Scan) {
    try {
      localStorage.setItem(key, JSON.stringify([s, ...scans]));
    } catch {
      setNotice("Upload complete. Local history is full.");
    }
    open(s);
  }
  return (
    <main>
      {screen === "home" ? (
        <ScanHomeScreen
          base={base}
          save={(v) => {
            localStorage.setItem("api", v);
            setBase(v);
          }}
          start={() => {
            pick(undefined);
            edit(defaults);
            select(undefined);
            go("import");
            setNotice("");
          }}
          open={open}
          scans={scans}
        />
      ) : (
        <>
          <button
            className="back"
            disabled={busy}
            onClick={() =>
              go(screen === "preview" && !scan ? "import" : "home")
            }
          >
            <ArrowLeft size={18} />
            {screen === "preview" && !scan ? "Edit details" : "Scan building"}
          </button>
          {notice && <p>{notice}</p>}
          {screen === "import" ? (
            <UploadScreen
              previous={file}
              values={fields}
              next={(f, v) => {
                pick(f);
                edit(v);
                go("preview");
              }}
            />
          ) : (
            <PreviewScreen
              key={scan?.scan_id || "local"}
              {...{ base, file, fields, scan, done, lock }}
            />
          )}
        </>
      )}
    </main>
  );
}
