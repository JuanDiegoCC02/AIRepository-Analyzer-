# Deployment guide

## Architecture

- Only nginx is published. The backend and the database have no public port.
- The browser talks to a single origin (`/api`), so CORS is not involved.
- Only `/api/` is forwarded: the Django admin is **not** reachable from outside.
- Containers run as non-root users with all Linux capabilities dropped.

## Run it locally with Docker

```powershell
Copy-Item .env.docker.example .env     
docker compose up --build
```

Open http://localhost:8080. Stop with `Ctrl+C`; data stays in the `pgdata` volume.

Useful commands:

```powershell
docker compose logs -f backend
docker compose exec backend python manage.py createsuperuser
docker compose down            
docker compose down -v         
```

The first `up` runs the migrations automatically (`docker-entrypoint.sh`).

## Put it on a server

1. Buy/point a domain to the server and put a TLS (HTTPS) terminator in front of
   port 8080: Caddy, Traefik, a cloud load balancer, or nginx with Let's Encrypt.
   It must send `X-Forwarded-Proto: https` and `X-Forwarded-For`.
2. In `.env`:
   - `PRODUCTION=true`, `DEBUG=False`
   - `ALLOWED_HOSTS=analyzer.example.com,localhost,127.0.0.1,backend`
   - `NUM_PROXIES=2` (TLS proxy + nginx)
   - `CSRF_TRUSTED_ORIGINS=https://analyzer.example.com`
   - a new random `SECRET_KEY` and a strong `DB_PASSWORD`
3. `docker compose up -d --build`
4. Run `docker compose exec backend python manage.py check --deploy`.
5. Optionally set `ALLOW_REGISTRATION=false` once your users exist.

If the TLS proxy runs on the same machine, keep `WEB_BIND=127.0.0.1` so nothing
can reach nginx without HTTPS.

## Backups

```powershell
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' > backup.sql
```

Test restoring it on another machine before you need it.

## Known limits

- Throttles, the GitHub resources cache and the AI budget live in each process's
  memory, so the container runs **one** gunicorn worker (8 threads). Move the
  Django cache to Redis before raising `GUNICORN_WORKERS`.
- The refresh token is stored in `sessionStorage` (see the frontend README).
- Restarting the backend clears the in-memory throttle counters and caches.

## Continuous integration

`.github/workflows/ci.yml` runs on every push: backend `check`, pending
migrations check and tests against PostgreSQL, and frontend tests plus build.
