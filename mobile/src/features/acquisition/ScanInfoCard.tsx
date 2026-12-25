import { size } from "./fileChecks";
import type { Scan } from "../../types/scan";
export type Stats = Pick<
  Scan,
  "point_count" | "dimensions_m" | "has_color" | "file_size_bytes" | "warnings"
>;
export function ScanInfoCard({ info }: { info: Stats }) {
  const d = info.dimensions_m;
  return (
    <>
      <div className="card stats">
        <small>
          Points<strong>{info.point_count.toLocaleString()}</strong>
        </small>
        <small>
          File size<strong>{size(info.file_size_bytes)}</strong>
        </small>
        <small>
          Colour<strong>{info.has_color ? "RGB" : "No colour"}</strong>
        </small>
        <small className="wide">
          Width × depth × height
          <strong>
            {[d.width, d.depth, d.height].map((n) => n.toFixed(2)).join(" × ")}{" "}
            m
          </strong>
        </small>
      </div>
      {info.warnings.map((w) => (
        <p key={w} className="warning">
          {w}
        </p>
      ))}
    </>
  );
}
