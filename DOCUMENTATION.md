# OrderGate: the friendly guide

Hey! This guide explains the whole OrderGate project in plain, simple English, so even a total beginner can follow it. It covers:

1. What the project is
2. The login accounts (with passwords) and what each role can do
3. The 16 features and where each one lives in the code
4. Exactly which commands to run, in which folder, to make the site live
5. How to open the database
6. A step-by-step demo script for your faculty
7. How the code is organised, and how to trace a feature through the files
8. The full list of every file

Everything below was checked against the real project. Where I could not check something, I say so.

---

## 1. What is OrderGate?

A garment factory (RMG = ready-made garments) gets enquiries from buyers: "Can you make 40,000 polo shirts and ship them by 15 April, at $4.10 each?" Before saying yes, the factory has to answer three questions:

- Can we actually make that style, and how many machine-minutes will it take? (Module 1)
- Do we have free line capacity and enough time to ship on the date? (Module 2)
- What is the lowest price we can accept without losing money? (Module 3)

OrderGate answers these with numbers instead of guesses. Different people in the factory do different parts, so the system has **roles** (Merchandiser, Industrial Engineer, and so on). Each role can only do the things that belong to its job.

**Tech stack in one breath:** Next.js 15 (the website), React 19 (the screens), TypeScript (the language), Prisma (talks to the database), PostgreSQL 16 (the database), Zod (checks the typed-in data), Auth.js (sign in and sign out), Vitest (small tests), Playwright (tests that click through the real website in Chrome).

**The 16 features we built:**

| # | Module | Feature |
|---|---|---|
| 1 | Module 1 | Create and manage buyer enquiries |
| 2 | Module 1 | Operation library (with SMV version history) |
| 3 | Module 1 | Operation bulletin (the list of sewing steps for a style) |
| 4 | Module 1 | Consumption basis (fabric and trims per piece, with prices) |
| 5 | Module 2 | Production lines (with efficiency history) |
| 6 | Module 2 | Capacity calendar (holidays, overtime, shutdowns) |
| 7 | Module 2 | Capacity netting (free capacity, hold, commit, release) |
| 8 | Module 2 | Delivery feasibility check (backward scheduling) |
| 9 | Module 3 | Cost rate cards (versioned) |
| 10 | Module 3 | Price floor with live USD to BDT conversion |
| 11 | Module 3 | Feasibility and price verdict |
| 12 | Module 3 | Issue and version quotations |
| 13 | Module 3 | Decision overrides with mandatory reason |
| 14 | Module 3 | Capacity holds, confirmation and expiry |
| 15 | Module 3 | Variance review and efficiency learning loop |
| 16 | Module 3 | Decision reports and automated alerts |

Plus the "common" parts that every module uses: sign in, sign out, roles and permissions, user admin, and the audit trail.

Small glossary:

- **SMV** = Standard Minute Value: how many minutes one worker needs for one step on one piece.
- **Bulletin** = the ordered list of all steps (operations) to sew a style. Add up their SMVs and you get the minutes per piece.
- **Hold** = tentatively reserve capacity for a quotation. **Commit** = the order is confirmed, capacity is locked in. **Release** = give the minutes back.
- **FOB** = the selling price per piece, in USD.
- **Price floor** = the lowest FOB price at which we still cover our cost, the buyer commission, and the minimum margin.

---

## 2. Accounts and passwords

**Every account uses the same password: `ordergate123`**

| Role | Name | Email | Password |
|---|---|---|---|
| Merchandiser | Somanur Rahman | `somanur@ordergate.test` | `ordergate123` |
| Industrial Engineer | Jubair Hossain | `jubair@ordergate.test` | `ordergate123` |
| Production Planner | Moshfiqul Amin | `moshfiq@ordergate.test` | `ordergate123` |
| Commercial Manager | Mehjabin Tabassum | `mehjabin@ordergate.test` | `ordergate123` |
| Administrator | Factory Admin | `admin@ordergate.test` | `ordergate123` |

**How to sign in:** the sign-in page is clean on purpose (no account list). Type the email and the password from this table, then press **Sign in**.

These are demo accounts for your laptop only. The file that defines them is `src/lib/demo-accounts.ts`, and the seed script creates them in the database.

### What each role can do

A quick legend: **Write** = can create or change things. **Read** = can look but not change. **-** = cannot open that page at all.

| Area | Merchandiser | Industrial Engineer | Production Planner | Commercial Manager | Admin |
|---|---|---|---|---|---|
| Dashboard | Read | Read | Read | Read | Read |
| 1. Enquiries | **Write** | Read | Read | Read | Read |
| 2. Operation library (SMV) | Read | **Write** | Read | Read | Read |
| 3. Operation bulletin | Read | **Write** | Read | Read | Read |
| 4. Consumption basis and prices | **Write** | Read | Read | Read | Read |
| 5. Production lines | Read | Read | **Write** | Read | Read |
| 6. Capacity calendar and settings | Read | Read | **Write** | Read | Read |
| 7. Free capacity: hold, commit, release | Read | Read | **Write** | Read | Read |
| 8. Feasibility check (run and record) | Write | Write | Write | Write | Read |
| 9. Cost rate cards | Read | Read | Read | **Write** | - |
| 10. Price floor (Costing tab) | **Run** | Read | Read | **Run** | - |
| Audit trail | - | Read | Read | Read | Read |
| Users and roles (create, deactivate) | - | - | - | - | **Write** |

In words:

- **Merchandiser (Somanur)** deals with the buyer. Creates and edits enquiries, fills in the consumption basis (fabric and trim quantities and prices), runs feasibility checks and price-floor calculations.
- **Industrial Engineer (Jubair)** owns the factory's sewing knowledge. Maintains the operation library (adds a new SMV version when a time study changes a number) and builds each style's operation bulletin.
- **Production Planner (Moshfiqul)** owns capacity. Maintains production lines and their efficiency, the capacity calendar (Eid shutdown, holidays, overtime, maintenance), factory settings, and holds, commits or releases capacity for enquiries.
- **Commercial Manager (Mehjabin)** owns money rules. Maintains the cost rate cards (cost per minute, overhead, commission, freight, minimum margin) and can calculate price floors.
- **Administrator** manages users (create, change role, deactivate) and can read the audit trail. The admin does not do day-to-day factory work.

