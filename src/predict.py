
import os
import json
import argparse
import numpy as np
import open3d as o3d
import torch
import torch.nn as nn

# -----------------------------------------
# PATHS AND CONFIGURATION
# -----------------------------------------

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

MODEL_PATH = os.path.join(
    BASE_DIR, "models", "best_pointnet2.pth"
)

METADATA_PATH = os.path.join(
    BASE_DIR, "models", "buildsight_metadata.json"
)

OUTPUT_DIR = os.path.join(BASE_DIR, "outputs")

NUM_POINTS = 4096
NUM_CLASSES = 13

device = torch.device(
    "cuda" if torch.cuda.is_available() else "cpu"
)

os.makedirs(OUTPUT_DIR, exist_ok=True)


# -----------------------------------------
# CLASS COLOURS
# -----------------------------------------

COLORS = np.array([
    [0.9, 0.9, 0.2],   # ceiling
    [0.2, 0.8, 0.2],   # floor
    [0.8, 0.2, 0.2],   # wall
    [0.9, 0.5, 0.1],   # beam
    [0.6, 0.2, 0.8],   # column
    [0.1, 0.8, 0.9],   # window
    [0.2, 0.3, 0.9],   # door
    [0.9, 0.6, 0.6],   # table
    [0.4, 0.7, 0.9],   # chair
    [0.8, 0.4, 0.7],   # sofa
    [0.6, 0.5, 0.3],   # bookcase
    [0.3, 0.9, 0.6],   # board
    [0.6, 0.6, 0.6]    # clutter
])


# -----------------------------------------
# POINTNET++ FUNCTIONS
# -----------------------------------------

def farthest_point_sample(xyz, npoint):
    B, N, _ = xyz.shape

    centroids = torch.zeros(
        B, npoint, dtype=torch.long, device=xyz.device
    )
    distance = torch.full(
        (B, N), 1e10, device=xyz.device
    )

    farthest = torch.randint(
        0, N, (B,), device=xyz.device
    )
    batch = torch.arange(B, device=xyz.device)

    for i in range(npoint):
        centroids[:, i] = farthest
        centroid = xyz[batch, farthest].unsqueeze(1)

        dist = torch.sum((xyz - centroid) ** 2, dim=-1)
        distance = torch.minimum(distance, dist)
        farthest = torch.max(distance, dim=1)[1]

    return centroids


def index_points(points, idx):
    B = points.shape[0]

    batch = torch.arange(B, device=points.device)
    batch = batch.view(
        B, *([1] * (idx.ndim - 1))
    ).expand_as(idx)

    return points[batch, idx]


# -----------------------------------------
# SET ABSTRACTION
# -----------------------------------------

class SetAbstraction(nn.Module):

    def __init__(self, npoint, k, in_channels, mlp):
        super().__init__()

        self.npoint = npoint
        self.k = k

        layers = []
        last_channels = in_channels + 3

        for out_channels in mlp:
            layers.extend([
                nn.Conv2d(last_channels, out_channels, 1),
                nn.BatchNorm2d(out_channels),
                nn.ReLU(inplace=True)
            ])
            last_channels = out_channels

        self.mlp = nn.Sequential(*layers)

    def forward(self, xyz, features):
        B, N, _ = xyz.shape

        idx = farthest_point_sample(xyz, self.npoint)
        new_xyz = index_points(xyz, idx)

        distances = torch.cdist(new_xyz, xyz)
        k = min(self.k, N)

        knn_idx = distances.topk(
            k, dim=-1, largest=False
        )[1]

        grouped_xyz = index_points(xyz, knn_idx)
        relative_xyz = grouped_xyz - new_xyz.unsqueeze(2)

        grouped_features = index_points(features, knn_idx)

        combined = torch.cat(
            [relative_xyz, grouped_features], dim=-1
        ).permute(0, 3, 1, 2)

        new_features = self.mlp(combined)
        new_features = new_features.max(dim=-1)[0]
        new_features = new_features.transpose(1, 2)

        return new_xyz, new_features


# -----------------------------------------
# FEATURE PROPAGATION
# -----------------------------------------

class FeaturePropagation(nn.Module):

    def __init__(self, in_channels, mlp):
        super().__init__()

        layers = []
        last_channels = in_channels

        for out_channels in mlp:
            layers.extend([
                nn.Conv1d(last_channels, out_channels, 1),
                nn.BatchNorm1d(out_channels),
                nn.ReLU(inplace=True)
            ])
            last_channels = out_channels

        self.mlp = nn.Sequential(*layers)

    def forward(
        self, xyz_target, xyz_source,
        target_features, source_features
    ):
        distances = torch.cdist(xyz_target, xyz_source)
        k = min(3, xyz_source.shape[1])

        dists, idx = distances.topk(
            k, dim=-1, largest=False
        )

        weights = 1.0 / (dists + 1e-8)
        weights = weights / weights.sum(
            dim=-1, keepdim=True
        )

        interpolated = index_points(source_features, idx)
        interpolated = (
            interpolated * weights.unsqueeze(-1)
        ).sum(dim=2)

        if target_features is not None:
            interpolated = torch.cat(
                [interpolated, target_features], dim=-1
            )

        interpolated = interpolated.transpose(1, 2)

        return self.mlp(interpolated).transpose(1, 2)


