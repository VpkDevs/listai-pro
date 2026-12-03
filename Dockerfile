FROM node:24-bookworm-slim

WORKDIR /usr/src/app
ENV NODE_ENV=production \
    PORT=45900 \
    LISTER_BIND_HOST=0.0.0.0 \
    LISTER_STATE_DIR=/data

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund \
    && mkdir -p /data \
    && chown node:node /data

COPY --chown=node:node *.js ./
COPY --chown=node:node lib/ ./lib/
COPY --chown=node:node public/ ./public/

USER node
VOLUME ["/data"]
EXPOSE 45900
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/health',{signal:AbortSignal.timeout(3000)}).then(r=>{if(!r.ok)process.exitCode=1}).catch(()=>{process.exitCode=1})"]
CMD ["node", "start.js"]
