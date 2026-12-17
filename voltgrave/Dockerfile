# Builds the game and its server into one image. The server serves both.
FROM node:22-slim AS build
WORKDIR /app
COPY . .
RUN npm ci && npm run build && npm run build:server && npm prune --omit=dev

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./
COPY --from=build /app/apps/server/package.json ./apps/server/
COPY --from=build /app/apps/server/dist ./apps/server/dist
COPY --from=build /app/apps/client/dist ./apps/client/dist
USER node
EXPOSE 2567
CMD ["node", "apps/server/dist/server.js"]
