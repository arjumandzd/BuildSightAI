
import numpy as np
from pathlib import Path
import random
from collections import Counter

# ---------------- CONFIGURATION ----------------

INPUT_DIR = Path("dataset/processed")
OUTPUT_DIR = Path("dataset/training")

POINTS_PER_SAMPLE = 4096
SAMPLES_PER_ROOM = 8
SEED = 42

random.seed(SEED)
np.random.seed(SEED)

# ---------------- FIND ROOMS ----------------

files = sorted(INPUT_DIR.glob("*.npz"))

if len(files) < 10:
    raise RuntimeError("Not enough processed rooms found.")

print(f"Found {len(files)} rooms.")

# Split by room to prevent data leakage
random.shuffle(files)

n = len(files)
train_end = int(n * 0.70)
val_end = int(n * 0.85)

splits = {
    "train": files[:train_end],
    "val": files[train_end:val_end],
    "test": files[val_end:]
}

# ---------------- PROCESS ROOMS ----------------

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

for split_name, room_files in splits.items():

    all_points = []
    all_labels = []
    room_ids = []

    print(f"\nPreparing {split_name}: {len(room_files)} rooms")

    for file_path in room_files:

        data = np.load(file_path)

        points = data["points"].astype(np.float32)
        labels = data["labels"].astype(np.int64)

        # XYZ coordinates and RGB colours
        xyz = points[:, :3]
        rgb = points[:, 3:6] / 255.0

        # Normalize coordinates around room centre
        centre = xyz.mean(axis=0)
        xyz = xyz - centre

        scale = np.max(np.linalg.norm(xyz, axis=1))
        if scale > 0:
            xyz = xyz / scale

        features = np.concatenate([xyz, rgb], axis=1)

        # Generate manageable samples
        for sample_index in range(SAMPLES_PER_ROOM):

            if len(features) >= POINTS_PER_SAMPLE:
                indices = np.random.choice(
                    len(features),
                    POINTS_PER_SAMPLE,
                    replace=False
                )
            else:
                indices = np.random.choice(
                    len(features),
                    POINTS_PER_SAMPLE,
                    replace=True
                )

            all_points.append(features[indices])
            all_labels.append(labels[indices])
            room_ids.append(file_path.stem)

        print(f"  Prepared {file_path.stem}")

    # Save split
    points_array = np.stack(all_points).astype(np.float32)
    labels_array = np.stack(all_labels).astype(np.int64)

    output_file = OUTPUT_DIR / f"{split_name}.npz"

    np.savez_compressed(
        output_file,
        points=points_array,
        labels=labels_array,
        room_ids=np.array(room_ids)
    )

    print(f"\nSaved: {output_file}")
    print("Samples:", len(points_array))
    print("Point shape:", points_array.shape)
    print("Label shape:", labels_array.shape)

    # Show class distribution
    counts = Counter(labels_array.flatten())
    print("Class distribution:", dict(sorted(counts.items())))

print("\n================================")
print("TRAINING DATA PREPARATION DONE!")
print("================================")
