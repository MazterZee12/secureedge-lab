import json
import os
import random
import time
from datetime import datetime, timezone

import paho.mqtt.client as mqtt

MQTT_HOST = os.getenv("MQTT_HOST", "localhost")
MQTT_PORT = int(os.getenv("MQTT_PORT", "1883"))
DEVICE_ID = os.getenv("DEVICE_ID", "sensor-001")
INTERVAL = float(os.getenv("PUBLISH_INTERVAL_SECONDS", "5"))
TOPIC = f"secureedge/devices/{DEVICE_ID}/telemetry"


def make_payload():
    return {
        "device_id": DEVICE_ID,
        "temperature_c": round(random.uniform(27.0, 31.0), 1),
        "humidity_pct": round(random.uniform(65.0, 80.0), 1),
        "battery_pct": random.randint(90, 100),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


def main():
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    client.connect(MQTT_HOST, MQTT_PORT, keepalive=60)
    client.loop_start()
    print(f"Publishing to {TOPIC} every {INTERVAL} seconds. Ctrl+C to stop.")
    try:
        while True:
            payload = make_payload()
            result = client.publish(TOPIC, json.dumps(payload), qos=1)
            result.wait_for_publish()
            print(json.dumps(payload))
            time.sleep(INTERVAL)
    except KeyboardInterrupt:
        print("Stopped.")
    finally:
        client.loop_stop()
        client.disconnect()


if __name__ == "__main__":
    main()