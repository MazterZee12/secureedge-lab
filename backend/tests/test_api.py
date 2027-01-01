from datetime import datetime, timezone

from fastapi.testclient import TestClient

from app import main

client = TestClient(main.app)
NOW = datetime(2027, 1, 1, tzinfo=timezone.utc)


def test_list_devices(monkeypatch):
    monkeypatch.setattr(
        main,
        "list_devices",
        lambda: [
            {
                "device_id": "sensor-001",
                "temperature_c": 29.0,
                "humidity_pct": 77.4,
                "battery_pct": 93,
                "recorded_at": NOW,
            }
        ],
    )
    response = client.get("/api/devices")
    assert response.status_code == 200
    assert response.json()["devices"][0]["device_id"] == "sensor-001"


def test_device_telemetry_passes_limit(monkeypatch):
    seen = {}

    def fake(device_id, limit):
        seen["device_id"] = device_id
        seen["limit"] = limit
        return [
            {
                "id": 19,
                "device_id": device_id,
                "temperature_c": 29.0,
                "humidity_pct": 77.4,
                "battery_pct": 93,
                "recorded_at": NOW,
                "received_at": NOW,
            }
        ]

    monkeypatch.setattr(main, "list_device_telemetry", fake)
    response = client.get("/api/devices/sensor-001/telemetry?limit=3")
    assert response.status_code == 200
    assert seen == {"device_id": "sensor-001", "limit": 3}
    assert len(response.json()["telemetry"]) == 1


def test_limit_zero_rejected():
    response = client.get("/api/devices/sensor-001/telemetry?limit=0")
    assert response.status_code == 422


def test_limit_over_100_rejected():
    response = client.get("/api/devices/sensor-001/telemetry?limit=101")
    assert response.status_code == 422


def test_unknown_device_404(monkeypatch):
    monkeypatch.setattr(main, "list_device_telemetry", lambda device_id, limit: [])
    response = client.get("/api/devices/tidak-ada/telemetry")
    assert response.status_code == 404


def test_bad_device_id_rejected():
    response = client.get("/api/devices/sensor.001/telemetry")
    assert response.status_code == 422