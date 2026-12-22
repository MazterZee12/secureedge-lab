# Architecture

```text
IoT device simulator
        |
        | MQTT telemetry
        v
Eclipse Mosquitto
        |
        v
FastAPI ingestion + validation + alert rules
        |
        v
PostgreSQL
        |
        v
Dashboard API -> HTML/CSS/JavaScript dashboard
```

Komponen keamanan MVP: validasi input, API key/auth, rate limiting, secret hanya di `.env`, database tidak dibuka ke publik, MQTT memakai kredensial dan TLS saat online.
