FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Dependencies first: this layer is cached until requirements.txt changes.
COPY requirements.txt .
RUN pip install -r requirements.txt

COPY . .

# Windows checkouts may bring CRLF line endings, which would break the script.
RUN sed -i 's/\r$//' docker-entrypoint.sh

# The server never runs as root.
RUN useradd --system --uid 10001 --no-create-home app && chown -R app /app
USER app

EXPOSE 8000

# 127.0.0.1 and localhost must be in ALLOWED_HOSTS for this check to pass.
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=5 \
    CMD python -c "import sys, urllib.request; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/api/health/', timeout=4).status == 200 else 1)"

ENTRYPOINT ["sh", "docker-entrypoint.sh"]
