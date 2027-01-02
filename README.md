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

## API telemetry dan device (Day 4)

- `GET /api/devices` mengembalikan telemetry terakhir tiap device.
- `GET /api/devices/{device_id}/telemetry?limit=20` mengembalikan
  riwayat telemetry terbaru dulu. `limit` hanya 1-100, `device_id`
  hanya huruf, angka, `-`, dan `_` maksimal 64 karakter. Device tidak
  dikenal menjawab 404, input di luar aturan menjawab 422.
- Query memakai parameter SQL, bukan menempel input ke string query.

Bukti lokal 1 Januari 2027: pytest 9 passed, API mengembalikan
`sensor-001` dan 3 baris telemetry terbaru, `limit=0` menjawab 422,
device tidak dikenal menjawab 404.

## Dashboard terhubung API (Day 5)

Dashboard mengambil daftar device dari `GET /api/devices` dan riwayat
telemetry dari `GET /api/devices/{device_id}/telemetry?limit=20`.
KPI, tabel device, dan grafik suhu/kelembapan memakai data PostgreSQL
asli, diperbarui tiap 5 detik. Backend mengizinkan CORS hanya dari
dashboard lokal port 5500.

## Alert dan keamanan (Day 6)

Backend membuat alert saat suhu >= 32 C, kelembapan >= 85%, atau
baterai <= 20%. Alert aktif yang sama untuk device yang sama tidak
diduplikasi. Dashboard membaca `GET /api/alerts` dan tombol tandai
ditangani memanggil `POST /api/alerts/{id}/ack`. API memakai security
headers dan rate limit 120 request per menit per IP.

## Docker full-stack (Day 7)

Jalankan seluruh lab: docker compose --profile demo up -d --build

Service: Mosquitto 1883, PostgreSQL host 5433, FastAPI 8000, dashboard 5500, simulator pada profile demo. Backend dan simulator berjalan sebagai user non-root.

## Arsitektur dan demo (Day 8)

Alur data: simulator atau device mengirim telemetry JSON ke Mosquitto lewat MQTT, FastAPI memvalidasi dan menyimpan ke PostgreSQL, aturan alert dievaluasi di backend, lalu dashboard membaca API tiap 5 detik.

Demo lokal:

1. Salin .env.example menjadi .env dan ganti password lokal.
2. Jalankan docker compose --profile demo up -d --build
3. Buka dashboard di http://127.0.0.1:5500
4. API tersedia di http://127.0.0.1:8000/health dan http://127.0.0.1:8000/api/devices

Keamanan yang sudah diterapkan: validasi telemetry dan input API, SQL berparameter, CORS hanya dashboard lokal, security headers, rate limit, container backend dan simulator non-root, secret hanya di .env lokal, dan gitleaks pre-commit.

Hasil scan 2 Januari 2027: pip-audit tidak menemukan kerentanan dikenal pada dependency backend. Bandit memindai 276 baris kode backend dan simulator dengan 0 temuan medium dan 0 high.

Batasan jujur: MQTT masih anonim untuk lab lokal dan hanya bind 127.0.0.1. Sebelum dipakai di jaringan nyata, tambahkan autentikasi MQTT, TLS, dan API key.
