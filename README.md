# OrderGate

Order feasibility and price-floor decision system for ready-made-garment (RMG) factories. CSE471 Group 03.

A buyer sends an enquiry. OrderGate helps the factory decide: can we make it, can we ship on time, and what is the lowest price we can accept? It has **16 features** across 3 modules, plus sign in, roles and an audit trail.

**Stack:** Next.js 15 (App Router), React 19, TypeScript, Tailwind v4, Prisma, PostgreSQL 16, Zod, Auth.js, Vitest, Playwright.

New to the project? Read **[DOCUMENTATION.md](DOCUMENTATION.md)**: the full beginner guide with the demo script for your faculty.

**Team:** see [TEAM_GUIDE.md](TEAM_GUIDE.md) for setup and [docs/team-demo.html](docs/team-demo.html) for the feature demo. Manual test steps for features 11 to 16: [TESTING_GUIDE.md](TESTING_GUIDE.md).

## Jump to

- [Quick start](#quick-start)
- [Demo accounts](#demo-accounts)
- [The 10 features and where the code is](#the-first-10-features-and-where-the-code-is)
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

## The first 10 features and where the code is

Tip: search the repo for `MODULE 2 / FEATURE 4` (and so on). Every file of a feature carries that tag in its top comment.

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

Inside every feature folder: `schema.ts` (Zod rules), `queries.ts` (reads), `actions.ts` (save logic: permission, validate, transaction, audit), `calc.ts` (pure maths), `components/` (screens). Trace a feature through: `src/app/(app)/<page>/page.tsx` then `queries.ts`, `components/`, `actions.ts`.

## Verdict, quotation, holds, variance, reports

| Feature | Page | Code in `src/modules/module3` |
|---|---|---|
| Produce the Feasibility and Price Verdict | enquiry > Verdict | `verdict/` |
| Issue and Version Quotations | enquiry > Quotations | `quotation/` |
| Record Decision Overrides with Mandatory Reason | enquiry > Verdict (Commercial Manager) | `override/` |
| Manage Capacity Holds, Confirmation and Expiry | `/holds` | `holds/` |
| Post-Commitment Variance Review and Efficiency Learning Loop | `/variance` | `variance/` |
| Generate and Export Decision Reports and Send Automated Alerts | `/reports`, `/alerts` | `reports/`, `alerts/` |

**Gmail and Google Sheets (optional).** Put `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (OAuth client of type Desktop app) and `GOOGLE_SHEET_ID` in `.env`, run `npm run google:connect`, then restart. `ALERT_EMAIL_TO` sends every alert to one address; the demo `.test` accounts are never mailed. Without these, alerts stay in the app and reports download as CSV. On Vercel, set `CRON_SECRET` for the daily alert check.

## Who can do what

| Role | Can change |
|---|---|
| Merchandiser | Enquiries (1), consumption basis and prices (4); runs feasibility and price floor |
| Industrial Engineer | Operation library (2), operation bulletin (3) |
| Production Planner | Production lines (5), calendar (6), hold/commit/release capacity (7) |
| Commercial Manager | Cost rate cards (9); runs price floor (10) |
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
