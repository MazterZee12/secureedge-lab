# SecureEdge Lab

SecureEdge Lab adalah lab monitoring dan keamanan IoT:

`Device simulator -> MQTT/Mosquitto -> FastAPI -> PostgreSQL -> Dashboard + Alerts`

## Struktur

```text
secureedge-lab-full-project/
├── frontend/
│   ├── index.html
│   └── assets/
│       ├── css/style.css
│       └── js/app.js
├── backend/
│   ├── app/
│   ├── tests/
│   ├── Dockerfile
│   ├── requirements.txt
│   └── requirements-dev.txt
├── simulator/
│   ├── device_simulator.py
│   ├── Dockerfile
│   └── requirements.txt
├── mosquitto/
│   └── mosquitto.conf
├── docs/
│   ├── ARCHITECTURE.md
│   ├── BACKEND.md
│   ├── HOSTING.md
│   └── ROADMAP_14_DAYS.md
├── .github/workflows/
│   ├── ci.yml
│   └── pages.yml
├── deploy/
│   ├── Caddyfile
│   ├── docker-compose.prod.yml
│   └── .env.example
├── .env.example
├── .gitignore
├── docker-compose.yml
└── README.md
```

## Status

- Dashboard memakai gaya visual terinspirasi TailAdmin.
- Data dashboard saat ini masih simulasi, belum terhubung ke API asli.
- Stack backend dibangun dan dites bertahap selama MVP 14 hari.
- MQTT broker (Mosquitto) dan device simulator sudah berjalan lokal: simulator mengirim telemetry JSON tiap 5 detik ke topic `secureedge/devices/<device_id>/telemetry` dan terbukti diterima subscriber.

## Menjalankan simulator MQTT (Day 2)

-- ```powershell
docker compose up -d mosquitto
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r .\simulator\requirements.txt
.\.venv\Scripts\python.exe .\simulator\device_simulator.py --

## Menjalankan frontend saja

Buka `frontend/index.html` di browser, atau jalankan server lokal dari folder `frontend`.

## Menjalankan stack lokal

1. Salin `.env.example` menjadi `.env`.
2. Ganti password contoh di `.env`.
3. Jalankan Docker Compose dari folder root project.
4. Tes simulator, MQTT, API, database, dan alert satu per satu.

Detail backend ada di `docs/BACKEND.md`.


## Hosting

- Frontend: GitHub Pages lewat `.github/workflows/pages.yml`.
- Full stack: VPS + Docker Compose + Caddy lewat folder `deploy/`.
- Langkah lengkap ada di `docs/HOSTING.md`.

## MQTT ingestion ke PostgreSQL (Day 3B)

Backend FastAPI subscribe topic `secureedge/devices/+/telemetry`,
memvalidasi payload telemetry, lalu menyimpannya ke tabel `telemetry`
di PostgreSQL. Mosquitto dan PostgreSQL berjalan lewat Docker Compose;
PostgreSQL container dipetakan ke `127.0.0.1:5433` agar tidak bentrok
dengan PostgreSQL lokal. Bukti lokal 28 Desember 2026: 19 baris
telemetry `sensor-001` tersimpan dan `GET /health` menjawab `ok`.
