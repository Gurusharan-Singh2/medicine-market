# One image for web, realtime, worker and the migrate/seed job (they share the monorepo code).
FROM node:22-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY apps/realtime/package.json apps/realtime/
COPY apps/worker/package.json apps/worker/
COPY packages/core/package.json packages/core/
COPY packages/database/package.json packages/database/
COPY packages/validation/package.json packages/validation/
RUN npm ci --no-audit --no-fund
COPY . .
ARG NEXT_PUBLIC_BRAND_NAME=Nearwell
ARG NEXT_PUBLIC_SITE_URL=http://localhost:3100
ENV NEXT_PUBLIC_BRAND_NAME=$NEXT_PUBLIC_BRAND_NAME NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
RUN npm run build -w @medical/web
ENV NODE_ENV=production
EXPOSE 3100 3101
CMD ["npm", "run", "start", "-w", "@medical/web"]
