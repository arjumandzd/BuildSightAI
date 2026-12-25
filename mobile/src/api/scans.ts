import type { Fields, Scan } from "../types/scan";
export function send(
  base: string,
  file: File,
  fields: Fields,
  progress: (n: number) => void,
) {
  const data = new FormData();
  data.append("file", file);
  Object.entries(fields).forEach(([k, v]) => data.append(k, v));
  const xhr = new XMLHttpRequest();
  const result = new Promise<Scan>((resolve, reject) => {
    xhr.open("POST", base + "/api/scans");
    xhr.responseType = "json";
    xhr.timeout = 600000;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) progress(Math.floor((e.loaded * 100) / e.total));
    };
    xhr.onload = () =>
      xhr.status === 201 && xhr.response?.scan_id
        ? resolve(xhr.response)
        : reject(
            Error(
              xhr.response?.error?.message ||
                "Upload failed (" + xhr.status + ").",
            ),
          );
    xhr.onerror = () =>
      reject(Error("Connection failed. Check Wi-Fi and API URL."));
    xhr.onabort = () => reject(Error("Upload cancelled."));
    xhr.ontimeout = () =>
      reject(Error("Upload timed out. Check your connection."));
    xhr.send(data);
  });
  return { result, cancel: () => xhr.abort() };
}
