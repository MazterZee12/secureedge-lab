import logging
from contextlib import asynccontextmanager

import time
from collections import defaultdict, deque

from fastapi import FastAPI, HTTPException, Path, Query, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from app.mqtt_client import start_mqtt
from app.telemetry import (
    acknowledge_alert,
    init_db,
    list_alerts,
    list_device_telemetry,
    list_devices,
)

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    client = start_mqtt()
    yield
    if client is not None:
        client.loop_stop()
        client.disconnect()


app = FastAPI(title="SecureEdge Lab API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:5500", "http://localhost:5500"],
    allow_methods=["GET"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/api/devices")
def devices():
    return {"devices": list_devices()}


@app.get("/api/devices/{device_id}/telemetry")
def device_telemetry(
    device_id: str = Path(pattern=r"^[A-Za-z0-9_-]+$", max_length=64),
    limit: int = Query(default=20, ge=1, le=100),
):
    rows = list_device_telemetry(device_id, limit)
    if not rows:
        raise HTTPException(status_code=404, detail="device not found")
    return {"device_id": device_id, "telemetry": rows}

_hits: dict[str, deque] = defaultdict(deque)


@app.middleware("http")
async def security_and_rate_limit(request: Request, call_next):
    now = time.monotonic()
    ip = request.client.host if request.client else "unknown"
    hits = _hits[ip]
    while hits and now - hits[0] > 60:
        hits.popleft()
    if len(hits) >= 120:
        return JSONResponse({"detail": "rate limit exceeded"}, status_code=429)
    hits.append(now)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


@app.get("/api/alerts")
def alerts(limit: int = Query(default=50, ge=1, le=100)):
    return {"alerts": list_alerts(limit)}


@app.post("/api/alerts/{alert_id}/ack")
def ack_alert(alert_id: int = Path(ge=1)):
    if not acknowledge_alert(alert_id):
        raise HTTPException(status_code=404, detail="alert not found")
    return {"status": "acknowledged", "id": alert_id}
