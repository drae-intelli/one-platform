````markdown
# Intellibus Platform — Environment & Deployment Guide
Version: v1.0 (Draft)  
Last Updated: 2026-02-16

This guide defines environment setup, configuration, and deployment conventions for the Intellibus Platform stack:
- **Frontend:** Next.js (apps/web)
- **Backend:** Self-hosted server (apps/server) with tRPC
- **Database:** Postgres (Supabase)
- **ORM:** Drizzle
- **Package Manager:** Bun
- **Monorepo:** Turborepo

---

## 1. Environments

### 1.1 Supported Environments
- **local** — developer workstation
- **staging** — pre-production validation
- **production** — live operations

### 1.2 Environment Parity Requirements (Normative)
- Staging and production MUST use separate databases and secrets.
- Migrations MUST be applied via the same process in all environments.
- Only environment variables may differ between environments (no code changes).

---

## 2. Repo Setup (Local)

### 2.1 Prerequisites
- Bun installed
- Supabase project provisioned (for local you can use:
  - Supabase hosted project, or
  - a local Postgres instance if preferred)

### 2.2 Install & Boot (Canonical)
From repo root:

1) Install dependencies
```bash
bun install
````

2. Run database migrations (via `packages/db`)

```bash
bun run db:migrate
```

3. Seed baseline data (optional but recommended)

```bash
bun run db:seed
```

4. Start dev processes

```bash
bun run dev
```

**Acceptance condition:** web and server start without errors and connect to the configured database.

---

## 3. Environment Variables

### 3.1 File Conventions

* `apps/web/.env.local` — local-only config for Next
* `apps/server/.env.local` — local-only config for API/server
* `packages/db/.env.local` — optional (only if db scripts are run from package scope)

**Rule:** `.env*` files MUST NOT be committed.

### 3.2 Shared Required Variables (Canonical)

These should exist wherever needed (web/server/db scripts).

#### Database

* `DATABASE_URL`
  Postgres connection string used by Drizzle migrations and runtime.

#### Auth (Better Auth)

* `AUTH_SECRET`
  Secret used for token/session signing.

> Note: The exact Better Auth variable set depends on your provider configuration. Keep all auth-related env vars in a dedicated section and mirror them between server and web if required.

#### App URLs

* `WEB_URL`
  e.g., `http://localhost:3000` (local), `https://staging.example.com` (staging), `https://app.example.com` (prod)
* `API_URL`
  e.g., `http://localhost:3001` (local) if server is separate

#### Email (Notifications)

* `EMAIL_PROVIDER` (if applicable)
* `EMAIL_FROM`
* `EMAIL_API_KEY` / provider-specific secrets

### 3.3 Supabase Variables (If Used Client-Side)

Only include these in `apps/web` if the browser needs direct Supabase access:

* `NEXT_PUBLIC_SUPABASE_URL`
* `NEXT_PUBLIC_SUPABASE_ANON_KEY`

**Security Rule:** Service role keys MUST NOT be exposed to the browser.

### 3.4 Optional Operational Variables

* `NODE_ENV` (`development` | `production`)
* `LOG_LEVEL` (`debug` | `info` | `warn` | `error`)
* `SENTRY_DSN` (optional)

---

## 4. Database Management

### 4.1 Migration Policy (Normative)

* Schema changes MUST be made through migrations.
* Migrations MUST be applied before starting server in staging/production.
* Rollbacks are permitted only if a tested down-migration exists.

### 4.2 Recommended Commands (Examples)

Your project should expose these scripts at repo root (names may differ):

* Create migration

```bash
bun run db:generate
```

* Apply migrations

```bash
bun run db:migrate
```

* Seed

```bash
bun run db:seed
```

### 4.3 Supabase Notes

* Ensure the database uses standard Postgres extensions required by your schema.
* Use Supabase backups and point-in-time recovery policies for production.

---

## 5. Running in Development

### 5.1 Process Model

Typical dev model:

* `apps/web` runs Next dev server
* `apps/server` runs API server (tRPC)
* Both read env vars from their respective `.env.local`

### 5.2 Common Health Checks

* Web can load and call tRPC endpoints.
* API can connect to DB and run a trivial query.
* Auth flow can create a session.
* A protected endpoint denies access when logged out.

