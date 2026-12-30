FROM node:24-slim AS build
WORKDIR /game
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile && pnpm build

FROM node:24-slim
WORKDIR /game
ENV NODE_ENV=production HOST=0.0.0.0 PORT=2570 WEB_DIR=/game/web
COPY --from=build /game/apps/server/dist ./server
COPY --from=build /game/apps/client/dist ./web
USER node
EXPOSE 2570
HEALTHCHECK --interval=30s --timeout=4s CMD node -e "fetch('http://127.0.0.1:2570/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server/server.mjs"]
