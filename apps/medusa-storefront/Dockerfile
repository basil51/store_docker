FROM node:20-bookworm-slim AS base

RUN corepack disable && npm install -g pnpm@10.12.4

FROM base AS deps

WORKDIR /server

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY .npmrc ./.npmrc
COPY apps/medusa/package.json apps/medusa/package.json
COPY apps/medusa-storefront/package.json apps/medusa-storefront/package.json

RUN /usr/local/bin/pnpm install --frozen-lockfile

FROM base AS runner

WORKDIR /server

ENV NODE_ENV=production

COPY --from=deps /server /server
COPY . .
RUN CI=true /usr/local/bin/pnpm install --frozen-lockfile

WORKDIR /server/apps/medusa-storefront

EXPOSE 8000

CMD ["sh", "-lc", "./node_modules/.bin/next build && ./node_modules/.bin/next start -p 8000"]