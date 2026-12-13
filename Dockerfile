# --- Этап 1: сборка TypeScript ---
FROM node:22-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY tsconfig.json prisma.config.ts ./
COPY src ./src
RUN npm run build && cp src/prisma/contract.json dist/prisma/contract.json

# --- Этап 2: лёгкий образ для запуска ---
FROM node:22-alpine
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/assets ./assets
COPY --from=builder /app/src/prisma ./src/prisma
COPY prisma.config.ts ./
COPY migrations ./migrations

CMD ["node", "dist/index.js"]