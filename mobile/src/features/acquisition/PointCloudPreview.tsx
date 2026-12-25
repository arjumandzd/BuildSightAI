import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RotateCcw } from "lucide-react";
import type { Axis } from "../../types/scan";
import type { Stats } from "./ScanInfoCard";
import { get } from "../../api/client";

export default function PointCloudPreview({
  base,
  id,
  file,
  axis,
  report,
}: {
  base: string;
  id?: string;
  file?: File;
  axis: Axis;
  report: (s: Stats) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const reset = useRef(() => {});
  const [status, set] = useState("Loading points…");
  const [sampled, sample] = useState(false);
  useEffect(() => {
    const el = host.current!;
    const controller = new AbortController();
    const worker = new Worker(new URL("./preview.worker.ts", import.meta.url), {
      type: "module",
    });
    let cleanup = () => {};
    const fail = (msg: string) => {
      if (!controller.signal.aborted) set("Preview unavailable. " + msg);
    };
    worker.onerror = () => fail("Could not load point data.");
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if (data.error) {
        fail(data.error);
        return;
      }
      if (!id) report(data.info);
      sample(data.info.point_count > 500000);
      try {
        const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        el.appendChild(renderer.domElement);
        const geometry = new T.BufferGeometry();
        geometry.setAttribute(
          "position",
          new T.BufferAttribute(
            data.points.subarray(0, data.info.point_count * 3),
            3,
          ),
        );
        if (data.colors)
          geometry.setAttribute(
            "color",
            new T.BufferAttribute(
              data.colors.subarray(0, data.info.point_count * 3),
              3,
            ),
          );
        geometry.center();
        geometry.computeBoundingSphere();
        const radius = geometry.boundingSphere!.radius || 1;
        const scene = new T.Scene();
        const material = new T.PointsMaterial({
          size: 2,
          sizeAttenuation: false,
          vertexColors: !!data.colors,
          color: data.colors ? 0xffffff : 0x999999,
        });
        scene.add(new T.Points(geometry, material));
        const camera = new T.PerspectiveCamera(
          50,
          1,
          radius / 1000,
          radius * 100,
        );
        camera.up.set(0, 0, 1);
        const controls = new OrbitControls(camera, renderer.domElement);
        controls.minDistance = radius * 0.03;
        controls.maxDistance = radius * 20;
        const draw = () => renderer.render(scene, camera);
        controls.addEventListener("change", draw);
        const resize = () => {
          camera.aspect = el.clientWidth / el.clientHeight;
          camera.updateProjectionMatrix();
          renderer.setSize(el.clientWidth, el.clientHeight);
          draw();
        };
        resize();
        reset.current = () => {
          camera.position
            .set(1, -1.6, 1.1)
            .setLength((2.7 * radius) / Math.min(1, camera.aspect));
          controls.target.set(0, 0, 0);
          controls.update();
          draw();
        };
        reset.current();
        const observer = new ResizeObserver(resize);
        observer.observe(el);
        cleanup = () => {
          observer.disconnect();
          controls.dispose();
          geometry.dispose();
          material.dispose();
          renderer.dispose();
          renderer.domElement.remove();
        };
        set("");
      } catch {
        fail("Enable WebGL to view the scan.");
      }
    };
    async function start() {
      const input =
        file ||
        new File(
          [
            await (
              await get(base, "scans/" + id + "/file", controller.signal)
            ).blob(),
          ],
          "processed.ply",
        );
      if (!controller.signal.aborted) worker.postMessage({ file: input, axis });
    }
    start().catch((e) => fail(e.message));
    return () => {
      controller.abort();
      worker.terminate();
      cleanup();
    };
  }, [base, file, id, axis, report]);
  return (
    <section className="viewer">
      <div ref={host} className="canvas" />
      {status ? (
        <p role="status">{status}</p>
      ) : (
        <>
          <button
            className="reset"
            aria-label="Reset camera"
            onClick={() => reset.current()}
          >
            <RotateCcw size={18} />
          </button>
          <small>
            Drag to orbit · Pinch to zoom{sampled ? " · 500,000 shown" : ""}
          </small>
        </>
      )}
    </section>
  );
}
