import { Capacitor } from "@capacitor/core";
export const initialURL =
  localStorage.getItem("api") ||
  import.meta.env.VITE_API_URL ||
  (Capacitor.isNativePlatform()
    ? "http://10.0.2.2:8000"
    : "http://127.0.0.1:8000");
export async function get(base: string, path: string, signal: AbortSignal) {
  const response = await fetch(base + "/api/" + path, { signal });
  if (!response.ok)
    throw Error(
      (await response.json()).error?.message || "Could not reach the server.",
    );
  return response;
}
