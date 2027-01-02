from fastapi.testclient import TestClient

import app.main as main

client = TestClient(main.app)


def test_list_alerts(monkeypatch):
    monkeypatch.setattr(main, "list_alerts", lambda limit: [{"id": 1, "title": "Suhu tinggi"}])
    response = client.get("/api/alerts")
    assert response.status_code == 200
    assert response.json()["alerts"][0]["title"] == "Suhu tinggi"
    assert response.headers["x-content-type-options"] == "nosniff"


def test_ack_alert(monkeypatch):
    monkeypatch.setattr(main, "acknowledge_alert", lambda alert_id: True)
    response = client.post("/api/alerts/1/ack")
    assert response.status_code == 200
    assert response.json()["status"] == "acknowledged"


def test_ack_unknown_alert(monkeypatch):
    monkeypatch.setattr(main, "acknowledge_alert", lambda alert_id: False)
    assert client.post("/api/alerts/999/ack").status_code == 404
