# Stage 1: build the React frontend into dist/
FROM node:24-slim AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html tsconfig.json vite.config.ts ./
COPY frontend ./frontend
RUN npm run build

# Stage 2: FastAPI server that serves the API and the built frontend
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOST=0.0.0.0 \
    PORT=10000 \
    FORWARDED_ALLOW_IPS=*
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY run.py ./
COPY backend ./backend
COPY --from=web /app/dist ./dist
# Seed runtime: active HAR model bundle, legacy checkpoints and market cache.
# Render's free disk is not persistent, so every restart starts again from this seed.
COPY deploy/runtime-seed ./runtime
EXPOSE 10000
CMD ["python", "-B", "run.py"]
