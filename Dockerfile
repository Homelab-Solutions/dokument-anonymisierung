# DocShade – eigenständiges Image für die Veröffentlichung (lokaler Testbetrieb: Dockerfile.dev)
FROM mirror.gcr.io/library/node:20-bookworm-slim AS oberflaeche
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM mirror.gcr.io/library/node:20-bookworm-slim
LABEL org.opencontainers.image.source="https://github.com/Homelab-Solutions/dokument-anonymisierung"
RUN apt-get update \
 && apt-get install -y --no-install-recommends poppler-utils tesseract-ocr tesseract-ocr-deu gosu \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev
COPY backend/server.js ./
COPY backend/middleware ./middleware
COPY backend/routes ./routes
COPY backend/scripts ./scripts
COPY backend/utils ./utils
COPY db-scripts /app/db-scripts
# Die Skripte nennen den Datenbanknamen des Testbetriebs; im Image gilt stattdessen DB_NAME.
RUN sed -i -E '/^(CREATE DATABASE|USE )/d' /app/db-scripts/*.sql
COPY --from=oberflaeche /app/frontend/dist /app/frontend/dist
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod 755 /usr/local/bin/docker-entrypoint.sh
ENV NODE_ENV=production PORT=3004 DATA_DIR=/app/data
VOLUME /app/data
EXPOSE 3004
HEALTHCHECK --interval=60s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3004)+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "server.js"]
