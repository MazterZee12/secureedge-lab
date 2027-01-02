import os
from datetime import datetime

import psycopg
from psycopg.rows import dict_row
from pydantic import BaseModel, Field


class Telemetry(BaseModel):
    device_id: str = Field(min_length=1, max_length=64)
    temperature_c: float = Field(ge=-40, le=85)
    humidity_pct: float = Field(ge=0, le=100)
    battery_pct: int = Field(ge=0, le=100)
    timestamp: datetime


def database_url() -> str:
    url = os.getenv("DATABASE_URL", "")
    # Compose gives SQLAlchemy-style postgresql+psycopg://; psycopg wants postgresql://
    return url.replace("postgresql+psycopg://", "postgresql://", 1)


def init_db() -> None:
    with psycopg.connect(database_url()) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS telemetry (
                id BIGSERIAL PRIMARY KEY,
                device_id TEXT NOT NULL,
                temperature_c DOUBLE PRECISION NOT NULL,
                humidity_pct DOUBLE PRECISION NOT NULL,
                battery_pct INTEGER NOT NULL,
                recorded_at TIMESTAMPTZ NOT NULL,
                received_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS alerts (
                id BIGSERIAL PRIMARY KEY,
                device_id TEXT NOT NULL,
                rule TEXT NOT NULL,
                severity TEXT NOT NULL,
                title TEXT NOT NULL,
                detail TEXT NOT NULL,
                acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
            """
        )


def save_telemetry(item: Telemetry) -> None:
    with psycopg.connect(database_url()) as conn:
        conn.execute(
            """
            INSERT INTO telemetry
                (device_id, temperature_c, humidity_pct, battery_pct, recorded_at)
            VALUES (%s, %s, %s, %s, %s)
            """,
            (
                item.device_id,
                item.temperature_c,
                item.humidity_pct,
                item.battery_pct,
                item.timestamp,
            ),
        )

def list_devices() -> list[dict]:
    with psycopg.connect(database_url(), row_factory=dict_row) as conn:
        return conn.execute(
            """
            SELECT DISTINCT ON (device_id)
                device_id, temperature_c, humidity_pct, battery_pct, recorded_at
            FROM telemetry
            ORDER BY device_id, recorded_at DESC, id DESC
            """
        ).fetchall()


def list_device_telemetry(device_id: str, limit: int) -> list[dict]:
    with psycopg.connect(database_url(), row_factory=dict_row) as conn:
        return conn.execute(
            """
            SELECT id, device_id, temperature_c, humidity_pct, battery_pct,
                   recorded_at, received_at
            FROM telemetry
            WHERE device_id = %s
            ORDER BY recorded_at DESC, id DESC
            LIMIT %s
            """,
            (device_id, limit),
        ).fetchall()

ALERT_RULES = [
    ("high_temperature", "high", "Suhu tinggi",
     lambda t: t.temperature_c >= 32,
     lambda t: f"Suhu {t.temperature_c:.1f} C melewati batas 32 C."),
    ("high_humidity", "medium", "Kelembapan tinggi",
     lambda t: t.humidity_pct >= 85,
     lambda t: f"Kelembapan {t.humidity_pct:.1f}% melewati batas 85%."),
    ("low_battery", "medium", "Baterai rendah",
     lambda t: t.battery_pct <= 20,
     lambda t: f"Baterai {t.battery_pct}% di bawah batas 20%."),
]


def evaluate_alerts(item: Telemetry) -> int:
    created = 0
    with psycopg.connect(database_url()) as conn:
        for rule, severity, title, check, detail in ALERT_RULES:
            if not check(item):
                continue
            exists = conn.execute(
                """
                SELECT 1 FROM alerts
                WHERE device_id = %s AND rule = %s AND acknowledged = FALSE
                LIMIT 1
                """,
                (item.device_id, rule),
            ).fetchone()
            if exists:
                continue
            conn.execute(
                """
                INSERT INTO alerts (device_id, rule, severity, title, detail)
                VALUES (%s, %s, %s, %s, %s)
                """,
                (item.device_id, rule, severity, title, detail(item)),
            )
            created += 1
    return created


def list_alerts(limit: int = 50) -> list[dict]:
    with psycopg.connect(database_url(), row_factory=dict_row) as conn:
        return conn.execute(
            """
            SELECT id, device_id, rule, severity, title, detail,
                   acknowledged, created_at
            FROM alerts
            ORDER BY acknowledged ASC, created_at DESC, id DESC
            LIMIT %s
            """,
            (limit,),
        ).fetchall()


def acknowledge_alert(alert_id: int) -> bool:
    with psycopg.connect(database_url()) as conn:
        cur = conn.execute(
            "UPDATE alerts SET acknowledged = TRUE WHERE id = %s",
            (alert_id,),
        )
        return cur.rowcount > 0
