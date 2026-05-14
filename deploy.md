# Deployment Guide

This project does not need a long rewrite for the VPS.

Because your server is als o Ubuntu and the app is already running with Docker + Traefik locally, the production deployment is mainly:

1. switching local domains to the real domain
2. switching HTTP Traefik routes to HTTPS
3. preparing server-only env files and secrets
4. keeping database / Redis / MinIO private on the server
5. pulling the repo on the server and building there

After the first setup, later deployments should be short: `git pull` + `docker compose up -d --build`.

## Recommended Production URLs

- Storefront: `https://silkroad-tec.com`
- Admin: `https://admin.silkroad-tec.com`
- API: `https://api.silkroad-tec.com`
- Public media: `https://media.silkroad-tec.com`
- Optional MinIO console: `https://minio.silkroad-tec.com`

Recommendation:
Do not expose the MinIO console publicly unless you protect it with Traefik auth or server firewall rules.

## Important Differences From Local

Local phase-16 files are still local-oriented in a few places:

- `docker-compose.phase16.yml` uses `*.sparkco.localhost`
- it uses Traefik `web` entrypoint instead of HTTPS/TLS labels
- root `docker-compose.yml` publishes Postgres / Redis / MinIO ports to the host, which is fine locally but not recommended on a public server
- local Medusa env uses HTTP cookie overrides: `COOKIE_SECURE=false` and `COOKIE_SAME_SITE=lax`

For the VPS, those values must change.

## What To Do Here First

These are the steps to do in the repo on your local machine before pushing.

### 1. Keep local files for local use, add server-specific compose files

Recommended:

- keep `docker-compose.yml` for local development
- keep `docker-compose.phase16.yml` for local Traefik testing
- create a new server infra file, for example `docker-compose.server.yml`
- create a new app/Traefik server overlay, for example `docker-compose.deploy.yml`

Why:
The current root compose publishes local ports like `5433`, `6380`, `9100`, and `9101`. You usually do not want those exposed on a public VPS.

### 2. In the server compose, do not publish internal service ports publicly

For the server versions of the infra services:

- remove host `ports:` from `postgres`
- remove host `ports:` from `redis`
- remove host `ports:` from `minio`

Keep them only on the internal Docker network.

Only Traefik should be public on the VPS.

### 3. In the server deploy compose, change Traefik host rules to the real domain

Replace local hosts with production hosts:

- `store.sparkco.localhost` -> `silkroad-tec.com`
- `admin.store.sparkco.localhost` -> `admin.silkroad-tec.com`
- `api.store.sparkco.localhost` -> `api.silkroad-tec.com`
- `media.store.sparkco.localhost` -> `media.silkroad-tec.com`
- optional `minio.store.sparkco.localhost` -> `minio.silkroad-tec.com`

### 4. In the server deploy compose, switch Traefik routers from HTTP to HTTPS

Local uses `web`. Production should use `websecure` and TLS.

Recommended Traefik label pattern:

```yaml
labels:
  - traefik.enable=true
  - traefik.docker.network=traefik
  - traefik.http.routers.storefront.rule=Host(`silkroad-tec.com`) || Host(`www.silkroad-tec.com`)
  - traefik.http.routers.storefront.entrypoints=websecure
  - traefik.http.routers.storefront.tls=true
  - traefik.http.routers.storefront.tls.certresolver=letsencrypt
  - traefik.http.services.storefront.loadbalancer.server.port=8000
```

Apply the same pattern to:

- storefront
- admin router
- api router
- media router
- optional minio console router

Important:
Replace `letsencrypt` with your real Traefik certificate resolver name if your server uses a different resolver name.

### 5. Remove local-only container host mapping from the server deploy file

Local storefront currently has:

```yaml
extra_hosts:
  - "media.store.sparkco.localhost:host-gateway"
```

Do not keep that exact line on the server.

If needed, use the production media host instead:

```yaml
extra_hosts:
  - "media.silkroad-tec.com:host-gateway"
```

Use that only if the storefront container cannot resolve/fetch the public media domain from inside Docker.

### 6. Prepare server-only Medusa env values

Create the VPS Medusa env from `apps/medusa/.env.production.template`.

Recommended production values:

