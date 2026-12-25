FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN VITE_RENTKEEP_MODE=railway npm run build
FROM node:24-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY backend ./backend
COPY netlify/functions ./netlify/functions
COPY src/domain.js ./src/domain.js
COPY scripts ./scripts
COPY railway-server.mjs ./
USER node
# Updates the database first. The app starts even if that fails, so an outage does
# not keep it down; /healthz still rejects a deployment with an outdated schema.
CMD ["sh","-c","node scripts/migrate.mjs; exec node railway-server.mjs"]
