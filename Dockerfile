FROM node:24-bookworm-slim AS build

WORKDIR /app

RUN corepack enable

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./

RUN pnpm install --frozen-lockfile

COPY . .

RUN pnpm build

RUN rm -rf /app/node_modules \
  && pnpm install --prod --frozen-lockfile --ignore-scripts \
    --config.strict-dep-builds=false \
    --config.node-linker=hoisted \
  && rm -rf /app/.output/server/node_modules

FROM node:24-bookworm-slim AS run

WORKDIR /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000

# Run as an unprivileged user
RUN addgroup --system --gid 1001 app \
    && adduser --system --uid 1001 --ingroup app app

COPY --chown=app:app --from=build /app/.output .output
COPY --chown=app:app --from=build /app/node_modules node_modules
COPY --chown=app:app --from=build /app/drizzle drizzle

USER app

EXPOSE 3000

CMD ["node", ".output/server/index.mjs"]
