# SecureEdge Lab — Backend

> This is not Mazter's GitHub repo code; he rebuilds his own version.

Backend-first prototype, no frontend:

```text
Device simulator (Python)
  -> MQTT topic secureedge/devices/<device_id>/telemetry
  -> Eclipse Mosquitto broker (local lab, anonymous, localhost only)
  -> FastAPI backend (subscribes, validates, stores, alerts)
  -> PostgreSQL (Docker) / SQLite fallback (local tests)
  -> REST API: /health /devices /devices/{id}/telemetry[/latest] /alerts
```

## What's inside

| Path | Purpose |
| --- | --- |
| `simulator/device_simulator.py` | Publishes JSON telemetry every 5s |
| `mosquitto/mosquitto.conf` | Local-lab broker config |
| `backend/app/main.py` | FastAPI app + endpoints |
| `backend/app/ingest.py` | Validate + store one MQTT message |
| `backend/app/alerts.py` | Simple abnormal-value thresholds |
| `backend/app/mqtt_ingest.py` | MQTT subscriber wiring |
| `backend/tests/` | Ingestion + API tests (SQLite) |
| `docker-compose.yml` | Mosquitto + PostgreSQL + backend (+ optional simulator) |

Telemetry payload:

```json
{
  "device_id": "sensor-001",
  "temperature_c": 28.4,
  "humidity_pct": 71.2,
  "battery_pct": 96,
  "timestamp": "2026-12-22T12:30:00+00:00"
}
```

Alerts: temperature > 35C or < 5C, humidity > 90%, battery < 20%
(stored), plus `device_stale` when no telemetry arrives for
`STALE_AFTER_SECONDS` (default 30, computed from `last_seen`).

## Run it (Docker, on Mazter's laptop)

```powershell
Copy-Item .env.example .env   # then change POSTGRES_PASSWORD in .env
docker compose up --build -d
docker compose ps
```

Start the simulator either in Docker:

```powershell
docker compose --profile demo up -d simulator
docker compose logs -f simulator backend
```

…or directly with Python (broker port is on localhost):

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r simulator\requirements.txt
python simulator\device_simulator.py
```

Prove the broker receives data (second terminal):

```powershell
docker compose exec mosquitto mosquitto_sub -h localhost -t "secureedge/devices/+/telemetry" -v
```

Try the API:

```powershell
Invoke-RestMethod http://localhost:8000/health
Invoke-RestMethod http://localhost:8000/devices
Invoke-RestMethod http://localhost:8000/devices/sensor-001/telemetry/latest
Invoke-RestMethod "http://localhost:8000/devices/sensor-001/telemetry?limit=5"
Invoke-RestMethod http://localhost:8000/alerts
```

Interactive docs: http://localhost:8000/docs

Stop everything:

```powershell
docker compose --profile demo down
```

## Run backend + tests without Docker (SQLite fallback)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
python -m pytest -q
$env:MQTT_ENABLED = "false"
uvicorn app.main:app --reload
```

Simulator dry run (no broker needed):

```powershell
python simulator\device_simulator.py --dry-run --once
```

## What Mazter rebuilds himself

- **Day 2:** simulator + Mosquitto in Docker Compose; prove telemetry
  with `mosquitto_sub`; commit that himself.
- **Day 3:** FastAPI MQTT subscriber + PostgreSQL storage + `/health`
  and `/devices`; test with the simulator running; commit that himself.
- Later: device list/history polish (Day 4), device auth + audit log
  (Day 5), alerts (Day 6), CI/security scanning, TLS/hardening, cloud,
  local Ollama explanations, dashboard last.

## Security boundaries

- Anonymous MQTT is local-lab-only; ports bind to `127.0.0.1`.
- No real secrets in this prototype; `.env.example` values are examples.
- Do not expose Mosquitto, PostgreSQL, or this API to the public
  internet without authentication, TLS, and hardening first.
