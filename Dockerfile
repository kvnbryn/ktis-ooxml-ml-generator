FROM node:22-bookworm-slim

# System packages for Python venv, native build tools, TLS & health checks
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-venv \
    python3-pip \
    curl \
    openssl \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*

ENV MPLBACKEND=Agg \
    NEXT_TELEMETRY_DISABLED=1

# Hugging Face Spaces runs containers as UID 1000
RUN id -u appuser >/dev/null 2>&1 || useradd -m -u 1000 appuser

WORKDIR /app

# 1. Install Node dependencies (keep devDependencies so prisma CLI & tsx work at boot)
COPY package.json package-lock.json ./
RUN npm ci

# 2. Generate Prisma Client
COPY prisma ./prisma
RUN npx prisma generate

# 3. Install Python ML dependencies in isolated virtualenv
COPY ml-service/requirements.txt ./ml-service/requirements.txt
RUN python3 -m venv /app/ml-service/.venv \
  && /app/ml-service/.venv/bin/pip install --no-cache-dir --upgrade pip \
  && /app/ml-service/.venv/bin/pip install --no-cache-dir -r /app/ml-service/requirements.txt

# 4. Copy application source, ML models/data/artifacts, and KTIS template
COPY . .

# 5. Build Next.js production bundle against temporary SQLite path
RUN DATABASE_URL="file:/tmp/build.db" npx prisma db push --skip-generate \
  && DATABASE_URL="file:/tmp/build.db" npm run build \
  && rm -f /tmp/build.db

# 6. Prepare runtime directories, normalize LF endings, and grant non-root ownership
RUN mkdir -p /app/storage/uploads /app/storage/generated /app/storage/templates /app/ml-service/artifacts /app/ml-service/models \
  && sed -i 's/\r$//' /app/docker/entrypoint.sh \
  && chmod +x /app/docker/entrypoint.sh \
  && chown -R 1000:1000 /app

ENV NODE_ENV=production \
    PORT=7860

USER 1000
EXPOSE 7860

CMD ["/app/docker/entrypoint.sh"]
