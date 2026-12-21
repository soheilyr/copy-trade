
# =========================
# Dependencies
# =========================
FROM node:22-alpine AS deps

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci

# =========================
# Build
# =========================
FROM node:22-alpine AS builder

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

RUN apk add --no-cache openssl

# Generate Prisma Client
RUN npx prisma generate

# Build NestJS
RUN npm run build

# =========================
# Production dependencies
# =========================
FROM node:22-alpine AS prod-deps

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci --omit=dev

# =========================
# Production runner
# =========================
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

RUN apk add --no-cache openssl

# Production dependencies, including Prisma CLI
COPY --from=prod-deps /app/node_modules ./node_modules

# NestJS build
COPY --from=builder /app/dist ./dist

# Prisma generated client
COPY --from=builder /app/generated ./generated

# Prisma schema and migrations
COPY --from=builder /app/prisma ./prisma

# Prisma 7 configuration
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts

COPY package.json ./

RUN chown -R node:node /app

USER node

EXPOSE 3000

CMD ["node", "dist/main.js"]
