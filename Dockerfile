# CardCrawl: one container with the API, the built web app and the show database (built from data/source at image build).

# ── 1. Web app ──
FROM node:20-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

# ── 2. Runtime ──
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    RECORDCRAWL_DB=/app/data/recordcrawl.db WEB_DIST=/app/web/dist PORT=8080
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY api/ api/
COPY data/build_db.py data/
COPY data/source/ data/source/
# Fails the image build if any seed show is invalid (bad ZIP, state mismatch, bad dates, unknown category).
RUN python data/build_db.py && rm -rf data/source/zips.csv
COPY --from=web /web/dist web/dist
RUN useradd --create-home --uid 10001 app
USER app
EXPOSE 8080
CMD ["sh", "-c", "exec uvicorn api.main:app --host 0.0.0.0 --port ${PORT} --workers 1 --no-access-log --proxy-headers --forwarded-allow-ips='*'"]
