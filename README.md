# OrderGate

Order feasibility and price-floor decision system for ready-made-garment (RMG) factories. CSE471 Group 03.

A buyer sends an enquiry. OrderGate helps the factory decide: can we make it, can we ship on time, and what is the lowest price we can accept? It has **16 features** across 3 modules, plus sign in, roles and an audit trail.

**Stack:** Next.js 15 (App Router), React 19, TypeScript, Tailwind v4, Prisma, PostgreSQL 16, Zod, Auth.js, Vitest, Playwright.

New to the project? Read **[DOCUMENTATION.md](DOCUMENTATION.md)**: the full beginner guide with the demo script for your faculty.

Manual test steps for features 11 to 16: [TESTING_GUIDE.md](TESTING_GUIDE.md).

**Live site:** https://project-ordergate.vercel.app

## Jump to

- [Quick start](#quick-start)
- [Demo accounts](#demo-accounts)
- [The 16 features and where the code is](#the-16-features-and-where-the-code-is)
- [Who can do what](#who-can-do-what)
- [Project map](#project-map)
- [Database](#database)
- [Tests](#tests)

## Quick start

```bash
cd Project_ordergate
npm install
cp .env.example .env     # then edit DATABASE_URL and AUTH_SECRET
npm run db:migrate       # build the tables
npm run db:seed          # load demo data (wipes existing data)
npm run demo             # fast production build, website on http://localhost:3000 (use npm run dev only while editing code)
```

In a second terminal, to browse the database at http://localhost:5555:

```bash
npm run db:studio
```

PostgreSQL 16 must be running (`pg_isready`; on a Mac with Homebrew: `brew services start postgresql@16`).

## Deploy on Vercel

1. In Vercel, import this GitHub repository (framework preset: Next.js).
2. Under **Storage**, add a Neon Postgres database in Singapore. It sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED`.
3. Add the environment variables `AUTH_SECRET`, `CRON_SECRET`, `ALERT_EMAIL_TO` and the four `GOOGLE_*` values. Do not set `AUTH_URL`.
4. Deploy. The build runs `vercel-build`, which applies the migrations on production builds only.
5. Load the demo data once from your computer. **This erases the database it points at.**
   `DATABASE_URL="<unpooled Neon URL>" SEED_PASSWORD="<a new password>" npm run db:seed`

The daily alert check runs at about 03:00 UTC (09:00 in Dhaka).

## Demo accounts

All five use the password **`ordergate123`**. Type them on the sign-in page. Defined in [`src/lib/demo-accounts.ts`](src/lib/demo-accounts.ts).

| Role | Email |
|---|---|
| Merchandiser | `somanur@ordergate.test` |
| Industrial Engineer | `jubair@ordergate.test` |
| Production Planner | `moshfiq@ordergate.test` |
| Commercial Manager | `mehjabin@ordergate.test` |
| Administrator | `admin@ordergate.test` |

Local demo only. Change or delete these before any real deployment.

## The 16 features and where the code is

Tip: search the repo for `MODULE 2 / FEATURE 4` (and so on). Features 1 to 10 carry that tag in each file's top comment; features 11 to 16 are one folder each in `src/modules/module3`.

| # | Feature | Page (URL) | Code | Tables |
|---|---|---|---|---|
| 1 | Enquiries | `/enquiries` | [`module1/enquiries`](src/modules/module1/enquiries) | Enquiry, EnquiryBreakdown, Style |
| 2 | Operation library (SMV versions) | `/operations` | [`module1/operation-library`](src/modules/module1/operation-library) | Operation, OperationSmvVersion |
| 3 | Operation bulletin | `/enquiries/<id>/bulletin` | [`module1/operation-bulletin`](src/modules/module1/operation-bulletin) | Bulletin, BulletinOperation |
| 4 | Consumption basis | `/enquiries/<id>/consumption` | [`module1/consumption-basis`](src/modules/module1/consumption-basis) | ConsumptionBasis, TrimItem |
| 5 | Production lines | `/lines` | [`module2/production-lines`](src/modules/module2/production-lines) | ProductionLine, EfficiencyRevision |
| 6 | Capacity calendar | `/calendar` | [`module2/capacity-calendar`](src/modules/module2/capacity-calendar) | CalendarException, FactorySettings |
| 7 | Capacity netting (hold, commit, release) | `/capacity` | [`module2/capacity-netting`](src/modules/module2/capacity-netting) | CapacityAllocation |
| 8 | Feasibility check | `/feasibility` | [`module2/feasibility-check`](src/modules/module2/feasibility-check) | FeasibilityRun |
| 9 | Cost rate cards | `/rate-cards` | [`module3/cost-rate-cards`](src/modules/module3/cost-rate-cards) | CostRateCard |
| 10 | Price floor with live USD to BDT rate | `/enquiries/<id>/costing` | [`module3/price-floor`](src/modules/module3/price-floor) | PriceFloorCalc, FxRate |
| 11 | Feasibility and price verdict | `/enquiries/<id>/verdict` | [`module3/verdict`](src/modules/module3/verdict) | Verdict |
| 12 | Issue and version quotations | `/enquiries/<id>/quotations` | [`module3/quotation`](src/modules/module3/quotation) | Quotation |
| 13 | Decision overrides with mandatory reason | `/enquiries/<id>/verdict` | [`module3/override`](src/modules/module3/override) | VerdictOverride |
| 14 | Capacity holds, confirmation and expiry | `/holds` | [`module3/holds`](src/modules/module3/holds) | CapacityAllocation, Quotation |
| 15 | Variance review and efficiency learning loop | `/variance` | [`module3/variance`](src/modules/module3/variance) | OrderActual, EfficiencyRevision |
| 16 | Decision reports and automated alerts | `/reports`, `/alerts` | [`module3/reports`](src/modules/module3/reports), [`module3/alerts`](src/modules/module3/alerts) | Alert |

Inside every feature folder: `schema.ts` (Zod rules), `queries.ts` (reads), `actions.ts` (save logic: permission, validate, transaction, audit), `calc.ts` (pure maths), `components/` (screens). Trace a feature through: `src/app/(app)/<page>/page.tsx` then `queries.ts`, `components/`, `actions.ts`.

## Gmail and Google Sheets (optional)

Put `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (OAuth client of type Desktop app) and `GOOGLE_SHEET_ID` in `.env`, run `npm run google:connect`, then restart. `ALERT_EMAIL_TO` sends every alert to one address; the demo `.test` accounts are never mailed. Without these, alerts stay in the app and reports download as CSV. On Vercel, set `CRON_SECRET` for the daily alert check.

## Who can do what

| Role | Can change |
|---|---|
| Merchandiser | Enquiries (1), consumption basis and prices (4), verdicts (11), quotations and buyer responses (12); runs feasibility, price floor and reports (16) |
| Industrial Engineer | Operation library (2), operation bulletin (3), achieved values and line efficiency from variance review (15); runs reports (16) |
| Production Planner | Production lines (5), calendar (6), hold/commit/release capacity (7), confirm, extend or lose holds (14); runs reports (16) |
| Commercial Manager | Cost rate cards (9), decision overrides (13), alert settings (16); runs price floor (10), verdicts (11) and reports (16) |
| Administrator | Users and roles; reads the audit trail |

Permissions are enforced on the server in [`src/lib/rbac.ts`](src/lib/rbac.ts), not only hidden in the menu.

## Project map

| Folder | What is in it |
|---|---|
| [`src/app`](src/app) | Pages and URLs (Next.js App Router). Signed-in pages are in `(app)`, sign in is in `login` |
| [`src/modules`](src/modules) | The features, grouped by module. `common` holds shared parts (sign in actions, user admin, layout components) |
| [`src/lib`](src/lib) | Auth, roles (`rbac.ts`), audit log, database client, date helpers, demo accounts |
| [`src/styles`](src/styles) | CSS |
| [`prisma`](prisma) | `schema.prisma` (tables), `migrations/`, `seed.ts` (demo data) |
| [`e2e`](e2e) | Playwright browser tests |
| [`public/img`](public/img) | Photos used in the app |

## Database

PostgreSQL database `ordergate_project`. Tables are defined in [`prisma/schema.prisma`](prisma/schema.prisma); the SQL history is in [`prisma/migrations`](prisma/migrations). Versioned things (SMV, efficiency, rate cards) are append-only: a change adds a new row with an effective date. Every important change also writes an `AuditLog` row in the same transaction.

## Tests

```bash
npm test               # Vitest: rules and maths, plus the exchange-rate chooser (needs PostgreSQL)
npm run test:e2e       # Playwright in Chrome, on its own database ordergate_e2e and port 3100 (20 tests)
npx tsc --noEmit       # TypeScript check
```

Not covered: phone-sized layouts (built and checked for desktop screens).