```env
MEDUSA_ADMIN_ONBOARDING_TYPE=nextjs
STORE_CORS=https://silkroad-tec.com
ADMIN_CORS=https://admin.silkroad-tec.com,https://api.silkroad-tec.com
AUTH_CORS=https://silkroad-tec.com,https://admin.silkroad-tec.com,https://api.silkroad-tec.com
REDIS_URL=redis://redis:6379
DATABASE_SSL=false
JWT_SECRET=<new-production-secret>
COOKIE_SECRET=<new-production-secret>
COOKIE_SECURE=true
COOKIE_SAME_SITE=none
DATABASE_URL=postgresql://medusa:<strong-db-password>@postgres:5432/medusa?sslmode=disable
MEDUSA_ADMIN_ONBOARDING_NEXTJS_DIRECTORY=/server/apps/medusa-storefront
S3_ENDPOINT=http://minio:9000
S3_FILE_URL=https://media.silkroad-tec.com/medusa
S3_ACCESS_KEY_ID=<server-minio-user>
S3_SECRET_ACCESS_KEY=<server-minio-password>
S3_BUCKET=medusa
S3_REGION=us-east-1
STOREFRONT_URL=https://silkroad-tec.com
STOREFRONT_REVALIDATE_SECRET=<new-secret>
STRIPE_API_KEY=<prod-or-live-key-if-used>
STRIPE_WEBHOOK_SECRET=<prod-or-live-secret-if-used>
PAYPAL_CLIENT_ID=<prod-or-live-id-if-used>
PAYPAL_CLIENT_SECRET=<prod-or-live-secret-if-used>
PAYPAL_ENVIRONMENT=live
PAYPAL_AUTO_CAPTURE=true
```

Notes:

- If Postgres stays in Docker on the same VPS, `DATABASE_SSL=false` is fine.
- Do not reuse local secrets for production.
- If the current local `.env.production` contains real keys you used for testing, rotate them before final deployment.

### 7. Prepare server-only storefront env values

Create the VPS storefront env from `apps/medusa-storefront/.env.production.template`.

Recommended production values:

```env
MEDUSA_BACKEND_URL=http://medusa:9000
NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY=<publishable-key>
NEXT_PUBLIC_BASE_URL=https://silkroad-tec.com
NEXT_PUBLIC_DEFAULT_REGION=us
NEXT_PUBLIC_STRIPE_KEY=<prod-or-live-public-key-if-used>
NEXT_PUBLIC_PAYPAL_CLIENT_ID=<prod-or-live-id-if-used>
REVALIDATE_SECRET=<same-secret-used-by-backend-flow-if-needed>
NEXT_IMAGE_REMOTE_PATTERNS=https://media.silkroad-tec.com/medusa
```

Notes:

- `MEDUSA_BACKEND_URL` stays internal as `http://medusa:9000`
- `NEXT_PUBLIC_BASE_URL` must be the public storefront domain
- `NEXT_IMAGE_REMOTE_PATTERNS` must point to the public media domain

### 8. Decide whether the server will start with fresh data or with local data

You have two choices.

Option A: migrate local data to the server

- restore PostgreSQL from local to server
- copy MinIO bucket objects to the server
- keep the existing admin user, catalog, publishable key, and uploaded media

Option B: start fresh on the server

- deploy empty DB + MinIO
- run migrations
- create admin user
- create or retrieve a publishable API key
- upload catalog/media again or seed data again

If you want the server to look exactly like local now, Option A is better.

### 9. Commit and push only safe files

Commit and push:

- `deploy.md`
- server compose files if you create them
- `.env.production.template` updates only if needed

Do not commit:

- real server `.env.production`
- real production secrets
- database dumps containing sensitive real data unless you intentionally keep them private and encrypted

## What To Do On GitHub

Current status:

- the repo has test workflows only
- there is no deployment workflow yet
- the VPS will build the containers from source after `git pull`

### GitHub checklist

1. Push the final deployment branch or merge it into your deploy branch/main branch.
2. Keep the real VPS env files out of GitHub.
3. If the repo is private, prepare one of these for the VPS:
   - SSH deploy key
   - GitHub personal access token
4. Optional but recommended: create a release tag before the first VPS deploy.
5. Optional later: add GHCR or GitHub Actions deployment automation. It is not required for the first deploy.

### Important GitHub note

Right now, GitHub is only your source of truth for code.

There is no existing pipeline here that will automatically deploy to the VPS, so the deployment steps will be run manually on the server.

