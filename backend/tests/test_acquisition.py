from uuid import uuid4
import numpy as np
import open3d as o3d
import pytest
from fastapi.testclient import TestClient
from app import config
from app.main import app
from app.modules.acquisition.storage import get_scan_metadata, get_scan_path
from scripts.make_sample_room import room

client = TestClient(app)


@pytest.fixture(autouse=True)
def isolated(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "SCAN_ROOT", tmp_path / "scans")


def post(data, name="room.ply", **fields):
    return client.post("/api/scans", files={"file": (name, data)},
                       data={"building_id":"B1", "scan_name":"Office", **fields})


def ply(count=1000, extra="", mesh=False):
    face = "element face 1\nproperty list uchar int vertex_indices\n" if mesh else ""
    return (f"ply\nformat ascii 1.0\nelement vertex {count}\n"
            f"property float x\nproperty float y\nproperty float z\n{extra}{face}end_header\n"
            + "1 2 3\n"*count + ("3 0 1 2\n" if mesh else "")).encode()


@pytest.mark.parametrize("axis", ["Y", "Z"])
@pytest.mark.parametrize("fmt", ["ply", "pcd"])
def test_roundtrip(tmp_path, axis, fmt):
    src = tmp_path / f"source.{fmt}"
    assert o3d.io.write_point_cloud(str(src), room(axis))
    result = post(src.read_bytes(), "../../source."+fmt, source_up_axis=axis)
    assert result.status_code == 201
    meta = result.json()
    assert meta["dimensions_m"] == {"width":5, "depth":4, "height":3}
    assert meta["has_color"] and meta["warnings"] == []
    uid = meta["scan_id"]
    path = get_scan_path(uid)
    assert path.parent.parent == config.SCAN_ROOT
    assert (path.parent / f"original.{fmt}").read_bytes() == src.read_bytes()
    url = "/api/scans/" + uid
    assert client.get(url).json() == get_scan_metadata(uid).model_dump(mode="json") == meta
    raw = client.get(url+"/file").content
    header, body = raw.split(b"end_header\n", 1)
    assert b"binary_little_endian" in header and len(body) == 15*60000
    restored = o3d.io.read_point_cloud(str(path))
    np.testing.assert_allclose(restored.points, room().points, atol=1e-6)
    np.testing.assert_allclose(restored.colors, room().colors, atol=1/255)


def test_invalid_points_and_grey():
    data = ply(1002, mesh=True).replace(b"1 2 3", b"nan 0 0", 1).replace(b"1 2 3", b"0 inf 0", 1)
    meta = post(data).json()
    assert meta["removed_invalid_points"] == 2 and meta["point_count"] == 1000
    assert not meta["has_color"] and meta["source_up_axis"] == "Y"
    assert len(meta["warnings"]) == 6
    cloud = o3d.io.read_point_cloud(str(get_scan_path(meta["scan_id"])))
    np.testing.assert_allclose(np.asarray(cloud.colors), 128/255)
    assert meta["bounds"]["min"] == [1,-3,2]


@pytest.mark.parametrize("data,name,code", [
    (b"", "a.ply", "empty"), (ply(0), "a.ply","empty"),
    (ply(999),"a.ply","too_few_points"), (ply(),"a.txt","extension"),
    (ply(),"a.pcd","corrupt"), (b"bad","a.ply","corrupt"),
    (ply()[:-500],"a.ply","corrupt"),
    (ply().replace(b"float x",b"float u"),"a.ply","missing_xyz"),
    (ply(extra="property float f_dc_0\n"),"a.ply","splat")])
def test_reject(data, name, code):
    response = post(data,name)
    assert response.status_code in (400,422)
    assert response.json()["error"]["code"] == code
    assert not list(config.SCAN_ROOT.glob("*"))


def test_limits(monkeypatch):
    monkeypatch.setattr(config, "MAX_BYTES", 32)
    assert post(ply()).status_code == 413
    assert post(ply(),source_up_axis="X").status_code == 422
    assert post(ply(),building_id=" ").status_code == 422
    assert client.get(f"/api/scans/{uuid4()}").status_code == 404
    assert client.get("/api/health", headers={"Origin":"https://localhost"}).headers[
        "access-control-allow-origin"] == "https://localhost"
