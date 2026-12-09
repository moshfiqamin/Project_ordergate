# OrderGate (Modules 1 and 2)

Order feasibility and price-floor decision system for RMG factories.
Covers Module 1 (Enquiry and Style Engineering), Module 2 (Capacity Calendar and Delivery Feasibility), the first two features of Module 3 (cost rate cards, price floor with live USD/BDT conversion), login/logout, admin roles and the audit trail.

New here? Read **[DOCUMENTATION.md](DOCUMENTATION.md)**: accounts, roles, commands, demo script and a map of every file.

Stack: Next.js 15 App Router, React 19, TypeScript, Tailwind v4, Prisma + PostgreSQL, Zod, Auth.js, motion.

## Run

```bash
npm install
npm run db:migrate     # apply versioned migrations + SQL guards
npm run db:seed        # demo data (wipes the database)
npm run dev            # http://localhost:3000
```

Requires PostgreSQL 16 and a `.env` with `DATABASE_URL` and `AUTH_SECRET`.

## Database in Chrome

```bash
npm run db:studio      # Prisma Studio at http://localhost:5555
```

Open http://localhost:5555 in Chrome to browse and edit every table.

## Demo accounts

Five roles (Merchandiser, Industrial Engineer, Production Planner, Commercial Manager, Admin) are listed on the sign-in page; click one to fill the form. Credentials live in `src/lib/demo-accounts.ts`.

## Layout

- `src/modules/module1/*`: enquiries, operation-library, operation-bulletin, consumption-basis
- `src/modules/module2/*`: production-lines, capacity-calendar, capacity-netting, feasibility-check
- `src/modules/module3/*`: cost-rate-cards (versioned, commercial manager only), price-floor (cost build-up, live FX from open.er-api.com, stale fallback)
- `src/modules/common/*`: auth actions, admin users, shared components
- `src/lib/*`: auth, rbac, audit, prisma, dates, errors
- `prisma/`: schema, migrations, seed

Each feature folder holds `schema.ts` (Zod), `queries.ts` (reads), `actions.ts` (server actions: permission, validate, transaction with audit), `calc.ts` (pure maths) and `components/`.

## Tests

```bash
npm test               # Vitest: pure maths + exchange-rate chooser against the database
npm run test:e2e       # Playwright in Google Chrome (re-seeds the database first)
npx tsc --noEmit
```
