export type Axis = "Y" | "Z";
export interface Fields {
  building_id: string;
  scan_name: string;
  source_up_axis: Axis;
  device: string;
  source_app: string;
}
export interface Scan extends Fields {
  scan_id: string;
  uploaded_at: string;
  original_filename: string;
  original_format: "ply" | "pcd";
  file_size_bytes: number;
  point_count: number;
  removed_invalid_points: number;
  has_color: boolean;
  has_normals: boolean;
  units: "m";
  up_axis: "Z";
  bounds: { min: number[]; max: number[] };
  dimensions_m: { width: number; depth: number; height: number };
  warnings: string[];
}
