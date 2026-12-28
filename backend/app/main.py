import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.mqtt_client import start_mqtt
from app.telemetry import init_db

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


@app.get("/health")
def health():
    return {"status": "ok"}