These rules are enforced **on the server** in `src/lib/rbac.ts`. Hiding a button is not security, so every action checks the role again. If a role tries something it is not allowed to, the server says no. (We tested this with Playwright.)

---

## 3. Where is each feature in the code?

The [README table](README.md#the-16-features-and-where-the-code-is) lists the page, folder and database tables for all 16 features. The details below cover features 1 to 10; test steps for 11 to 16 are in [TESTING_GUIDE.md](TESTING_GUIDE.md).

All the code is in `Project_ordergate/src`. Each feature has its own folder under `src/modules/<module>/<feature>/`, and a "page" under `src/app/(app)/...` that is the URL you visit.

> **Trick for the faculty:** in VS Code press `Cmd + Shift + F` (search in all files) and type `MODULE 2 / FEATURE 4`. Every file that belongs to that feature has that exact tag in its top comment. Change the numbers to find any other feature.

| # | Feature | URL (page you visit) | Page file | Feature folder (the real logic) | Database tables |
|---|---|---|---|---|---|
| 1 | Enquiries | `/enquiries`, `/enquiries/new`, `/enquiries/<id>`, `/enquiries/<id>/edit` | `src/app/(app)/enquiries/...` | `src/modules/module1/enquiries/` | Enquiry, EnquiryBreakdown, Style |
| 2 | Operation library | `/operations` | `src/app/(app)/operations/page.tsx` | `src/modules/module1/operation-library/` | Operation, OperationSmvVersion |
| 3 | Operation bulletin | `/enquiries/<id>/bulletin` | `src/app/(app)/enquiries/[id]/bulletin/page.tsx` | `src/modules/module1/operation-bulletin/` | Bulletin, BulletinOperation |
| 4 | Consumption basis | `/enquiries/<id>/consumption` | `src/app/(app)/enquiries/[id]/consumption/page.tsx` | `src/modules/module1/consumption-basis/` | ConsumptionBasis, TrimItem |
| 5 | Production lines | `/lines` | `src/app/(app)/lines/page.tsx` | `src/modules/module2/production-lines/` | ProductionLine, EfficiencyRevision |
| 6 | Capacity calendar | `/calendar` | `src/app/(app)/calendar/page.tsx` | `src/modules/module2/capacity-calendar/` | CalendarException, FactorySettings |
| 7 | Capacity netting | `/capacity` and the Feasibility tab of an enquiry | `src/app/(app)/capacity/page.tsx` | `src/modules/module2/capacity-netting/` | CapacityAllocation |
| 8 | Feasibility check | `/feasibility` and `/enquiries/<id>/feasibility` | `src/app/(app)/feasibility/page.tsx` | `src/modules/module2/feasibility-check/` | FeasibilityRun |
| 9 | Cost rate cards | `/rate-cards` | `src/app/(app)/rate-cards/page.tsx` | `src/modules/module3/cost-rate-cards/` | CostRateCard |
| 10 | Price floor | `/enquiries/<id>/costing` (the "Costing" tab) | `src/app/(app)/enquiries/[id]/costing/page.tsx` | `src/modules/module3/price-floor/` | PriceFloorCalc, FxRate |

Common parts (used by every module):

| Part | Where |
|---|---|
| Sign in page | `src/app/login/page.tsx`, `src/modules/common/components/LoginForm.tsx`, `src/modules/common/auth-actions.ts` |
| Auth setup (who is signed in) | `src/lib/auth.ts`, `src/lib/auth.config.ts`, `src/middleware.ts` |
| Roles and permissions | `src/lib/rbac.ts` |
| Demo accounts | `src/lib/demo-accounts.ts` |
| Stale-cookie fix | `src/app/api/auth/session-expired/route.ts` |
| Sidebar menu | `src/modules/common/nav.ts`, `src/modules/common/components/NavLinks.tsx` |
| Page shell (sidebar and top bar) | `src/app/(app)/layout.tsx` |
| Dashboard | `src/app/(app)/page.tsx` |
| User admin | `src/app/(app)/admin/users/page.tsx`, `src/modules/common/admin/` |
| Audit trail | `src/app/(app)/admin/audit/page.tsx`, `src/lib/audit.ts` |
| Database connection | `src/lib/prisma.ts` |

### What lives inside a feature folder

Every feature folder follows the same pattern, so once you understand one, you understand all ten:

| File | Job (in one line) |
|---|---|
| `schema.ts` | Zod rules: is the typed-in data valid? |
| `queries.ts` | Reads data from the database for the page |
| `actions.ts` | "Server actions": what happens when you press Save. Checks role, validates, saves, writes the audit log |
| `calc.ts` | Pure maths (no database), easy to test |
| `components/` | The React screens and forms |

Module 3 price floor has a few extra files: `service.ts` (gathers all inputs), `fx.ts` (fetches the live exchange rate), `fx-calc.ts` (checks the rate is sane and decides if it is stale).

### Tracing one feature through the files (example: Feature 10, price floor)

1. You open `/enquiries/<id>/costing`. Next.js runs `src/app/(app)/enquiries/[id]/costing/page.tsx`.
2. That page first checks the role: `requirePermission("pricefloor.read")` (from `src/lib/rbac.ts`).
3. It loads data with `getCostingPage` in `src/modules/module3/price-floor/queries.ts`.
4. It draws the screen with `components/PriceFloorPanel.tsx` and the **Calculate** button in `components/CalculateButton.tsx`.
5. Pressing the button runs `calculatePriceFloorAction` in `actions.ts`.
6. The action checks the role again, asks `fx.ts` for the USD to BDT rate, collects inputs in `service.ts`, does the maths in `calc.ts`, saves a `PriceFloorCalc` row, and writes an audit log entry (`pricefloor.calculate`).
7. The tables themselves are defined in `prisma/schema.prisma` (search for `model PriceFloorCalc`).

Every other feature traces the same way: **page.tsx → queries.ts → components → actions.ts → schema.ts / calc.ts → prisma/schema.prisma**.

### The Module 3 maths in plain English

For one piece of clothing:

1. **Materials** = fabric per piece × (1 + wastage) × fabric price, plus each trim (buttons, thread...) the same way.
2. **Making cost** = SMV × the cost-per-minute rate (from the rate card).
3. **Overhead** = SMV × the overhead-per-minute rate.
4. **Freight** = per-piece freight from the rate card.
5. **Total cost** = all of the above, in BDT.
6. **Price floor (USD)** = cost ÷ (1 − (commission% + minimum margin%)), converted to USD using the live rate and always rounded **up**, so we never undercharge by a rounding error.

The result is compared with the buyer's target price: **Above floor** (fine), **Below floor** (we profit but less than policy wants), or **Loss-making**.

The exchange rate comes from open.er-api.com. If it is unreachable, the system uses the last saved rate and clearly marks it **Stale**.

---

## 4. Running the project: the exact commands

Open the **Terminal** app on your Mac (or in VS Code use menu *Terminal → New Terminal*). Everything is typed as-is.

### Step 0: one-time setup (already done on your Mac)

You only need this on a new computer.

```bash
cd Project_ordergate
npm install
```

You also need a file called `.env` in this folder (see `.env.example`). Yours already exists. It holds the database address and a secret for sign-in. It is **not** uploaded to GitHub on purpose, because secrets must stay private.

### Step 1: start the database (PostgreSQL)

PostgreSQL is installed with Homebrew and normally starts by itself. To check:

```bash
pg_isready
```

You should see `accepting connections`. If not, start it:

```bash
brew services start postgresql@16
```

The database name is `ordergate_project`, on port 5432.

### Step 2: go to the project folder

```bash
cd Project_ordergate
```

### Step 3: (only if you want fresh demo data) reset and reload the data

```bash
npm run db:migrate
npm run db:seed
```

- `db:migrate` builds the tables from `prisma/schema.prisma` and the SQL files in `prisma/migrations/`.
- `db:seed` runs `prisma/seed.ts`: it **wipes everything** and loads the 5 accounts, 4 enquiries, 6 lines, the operation library, the calendar and two rate cards. Run it before your demo so everyone starts from the same clean data.

After a re-seed, any browser that was signed in is signed out automatically (the old user no longer exists). You will just see the sign-in page, which is normal.

### Step 4: start the website

For a **fast, smooth demo** (recommended), use the production build:

```bash
npm run demo
```

It builds the site once (about 30 seconds) and then every click answers in a few milliseconds. Wait for `Ready`, then open Chrome and go to:

**http://localhost:3000**

You land on the sign-in page. Leave this terminal window open. Closing it stops the website. Press `Ctrl + C` to stop it on purpose.

Only when you are **editing code** use `npm run dev` instead. It reloads on every save, but it compiles each page the first time you open it, so the first click on every page feels slow. That is normal for dev mode, not a bug.

### Step 5: open the database in the browser (a second terminal)

Open a **new** terminal tab (`Cmd + T`) and type:

```bash
cd Project_ordergate
npm run db:studio
```

Then open Chrome at **http://localhost:5555**. This is Prisma Studio. You can click each table (User, Enquiry, CostRateCard, PriceFloorCalc, AuditLog...) and see the rows. Treat it as "read only" during the demo so you do not break anything.

### Optional: look at the database with SQL

```bash
psql ordergate_project
```

Then try these (type `\q` to leave):

```sql
\dt
SELECT email, role FROM "User";
SELECT reference, "buyerName", quantity, status FROM "Enquiry";
SELECT "effectiveFrom", "costMinuteRate", "commissionPct", "minMarginPct" FROM "CostRateCard" ORDER BY "effectiveFrom";
```

### Open the code in VS Code

```bash
code Project_ordergate
```

### Run the tests

```bash
npm test
npx tsc --noEmit
npm run test:e2e
```

- `npm test`: 40 quick tests (maths, rules, and the exchange-rate fallback against the database).
- `npx tsc --noEmit`: checks all TypeScript for mistakes. No output means no errors.
- `npm run test:e2e`: Playwright opens real Chrome and clicks through the app (9 scenarios). **Warning:** it re-seeds the database first, so it wipes anything you added by hand. Do not run it right before showing your faculty unless you re-seed after.

### If something goes wrong

| Problem | Fix |
|---|---|
| "This site can't be reached" on localhost:3000 | The site is not running. Start it with `npm run demo` (Step 4). |
| Port 3000 already in use | `lsof -ti :3000 \| xargs kill` then run `npm run demo` again |
| Page says it cannot connect to the database | Start PostgreSQL (Step 1) |
| Sign-in page keeps showing after you sign in | Wait a few seconds after a fresh start, then try again |
| Data looks messy after experiments | `npm run db:seed` to reset |

---

## 5. Where is the database and what is in it?

- **Engine:** PostgreSQL 16, running on your Mac at `localhost:5432`.
- **Database name:** `ordergate_project`.
- **Connection string:** in `.env` as `DATABASE_URL` (your Mac username, no password).
- **Where the tables are defined (open this in VS Code):** `prisma/schema.prisma`. It has comments on every table saying which module and feature it belongs to.
- **Migrations (the history of how the tables were built):** `prisma/migrations/`
  1. `20261206192742_init`: all Module 1 and 2 tables
  2. `20261206192800_db_guards`: extra safety rules in SQL (for example, "minutes cannot be negative")
  3. `20261209151009_module3_costing`: Module 3 tables
  4. `20261209151100_module3_db_guards`: Module 3 safety rules (for example, "commission + margin must be under 100%")
- **Demo data:** `prisma/seed.ts`.

Tables, grouped:

| Group | Tables |
|---|---|
| Common | User, AuditLog, FactorySettings |
| Module 1 | Style, Enquiry, EnquiryBreakdown, Operation, OperationSmvVersion, Bulletin, BulletinOperation, ConsumptionBasis, TrimItem |
| Module 2 | ProductionLine, EfficiencyRevision, CalendarException, CapacityAllocation, FeasibilityRun |
| Module 3 | CostRateCard, FxRate, PriceFloorCalc |

Two ideas worth telling your faculty:

- **Versioned and append-only:** SMV versions, efficiency revisions and rate cards are never edited. A change adds a new row with a new "effective from" date. So you can always see what the numbers were at the time a decision was made.
- **Audit trail:** every important change writes a row in `AuditLog` (who, what, when, before and after), inside the same database transaction as the change itself. Either both happen or neither.

---

## 6. The demo script for your faculty

**Before you start (2 minutes):**

1. Terminal 1: `cd` to the project, `npm run db:seed`, then `npm run demo`.
2. Terminal 2: `cd` to the project, `npm run db:studio`.
3. Open VS Code on the project (`code .` from the project folder).
4. Chrome tab 1: http://localhost:3000 (sign-in page). Chrome tab 2: http://localhost:5555 (database).

**The demo data:**

| Enquiry | Buyer | Style | Qty | Ship date | Status | Good for showing |
|---|---|---|---|---|---|---|
| ENQ-2027-0041 | Northwind Apparel | ST-4410 Pique Polo | 40,000 | 15 Apr 2027 | open | hold, commit, release; price floor |
| ENQ-2027-0042 | Lindberg Retail | ST-3305 Crew Tee | 18,000 | 25 Mar 2027 | confirmed | a locked, confirmed order |
| ENQ-2027-0043 | Merchetti SpA | ST-2201 Oxford Shirt | 12,000 | 30 Apr 2027 | quoted | bulletin and consumption |
| ENQ-2027-0044 | Northwind Apparel | ST-5120 Fleece Jacket | 6,000 | 20 Feb 2027 | open | the loss-making price floor |

Follow the roles in this order. Each part says what to click, what you should see, and which file implements it.

### Part A: Common workflow, sign in, sign out, roles (Administrator)

1. On the sign-in page type `admin@ordergate.test` and `ordergate123`, then press **Sign in**. You land on the dashboard.
2. Point out the sidebar: only the pages this role may see. Admin has **Users and roles** and **Audit trail**, but no **Cost rate cards**.
3. Open **Users and roles**. Create a new user (full name, email, role, temporary password). A toast says "User created".
4. Open **Audit trail**: the new entry `user.create` is there.
5. Click the **sign-out** icon at the bottom of the sidebar. You are back at the sign-in page.

Code to show: `src/app/login/page.tsx` → `src/modules/common/auth-actions.ts` (loginAction, logoutAction) → `src/lib/auth.ts` → `src/lib/rbac.ts` (the permission table) → `src/modules/common/admin/actions.ts` → `src/lib/audit.ts`.
Database to show (Studio): tables `User` and `AuditLog`.

### Part B: Merchandiser (Somanur), Features 1 and 4

**Feature 1: Enquiries.**

1. Sign in as **Merchandiser**. Open **Enquiries**: the list of the 4 enquiries with status chips.
2. Create a new enquiry (the new-enquiry button): buyer, style, quantity, target price, ship date, size and colour breakdown. The breakdown must add up to the total quantity, so try a wrong total once to show the validation.
3. Open ENQ-2027-0044 and look at the tabs: Overview, Operation bulletin, Consumption basis, Feasibility, Costing.

Code: `src/app/(app)/enquiries/` → `src/modules/module1/enquiries/` (`schema.ts` rules, `actions.ts` saveEnquiryAction, `components/EnquiryForm.tsx`, `components/EnquiryTabs.tsx`).
Tables: `Enquiry`, `EnquiryBreakdown`, `Style`.

**Feature 4: Consumption basis.**

1. Open ENQ-2027-0041, tab **Consumption basis**.
2. Show fabric consumption, wastage, fabric price and currency, and the list of trims (buttons, thread...) each with quantity, wastage and price.
3. Change a number and save. (ENQ-2027-0042 is confirmed, so its fields are locked on purpose.)

Code: `src/modules/module1/consumption-basis/` (`calc.ts` and `derive.ts` do the maths, `components/ConsumptionForm.tsx`, `actions.ts` saveConsumptionAction).
Tables: `ConsumptionBasis`, `TrimItem`.

Then sign out.

### Part C: Industrial Engineer (Jubair), Features 2 and 3

**Feature 2: Operation library.**

1. Sign in as **Industrial Engineer**. Open **Operation library**.
2. Pick an operation. On the right you see its SMV history (v1, v2...) with effective dates and "in use" tags.
3. Use **Issue a new SMV version**: enter a new SMV, an effective date after the current one, and a reason. Saved: "New SMV version issued". The old version stays in history. Try an effective date that is not after the current version to show the validation message.

Code: `src/modules/module1/operation-library/` (`actions.ts` addSmvVersionAction, `resolve.ts` picks the SMV in force on a date, `components/OperationForms.tsx`).
Tables: `Operation`, `OperationSmvVersion`.

**Feature 3: Operation bulletin.**

1. Open an enquiry, for example ENQ-2027-0043, tab **Operation bulletin**.
2. The left side is the library. Use the filter chips (the garment type, Sewing, Cutting, Finishing, **All**). Press **Add** to put an operation in the sequence. Use the arrows to move steps and the X to remove.
3. The footer shows the live total SMV and total minutes for the order. Press **Save bulletin**.

Code: `src/modules/module1/operation-bulletin/` (`calc.ts` totals, `actions.ts` saveBulletinAction, `components/BulletinBuilder.tsx`).
Tables: `Bulletin`, `BulletinOperation`.

Optional: sign in as Merchandiser and open **Operation library**: there is no way to issue a version. Only engineers can.

Then sign out.

### Part D: Production Planner (Moshfiqul), Features 5, 6, 7, 8

**Feature 5: Production lines.**

1. Sign in as **Production Planner**. Open **Production lines**: 6 lines with operator count, hours per day, garment categories, and efficiency history.
2. Select a line and add a new efficiency revision (a new percentage with an effective-from date). "New efficiency revision saved".

Code: `src/modules/module2/production-lines/` (`calc.ts`, `actions.ts`, `components/LinesBoard.tsx`). Tables: `ProductionLine`, `EfficiencyRevision`.

**Feature 6: Capacity calendar.**

1. Open **Capacity calendar**. March 2027 shows Eid shutdown, a public holiday, a compensating day and maintenance.
2. Add an exception (type, from, to, reason). The message says "Calendar exception saved. Capacity recalculated". Revoke it again if you like.
3. Show the factory settings (lead times used by the feasibility check).

Code: `src/modules/module2/capacity-calendar/` (`calc.ts` works out the working minutes per day and week, `actions.ts`, `components/CalendarTools.tsx`). Tables: `CalendarException`, `FactorySettings`.

**Feature 7: Capacity netting (free capacity).**

1. Open **Free capacity**: the free minutes per line per week, after holds and commitments.
2. Open ENQ-2027-0041 → tab **Feasibility**. Press **Hold capacity** → "Held ... minutes". The dashboard's "Minutes on hold" goes up.
3. Press **Confirm order (commit)** → "Hold converted to committed capacity".
4. Press **Release** (confirm the pop-up) → "Capacity returned to the free pool".

Code: `src/modules/module2/capacity-netting/` (`calc.ts` the netting maths, `actions.ts` reserve, commit and release actions, with a database lock so two planners cannot take the same minutes). Table: `CapacityAllocation`.

**Feature 8: Feasibility check.**

1. Still on the enquiry's Feasibility tab (or use the **Feasibility check** page). You see a yes or no for the ship date, the latest date sewing must start, the required and available minutes, and the constraint (capacity, fabric lead time, ship date too soon, no bulletin, no lines).
2. Press the button to record the check. It appears under "Recorded checks".

Code: `src/modules/module2/feasibility-check/` (`calc.ts` the backward-scheduling maths, `service.ts`, `actions.ts`, `components/FeasibilityPanel.tsx`). Table: `FeasibilityRun`.

Then sign out.

### Part E: Commercial Manager (Mehjabin), Features 9 and 10

**Feature 9: Cost rate cards.**

1. Sign in as **Commercial Manager**. Open **Cost rate cards**.
2. You see the card **in force today** and the full history (cost per minute, overhead per minute, commission %, freight, minimum margin).
3. Press the new-version button. Try commission 60 and margin 50: it is rejected because they add up to over 100%. Then enter sensible numbers and a new effective date. Saved, and it becomes "in force" from that date. Old cards are never edited.
4. Optional: sign in as Merchandiser and open the same page. It is read-only.

Code: `src/modules/module3/cost-rate-cards/` (`calc.ts` pickRateCard, `schema.ts`, `actions.ts` createRateCardAction, `components/RateCardsBoard.tsx`).
Table: `CostRateCard`. The extra database rules are in `prisma/migrations/20261209151100_module3_db_guards/migration.sql`.

**Feature 10: Price floor with live currency conversion.**

1. Open ENQ-2027-0041 → tab **Costing**. A checklist shows whether everything needed is filled in (bulletin, fabric price, trim prices, a rate card).
2. Press the Calculate button. It fetches the live USD→BDT rate, builds the cost step by step, and shows the price floor in BDT and USD against the buyer's target. The FX card says **Live** with the rate and its source time.
3. Open ENQ-2027-0044: this one is priced to be **loss-making** (a red status).
4. History at the bottom lists every earlier calculation, so each one can be reproduced.
5. Show the **Audit trail** entry `pricefloor.calculate`.
6. To show the missing-price protection: as Merchandiser, clear a fabric price on ENQ-2027-0041, then try to calculate. It refuses and tells you which price to enter. (Put the price back afterwards.)

Code: `src/modules/module3/price-floor/` (`calc.ts` the formula, `fx.ts`, `fx-calc.ts`, `service.ts`, `actions.ts`, `components/PriceFloorPanel.tsx`). Tables: `PriceFloorCalc`, `FxRate`.
Honest note: the "stale rate" fallback (internet down) is proven by automated tests, `src/modules/module3/price-floor/fx.integration.test.ts`. It is hard to demonstrate live without cutting the internet.

### Closing the demo

- Show the code: in VS Code open `prisma/schema.prisma`, then `src/lib/rbac.ts`, then one feature folder.
- Show the tests: run `npm test` in the terminal (40 pass).
- Show GitHub: https://github.com/moshfiqamin/Project_ordergate (private, so sign in to your GitHub account first).

---

## 7. How to show it in VS Code: the exact click path

In the Explorer panel on the left of VS Code, open `Project_ordergate`.

| To show | Click path in VS Code |
|---|---|
| Database tables | `prisma` → `schema.prisma` |
| Database history | `prisma` → `migrations` → each folder → `migration.sql` |
| Demo data | `prisma` → `seed.ts` |
| Roles and permissions | `src` → `lib` → `rbac.ts` |
| Accounts | `src` → `lib` → `demo-accounts.ts` |
| Sign in page | `src` → `app` → `login` → `page.tsx` |
| Sign in / out logic | `src` → `modules` → `common` → `auth-actions.ts` |
| Feature 1 | `src` → `modules` → `module1` → `enquiries` |
| Feature 2 | `src` → `modules` → `module1` → `operation-library` |
| Feature 3 | `src` → `modules` → `module1` → `operation-bulletin` |
| Feature 4 | `src` → `modules` → `module1` → `consumption-basis` |
| Feature 5 | `src` → `modules` → `module2` → `production-lines` |
| Feature 6 | `src` → `modules` → `module2` → `capacity-calendar` |
| Feature 7 | `src` → `modules` → `module2` → `capacity-netting` |
| Feature 8 | `src` → `modules` → `module2` → `feasibility-check` |
| Feature 9 | `src` → `modules` → `module3` → `cost-rate-cards` |
| Feature 10 | `src` → `modules` → `module3` → `price-floor` |
| The URL pages | `src` → `app` → `(app)` → pick the folder (for example `rate-cards` → `page.tsx`) |
| Unit tests | `src/modules/module1/module1.test.ts`, `module2/module2.test.ts`, `module2/capacity-netting/netting.test.ts`, `module3/module3.test.ts`, `module3/price-floor/fx.integration.test.ts` |
| Browser tests | `e2e` → `module3.spec.ts`, `modules1-2.spec.ts` |
| Pictures | `public` → `img` (24 photos: fabrics, styles, trims, lines, operations) |
| Styling | `src` → `styles` → `og.css`, `app.css` |

Handy VS Code shortcuts: `Cmd + P` opens any file by typing its name. `Cmd + Shift + F` searches all files (try `MODULE 3 / FEATURE 2`). `Cmd + B` hides or shows the Explorer.

---

## 8. Git and GitHub

- Git keeps the history. Each feature and fix was committed on its own with a clear message. See them with:

```bash
cd Project_ordergate
git log --oneline
```

- The code is on GitHub at https://github.com/moshfiqamin/Project_ordergate (private).
- To save new work: `git add -A`, `git commit -m "your message"`, `git push`.
- Not uploaded on purpose: `.env` (secrets), `node_modules` (can be rebuilt with `npm install`), `.next` (build output), and test output.

---

## 9. What was tested, and what was not

**Tested:**

- 40 automated unit and database tests pass (formulas, rounding, rate-card lookup, exchange-rate parsing and stale fallback, capacity netting, schedule maths).
- 9 Playwright browser scenarios pass in Google Chrome: roles being refused, validation errors, hold/commit/release, SMV versioning, bulletin save, line efficiency, calendar exception, user creation, audit trail, rate cards, price floor, loss-making case.
- TypeScript compiles with zero errors.
- Module 3 was also checked by hand in Chrome, including a live exchange rate from open.er-api.com.

**Not tested:**

- Phone and small-screen layouts. This project was built and checked for desktop screens only.
- A live demonstration of the stale-exchange-rate fallback (covered by automated tests instead).
- Production deployment. This is a local demo.

---

## 10. Complete file list

Every file tracked in the repository (the 24 photos in `public/img` are listed in the next section). "Lines" is the number of lines in the file. The description is taken from the comment at the top of the file.

| File | Lines | What it is |
|---|---|---|
| `.env.example` | 4 |  |
| `.gitignore` | 9 |  |
| `README.md` | 48 |  |
| `e2e/global-setup.ts` | 6 | Reset the database to the demo data before the suite runs (the seed wipes and reloads everything). |
| `e2e/helpers.ts` | 27 | Sign in by typing the demo email and password for a role. |
| `e2e/module3.spec.ts` | 60 | Module 3 (features 1 and 2) end to end, across roles. |
| `e2e/modules1-2.spec.ts` | 76 | Modules 1 and 2 plus common workflows, end to end (the flows that were not yet verified in the browser). |
| `next.config.mjs` | 6 |  |
| `package.json` | 52 |  |
| `playwright.config.ts` | 14 | Playwright end-to-end tests. They drive the REAL app in the installed Google Chrome (channel "chrome"), |
| `postcss.config.mjs` | 2 |  |
| `prisma/migrations/20261206192742_init/migration.sql` | 385 |  |
| `prisma/migrations/20261206192800_db_guards/migration.sql` | 38 |  |
| `prisma/migrations/20261209151009_module3_costing/migration.sql` | 84 |  |
| `prisma/migrations/20261209151100_module3_db_guards/migration.sql` | 20 |  |
| `prisma/migrations/migration_lock.toml` | 3 |  |
| `prisma/schema.prisma` | 447 | OrderGate - database schema (PostgreSQL via Prisma)            [DATABASE LAYER] |
| `prisma/seed.ts` | 231 | DATABASE SEED  (run with: npm run db:seed) |
| `src/app/(app)/admin/audit/page.tsx` | 26 | COMMON WORKFLOW 3 - audit trail: who did what, when, and (for decisions) why. |
| `src/app/(app)/admin/users/page.tsx` | 28 | COMMON WORKFLOW 2 - user accounts and roles. Admin only (checked on the server). |
| `src/app/(app)/calendar/page.tsx` | 73 | MODULE 2 / FEATURE 2 - working-day capacity calendar (month view). |
| `src/app/(app)/capacity/page.tsx` | 62 | MODULE 2 / FEATURE 3 - free capacity per line per week (available - committed - held). |
| `src/app/(app)/enquiries/[id]/bulletin/page.tsx` | 23 | MODULE 1 / FEATURE 3 - operation bulletin for one enquiry. |
| `src/app/(app)/enquiries/[id]/consumption/page.tsx` | 27 | MODULE 1 / FEATURE 4 - fabric and trim consumption basis. |
| `src/app/(app)/enquiries/[id]/costing/page.tsx` | 21 | MODULE 3 / FEATURE 2 - price floor with live currency conversion, shown inside the enquiry (tab). |
| `src/app/(app)/enquiries/[id]/edit/page.tsx` | 20 |  |
| `src/app/(app)/enquiries/[id]/feasibility/page.tsx` | 17 | MODULE 2 / FEATURE 4 - feasibility check shown inside the enquiry (tab). |
| `src/app/(app)/enquiries/[id]/page.tsx` | 79 | MODULE 1 - enquiry overview: facts, size x colour matrix and links to the other features. |
| `src/app/(app)/enquiries/new/page.tsx` | 18 | MODULE 1 / FEATURE 1 - create form. Only roles with "enquiry.write" (Merchandiser) may open it. |
| `src/app/(app)/enquiries/page.tsx` | 53 | MODULE 1 / FEATURE 1 - enquiry list with search and status filter. |
| `src/app/(app)/feasibility/page.tsx` | 27 | MODULE 2 / FEATURE 4 - pick any enquiry and run the backward-schedule check. |
| `src/app/(app)/layout.tsx` | 62 | Authenticated shell: sidebar + top bar. requireUser() here is the server-side gate for |
| `src/app/(app)/lines/page.tsx` | 10 | MODULE 2 / FEATURE 1 - production lines and efficiency profiles. |
| `src/app/(app)/operations/page.tsx` | 113 | MODULE 1 / FEATURE 2 - Operation and SMV library: master list (left) + detail (right). |
| `src/app/(app)/page.tsx` | 65 | Dashboard: a live snapshot built straight from the database. Read-only. |
| `src/app/(app)/rate-cards/page.tsx` | 10 | MODULE 3 / FEATURE 1 - cost rate cards. Everyone who plans can read; only the commercial manager edits. |
| `src/app/api/auth/[...nextauth]/route.ts` | 2 |  |
| `src/app/api/auth/session-expired/route.ts` | 12 | COMMON WORKFLOW 1 - stale session recovery. |
| `src/app/globals.css` | 8 | Global stylesheet: Tailwind (layout utilities) + self-hosted fonts + the OrderGate design system. |
| `src/app/layout.tsx` | 16 | Root layout: loads the global stylesheet and sets page metadata. No data fetching here. |
| `src/app/login/page.tsx` | 33 | Login screen. Public route (see middleware.ts). Redirects away if already signed in. |
| `src/lib/audit.ts` | 35 | Audit trail (Common workflow #3). |
| `src/lib/auth.config.ts` | 18 | Edge-safe half of the Auth.js config. middleware.ts imports THIS file only, because |
| `src/lib/auth.ts` | 63 | Auth.js v5 (Credentials provider, JWT sessions)   [Common workflow #1: login/logout] |
| `src/lib/dates.ts` | 65 | Date helpers. All calendar days are handled as UTC-midnight Date objects so a day |
| `src/lib/demo-accounts.ts` | 14 | Demo accounts for local development. The seed script (prisma/seed.ts) creates exactly |
| `src/lib/errors.ts` | 37 | Shared error type + the standard result shape every Server Action returns, so forms |
| `src/lib/prisma.ts` | 15 | Single shared Prisma client. In dev, Next.js hot-reloads modules, so we cache the |
| `src/lib/rbac.ts` | 70 | Role-based access control (Common workflow #2). |
| `src/middleware.ts` | 11 | Convenience gate: sends anonymous visitors to /login. NOT the security boundary |
| `src/modules/common/admin/UserAdmin.tsx` | 40 | Admin screen pieces (client): create-user form and per-row role / active controls. |
| `src/modules/common/admin/actions.ts` | 56 | COMMON WORKFLOW 2 - Admin role and access management (server actions). |
| `src/modules/common/auth-actions.ts` | 30 | COMMON WORKFLOW 1 - Login and Logout (server actions). |
| `src/modules/common/components/Crumbs.tsx` | 31 | Breadcrumb in the top bar, built from the URL (e.g. /enquiries/abc -> Enquiries / Detail). |
| `src/modules/common/components/Field.tsx` | 34 | Form field wrapper: label above, help or error below (never placeholder-as-label). |
| `src/modules/common/components/LoginForm.tsx` | 54 | Login form (Common workflow 1). Uses a server action through useActionState so the |
| `src/modules/common/components/LoginStage.tsx` | 58 | Interactive hero for the login screen: a real sewing-line photograph that tilts and |
| `src/modules/common/components/NavLinks.tsx` | 32 | Sidebar links. Client component only because it needs usePathname() to mark the active page. |
| `src/modules/common/components/Overlay.tsx` | 50 | Modal and Drawer built on the og- overlay look. Close on Escape or scrim click. |
| `src/modules/common/components/Toast.tsx` | 34 | Tiny toast system: wrap the app in <ToastProvider>, then call useToast()(kind, title, text). |
| `src/modules/common/nav.ts` | 37 | Sidebar menu definition. `roles` only controls what is SHOWN; the server still enforces |
| `src/modules/common/planning-context.ts` | 77 | Loads everything the pure planning maths (module2 calc.ts files) needs from the |
| `src/modules/module1/consumption-basis/actions.ts` | 54 | MODULE 1 / FEATURE 4 - Record fabric and trim consumption basis (merchandiser). |
| `src/modules/module1/consumption-basis/calc.ts` | 12 | MODULE 1 / FEATURE 4 - material requirement maths (pure). |
| `src/modules/module1/consumption-basis/components/ConsumptionForm.tsx` | 115 | MODULE 1 / FEATURE 4 - consumption basis form: fabric + dynamic trim list. |
| `src/modules/module1/consumption-basis/derive.ts` | 51 | Derived numbers that depend on the enquiry quantity and ship date: |
| `src/modules/module1/consumption-basis/queries.ts` | 23 | MODULE 1 / FEATURE 4 - data for the consumption basis page. |
| `src/modules/module1/consumption-basis/schema.ts` | 32 | MODULE 1 / FEATURE 4 - validation for the fabric + trim consumption basis. |
| `src/modules/module1/enquiries/actions.ts` | 77 | MODULE 1 / FEATURE 1 - Create and manage buyer enquiries (write side). |
| `src/modules/module1/enquiries/calc.ts` | 20 | MODULE 1 / FEATURE 1 - size x colour breakdown rules (pure maths). |
| `src/modules/module1/enquiries/components/EnquiryForm.tsx` | 193 | MODULE 1 / FEATURE 1 - Buyer enquiry form (create + edit). |
| `src/modules/module1/enquiries/components/EnquiryTabs.tsx` | 20 | Sub-navigation shown on every page of one enquiry (server component, plain links). |
| `src/modules/module1/enquiries/labels.ts` | 9 | Display helpers shared by enquiry screens (no database access here). |
| `src/modules/module1/enquiries/queries.ts` | 55 | MODULE 1 / FEATURE 1 - read side. Returns plain numbers/strings (never Prisma |
| `src/modules/module1/enquiries/schema.ts` | 46 | MODULE 1 / FEATURE 1 - Zod validation for a buyer enquiry. |
| `src/modules/module1/module1.test.ts` | 27 |  |
| `src/modules/module1/operation-bulletin/actions.ts` | 75 | MODULE 1 / FEATURE 3 - Save the style operation bulletin. |
| `src/modules/module1/operation-bulletin/calc.ts` | 14 | MODULE 1 / FEATURE 3 - bulletin totals (pure maths). |
| `src/modules/module1/operation-bulletin/components/BulletinBuilder.tsx` | 144 | MODULE 1 / FEATURE 3 - Bulletin builder (client). |
| `src/modules/module1/operation-bulletin/queries.ts` | 37 | MODULE 1 / FEATURE 3 - data for the bulletin builder page. |
| `src/modules/module1/operation-bulletin/schema.ts` | 23 | MODULE 1 / FEATURE 3 - what the browser may send when saving a bulletin. |
| `src/modules/module1/operation-library/actions.ts` | 124 | MODULE 1 / FEATURE 2 - Maintain the operation and SMV library (write side). |
| `src/modules/module1/operation-library/components/OperationForms.tsx` | 125 | MODULE 1 / FEATURE 2 - client forms for the SMV library (React Hook Form + Zod). |
| `src/modules/module1/operation-library/queries.ts` | 51 | MODULE 1 / FEATURE 2 - read side of the operation + SMV library. |
| `src/modules/module1/operation-library/resolve.ts` | 17 | Which SMV version applies on a given day? The one whose period [effectiveFrom, effectiveTo) |
| `src/modules/module1/operation-library/schema.ts` | 40 | MODULE 1 / FEATURE 2 - validation for the operation + SMV library. |
| `src/modules/module2/capacity-calendar/actions.ts` | 76 | MODULE 2 / FEATURE 2 - Maintain the working-day calendar (planner). |
| `src/modules/module2/capacity-calendar/calc.ts` | 109 | MODULE 2 / FEATURE 2 - Working-day capacity calendar: pure maths. |
| `src/modules/module2/capacity-calendar/components/CalendarTools.tsx` | 104 | MODULE 2 / FEATURE 2 - calendar tools (client): add-exception modal, revoke buttons, |
| `src/modules/module2/capacity-calendar/queries.ts` | 66 | MODULE 2 / FEATURE 2 - builds one month of the working-day calendar. |
| `src/modules/module2/capacity-calendar/schema.ts` | 35 | MODULE 2 / FEATURE 2 - validation for calendar exceptions and factory settings. |
| `src/modules/module2/capacity-netting/actions.ts` | 95 | MODULE 2 / FEATURE 3 - Reserve, commit and release capacity (production planner). |
| `src/modules/module2/capacity-netting/calc.ts` | 44 | MODULE 2 / FEATURE 3 - capacity netting maths (pure, unit-tested). |
| `src/modules/module2/capacity-netting/components/ReleaseButton.tsx` | 13 | Returns a reservation's minutes to the free pool (planner only; the server re-checks the role). |
| `src/modules/module2/capacity-netting/netting.test.ts` | 50 | Unit tests for Module 2 / Feature 3 (netting + allocation planning). Run: npm test |
| `src/modules/module2/capacity-netting/queries.ts` | 58 | MODULE 2 / FEATURE 3 - free capacity = available - committed - held, per line per week. |
| `src/modules/module2/feasibility-check/actions.ts` | 35 | MODULE 2 / FEATURE 4 - store a feasibility check so the verdict can be traced later. |
| `src/modules/module2/feasibility-check/calc.ts` | 224 | MODULE 2 / FEATURE 4 - Backward-schedule feasibility check: pure maths. |
| `src/modules/module2/feasibility-check/components/FeasibilityActions.tsx` | 22 | Buttons under the verdict: record the check (everyone who may run it) and, for planners, |
| `src/modules/module2/feasibility-check/components/FeasibilityPanel.tsx` | 102 | MODULE 2 / FEATURE 4 - the feasibility verdict for ONE enquiry (server component). |
| `src/modules/module2/feasibility-check/service.ts` | 38 | MODULE 2 / FEATURE 4 - one function that loads everything and runs the backward |
| `src/modules/module2/module2.test.ts` | 73 | Unit tests for module 2 pure maths. Run: npm test |
| `src/modules/module2/production-lines/actions.ts` | 86 | MODULE 2 / FEATURE 1 - Maintain production lines and efficiency profiles (planner). |
| `src/modules/module2/production-lines/calc.ts` | 28 | MODULE 2 / FEATURE 1 - Production lines & efficiency profile: pure maths. |
| `src/modules/module2/production-lines/components/LinesBoard.tsx` | 155 | MODULE 2 / FEATURE 1 - Production lines board (client): cards + edit drawer. |
| `src/modules/module2/production-lines/queries.ts` | 26 | MODULE 2 / FEATURE 1 - read side: lines with their CURRENT efficiency and derived daily capacity. |
| `src/modules/module2/production-lines/schema.ts` | 30 | MODULE 2 / FEATURE 1 - validation for production lines and efficiency revisions. |
| `src/modules/module3/cost-rate-cards/actions.ts` | 47 | MODULE 3 / FEATURE 1 - Maintain cost rate cards (commercial manager only; enforced here on the |
| `src/modules/module3/cost-rate-cards/calc.ts` | 36 | MODULE 3 / FEATURE 1 - rate card rules (pure, no database, no "server-only" so tests and UI can use it). |
| `src/modules/module3/cost-rate-cards/components/RateCardsBoard.tsx` | 115 | MODULE 3 / FEATURE 1 - Cost rate cards (client): version history + "new version" dialog. |
| `src/modules/module3/cost-rate-cards/queries.ts` | 25 | MODULE 3 / FEATURE 1 - read side: every rate card, newest first, and which one is in force today. |
| `src/modules/module3/cost-rate-cards/schema.ts` | 26 | MODULE 3 / FEATURE 1 - validation for cost rate cards. |
| `src/modules/module3/module3.test.ts` | 98 | Unit tests for Module 3 (features 1 and 2) pure maths. Run: npm test |
| `src/modules/module3/price-floor/actions.ts` | 52 | MODULE 3 / FEATURE 2 - Calculate the price floor with live currency conversion. |
| `src/modules/module3/price-floor/calc.ts` | 123 | MODULE 3 / FEATURE 2 - the price-floor maths (pure; no database, no network). |
| `src/modules/module3/price-floor/components/CalculateButton.tsx` | 22 | MODULE 3 / FEATURE 2 - the "Calculate price floor" button (client): calls the server action and toasts the res |
| `src/modules/module3/price-floor/components/PriceFloorPanel.tsx` | 117 | MODULE 3 / FEATURE 2 - the Costing tab (server component): readiness checklist, the latest |
| `src/modules/module3/price-floor/fx-calc.ts` | 36 | MODULE 3 / FEATURE 2 - exchange-rate rules (pure). The network call lives in fx.ts so these |
| `src/modules/module3/price-floor/fx.integration.test.ts` | 54 | Integration test for the exchange-rate chooser against the REAL database, with an injected fetcher |
| `src/modules/module3/price-floor/fx.ts` | 76 | MODULE 3 / FEATURE 2 - live USD -> BDT rate from the ExchangeRate open endpoint (open.er-api.com). |
| `src/modules/module3/price-floor/queries.ts` | 35 | MODULE 3 / FEATURE 2 - read side for the enquiry "Costing" tab. |
| `src/modules/module3/price-floor/service.ts` | 53 | MODULE 3 / FEATURE 2 - gathers every input of the price floor from the database. |
| `src/styles/app.css` | 76 |  |
| `src/styles/og.css` | 500 | 1. tokens |
| `src/test/server-only-stub.ts` | 1 |  |
| `tsconfig.json` | 21 |  |
| `vitest.config.ts` | 7 | "server-only" throws outside Next.js, so tests alias it to an empty stub |

### Photos (assets) in `public/img`

All are JPEG files used as thumbnails and illustrations in the app: `fabric-drape`, `fabric-linen`, `fabric-pique`, `fabric-waste`, `line-floor`, `line-machines`, `line-wide`, `op-closeup`, `op-hands`, `op-machine`, `op-presser`, `style-model`, `style-polo-black`, `style-polo-folded`, `style-polo-rack`, `style-rack`, `style-tee-white`, `swatch-navy`, `swatch-olive`, `swatch-white`, `trim-buttons`, `trim-spools`, `trim-thread-cones`, `trim-thread-dark`.

### Folders you can ignore

- `node_modules/`: downloaded libraries (not our code).
- `.next/`: temporary build output.
- `test-results/`: temporary output from browser tests.

---

*Good luck with the demo!*
