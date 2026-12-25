import React from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  Activity,
  AlertCircle,
  ArrowDownToLine,
  ArrowRight,
  Box,
  Building2,
  CheckCircle2,
  ChevronDown,
  Clock3,
  FileText,
  GitCompareArrows,
  LayoutDashboard,
  LoaderCircle,
  Menu,
  Plus,
  RefreshCw,
  ScanSearch,
  Upload,
  X,
} from "lucide-react";
import {
  apiService,
  errorMessage,
  API_BASE_URL,
  downloadReport,
} from "./services/api";
import "./App.css";

const NAV = [
  ["Dashboard", LayoutDashboard],
  ["Buildings", Building2],
  ["Upload Scan", Upload],
  ["3D Viewer", Box],
  ["Geometric Analysis", ScanSearch],
  ["Scan Comparison", GitCompareArrows],
  ["Inspection Reports", FileText],
];

const fmtDate = (value) => (value ? new Date(value).toLocaleString() : "—");
const bytes = (value) =>
  value == null
    ? "—"
    : value < 1024 * 1024
      ? `${(value / 1024).toFixed(1)} KB`
      : `${(value / (1024 * 1024)).toFixed(2)} MB`;
const mm = (metres) =>
  metres == null ? "—" : `${(Number(metres) * 1000).toFixed(2)} mm`;

function Notice({ type = "info", children }) {
  if (!children) return null;
  const Icon =
    type === "success"
      ? CheckCircle2
      : type === "error"
        ? AlertCircle
        : Activity;
  return (
    <div className={`notice ${type}`}>
      <Icon size={17} /> <span>{children}</span>
    </div>
  );
}

function StatCard({ label, value, icon: Icon, detail }) {
  return (
    <article className="stat-card">
      <div className="stat-label">
        {label}
        <span className="stat-icon">
          <Icon size={19} />
        </span>
      </div>
      <div className="stat-value">{value}</div>
      {detail && <div className="stat-detail">{detail}</div>}
    </article>
  );
}

function PageHeader({ eyebrow = "BUILDSIGHT AI", title, description, action }) {
  return (
    <div className="page-header">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}

function EmptyState({ title, detail, action }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <Box size={25} />
      </div>
      <h3>{title}</h3>
      <p>{detail}</p>
      {action}
    </div>
  );
}

function PLYCanvas({ scanId, file, onInfo }) {
  const mountRef = React.useRef(null);
  const [state, setState] = React.useState({ loading: true });
  const reset = React.useRef(null);
  React.useEffect(() => {
    const host = mountRef.current;
    if (!host || (!scanId && !file)) return;
    const controller = new AbortController();
    const worker = new Worker(new URL("./ply.worker.js", import.meta.url), {
      type: "module",
    });
    let active = true;
    const fail = (error) => {
      if (active) setState({ error });
    };
    worker.onerror = () => fail("Preview processing failed.");
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if (data.error) {
        fail(data.error);
        return;
      }
      const { colors, points, valid, ...details } = data;
      onInfo?.({ ...details, valid, color: !!colors });
      render(points, colors, valid);
    };
    async function start() {
      try {
        if (file && !/\.ply$/i.test(file.name))
          throw Error("Choose a .ply file.");
        const source =
          file || (await apiService.scanBlob(scanId, controller.signal));
        if (active) worker.postMessage(source);
      } catch (e) {
        fail(errorMessage(e));
      }
    }
    let dispose = () => {};
    start();
    function render(positions, colors, valid) {
      let renderer;
      let controls;
      let geometry;
      let animation;
      const scene = new THREE.Scene();
      scene.background = new THREE.Color("#101d35");
      const camera = new THREE.PerspectiveCamera(55, 1, 0.01, 10000);
      camera.position.set(2.5, 2.2, 3.2);
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        host.appendChild(renderer.domElement);
        controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        const resize = () => {
          const width = host.clientWidth || 600;
          const height = host.clientHeight || 440;
          renderer.setSize(width, height);
          camera.aspect = width / height;
          camera.updateProjectionMatrix();
        };
        resize();
        geometry = new THREE.BufferGeometry();
        geometry.setAttribute(
          "position",
          new THREE.BufferAttribute(positions.subarray(0, valid * 3), 3),
        );
        if (colors)
          geometry.setAttribute(
            "color",
            new THREE.BufferAttribute(colors.subarray(0, valid * 3), 3),
          );
        geometry.center();
        geometry.computeBoundingSphere();
        const material = new THREE.PointsMaterial({
          vertexColors: !!colors,
          color: colors ? 0xffffff : 0x8cc8ff,
          size: 2,
          sizeAttenuation: false,
        });
        const points = new THREE.Points(geometry, material);
        scene.add(points);
        const sphere = geometry.boundingSphere;
        const r = sphere.radius || 1;
        camera.near = r / 1000;
        camera.far = r * 200;
        camera.updateProjectionMatrix();
        controls.target.copy(sphere.center);
        camera.position
          .set(2.2, 1.7, 2.5)
          .setLength((2.5 * r) / Math.min(1, camera.aspect));
        controls.update();
        controls.saveState();
        reset.current = () => controls.reset();
        setState({ loading: false });
        const loop = () => {
          animation = requestAnimationFrame(loop);
          controls.update();
          renderer.render(scene, camera);
        };
        loop();
        const observer = new ResizeObserver(resize);
        observer.observe(host);
        dispose = () => {
          material.dispose();
          observer.disconnect();
          cancelAnimationFrame(animation);
          controls.dispose();
          geometry?.dispose();
          renderer.dispose();
          if (renderer.domElement.parentNode === host)
            host.removeChild(renderer.domElement);
        };
      } catch (error) {
        renderer?.dispose();
        renderer?.domElement.remove();
        fail(error.message || "WebGL unavailable.");
      }
    }
    return () => {
      active = false;
      controller.abort();
      worker.terminate();
      dispose();
    };
  }, [scanId, file, onInfo]);
  if (!scanId && !file)
    return <p className="muted">Select a scan or open a local PLY.</p>;
  return (
    <div className="viewer-wrap">
      <div className="viewer-canvas" ref={mountRef}>
        {state.loading && (
          <div className="viewer-overlay">
            <LoaderCircle className="spin" size={22} /> Loading point cloud…
          </div>
        )}
        {state.error && (
          <div className="viewer-overlay error-text">{state.error}</div>
        )}
      </div>
      <div className="viewer-help">
        Drag to rotate · Scroll to zoom · Right-drag to pan · Pinch to zoom{" "}
        <button
          type="button"
          className="subtle-button"
          disabled={!!state.loading || !!state.error}
          onClick={() => reset.current?.()}
        >
          Reset view
        </button>
      </div>
    </div>
  );
}

