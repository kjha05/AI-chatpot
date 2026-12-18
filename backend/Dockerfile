# MediGuard AI backend — FastAPI + SQLAlchemy
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# tesseract enables OCR for scanned documents; libpq for psycopg; curl for healthchecks.
RUN apt-get update \
    && apt-get install -y --no-install-recommends tesseract-ocr libpq5 curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./
RUN pip install -r requirements.txt

COPY . .

RUN mkdir -p storage/documents logs \
    && useradd --create-home --uid 10001 mediguard \
    && chown -R mediguard:mediguard /app
USER mediguard

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD curl -fsS http://127.0.0.1:8000/api/v1/health || exit 1

# Migrations create the schema (and the pgvector extension on PostgreSQL);
# seeding is handled by the app on startup when SEED_DEMO_DATA=true.
CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers"]