# -----------------------------------------
# POINTNET++ MODEL
# -----------------------------------------

class PointNetPlusPlus(nn.Module):

    def __init__(self, num_classes=13):
        super().__init__()

        self.sa1 = SetAbstraction(
            512, 32, 3, [64, 64, 128]
        )
        self.sa2 = SetAbstraction(
            128, 32, 128, [128, 128, 256]
        )
        self.sa3 = SetAbstraction(
            32, 32, 256, [256, 512, 1024]
        )

        self.fp3 = FeaturePropagation(
            1280, [256, 256]
        )
        self.fp2 = FeaturePropagation(
            384, [128, 128]
        )
        self.fp1 = FeaturePropagation(
            131, [128, 128, 128]
        )

        self.classifier = nn.Sequential(
            nn.Conv1d(128, 128, 1),
            nn.BatchNorm1d(128),
            nn.ReLU(inplace=True),
            nn.Dropout(0.3),
            nn.Conv1d(128, num_classes, 1)
        )

    def forward(self, points):
        xyz = points[:, :, :3]
        rgb = points[:, :, 3:]

        xyz1, feat1 = self.sa1(xyz, rgb)
        xyz2, feat2 = self.sa2(xyz1, feat1)
        xyz3, feat3 = self.sa3(xyz2, feat2)

        feat2_up = self.fp3(
            xyz2, xyz3, feat2, feat3
        )
        feat1_up = self.fp2(
            xyz1, xyz2, feat1, feat2_up
        )
        feat0_up = self.fp1(
            xyz, xyz1, rgb, feat1_up
        )

        logits = self.classifier(
            feat0_up.transpose(1, 2)
        )

        return logits.transpose(1, 2)


# -----------------------------------------
# LOAD TRAINED MODEL
# -----------------------------------------

with open(METADATA_PATH, "r") as f:
    metadata = json.load(f)

class_mapping = metadata["class_mapping"]

model = PointNetPlusPlus(NUM_CLASSES).to(device)

model.load_state_dict(
    torch.load(MODEL_PATH, map_location=device)
)

model.eval()

print("BuildSight AI model loaded!")
print("Device:", device)


# -----------------------------------------
# POINT CLOUD PREPROCESSING
# -----------------------------------------


def prepare_point_cloud(file_path):

    cloud = o3d.io.read_point_cloud(file_path)

    points = np.asarray(cloud.points).astype(np.float32)

    if len(points) < NUM_POINTS:
        raise ValueError(
            f"Point cloud must contain at least {NUM_POINTS} points."
        )

    if cloud.has_colors():
        colors = np.asarray(cloud.colors).astype(np.float32)
    else:
        colors = np.full(
            (len(points), 3), 0.5, dtype=np.float32
        )

    # Match training preprocessing:
    # Normalize the entire room before sampling.

    center = points.mean(axis=0)
    xyz = points - center

    scale = np.max(np.linalg.norm(xyz, axis=1))

    if scale > 0:
        xyz = xyz / scale

    # Open3D normally stores RGB values between 0 and 1.
    if colors.max() > 1:
        colors = colors / 255.0

    features = np.concatenate(
        [xyz, colors], axis=1
    ).astype(np.float32)

    # Select 4096 points after normalization
    rng = np.random.default_rng(42)

    indices = rng.choice(
        len(features),
        NUM_POINTS,
        replace=False
    )

    selected_points = points[indices]
    selected_features = features[indices]

    return selected_points, selected_features

# -----------------------------------------
# PREDICTION
# -----------------------------------------


