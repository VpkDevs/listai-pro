# Production Dockerfile for ListAI Pro (Node.js 20 LTS slim)
FROM node:20-slim

WORKDIR /usr/src/app

# Install only production runtime dependencies (axios, sharp) cleanly from lockfile
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy application source (private docs/state excluded via .dockerignore)
COPY . .

# Prepare persistent state directory owned by non-root user
RUN mkdir -p /data/scratch /data/uploads /data/data && chown -R node:node /usr/src/app /data

EXPOSE 45900

ENV HOST=0.0.0.0
ENV PORT=45900
ENV NODE_ENV=production
ENV NO_OPEN_BROWSER=true

# [HARDENING] Persist app state (billing records + listing history) on a
# volume: all mutable state lives under LISTER_STATE_DIR. Mount a volume at
# /data or container recreates wipe customer paid status and listings.
ENV LISTER_STATE_DIR=/data
VOLUME ["/data"]

USER node

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 45900) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "start.js"]
