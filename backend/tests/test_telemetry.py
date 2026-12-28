import pytest
from pydantic import ValidationError

from app.telemetry import Telemetry


def test_valid_telemetry():
    item = Telemetry.model_validate(
        {
            "device_id": "sensor-001",
            "temperature_c": 28.4,
            "humidity_pct": 71.2,
            "battery_pct": 96,
            "timestamp": "2026-12-28T15:50:00+07:00",
        }
    )
    assert item.device_id == "sensor-001"


def test_rejects_impossible_humidity():
    with pytest.raises(ValidationError):
        Telemetry.model_validate(
            {
                "device_id": "sensor-001",
                "temperature_c": 28.4,
                "humidity_pct": 150,
                "battery_pct": 96,
                "timestamp": "2026-12-28T15:50:00+07:00",
            }
        )