def predict(input_path):
    import os
    import json
    import numpy as np
    import open3d as o3d
    import torch

    print("Loading point cloud...")

    cloud = o3d.io.read_point_cloud(input_path)

    original_points = np.asarray(cloud.points).astype(np.float32)
    original_colors = np.asarray(cloud.colors).astype(np.float32)

    if len(original_points) < 4096:
        raise ValueError("Point cloud must contain at least 4096 points.")

    if len(original_colors) == 0:
        original_colors = np.ones_like(original_points) * 0.5

    if original_colors.max() > 1:
        original_colors = original_colors / 255.0

    # Normalize the entire room, matching training preprocessing
    xyz = original_points.copy()
    xyz = xyz - xyz.mean(axis=0)

    scale = np.max(np.linalg.norm(xyz, axis=1))
    xyz = xyz / (scale + 1e-8)

    features = np.concatenate([xyz, original_colors], axis=1)

    # Load trained model
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    model = PointNetPlusPlus(num_classes=13).to(device)

    checkpoint = torch.load(
        os.path.join("models", "best_pointnet2.pth"),
        map_location=device
    )

    model.load_state_dict(checkpoint)
    model.eval()

    predictions = []
    confidence = []

    total_points = len(features)
    print("Starting full-room prediction...")

    # Predict in chunks of 4096 points
    with torch.no_grad():
        for start in range(0, total_points, 4096):

            end = min(start + 4096, total_points)
            chunk = features[start:end]
            real_count = len(chunk)

            if real_count < 4096:
                extra_indices = np.random.choice(
                    real_count,
                    4096 - real_count,
                    replace=True
                )
                chunk = np.concatenate(
                    [chunk, chunk[extra_indices]],
                    axis=0
                )

            input_tensor = torch.tensor(
                chunk,
                dtype=torch.float32
            ).unsqueeze(0).to(device)

            output = model(input_tensor)

            probabilities = torch.softmax(output, dim=-1)
            chunk_confidence, chunk_predictions = torch.max(
                probabilities, dim=-1
            )

            predictions.extend(
                chunk_predictions[0][:real_count].cpu().numpy()
            )

            confidence.extend(
                chunk_confidence[0][:real_count].cpu().numpy()
            )

            print(
                f"Processed {end:,} / {total_points:,} points"
            )

    predictions = np.array(predictions)
    confidence = np.array(confidence)

    # Class names
    class_mapping = {
        0: "ceiling",
        1: "floor",
        2: "wall",
        3: "beam",
        4: "column",
        5: "window",
        6: "door",
        7: "table",
        8: "chair",
        9: "sofa",
        10: "bookcase",
        11: "board",
        12: "clutter"
    }

    # Class colours
    colors = {
        0: [1, 1, 0],
        1: [0, 1, 0],
        2: [1, 0, 0],
        3: [1, 0.5, 0],
        4: [0.5, 0, 1],
        5: [0, 1, 1],
        6: [0, 0, 1],
        7: [1, 0.4, 0.7],
        8: [0.4, 0.8, 1],
        9: [1, 0.5, 0.7],
        10: [0.6, 0.3, 0],
        11: [0.5, 1, 0.7],
        12: [0.5, 0.5, 0.5]
    }

    # Create classified point cloud
    classified_cloud = o3d.geometry.PointCloud()
    classified_cloud.points = o3d.utility.Vector3dVector(
        original_points
    )

    predicted_colors = np.array([
        colors[int(label)] for label in predictions
    ])

    classified_cloud.colors = o3d.utility.Vector3dVector(
        predicted_colors
    )

    os.makedirs("outputs", exist_ok=True)

    output_path = os.path.join(
        "outputs",
        "classified_building.ply"
    )

    o3d.io.write_point_cloud(output_path, classified_cloud)

    # Export prediction data
    np.savez_compressed(
        os.path.join("outputs", "predictions.npz"),
        points=original_points,
        predictions=predictions,
        confidence=confidence
    )

    # Generate class-wise summary
    summary = {}

    for class_id, class_name in class_mapping.items():

        mask = predictions == class_id

        if not np.any(mask):
            summary[class_name] = {
                "point_count": 0,
                "average_confidence": 0,
                "dimensions": None
            }
            continue

        component_points = original_points[mask]

        minimum = component_points.min(axis=0)
        maximum = component_points.max(axis=0)
        dimensions = maximum - minimum

        summary[class_name] = {
            "point_count": int(mask.sum()),
            "average_confidence": round(
                float(confidence[mask].mean()), 4
            ),
            "dimensions": {
                "x": round(float(dimensions[0]), 3),
                "y": round(float(dimensions[1]), 3),
                "z": round(float(dimensions[2]), 3)
            }
        }

    with open(
        os.path.join("outputs", "detection_summary.json"),
        "w"
    ) as file:
        json.dump(summary, file, indent=4)

    print("\nFULL ROOM DETECTION RESULTS")

    for class_id, class_name in class_mapping.items():
        count = int(np.sum(predictions == class_id))
        print(f"{class_name}: {count:,} points")

    print("\nTotal points classified:", len(predictions))
    print("Saved:", output_path)
    print("Prediction data and summary exported!")



# -----------------------------------------
# COMMAND LINE ENTRY
# -----------------------------------------

if __name__ == "__main__":

    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--input", required=True,
        help="Path to input PLY point cloud"
    )

    args = parser.parse_args()

    predict(args.input)
