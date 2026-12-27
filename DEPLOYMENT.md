# Deployment & CI/CD Guide

This repository uses a two-stage release workflow modeled on `paullaster/qsell`: **build and verify once on `release`, deploy manually to a selected GitHub Environment**.

## Branch & Release Flow

1. Open a pull request into `release`. **Release build pipeline** (`.github/workflows/ci-cd.yml`) runs against a fresh PostgreSQL 18 container:
   - Installs exact dependencies with `bun install --frozen-lockfile`.
   - Applies migrations via `bun run db:migrate` **twice** to confirm idempotency.
   - Runs TypeScript typechecking (`bun run lint`).
   - Runs a production build (`bun run build`).
2. Merging to `release` re-runs validation and pushes two immutable GHCR images tagged with the commit SHA (it does **not** auto-deploy):
   - `ghcr.io/<owner>/<repo>:sha-<commit-sha>` (Next.js standalone `runner`)
   - `ghcr.io/<owner>/<repo>:migrator-<commit-sha>` (one-shot `migrator` + system-admin bootstrap)
3. Deploy from GitHub Actions → **Deploy release to instance** (`.github/workflows/deploy-instance.yml`) on branch `release`. Choose the target Environment (e.g. `production`) and optionally a 40-character `release_sha` (defaults to the newest successful `release` build).

## GitHub Environment Configuration

Create one GitHub Environment per installation (e.g. `production`) and add reviewer protection if desired.

### Environment Variables

| Variable | Purpose |
| --- | --- |
| `DEPLOY_HOST` | Server hostname or IP (bare host, no port) |
| `DEPLOY_SSH_PORT` | Optional SSH port (blank uses `22`) |
| `DEPLOY_USER` | Dedicated SSH deploy user with Docker access |
| `DEPLOY_PATH` | Absolute install directory (e.g. `/opt/mathare-north`) |
| `COMPOSE_PROJECT_NAME` | Unique lowercase Compose project name (e.g. `mathare-north`) |
| `PUBLIC_DOMAIN` | Public domain name served by host Nginx |
| `EDGE_HTTP_PORT` | Unused loopback TCP port forwarded by Nginx to Caddy (e.g. `8080`) |
| `GHCR_USERNAME` | GitHub username authorized to pull GHCR images |

### Environment Secrets

| Secret | Purpose |
| --- | --- |
| `DEPLOY_SSH_PRIVATE_KEY` | Dedicated passphrase-less Ed25519 deploy key |
| `DEPLOY_KNOWN_HOSTS` | Pinned host key line (`ssh-keyscan -p <port> <host>`) |
| `GHCR_READ_TOKEN` | Only for private packages: classic token with `read:packages` |

## Server Files (Never Stored in GitHub Actions)

Create both files inside `$DEPLOY_PATH` with mode `600`:

- `$DEPLOY_PATH/secrets/postgres_password` — raw PostgreSQL password (single line).
- `$DEPLOY_PATH/.env.runtime` — runtime config copied from `.env.example`, including:
  - `SQL_HOST=db` (enforced by deploy workflow so each instance uses its private Compose Postgres service)
  - `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD` (matching `secrets/postgres_password`)
  - `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` (same as `SQL_USER` / `SQL_PASSWORD` on single-role Compose installs)
  - `SYSTEM_ADMIN_EMAIL`, `SYSTEM_ADMIN_PASSWORD` (min 12 chars), `SYSTEM_ADMIN_NAME` — automatically synchronized via `scripts/bootstrap-system-admin.ts` during deploy
  - `APP_URL=https://<PUBLIC_DOMAIN>`
  - Payment gateway & SMTP credentials as needed (see `.env.example`). Without them the site is live but shows no donate buttons.

## Host Nginx & Rollback

- On first deploy, the workflow writes `$DEPLOY_PATH/deploy/nginx/<instance>.conf`. Include that file inside your domain's HTTPS `server {}` block, run `nginx -t`, and reload Nginx.
- On every deploy, `.env.deploy` is backed up to `.env.deploy.previous`. Migrations run **before** the app container is replaced; if the new `app` container fails its health check (`http://127.0.0.1:3000/`), the workflow automatically rolls back to the previous images.
- Keep all future SQL migrations in `drizzle/` **backward-compatible** (never edit an applied migration — the runner verifies SHA-256 checksums and rejects drift).

## Payments

A contribution is `pending` until M-Pesa (STK query) or PayPal (order capture) confirms it; only confirmed ones count or get receipts.
Schedule reconciliation for callbacks or browser returns that never arrived:

```cron
*/5 * * * * cd <deploy-path> && docker compose --env-file .env.deploy -f compose.production.yaml --profile ops run --rm migrate ./node_modules/.bin/tsx scripts/reconcile-payments.ts
```

With `ALLOW_SANDBOX_PAYMENTS=true` the site shows a test-mode notice. Before going live, set live keys,
`MPESA_ENV=production`, `PAYPAL_MODE=live`, remove `ALLOW_SANDBOX_PAYMENTS`, then clear test records:

```sql
DELETE FROM donations WHERE gateway_mode = 'sandbox';
UPDATE campaigns c SET
  raised_usd_cents = COALESCE((SELECT sum(amount_usd_cents) FROM donations d WHERE d.campaign_id = c.id AND d.status = 'completed'), 0),
  donor_count = (SELECT count(*) FROM donations d WHERE d.campaign_id = c.id AND d.status = 'completed'),
  status = CASE WHEN status = 'funded' THEN 'active' ELSE status END;
```

Recurring giving and Google Pay are not offered: neither has a way to collect money yet. Never run `db:seed` against a real installation.

## Backups

Schedule `scripts/backup-instance.sh <deploy-path>` via cron/systemd (optionally set `BACKUP_REMOTE` for off-host `rsync`).