## What To Do On The Server

These are the actual VPS steps.

### 1. DNS

Point these records to the VPS public IP:

- `silkroad-tec.com`
- `www.silkroad-tec.com` (optional)
- `admin.silkroad-tec.com`
- `api.silkroad-tec.com`
- `media.silkroad-tec.com`
- optional `minio.silkroad-tec.com`

### 2. Basic server packages

Install at least:

- Docker Engine
- Docker Compose plugin
- Git
- UFW or your firewall tool

### 3. Firewall

Open only what you need:

- `22/tcp` for SSH
- `80/tcp` for HTTP -> HTTPS challenge/redirect
- `443/tcp` for HTTPS

Do not expose:

- Postgres host port
- Redis host port
- MinIO API host port
- MinIO console host port

unless you intentionally protect them.

### 4. Traefik

Make sure Traefik is already running on the VPS and:

- attached to external Docker network `traefik`
- listening on `web` and `websecure`
- configured with Let's Encrypt or your TLS certificates
- using the same resolver name you referenced in your compose labels

### 5. Clone the repo

Example:

```bash
cd /opt
git clone <your-repo-url> silkroad-tec
cd silkroad-tec
```

### 6. Create the external Docker network if Traefik expects it

```bash
docker network create traefik
```

If it already exists, Docker will tell you and you can continue.

### 7. Add the real server env files

Create on the server only:

- `.env` at the repo root for Docker Compose infrastructure variables
- `apps/medusa/.env.production`
- `apps/medusa-storefront/.env.production`

Do not download them from GitHub if they contain real secrets.

The root `.env` is the correct place for Compose-level values such as:

- `COMPOSE_PROJECT_NAME`
- `POSTGRES_USER`
- `POSTGRES_PASSWORD`
- `POSTGRES_DB`
- `MINIO_ROOT_USER`
- `MINIO_ROOT_PASSWORD`

The app-specific runtime secrets stay in `apps/medusa/.env.production` and `apps/medusa-storefront/.env.production`.

For repeat deploys from the repo root, you can use:

```bash
pnpm run deploy:config
pnpm run deploy:server
pnpm run deploy:storefront
```

### 8. Start the stack

If you created server-specific compose files, the command should look like this:

```bash
pnpm run deploy:server
```

If your server deploy still uses the current project split, make sure the command includes both the base infra file and the server deploy overlay.

### 9. If the database is fresh, do one-time bootstrap tasks

Create the admin user:

```bash
docker compose --env-file .env -f docker-compose.server.yml -f docker-compose.deploy.yml exec medusa pnpm exec medusa user -e admin@silkroad-tec.com -p '<strong-password>'
```

Then:

- log into the admin
- create or verify the publishable API key
- put that key into `apps/medusa-storefront/.env.production`
- restart storefront

Restart example:

```bash
pnpm run deploy:storefront
```

### 10. If you want the same local data on the server

Restore PostgreSQL data and MinIO media.

Typical flow:

1. export local DB with `pg_dump`
2. import into server Postgres with `psql`
3. copy the `medusa` bucket contents from local MinIO to server MinIO

After that, restart the app containers.

### 11. Validation checklist

Open and verify:

- `https://silkroad-tec.com`
- `https://admin.silkroad-tec.com/app/login`
- `https://api.silkroad-tec.com/store/locales`
- one real product image under `https://media.silkroad-tec.com/medusa/...`

Also verify:

- admin login works
- old product images load
- newly uploaded product images load
- storefront images are served from the production media host
- Traefik issued valid TLS certificates

## First Deploy Order

Recommended order:

1. prepare server compose files locally
2. prepare env values locally
3. push code to GitHub
4. point DNS to the VPS
5. prepare Traefik on the VPS
6. clone/pull repo on the VPS
7. add real env files on the VPS
8. start the stack on the VPS
9. if DB is fresh, create admin user and publishable key
10. verify storefront, admin, API, and media URLs

## After The First Deploy

Normal update flow should be short:

```bash
cd /opt/silkroad-tec
git pull
pnpm run deploy:server
```

## Summary

You do not need long work on the VPS.

The real work is mostly one-time deployment setup:

- real domain
- HTTPS Traefik labels
- production env values
- private internal ports
- server secrets

After that, the server deployment should be straightforward.