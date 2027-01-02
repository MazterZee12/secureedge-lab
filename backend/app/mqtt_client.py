import json
import logging
import os

import paho.mqtt.client as mqtt
from pydantic import ValidationError

from app.telemetry import Telemetry, evaluate_alerts, save_telemetry

logger = logging.getLogger(__name__)
TOPIC = "secureedge/devices/+/telemetry"


def on_connect(client, userdata, flags, reason_code, properties):
    logger.info("MQTT connected, subscribing to %s", TOPIC)
    client.subscribe(TOPIC, qos=1)


def on_message(client, userdata, message):
    try:
        payload = json.loads(message.payload.decode("utf-8"))
        item = Telemetry.model_validate(payload)
    except (UnicodeDecodeError, json.JSONDecodeError, ValidationError) as exc:
        logger.warning("Rejected telemetry on %s: %s", message.topic, exc)
        return
    save_telemetry(item)
    evaluate_alerts(item)
    logger.info("Stored telemetry from %s", item.device_id)


def start_mqtt() -> mqtt.Client | None:
    if os.getenv("MQTT_ENABLED", "false").lower() != "true":
        logger.info("MQTT disabled")
        return None
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    client.on_connect = on_connect
    client.on_message = on_message
    client.connect(os.getenv("MQTT_HOST", "localhost"), int(os.getenv("MQTT_PORT", "1883")))
    client.loop_start()
    return client