---

## 6. Deployment Topology

### 6.1 Canonical Deployment Layout

* **Vercel:** deploy `apps/web` (Next.js)
* **Server Host:** deploy `apps/server` to a Node-capable runtime (examples: Fly.io, Render, Railway, ECS, etc.)
* **Supabase:** Postgres hosting

This separation matches the stack configuration (`--backend self`) and avoids coupling API runtime to Next serverless constraints.

### 6.2 Alternative Topology (Optional)

If you later decide to run the API inside Next (e.g., Next route handlers / server actions):

* The backend can be deployed on Vercel as well.
* This requires restructuring so the API runtime is compatible with Vercel’s execution model.

---

## 7. Deploying `apps/web` to Vercel

### 7.1 Vercel Project Settings

* **Root Directory:** `apps/web`
* **Install Command:** `bun install`
* **Build Command:** `bun run build`
* **Output:** Next.js default

### 7.2 Environment Variables on Vercel

Configure these in the Vercel dashboard (staging/prod separately):

* `WEB_URL` (the Vercel domain)
* `API_URL` (the server host URL)
* `AUTH_SECRET` (if required by web runtime)
* `NEXT_PUBLIC_*` variables as needed (only non-sensitive)

**Rule:** Vercel environment variables must match the names expected by code and shared schema assumptions.

### 7.3 Build Verification

Deployment is valid when:

* Web loads successfully.
* Auth pages load without runtime env errors.
* tRPC calls route to `API_URL` and return expected results.

---

## 8. Deploying `apps/server` (Self-Hosted)

### 8.1 Requirements

* Node runtime compatible with your server package
* Ability to set environment variables securely
* Ability to run migrations (either as a one-off job or CI step)

### 8.2 Required Environment Variables (Minimum)

* `DATABASE_URL`
* `AUTH_SECRET`
* `WEB_URL` (for CORS / redirects)
* `API_URL` (if used internally)
* Email variables (if notifications are enabled server-side)

### 8.3 CORS & Origin Policy (Normative)

The server MUST:

* Allow requests from `WEB_URL`
* Reject unknown origins in production unless explicitly whitelisted

### 8.4 Production Startup Checklist

* [ ] Migrations applied
* [ ] Seed applied (only if needed; avoid seeding production test data)
* [ ] Health endpoint returns OK
* [ ] Auth endpoints function
* [ ] Audit logging is enabled
* [ ] Logging level set appropriately

---

## 9. CI/CD (Recommended Minimum)

### 9.1 Pull Request Checks

* Typecheck
* Lint
* Unit tests (where applicable)
* Migration generation does not drift unexpectedly (policy-based)

### 9.2 Deployment Gates

* Staging deploy required before production deploy
* Migration step required as part of deployment pipeline

---

## 10. Secrets & Security Practices (Normative)

* Secrets MUST be stored only in:

  * local `.env.local` files (developer machine) and
  * deployment secret managers (Vercel env settings, server host secrets)
* Secrets MUST NOT be logged.
* Use separate auth secrets per environment.
* Restrict access to `people.health` data using functional-area permissions.

---

## 11. Troubleshooting Matrix

### 11.1 “Cannot connect to database”

* Verify `DATABASE_URL`
* Confirm Supabase project is reachable (IP/network policies)
* Confirm SSL mode settings if required by host

### 11.2 “tRPC calls fail from web”

* Confirm `API_URL` is correct
* Confirm CORS allows `WEB_URL`
* Confirm server is reachable publicly

### 11.3 “Auth not persisting session”

* Verify `AUTH_SECRET`
* Verify cookie domain / secure flags match environment
* Ensure `WEB_URL` matches deployed domain exactly

---

## 12. Deployment Acceptance Criteria (System-Level)

A deployment is accepted when:

* [ ] Web is reachable at `WEB_URL`
* [ ] API is reachable at `API_URL`
* [ ] Auth works end-to-end
* [ ] A protected endpoint denies unauthorized access
* [ ] A simple mutation writes an audit log record
* [ ] 360 profile endpoint returns data for an authorized user
* [ ] Invoicing submit → approve produces correct transitions and audit logs

---


