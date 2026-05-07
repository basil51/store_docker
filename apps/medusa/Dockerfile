FROM node:20-bookworm-slim AS base

ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH

RUN corepack enable

FROM base AS deps

WORKDIR /server

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/medusa/package.json apps/medusa/package.json
COPY apps/medusa-storefront/package.json apps/medusa-storefront/package.json

RUN pnpm install --frozen-lockfile

FROM base AS builder

WORKDIR /server

COPY --from=deps /server/node_modules ./node_modules
COPY . .

RUN pnpm --filter medusa build

FROM base AS runner

WORKDIR /server

ENV NODE_ENV=production

COPY --from=builder /server /server

WORKDIR /server/apps/medusa

EXPOSE 9000

CMD ["sh", "-lc", "pnpm build && pnpm start"]