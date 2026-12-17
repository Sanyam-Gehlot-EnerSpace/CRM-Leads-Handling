# FILE: server/Dockerfile
# PURPOSE (plain English): Packages the Express backend API into a lightweight, non-root production container image.
# TECHNICAL NOTES: Uses Node 20 Alpine, installs only production dependencies via `npm ci --omit=dev`, and defines a `/api/health` HEALTHCHECK.

FROM node:20-alpine AS runtime

WORKDIR /app

# Install native build tools only if bcrypt falls back to compiling from source
RUN apk add --no-cache python3 make g++

COPY package*.json ./
RUN npm ci --omit=dev && apk del python3 make g++

COPY migrations ./migrations
COPY seeds ./seeds
COPY src ./src

ENV NODE_ENV=production
ENV PORT=4000

USER node

EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/api/health || exit 1

CMD ["node", "src/server.js"]
