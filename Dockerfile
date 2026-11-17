FROM node:24-bookworm-slim AS build

WORKDIR /app

RUN corepack enable

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./

RUN pnpm install --frozen-lockfile

COPY . .

RUN pnpm build

WORKDIR /app/.output/server

RUN pnpm install --prod \
  --config.strict-dep-builds=false \
  --config.node-linker=hoisted \
  --config.package-import-method=copy \
  --config.store-dir=/app/.output/server/.pnpm-store

FROM node:24-bookworm-slim AS run

WORKDIR /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000

COPY --from=build /app/.output .output
COPY --from=build /app/drizzle drizzle

# Run as an unprivileged user
RUN addgroup --system --gid 1001 app \
    && adduser --system --uid 1001 --ingroup app app

RUN chown -R app:app /app

USER app

EXPOSE 3000

CMD ["node", ".output/server/index.mjs"]
