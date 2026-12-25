
import numpy as np
from pathlib import Path
import csv

DATASET_DIR = Path("dataset/processed")

# Find the processed room files
files = sorted(DATASET_DIR.glob("*.npz"))

print(f"\nTotal processed rooms: {len(files)}")

if not files:
    raise FileNotFoundError("No .npz files found!")

# Inspect the first room
file_path = files[0]
print(f"\nInspecting: {file_path.name}")

data = np.load(file_path)

print("\nStored arrays:")
for key in data.files:
    array = data[key]
    print(f"{key}: shape={array.shape}, dtype={array.dtype}")

    if array.size > 0 and array.ndim == 1:
        values, counts = np.unique(array, return_counts=True)
        if len(values) <= 20:
            print("  Unique values:", dict(zip(values.tolist(), counts.tolist())))

# Inspect the manifest
manifest = DATASET_DIR / "manifest.csv"

if manifest.exists():
    with open(manifest, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    print(f"\nManifest entries: {len(rows)}")
    if rows:
        print("First entry:", rows[0])

print("\nDataset inspection complete!")
