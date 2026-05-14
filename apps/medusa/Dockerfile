FROM node:20-bookworm-slim AS base

ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH

RUN corepack enable

FROM base AS deps

WORKDIR /server

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY .npmrc ./.npmrc
COPY apps/medusa/package.json apps/medusa/package.json
COPY apps/medusa-storefront/package.json apps/medusa-storefront/package.json

RUN pnpm install --frozen-lockfile

FROM base AS runner

ENV NODE_ENV=production

WORKDIR /server

COPY --from=deps /server /server
COPY . .

EXPOSE 9000

CMD ["sh", "-lc", "cd /server/apps/medusa && if [ ! -f .medusa/server/public/admin/index.html ]; then /server/node_modules/.bin/medusa build; fi && pnpm start"]