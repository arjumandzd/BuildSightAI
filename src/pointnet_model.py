
import torch
import torch.nn as nn
import torch.nn.functional as F


class PointNetSegmentation(nn.Module):
    def __init__(self, num_classes=13):
        super().__init__()

        self.conv1 = nn.Conv1d(6, 64, 1)
        self.conv2 = nn.Conv1d(64, 128, 1)
        self.conv3 = nn.Conv1d(128, 256, 1)

        self.bn1 = nn.BatchNorm1d(64)
        self.bn2 = nn.BatchNorm1d(128)
        self.bn3 = nn.BatchNorm1d(256)

        self.conv4 = nn.Conv1d(704, 256, 1)
        self.conv5 = nn.Conv1d(256, 128, 1)
        self.conv6 = nn.Conv1d(128, num_classes, 1)

        self.bn4 = nn.BatchNorm1d(256)
        self.bn5 = nn.BatchNorm1d(128)

    def forward(self, points):
        # Input: (batch, points, 6)
        x = points.transpose(1, 2)

        x1 = F.relu(self.bn1(self.conv1(x)))
        x2 = F.relu(self.bn2(self.conv2(x1)))
        x3 = F.relu(self.bn3(self.conv3(x2)))

        global_feature = torch.max(x3, dim=2, keepdim=True)[0]
        global_feature = global_feature.expand(-1, -1, x.shape[2])

        features = torch.cat([x1, x2, x3, global_feature], dim=1)

        x = F.relu(self.bn4(self.conv4(features)))
        x = F.relu(self.bn5(self.conv5(x)))
        x = self.conv6(x)

        return x.transpose(1, 2)


if __name__ == "__main__":
    model = PointNetSegmentation()
    sample = torch.randn(2, 4096, 6)
    output = model(sample)

    print("Model created successfully!")
    print("Input shape:", sample.shape)
    print("Output shape:", output.shape)
