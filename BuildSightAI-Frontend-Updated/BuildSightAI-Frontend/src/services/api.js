import { Capacitor } from "@capacitor/core";
import axios from "axios";

export const API_BASE_URL = (
  localStorage.getItem("buildsight.api") ||
  import.meta.env.VITE_API_BASE_URL ||
  "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const api = axios.create({ baseURL: API_BASE_URL, timeout: 120000 });

export function errorMessage(error) {
  const detail = error?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((item) => item.msg).join(", ");
  return (
    error?.message ||
    "Something went wrong. Check that the FastAPI backend is running."
  );
}

export const apiService = {
  history: () => api.get("/inspections").then((r) => r.data),
  analysis: (id, payload) =>
    api.post("/scans/" + id + "/analysis", payload).then((r) => r.data),
  health: () => api.get("/health").then((r) => r.data),
  getBuildings: () => api.get("/buildings").then((r) => r.data),
  createBuilding: (payload) =>
    api.post("/buildings", payload).then((r) => r.data),
  getBuilding: (id) => api.get(`/buildings/${id}`).then((r) => r.data),
  getScans: (buildingId) =>
    api.get(`/buildings/${buildingId}/scans`).then((r) => r.data),
  getScan: (id) => api.get(`/scans/${id}`).then((r) => r.data),
  uploadScan: (buildingId, file, progress) => {
    const form = new FormData();
    form.append("file", file);
    return api
      .post(`/buildings/${buildingId}/scans`, form, {
        timeout: 0,
        onUploadProgress: ({ loaded, total }) => {
          if (total) progress(Math.floor((100 * loaded) / total));
        },
      })
      .then((r) => r.data);
  },
  compareScans: (buildingId, payload) =>
    api
      .post(`/buildings/${buildingId}/inspections`, payload)
      .then((r) => r.data),
  getInspection: (id) => api.get(`/inspections/${id}`).then((r) => r.data),
  scanBlob: (id, signal) => binary("/scans/" + id + "/file", signal),
  report: (id) => binary("/inspections/" + id + "/report"),
};

async function binary(path, signal) {
  try {
    return (await api.get(path, { responseType: "blob", signal })).data;
  } catch (err) {
    if (err.response?.data instanceof Blob) {
      const text = await err.response.data.text();
      try {
        err.response.data = JSON.parse(text);
      } catch {
        /* HTTP status fallback */
      }
    }
    throw err;
  }
}

export async function downloadReport(id) {
  const blob = await apiService.report(id);
  const name = "buildsight-inspection-" + id + ".txt";
  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory, Encoding } =
      await import("@capacitor/filesystem");
    const { Share } = await import("@capacitor/share");
    const { uri } = await Filesystem.writeFile({
      path: name,
      directory: Directory.Cache,
      data: await blob.text(),
      encoding: Encoding.UTF8,
    });
    await Share.share({
      title: name,
      files: [uri],
      dialogTitle: "Save or share report",
    });
    return;
  }
  const link = document.createElement("a");
  link.download = name;
  link.href = URL.createObjectURL(blob);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