export default function App() {
  const [drawer, toggle] = React.useState(false);
  const [settings, configure] = React.useState(false);
  const [server, editServer] = React.useState(API_BASE_URL);
  const [activePage, setActivePage] = React.useState("Dashboard");
  const [buildings, setBuildings] = React.useState([]);
  const [scansByBuilding, setScansByBuilding] = React.useState({});
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const [backendOnline, setBackendOnline] = React.useState(null);
  const [inspections, setInspections] = React.useState([]);
  const [selectedBuilding, setSelectedBuilding] = React.useState(null);
  const [selectedInspection, setSelectedInspection] = React.useState(null);
  const [toast, setToast] = React.useState(null);

  const loadBuildings = React.useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [data, history] = await Promise.all([
        apiService.getBuildings(),
        apiService.history(),
      ]);
      const scanEntries = await Promise.all(
        data.map(async (b) => [b.id, await apiService.getScans(b.id)]),
      );
      setBuildings(data);
      setInspections(
        history.map((i) => ({
          ...i,
          buildingName: data.find((b) => b.id === i.building_id)?.name,
        })),
      );
      setScansByBuilding(Object.fromEntries(scanEntries));
      setBackendOnline(true);
    } catch (e) {
      setError(errorMessage(e));
      setBackendOnline(false);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const timer = setTimeout(loadBuildings, 0);
    return () => clearTimeout(timer);
  }, [loadBuildings]);
  const allScans = React.useMemo(
    () => Object.values(scansByBuilding).flat(),
    [scansByBuilding],
  );
  const showToast = (type, message) => {
    setToast({ type, message });
    window.setTimeout(() => setToast(null), 5000);
  };
  const go = (page) => {
    toggle(false);
    setActivePage(page);
    setError("");
  };

  const refreshScans = async (buildingId) => {
    const rows = await apiService.getScans(buildingId);
    setScansByBuilding((old) => ({ ...old, [buildingId]: rows }));
    return rows;
  };

  const Page = {
    Dashboard,
    Buildings,
    "Upload Scan": UploadPage,
    "3D Viewer": Viewer,
    "Geometric Analysis": GeometricAnalysis,
    "Scan Comparison": Comparison,
    "Inspection Reports": Reports,
  }[activePage];
  return (
    <div className={drawer ? "app-container drawer" : "app-container"}>
      {drawer && (
        <button
          aria-label="Close navigation"
          className="scrim"
          onClick={() => toggle(false)}
        />
      )}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Building2 size={24} />
          </div>
          <div>
            <h2>BuildSight AI</h2>
            <span>INTELLIGENT INSPECTION</span>
          </div>
        </div>
        <div className="menu-label">INSPECTION WORKSPACE</div>
        <nav>
          {NAV.map(([name, Icon]) => (
            <button
              key={name}
              className={`nav-item ${activePage === name ? "active" : ""}`}
              onClick={() => go(name)}
            >
              <Icon size={18} />
              <span>{name}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="backend-status">
            <span className={backendOnline ? "dot online" : "dot offline"} />
            {backendOnline ? "Backend connected" : "Backend not connected"}
          </div>
          <div className="profile">
            <div className="avatar">BS</div>
            <div>
              <strong>BuildSight AI</strong>
              <span>Inspection Platform</span>
            </div>
          </div>
        </div>
      </aside>
      <main className="main-content">
        <header className="topbar">
          <div className="mobile-brand">
            <button
              className="icon-button"
              aria-label="Navigation"
              onClick={() => toggle(true)}
            >
              <Menu size={21} />
            </button>
            <strong>BuildSight AI</strong>
          </div>
          <div className="breadcrumb">
            {activePage}
            <span>/</span> Workspace
          </div>
          <div className="topbar-actions">
            <button
              className="subtle-button"
              onClick={() => configure(!settings)}
            >
              Server
            </button>
            <span
              className={`connection-label ${backendOnline ? "connected" : "disconnected"}`}
            >
              {backendOnline ? "API Connected" : "API Offline"}
            </span>
            <button
              className="icon-button"
              title="Refresh backend data"
              onClick={loadBuildings}
            >
              <RefreshCw size={17} />
            </button>
          </div>
        </header>
        <div className="page-content">
          {settings && (
            <form
              className="panel lookup-row"
              onSubmit={(e) => {
                e.preventDefault();
                localStorage.setItem(
                  "buildsight.api",
                  server.trim().replace(/\/+$/, ""),
                );
                location.reload();
              }}
            >
              <label>
                API base URL
                <input
                  required
                  type="url"
                  pattern="https?://.+"
                  value={server}
                  onChange={(e) => editServer(e.target.value)}
                />
              </label>
              <button className="primary-button">Save and reconnect</button>
            </form>
          )}
          {loading && <Notice>Loading records…</Notice>}
          {error && <Notice type="error">{error}</Notice>}
          {backendOnline === false && (
            <Notice type="error">
              Cannot load records from {API_BASE_URL}. Check Server and refresh.
            </Notice>
          )}
          {(backendOnline === true ||
            activePage === "3D Viewer" ||
            activePage === "Upload Scan") && (
            <Page
              {...{
                go,
                backendOnline,
                error,
                buildings,
                allScans,
                inspections,
                setError,
                loadBuildings,
                showToast,
                loading,
                selectedBuilding,
                setSelectedBuilding,
                scansByBuilding,
                setInspections,
                setSelectedInspection,
                selectedInspection,
                refreshScans,
              }}
            />
          )}
        </div>
      </main>
      {toast && (
        <div className={`toast ${toast.type}`}>
          <CheckCircle2 size={17} />
          {toast.message}
        </div>
      )}
    </div>
  );
}

function UploadPage({ buildings, refreshScans }) {
  const [buildingId, choose] = React.useState("");
  const [file, pick] = React.useState(null);
  const [info, setInfo] = React.useState(null);
  const [progress, update] = React.useState(null);
  const [result, save] = React.useState(null);
  const [error, fail] = React.useState("");
  const [revision, bump] = React.useReducer((v) => v + 1, 0);
  const busy = progress !== null;
  function clear() {
    fail("");
    save(null);
  }
  async function submit(event) {
    event.preventDefault();
    if (!info || busy || !buildingId) return;
    clear();
    update(0);
    try {
      const uploaded = await apiService.uploadScan(buildingId, file, update);
      save(uploaded);
      try {
        await refreshScans(Number(buildingId));
      } catch (e) {
        fail("Saved, but could not refresh the scan list. " + errorMessage(e));
      }
    } catch (e) {
      fail(errorMessage(e));
    } finally {
      update(null);
    }
  }
  return (
    <>
      <PageHeader
        title="Upload Scan"
        description="Select a building and review a SiteScape PLY before uploading."
      />
      <section className="panel upload-panel">
        <div className="upload-intro">
          <div className="upload-symbol">
            <Upload size={25} />
          </div>
          <div>
            <h2>PLY point cloud</h2>
            <p>.ply only · Server limit 500 MiB (524,288,000 bytes)</p>
          </div>
        </div>
        {!buildings.length && (
          <Notice>
            Register a building first, or check the server connection.
          </Notice>
        )}
        <form className="form-grid" onSubmit={submit}>
          <label>
            Select building
            <select
              required
              disabled={busy}
              value={buildingId}
              onChange={(e) => {
                choose(e.target.value);
                clear();
              }}
            >
              <option value="">Choose a registered building</option>
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} (#{b.id})
                </option>
              ))}
            </select>
          </label>
          <label className="file-drop">
            <Upload size={23} />
            <b>{file?.name || "Choose a PLY file"}</b>
            <span>
              {file ? bytes(file.size) : "Choose a file from your device"}
            </span>
            <input
              type="file"
              disabled={busy}
              onChange={(e) => {
                const next = e.target.files[0];
                if (next) {
                  clear();
                  setInfo(null);
                  pick(next);
                  bump();
                  e.target.value = "";
                }
              }}
            />
          </label>
          {file && <PLYCanvas key={revision} file={file} onInfo={setInfo} />}
          {info && (
            <>
              <div className="result-strip">
                <div>
                  <small>Vertices</small>
                  <strong>{info.count.toLocaleString()}</strong>
                </div>
                <div>
                  <small>Displayed</small>
                  <strong>
                    {Math.min(info.valid, 500000).toLocaleString()}
                  </strong>
                </div>
                <div>
                  <small>Colour</small>
                  <strong>{info.color ? "RGB" : "No"}</strong>
                </div>
                <div>
                  <small>XYZ dimensions as read from file</small>
                  <strong>
                    {info.dimensions.map((x) => x.toFixed(3)).join(" × ")}
                  </strong>
                </div>
              </div>
              <Notice>
                The server assumes metres and preserves axes. Check your export
                units and up axis. Y-up and Z-up scans may not align. No
                rotation is applied.
              </Notice>
              {info.valid !== info.count && (
                <Notice>
                  Non-finite vertices are hidden in this preview. The original
                  file will be uploaded.
                </Notice>
              )}
              {info.valid < 20 && (
                <Notice type="error">
                  Comparison requires at least 20 finite points after
                  processing.
                </Notice>
              )}
            </>
          )}
          {busy && (
            <>
              <progress max="100" value={progress} />
              <span role="status">
                {progress === 100
                  ? "Waiting for server confirmation…"
                  : progress + "% uploaded"}
              </span>
            </>
          )}
          <button
            className="primary-button"
            disabled={busy || !buildingId || !info || !!result}
          >
            {busy
              ? "Uploading…"
              : result
                ? "Uploaded"
                : error
                  ? "Retry upload"
                  : "Upload Scan"}
          </button>
          {result && (
            <Notice type="success">
              Upload confirmed. Scan ID #{result.id} ·{" "}
              {result.point_count.toLocaleString()} points ·{" "}
              {bytes(result.file_size_bytes)}
            </Notice>
          )}
          <Notice type="error">{error}</Notice>
        </form>
      </section>
    </>
  );
}
const Dashboard = ({ go, backendOnline, buildings, allScans, inspections }) => (
  <>
    <PageHeader
      title="Inspection Dashboard"
      description="A live overview of registered buildings, uploaded point clouds and geometric inspections."
      action={
        <button className="primary-button" onClick={() => go("Upload Scan")}>
          <Plus size={17} /> Start New Inspection
        </button>
      }
    />
    <Notice type={backendOnline ? "success" : "error"}>
      {backendOnline
        ? "Connected to the BuildSight AI FastAPI backend."
        : "Backend connection unavailable. Start FastAPI at http://127.0.0.1:8000 and refresh."}
    </Notice>

    <div className="stats-grid">
      <StatCard
        label="Registered Buildings"
        value={buildings.length}
        icon={Building2}
        detail="Retrieved from the backend"
      />
      <StatCard
        label="Uploaded Scans"
        value={allScans.length}
        icon={Upload}
        detail="Across registered buildings"
      />
      <StatCard
        label="Completed Inspections"
        value={inspections.length}
        icon={CheckCircle2}
        detail="Saved by the backend"
      />
      <StatCard
        label="Recent Inspections"
        value={Math.min(5, inspections.length)}
        icon={Clock3}
        detail="Latest five records"
      />
    </div>
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>Recent Inspection Activity</h2>
          <p>Latest saved comparisons across buildings.</p>
        </div>
        <button
          className="subtle-button"
          onClick={() => go("Inspection Reports")}
        >
          Open reports <ArrowRight size={15} />
        </button>
      </div>
      {inspections.length ? (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Building</th>
                <th>Inspection ID</th>
                <th>Inspection date</th>
                <th>Status</th>
                <th>Geometric classification</th>
              </tr>
            </thead>
            <tbody>
              {inspections.slice(0, 5).map((i) => (
                <tr key={i.id}>
                  <td>{i.buildingName || `Building #${i.building_id}`}</td>
                  <td>#{i.id}</td>
                  <td>{fmtDate(i.created_at)}</td>
                  <td>
                    <span className="pill success">{i.status}</span>
                  </td>
                  <td>
                    <Badge value={i.screening_classification} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          title="No inspections yet"
          detail="Run a scan comparison to create and save an inspection record."
          action={
            <button
              className="primary-button"
              onClick={() => go("Scan Comparison")}
            >
              Compare two scans
            </button>
          }
        />
      )}
    </section>
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>Inspection workflow</h2>
          <p>Use real point-cloud data throughout the process.</p>
        </div>
      </div>
      <div className="workflow">
        <div>
          <span>01</span>
          <Upload size={20} />
          <b>Upload PLY</b>
          <small>Attach scan to a building</small>
        </div>
        <ArrowRight />
        <div>
          <span>02</span>
          <Box size={20} />
          <b>View point cloud</b>
          <small>Inspect actual scan points</small>
        </div>
        <ArrowRight />
        <div>
          <span>03</span>
          <GitCompareArrows size={20} />
          <b>ICP comparison</b>
          <small>Compare baseline and new scan</small>
        </div>
        <ArrowRight />
        <div>
          <span>04</span>
          <FileText size={20} />
          <b>Inspection report</b>
          <small>Download backend result</small>
        </div>
      </div>
    </section>
  </>
);

const Buildings = ({
  setError,
  loadBuildings,
  showToast,
  inspections,
  buildings,
  loading,
  selectedBuilding,
  setSelectedBuilding,
  scansByBuilding,
  setSelectedInspection,
  go,
}) => {
  const [name, setName] = React.useState("");
  const [address, setAddress] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await apiService.createBuilding({
        name: name.trim(),
        address: address.trim() || null,
        notes: notes.trim() || null,
      });
      setName("");
      setAddress("");
      setNotes("");
      await loadBuildings();
      showToast("success", "Building registered successfully.");
    } catch (ex) {
      setError(errorMessage(ex));
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <PageHeader
        title="Buildings"
        description="Register buildings and review their uploaded point-cloud scans."
        action={
          <button className="subtle-button" onClick={loadBuildings}>
            <RefreshCw size={15} /> Refresh
          </button>
        }
      />
      <div className="two-column">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Register a building</h2>
              <p>Details are saved through POST /buildings.</p>
            </div>
          </div>
          <form className="form-grid" onSubmit={submit}>
            <label>
              Building name{" "}
              <input
                required
                maxLength="160"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Engineering Block"
              />
            </label>
            <label>
              Address{" "}
              <input
                maxLength="300"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Building address (optional)"
              />
            </label>
            <label>
              Notes{" "}
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Inspection notes (optional)"
                rows="3"
              />
            </label>
            <button className="primary-button" disabled={saving}>
              {saving ? (
                <LoaderCircle className="spin" size={16} />
              ) : (
                <Plus size={16} />
              )}{" "}
              Register Building
            </button>
          </form>
        </section>
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Registered buildings</h2>
              <p>{buildings.length} building record(s) returned by backend.</p>
            </div>
          </div>
          {loading ? (
            <div className="loading-line">
              <LoaderCircle className="spin" /> Loading buildings…
            </div>
          ) : buildings.length ? (
            <div className="building-list">
              {buildings.map((b) => (
                <button
                  className={`building-row ${selectedBuilding?.id === b.id ? "selected" : ""}`}
                  key={b.id}
                  onClick={() => setSelectedBuilding(b)}
                >
                  <span className="building-mark">
                    <Building2 size={19} />
                  </span>
                  <span className="building-row-text">
                    <b>{b.name}</b>
                    <small>
                      ID #{b.id} · {b.address || "No address recorded"}
                    </small>
                  </span>
                  <ChevronDown size={17} />
                </button>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No buildings registered"
              detail="Register your first building using the form."
            />
          )}
        </section>
      </div>
      {selectedBuilding && (
        <section className="panel detail-panel">
          <div className="panel-heading">
            <div>
              <h2>{selectedBuilding.name}</h2>
              <p>
                Building #{selectedBuilding.id} · Created{" "}
                {fmtDate(selectedBuilding.created_at)}
              </p>
            </div>
            <button
              className="icon-close"
              onClick={() => setSelectedBuilding(null)}
            >
              <X size={18} />
            </button>
          </div>
          <p className="detail-note">
            {selectedBuilding.notes || "No additional notes."}
          </p>
          <h3 className="subheading">Associated scans</h3>
          {(scansByBuilding[selectedBuilding.id] || []).length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Scan ID</th>
                    <th>Filename</th>
                    <th>Points</th>
                    <th>File size</th>
                    <th>Uploaded</th>
                  </tr>
                </thead>
                <tbody>
                  {scansByBuilding[selectedBuilding.id].map((s) => (
                    <tr key={s.id}>
                      <td>#{s.id}</td>
                      <td>{s.filename}</td>
                      <td>{s.point_count.toLocaleString()}</td>
                      <td>{bytes(s.file_size_bytes)}</td>
                      <td>{fmtDate(s.uploaded_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted">No scans uploaded for this building yet.</p>
          )}
          <h3 className="subheading">Previous inspections</h3>
          {inspections.some((i) => i.building_id === selectedBuilding.id) ? (
            inspections
              .filter((i) => i.building_id === selectedBuilding.id)
              .map((i) => (
                <div className="building-row" key={i.id}>
                  <button
                    className="table-action"
                    onClick={async () => {
                      try {
                        setSelectedInspection(
                          await apiService.getInspection(i.id),
                        );
                        go("Inspection Reports");
                      } catch (e) {
                        setError(errorMessage(e));
                      }
                    }}
                  >
                    Inspection #{i.id} · {fmtDate(i.created_at)}
                  </button>
                  <Badge value={i.screening_classification} />
                </div>
              ))
          ) : (
            <p className="muted">No saved inspections.</p>
          )}
        </section>
      )}
    </>
  );
};

function Viewer({ buildings, scansByBuilding }) {
  const [building, setBuilding] = React.useState("");
  const [id, select] = React.useState("");
  const [file, pick] = React.useState(null);
  const [info, report] = React.useState(null);
  const scans = scansByBuilding[building] || [];
  return (
    <>
      <PageHeader
        title="3D Viewer"
        description="View original PLY coordinates. Drag to orbit or pan and pinch to zoom."
      />
      <section className="panel">
        <div className="selector-row">
          <label>
            Building
            <select
              value={building}
              onChange={(e) => {
                setBuilding(e.target.value);
                select("");
                pick(null);
                report(null);
              }}
            >
              <option value="">Select building</option>
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Uploaded scan
            <select
              disabled={!scans.length}
              value={id}
              onChange={(e) => {
                pick(null);
                report(null);
                select(e.target.value);
              }}
            >
              <option value="">Select scan</option>
              {scans.map((s) => (
                <option key={s.id} value={s.id}>
                  #{s.id} · {s.filename}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="subtle-button">
          Open local PLY
          <input
            hidden
            type="file"
            onChange={(e) => {
              const item = e.target.files[0];
              if (item) {
                report(null);
                select("");
                pick(item);
                e.target.value = "";
              }
            }}
          />
        </label>
        {building && !scans.length && <p>No scans for this building.</p>}
        {info && (
          <p className="viewer-meta">
            {file?.name || "Scan #" + id} · {info.valid.toLocaleString()} finite
            points · {Math.min(500000, info.valid).toLocaleString()} displayed
          </p>
        )}
        <PLYCanvas
          key={id || file?.name + file?.lastModified}
          scanId={id}
          file={file}
          onInfo={report}
        />
      </section>
    </>
  );
}
function Badge({ value }) {
  return value ? (
    <span className={"pill " + value.toLowerCase().replace(" ", "-")}>
      {value}
    </span>
  ) : (
    <span>Data unavailable</span>
  );
}
const Comparison = ({
  buildings,
  setError,
  scansByBuilding,
  setInspections,
  setSelectedInspection,
  showToast,
}) => {
  const [buildingId, setBuildingId] = React.useState("");
  const scans = scansByBuilding[buildingId] || [];
  const [baseline, setBaseline] = React.useState("");
  const [comparison, setComparison] = React.useState("");
  const [threshold, setThreshold] = React.useState("0.03");
  const [voxel, setVoxel] = React.useState("0.02");
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState(null);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    setError("");
    try {
      const saved = await apiService.compareScans(Number(buildingId), {
        baseline_scan_id: Number(baseline),
        comparison_scan_id: Number(comparison),
        deviation_threshold_m: Number(threshold),
        voxel_size_m: Number(voxel),
        max_visualization_points: 3000,
      });
      setResult(saved);
      const buildingName = buildings.find(
        (b) => b.id === Number(buildingId),
      )?.name;
      setInspections((old) => [
        {
          ...saved,
          buildingName,
          status: "Completed",
          screening_classification: saved.result.screening_classification,
        },
        ...old,
      ]);
      setSelectedInspection(saved);
      showToast("success", `Inspection #${saved.id} saved by backend.`);
    } catch (e2) {
      setError(errorMessage(e2));
    } finally {
      setBusy(false);
    }
  };
  const dev = result?.result?.deviation;
  const reg = result?.result?.registration;
  return (
    <>
      <PageHeader
        title="Scan Comparison"
        description="Align two scans from the same building using the backend Open3D point-to-plane ICP workflow."
      />
      <section className="panel">
        <form className="form-grid compare-form" onSubmit={submit}>
          <div className="selector-row">
            <label>
              Building
              <select
                required
                value={buildingId}
                onChange={(e) => {
                  setBuildingId(e.target.value);
                  setBaseline("");
                  setComparison("");
                  setResult(null);
                }}
              >
                <option value="">Select building</option>
                {buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} (#{b.id})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Baseline scan
              <select
                required
                value={baseline}
                onChange={(e) => {
                  setBaseline(e.target.value);
                  setComparison("");
                  setResult(null);
                }}
                disabled={!buildingId}
              >
                <option value="">Choose baseline</option>
                {scans.map((s) => (
                  <option key={s.id} value={s.id}>
                    #{s.id} · {s.filename}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Comparison scan
              <select
                required
                value={comparison}
                onChange={(e) => {
                  setComparison(e.target.value);
                  setResult(null);
                }}
                disabled={!buildingId}
              >
                <option value="">Choose comparison</option>
                {scans
                  .filter((s) => String(s.id) !== baseline)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      #{s.id} · {s.filename}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <div className="selector-row settings-row">
            <label>
              Deviation threshold (metres)
              <input
                type="number"
                min="0.001"
                max="1"
                step="0.001"
                value={threshold}
                onChange={(e) => {
                  setResult(null);
                  setThreshold(e.target.value);
                }}
                required
              />
            </label>
            <label>
              Voxel size (metres)
              <input
                type="number"
                min="0.001"
                max="0.5"
                step="0.001"
                value={voxel}
                onChange={(e) => {
                  setResult(null);
                  setVoxel(e.target.value);
                }}
                required
              />
            </label>
          </div>
          <button
            className="primary-button"
            disabled={
              busy ||
              !buildingId ||
              !baseline ||
              !comparison ||
              baseline === comparison
            }
          >
            {busy ? (
              <LoaderCircle className="spin" size={16} />
            ) : (
              <GitCompareArrows size={16} />
            )}{" "}
            Run ICP Comparison
          </button>
        </form>
      </section>
      {result && (
        <>
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>Inspection #{result.id} · Comparison result</h2>
                <p>
                  Created {fmtDate(result.created_at)} · Building #
                  {result.building_id}
                </p>
              </div>
              <span className="pill success">Saved</span>
            </div>
            <div className="metric-grid">
              <Metric
                label="ICP fitness"
                value={reg?.fitness?.toFixed(5) ?? "—"}
              />
              <Metric label="Alignment RMSE" value={mm(reg?.inlier_rmse_m)} />
              <Metric label="Mean deviation" value={mm(dev?.mean_m)} />
              <Metric label="Median deviation" value={mm(dev?.median_m)} />
              <Metric label="95th percentile" value={mm(dev?.p95_m)} />
              <Metric label="Maximum deviation" value={mm(dev?.max_m)} />
              <Metric
                label="Flagged points"
                value={dev?.changed_point_count?.toLocaleString() ?? "—"}
              />
              <Metric
                label="Flagged point percentage"
                value={
                  dev?.changed_point_fraction == null
                    ? "—"
                    : `${(dev.changed_point_fraction * 100).toFixed(2)}%`
                }
              />
            </div>
            <div className="result-strip">
              <div>
                <small>Geometric screening classification</small>
                <Badge value={result.result.screening_classification} />
              </div>
              <div>
                <small>Inspection recommendation</small>
                <strong>
                  {result.result?.recommendation || "Data unavailable"}
                </strong>
              </div>
            </div>
            <p className="disclaimer">
              Geometric differences only. These results do not diagnose
              structural damage or establish building safety.
            </p>
          </section>
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>Backend result details</h2>
                <p>
                  {result.result?.algorithm ||
                    "ICP algorithm details unavailable"}
                </p>
              </div>
            </div>
            <div className="table-scroll">
              <table>
                <tbody>
                  <tr>
                    <th>Baseline points used</th>
                    <td>
                      {result.result?.baseline_points_used?.toLocaleString() ??
                        "—"}
                    </td>
                  </tr>
                  <tr>
                    <th>Comparison points used</th>
                    <td>
                      {result.result?.comparison_points_used?.toLocaleString() ??
                        "—"}
                    </td>
                  </tr>
                  <tr>
                    <th>Threshold</th>
                    <td>{mm(dev?.threshold_m)}</td>
                  </tr>
                  <tr>
                    <th>Flagged point rule</th>
                    <td>{result.result?.visualization?.color_rule || "—"}</td>
                  </tr>
                  <tr>
                    <th>Affected components</th>
                    <td>
                      {result.result?.affected_components?.length
                        ? result.result.affected_components
                            .map((c) => `${c.label}: ${c.changed_points}`)
                            .join(" · ")
                        : "No component labels returned"}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
};
const Metric = ({ label, value }) => (
  <div className="metric-card">
    <span>{label}</span>
    <b>{value}</b>
  </div>
);

const Reports = ({
  setError,
  setSelectedInspection,
  selectedInspection,
  inspections,
}) => {
  const [lookupId, setLookupId] = React.useState("");
  const [lookup, setLookup] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const open = async (id) => {
    setBusy(true);
    setError("");
    try {
      const data = await apiService.getInspection(id);
      setLookup(data);
      setSelectedInspection(data);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const download = async (id) => {
    setBusy(true);
    setError("");
    try {
      await downloadReport(id);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const current = lookup || selectedInspection;
  return (
    <>
      <PageHeader
        title="Inspection Reports"
        description="Retrieve saved inspection results and download reports generated by FastAPI."
      />
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Open an inspection</h2>
            <p>
              The API supports GET /inspections/{"{inspection_id}"} and its
              report download.
            </p>
          </div>
        </div>
        <form
          className="lookup-row"
          onSubmit={(e) => {
            e.preventDefault();
            open(lookupId);
          }}
        >
          <label>
            Inspection ID
            <input
              type="number"
              min="1"
              required
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
              placeholder="Enter inspection ID"
            />
          </label>
          <button className="primary-button" disabled={busy || !lookupId}>
            {busy ? (
              <LoaderCircle className="spin" size={16} />
            ) : (
              <SearchIcon />
            )}{" "}
            Open Inspection
          </button>
        </form>
      </section>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Inspection history</h2>
            <p>Saved comparisons, newest first.</p>
          </div>
        </div>
        {inspections.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Inspection ID</th>
                  <th>Building</th>
                  <th>Date</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {inspections.slice().map((i) => (
                  <tr key={i.id}>
                    <td>#{i.id}</td>
                    <td>{i.buildingName || `#${i.building_id}`}</td>
                    <td>{fmtDate(i.created_at)}</td>
                    <td>
                      <button
                        className="table-action"
                        onClick={() => open(i.id)}
                      >
                        Open result
                      </button>
                      <button
                        className="table-action"
                        onClick={() => download(i.id)}
                      >
                        <ArrowDownToLine size={14} /> Download
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">
            No saved inspections. You can still open a known inspection ID
            above.
          </p>
        )}
      </section>
      {current && (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Inspection #{current.id} details</h2>
              <p>
                Building #{current.building_id} · {fmtDate(current.created_at)}
              </p>
            </div>
            <button
              className="primary-button"
              onClick={() => download(current.id)}
            >
              <ArrowDownToLine size={16} /> Download report
            </button>
          </div>
          <div className="table-scroll">
            <table>
              <tbody>
                <tr>
                  <th>Baseline scan ID</th>
                  <td>#{current.baseline_scan_id}</td>
                </tr>
                <tr>
                  <th>Comparison scan ID</th>
                  <td>#{current.comparison_scan_id}</td>
                </tr>
                <tr>
                  <th>Mean deviation</th>
                  <td>{mm(current.result?.deviation?.mean_m)}</td>
                </tr>
                <tr>
                  <th>Median deviation</th>
                  <td>{mm(current.result?.deviation?.median_m)}</td>
                </tr>
                <tr>
                  <th>95th percentile deviation</th>
                  <td>{mm(current.result?.deviation?.p95_m)}</td>
                </tr>
                <tr>
                  <th>Maximum deviation</th>
                  <td>{mm(current.result?.deviation?.max_m)}</td>
                </tr>
                <tr>
                  <th>ICP fitness</th>
                  <td>{current.result.registration.fitness}</td>
                </tr>
                <tr>
                  <th>Alignment RMSE</th>
                  <td>{mm(current.result.registration.inlier_rmse_m)}</td>
                </tr>
                <tr>
                  <th>Threshold</th>
                  <td>{mm(current.result.deviation.threshold_m)}</td>
                </tr>
                <tr>
                  <th>Flagged points</th>
                  <td>
                    {current.result.deviation.changed_point_count} (
                    {(
                      100 * current.result.deviation.changed_point_fraction
                    ).toFixed(2)}
                    %)
                  </td>
                </tr>
                <tr>
                  <th>Screening</th>
                  <td>
                    <Badge value={current.result.screening_classification} />
                  </td>
                </tr>
                <tr>
                  <th>Recommendation</th>
                  <td>{current.result.recommendation || "Data unavailable"}</td>
                </tr>
                <tr>
                  <th>Interpretation</th>
                  <td>{current.result?.interpretation || "Not returned"}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
};
const SearchIcon = () => <ScanSearch size={16} />;

function GeometricAnalysis({ allScans, buildings }) {
  const [id, select] = React.useState("");
  const [busy, wait] = React.useState(false);
  const [error, fail] = React.useState("");
  const [result, show] = React.useState(null);
  const [reference, enable] = React.useState(false);
  async function run(e) {
    e.preventDefault();
    wait(true);
    fail("");
    show(null);
    const form = new FormData(e.target);
    try {
      show(
        await apiService.analysis(id, {
          voxel_size_m: Number(form.get("voxel")),
          plane_tolerance_m: Number(form.get("tolerance")),
          reference_dimensions_m: reference
            ? Object.fromEntries(
                ["x", "y", "z"].map((k) => [k, Number(form.get(k))]),
              )
            : null,
        }),
      );
    } catch (e) {
      fail(errorMessage(e));
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <PageHeader
        title="Geometric Analysis"
        description="Fit a dominant plane to one scan. Coordinates must be in metres."
      />
      <section className="panel">
        {!allScans.length ? (
          <EmptyState title="No scans yet" detail="Upload a PLY first." />
        ) : (
          <form
            className="form-grid"
            onSubmit={run}
            onChange={() => show(null)}
          >
            <label>
              Scan
              <select
                value={id}
                disabled={busy}
                onChange={(e) => select(e.target.value)}
              >
                <option value="">Select a scan</option>
                {allScans.map((s) => (
                  <option key={s.id} value={s.id}>
                    {buildings.find((b) => b.id === s.building_id)?.name} · #
                    {s.id} · {s.filename}
                  </option>
                ))}
              </select>
            </label>
            <div className="selector-row">
              <label>
                Voxel size (m)
                <input
                  name="voxel"
                  type="number"
                  required
                  step="any"
                  min="0.000001"
                  max="0.5"
                  defaultValue="0.02"
                />
              </label>
              <label>
                Plane tolerance (m)
                <input
                  name="tolerance"
                  type="number"
                  required
                  step="any"
                  min="0.000001"
                  max="1"
                  defaultValue="0.01"
                />
              </label>
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={reference}
                onChange={(e) => enable(e.target.checked)}
              />
              Compare reference dimensions
            </label>
            {reference &&
              ["x", "y", "z"].map((k) => (
                <label key={k}>
                  Reference {k.toUpperCase()} (m)
                  <input
                    type="number"
                    name={k}
                    required
                    min="0.000001"
                    step="any"
                  />
                </label>
              ))}
            <button className="primary-button" disabled={!id || busy}>
              {busy ? "Processing…" : "Run analysis"}
            </button>
          </form>
        )}
        <Notice type="error">{error}</Notice>
      </section>
      {result && (
        <section className="panel">
          <h2>Scan #{result.scan_id} · Dominant plane</h2>
          <div className="metric-grid">
            <Metric
              label="Processed points"
              value={result.processed_points.toLocaleString()}
            />
            <Metric
              label="Plane inliers"
              value={result.dominant_plane.inliers.toLocaleString()}
            />
            <Metric
              label="Plane tolerance"
              value={mm(result.dominant_plane.tolerance_m)}
            />
            <Metric label="Voxel size" value={mm(result.voxel_size_m)} />
          </div>
          <p className="detail-note">
            Plane coefficients (a, b, c, d) for ax + by + cz + d = 0 ·{" "}
            {result.dominant_plane.equation.map((v) => v.toFixed(5)).join(", ")}
          </p>
          <h3 className="subheading">Axis-aligned bounding box</h3>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Axis</th>
                  <th>Min (m)</th>
                  <th>Max (m)</th>
                  <th>Extent (m)</th>
                  {result.reference && (
                    <>
                      <th>Reference (m)</th>
                      <th>Measured − reference (mm)</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {Object.entries(result.dimensions_m).map(([k, v], i) => (
                  <tr key={k}>
                    <td>{k.toUpperCase()}</td>
                    <td>{result.bounds_m.min[i].toFixed(3)}</td>
                    <td>{result.bounds_m.max[i].toFixed(3)}</td>
                    <td>{v.toFixed(3)}</td>
                    {result.reference && (
                      <>
                        <td>{result.reference[k].reference_m}</td>
                        <td>{result.reference[k].difference_mm.toFixed(2)}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3 className="subheading">
            Absolute plane deviations · inliers only
          </h3>
          <div className="metric-grid">
            {Object.entries(result.inlier_deviation_mm).map(([k, v]) => (
              <Metric
                key={k}
                label={k.toUpperCase()}
                value={v.toFixed(3) + " mm"}
              />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
