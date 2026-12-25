import { useRef, useState } from "react";
import { send } from "../../api/scans";
import type { Fields, Scan } from "../../types/scan";
export function useScanUpload() {
  const [progress, set] = useState<number | null>(null);
  const [error, setError] = useState("");
  const cancel = useRef(() => {});
  async function upload(
    base: string,
    file: File,
    fields: Fields,
    done: (s: Scan) => void,
  ) {
    set(0);
    setError("");
    const task = send(base, file, fields, set);
    cancel.current = task.cancel;
    try {
      done(await task.result);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      set(null);
    }
  }
  return { progress, error, upload, cancel: () => cancel.current() };
}
