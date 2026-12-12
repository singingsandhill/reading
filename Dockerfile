# syntax=docker/dockerfile:1

# ---- 1) 빌드: 전체 의존성으로 웹(vite)과 서버(tsc)를 빌드한다 ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY shared ./shared
COPY server ./server
COPY web ./web
# 화면 스타일이 design-system/tokens.css를 불러온다(없으면 vite build가 실패한다).
COPY design-system ./design-system
RUN npm run build

# ---- 2) 운영용 의존성만(hono, @hono/node-server) ----
FROM node:22-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# ---- 3) 실행 이미지 ----
FROM node:22-alpine
# 운영 서버 여유 메모리가 작아서(잔여 약 258MiB) V8 힙을 192MB로 묶고, compose에서 컨테이너 한도를 256MB로 둔다.
ENV NODE_ENV=production \
    NODE_OPTIONS="--max-old-space-size=192" \
    PORT=8080 \
    BASE_PATH=/reading \
    DATA_DIR=/data \
    WEB_DIST=/app/web/dist
WORKDIR /app
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/web/dist ./web/dist
COPY package.json ./
# DB가 들어가는 /data는 비루트 사용자(node, uid 1000)가 쓸 수 있어야 한다.
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/reading/api/health || exit 1
CMD ["node", "--disable-warning=ExperimentalWarning", "dist/server/index.js"]
