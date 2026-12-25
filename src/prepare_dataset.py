
from pathlib import Path
import numpy as np
import csv

# Project paths
PROJECT = Path(__file__).resolve().parents[1]
DATASET = PROJECT / "dataset" / "raw" / "Stanford3dDataset_v1.2_Aligned_Version"
OUTPUT = PROJECT / "dataset" / "processed"

# S3DIS semantic classes and numerical labels
CLASSES = {
    "ceiling": 0,
    "floor": 1,
    "wall": 2,
    "beam": 3,
    "column": 4,
    "window": 5,
    "door": 6,
    "table": 7,
    "chair": 8,
    "sofa": 9,
    "bookcase": 10,
    "board": 11,
    "clutter": 12
}

# Start with Area 1. We will add the other areas after verification.
AREAS_TO_PROCESS = ["Area_1"]


def process_room(room_path):
    annotation_folder = room_path / "Annotations"

    if not annotation_folder.exists():
        return None

    all_points = []
    all_labels = []

    annotation_files = sorted(annotation_folder.glob("*.txt"))

    for file in annotation_files:
        category = file.stem.rsplit("_", 1)[0].lower()

        if category not in CLASSES:
            print(f"Skipping unknown category: {file.name}")
            continue

        try:
            data = np.loadtxt(file, dtype=np.float32, ndmin=2)

            if data.shape[1] != 6:
                print(f"Invalid format: {file.name}")
                continue

            if not np.isfinite(data).all():
                print(f"Invalid values: {file.name}")
                continue

            labels = np.full(
                len(data), CLASSES[category], dtype=np.uint8
            )

            all_points.append(data)
            all_labels.append(labels)

        except Exception as error:
            print(f"Error reading {file.name}: {error}")

    if not all_points:
        return None

    points = np.concatenate(all_points, axis=0)
    labels = np.concatenate(all_labels, axis=0)

    return points, labels


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)

    if not DATASET.exists():
        print("Dataset folder not found:", DATASET)
        return

    manifest = []
    total_rooms = 0
    total_points = 0

    for area_name in AREAS_TO_PROCESS:
        area_path = DATASET / area_name

        if not area_path.exists():
            print(f"Missing area: {area_name}")
            continue

        rooms = sorted(
            folder for folder in area_path.iterdir()
            if folder.is_dir()
        )

        print(f"\n========== {area_name} ==========")

        for index, room in enumerate(rooms, start=1):
            print(f"\n[{index}/{len(rooms)}] Processing {room.name}")

            result = process_room(room)

            if result is None:
                print("No usable annotations. Skipping.")
                continue

            points, labels = result

            output_file = OUTPUT / f"{area_name}_{room.name}.npz"

            np.savez_compressed(
                output_file,
                points=points,
                labels=labels,
                class_names=np.array(list(CLASSES.keys()))
            )

            point_count = len(points)
            total_rooms += 1
            total_points += point_count

            print(f"Saved: {output_file.name}")
            print(f"Points: {point_count:,}")

            manifest.append([
                area_name,
                room.name,
                point_count,
                str(output_file)
            ])

    manifest_file = OUTPUT / "manifest.csv"

    with open(manifest_file, "w", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(["area", "room", "point_count", "file"])
        writer.writerows(manifest)

    print("\n========== SUMMARY ==========")
    print(f"Rooms processed: {total_rooms}")
    print(f"Total points: {total_points:,}")
    print(f"Manifest saved: {manifest_file}")
    print("\nArea processing completed!")


if __name__ == "__main__":
    main()

