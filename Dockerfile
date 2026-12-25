# Used by docker-compose.yml. See "Getting started" in the README.
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY LICENSE BRANDING.md server.mjs drizzle.config.ts tsconfig.json ./
# For npm run db:push, register, reset-password and test-email.
COPY scripts ./scripts
COPY src ./src
# Uploaded files: a volume gets the owner of this folder.
RUN mkdir uploads && chown node:node uploads
ENV NPM_CONFIG_UPDATE_NOTIFIER=false
USER node
EXPOSE 3000
CMD ["node", "server.mjs"]
