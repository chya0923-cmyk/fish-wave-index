# FWI live service image.
# Build from the REPOSITORY ROOT so backend/ data/ and public/ are in context:
#   docker build -f live_service/Dockerfile -t fwi-live .
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PORT=8080 \
    REFRESH_SECONDS=300

WORKDIR /app

# Dependencies first so code edits do not invalidate the pip layer.
COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir -r /app/backend/requirements.txt

# Same code, same history: the index is computed by the pipeline modules, not
# by a second implementation. data/raw holds the tracked CSV history, public/
# the last published snapshot (so the service answers before its first run).
COPY backend /app/backend
COPY data /app/data
COPY public /app/public
COPY live_service /app/live_service

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import urllib.request,sys; \
r=urllib.request.urlopen('http://127.0.0.1:8080/v1/health', timeout=4); \
sys.exit(0 if r.status==200 else 1)"

CMD ["python", "/app/live_service/server.py"]
