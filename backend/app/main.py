import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Path, Query
from fastapi.middleware.cors import CORSMiddleware

from app.mqtt_client import start_mqtt
from app.telemetry import init_db, list_device_telemetry, list_devices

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