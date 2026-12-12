#!/bin/sh
# Applies pending migrations and starts the server.
# One worker with several threads on purpose: throttles, the GitHub resources
# cache and the AI budget live in each process's memory, so more workers would
# multiply every limit. Use a shared cache (Redis) before raising GUNICORN_WORKERS.
set -eu

python manage.py migrate --noinput

exec gunicorn config.wsgi:application \
    --bind 0.0.0.0:8000 \
    --workers "${GUNICORN_WORKERS:-1}" \
    --threads "${GUNICORN_THREADS:-8}" \
    --timeout "${GUNICORN_TIMEOUT:-300}" \
    --access-logfile - \
    --error-logfile -
