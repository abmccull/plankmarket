# PlankMarket

B2B wholesale marketplace for surplus, overstock, discontinued, and closeout flooring. Sellers list lots; verified buyers browse, negotiate, pay, and arrange LTL freight.

The payment model is a Stripe payment hold followed by a seller Connect transfer after the configured shipment event and delay. PlankMarket is not a regulated escrow service.

## What you need

- Node.js `>= 22.22.0` (CI uses `22.22.0`)
- npm (the lockfile is `package-lock.json`)
- For a full local app: a PostgreSQL database, Supabase Auth project, and the provider keys listed in [`.env.example`](./.env.example)
- Optional: Stripe CLI, Inngest CLI, and Playwright browsers for webhooks, jobs, and end-to-end tests

Unit tests, lint, typecheck, and production builds can run without live provider credentials. `npm run test` skips env validation. `npm run build` currently needs `SKIP_ENV_VALIDATION=true` when those credentials are absent.

## First-time setup

```bash
git clone https://github.com/abmccull/plankmarket.git
cd plankmarket
npm ci
cp .env.example .env.local
```

Fill `.env.local` with development values. Never commit real secrets.

Minimum values for `npm run dev`:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser-safe Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Auth/admin key |
| `DATABASE_URL` | App runtime Postgres URL (pooler is fine) |
| `DATABASE_MIGRATION_URL` | Direct Postgres URL for schema work |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe publishable key (`pk_test_...`) |
| `STRIPE_SECRET_KEY` | Stripe secret key (`sk_test_...`) |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret |
| `UPLOADTHING_TOKEN` | Listing/media uploads |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Rate limits and caches |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` locally |
| `CRON_SECRET` | Shared secret for `/api/cron/*` |

Leave `STRIPE_TAX_MODE=disabled` until tax liability is decided. Keep `PRIORITY1_DRY_RUN=true` locally so freight booking stays in dry-run. Optional services (Resend, Inngest, Priority1, Anthropic, PostHog) can stay unset until you exercise those paths.

## Database

Fresh-database bootstrap is constrained. Do not treat `npm run db:migrate` as a clean-room setup path. Read [`drizzle/BASELINE_STRATEGY.md`](./drizzle/BASELINE_STRATEGY.md) first.

Safe local options:

1. Point `DATABASE_URL` at an existing non-production database that already has the reviewed schema.
2. Restore the checked-in baseline into a disposable loopback database named `plankmarket_bootstrap_*` with `npm run db:bootstrap:local`. The script refuses remote hosts.

Useful schema commands:

```bash
npm run db:check          # journal + SQL integrity
npm run db:studio         # Drizzle Studio
npm run db:seed           # sample data, after a usable schema exists
```

`npm run db:push` is a development convenience. It is not the production migration path.

## Run the app

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Stripe webhooks in development:

```bash
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

Inngest locally:

```bash
npm run inngest:dev
```

Email templates:

```bash
npm run email:dev
```

## Quality checks

```bash
npm run lint
npm run typecheck
npm run typecheck:tests
npm run test
npm run test:shipping
SKIP_ENV_VALIDATION=true npm run build
```

Pull requests run [`.github/workflows/ci.yml`](./.github/workflows/ci.yml): install, lint, typecheck, tests, migration check, production dependency audit, and production build. Preview and production deploys use the separate workflows in `.github/workflows/`.

Browser tests:

```bash
npx playwright install
npm run test:e2e:public
```

Authenticated end-to-end coverage lives in `e2e/authenticated-marketplace.spec.ts` and needs a prepared environment.

## Repository map

```
src/app/                 Next.js App Router pages and API routes
src/components/          UI by feature (listings, checkout, dashboards)
src/lib/                 Shared domain helpers (fees, auth, masking)
src/server/routers/      tRPC routers
src/server/services/     Payments, shipping, verification, inventory
src/server/db/schema/    Drizzle schema
drizzle/                 SQL migrations and baseline notes
e2e/                     Playwright specs
scripts/                 Bootstrap, seed, env, and shipping dry-run tools
```

## Architecture notes

- **Auth.** Supabase Auth issues the session. Middleware refreshes it and protects private routes. tRPC maps the Auth user to `users` and authorizes with procedure tiers (`public`, `protected`, `verified`, `buyer`, `seller`, `admin`). Roles come from server-controlled `app_metadata`, never from user-editable metadata.
- **Listings.** Sellers create and edit only their own lots. Public reads use allowlisted columns, freshness rules, and territory visibility. Drafts and other sellers' private fields stay off public DTOs.
- **Payments.** Buyers pay a Stripe PaymentIntent for inventory, buyer fee, and freight. Seller proceeds stay pending until provider-confirmed pickup and the configured delay, then a Connect transfer is created. Webhooks are signature-checked and stored in a durable inbox.
- **Shipping.** Priority1 quotes and books LTL freight. Local and preview work should keep dry-run enabled.
- **Jobs.** Inngest handles shipment dispatch/tracking, offer deadlines, alerts, and related background work.

Authorization tiers are implemented in `src/server/trpc.ts`. High-assurance routes such as admin and seller payouts require MFA.

## Common scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Turbopack dev server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | App TypeScript check |
| `npm run test` | Vitest unit/component suite |
| `npm run test:shipping` | Shipping unit tests + dry-run script |
| `npm run audit:prod` | Production npm audit, high severity gate |
| `npm run db:check` | Migration journal integrity |
| `npm run env:check:preview` | Preview env preflight |

## Deployment

Production is designed for Vercel. Set the same variables from `.env.example` in the host, point Stripe and Resend webhooks at the deployed URLs, and keep `PRIORITY1_DRY_RUN=false` only in live production.

Do not apply production migrations, rotate secrets, or change live payment/shipping configuration from a local checkout.

## Further reading

- [`docs/AUDIT-2026-12.md`](./docs/AUDIT-2026-12.md) — December 2026 repository health pass
- [`docs/PROJECT_STATE.md`](./docs/PROJECT_STATE.md) — historical architecture notes; verify against current code
- [`drizzle/BASELINE_STRATEGY.md`](./drizzle/BASELINE_STRATEGY.md) — schema bootstrap constraints
- [`.env.example`](./.env.example) — full environment variable list

## License

Private. All rights reserved.
