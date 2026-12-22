# Hosting

Ada dua jalur hosting di project ini.

## 1. Frontend saja: GitHub Pages

File: `.github/workflows/pages.yml`

Workflow ini deploy folder `frontend/` ke GitHub Pages setiap ada push ke `main` yang mengubah frontend.

Aktifkan sekali di GitHub:

1. Buka repo -> **Settings** -> **Pages**.
2. **Build and deployment -> Source**: pilih **GitHub Actions**.
3. Push perubahan frontend ke `main`, atau jalankan workflow manual dari tab **Actions**.
4. URL hasilnya: `https://mazterzee12.github.io/secureedge-lab/`

GitHub Pages hanya untuk HTML/CSS/JavaScript. FastAPI, MQTT, dan PostgreSQL tidak jalan di sana.

Cara manual tanpa workflow juga bisa: upload satu `index.html` ke root repo, lalu Settings -> Pages -> Deploy from a branch -> `main` -> `/(root)`.

## 2. Full stack: satu VPS + Docker Compose + Caddy

File:

- `deploy/docker-compose.prod.yml`
- `deploy/Caddyfile`
- `deploy/.env.example`

Caddy menjadi pintu masuk HTTPS, menyajikan frontend, dan meneruskan `/api/*` ke FastAPI. Contoh: `/api/health`, `/api/devices`, `/api/alerts`.

Langkah di VPS:

1. Arahkan DNS domain/subdomain ke IP VPS.
2. Install Docker dan Docker Compose plugin.
3. Clone repo di VPS.
4. Salin `deploy/.env.example` menjadi `deploy/.env`.
5. Ganti `DOMAIN` dan `POSTGRES_PASSWORD` di `deploy/.env`.
6. Jalankan dari root repo:

```bash
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env up -d --build
```

7. Untuk demo simulator:

```bash
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env --profile demo up -d
```

8. Cek:

```bash
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env ps
curl https://DOMAIN_KAMU/api/health
```

## Keamanan hosting

- Jangan commit `deploy/.env` atau `.env` asli.
- PostgreSQL tidak dibuka ke publik.
- FastAPI hanya diakses lewat Caddy `/api/*`.
- MQTT saat ini masih anonymous untuk lab lokal, jadi port 1883 hanya bind ke localhost VPS. Jangan buka MQTT ke internet sebelum ada username/password dan TLS.
- Ganti semua password contoh sebelum online.
