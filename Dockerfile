# ---- 1. Build the React frontend ----
FROM node:22-alpine AS web
WORKDIR /web
COPY whish-course-frontend/package*.json ./
RUN npm ci
COPY whish-course-frontend/ ./
ARG VITE_SITE_NAME=Academy
ENV VITE_SITE_NAME=$VITE_SITE_NAME
RUN npm run build

# ---- 2. Runtime: one small Node process serves API + website ----
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production STATIC_DIR=/app/public DATA_DIR=/data PORT=5000
COPY whish-course-server/package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY whish-course-server/src ./src
COPY --from=web /web/dist ./public
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:5000/api/health || exit 1
CMD ["node", "--disable-warning=ExperimentalWarning", "src/index.js"]
