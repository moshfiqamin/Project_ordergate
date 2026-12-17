// =============================================================================
// DATABASE SEED  (run with: npm run db:seed)
// Wipes every table and loads realistic demo data that matches the Figma mockups:
// 5 users, factory settings, styles, an operation + SMV library with version history,
// 6 production lines with efficiency history, a March 2027 calendar with Eid / holiday /
// compensating / overtime / maintenance exceptions, 4 buyer enquiries with bulletins,
// consumption bases and some committed capacity.
// DEV ONLY - it deletes existing data.
// =============================================================================
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "../src/lib/demo-accounts";
import { parseDay, weekStartSat, addDays, toISODay } from "../src/lib/dates";
import { loadPlanningContext } from "../src/modules/common/planning-context";
import { latestFabricIgnoringLoad } from "../src/modules/module2/feasibility-check/calc";
import { lineWeeks } from "../src/modules/module2/capacity-calendar/calc";
import { fabricPerPiece, withWastage } from "../src/modules/module1/consumption-basis/calc";
import { totalSmv, totalMinutes } from "../src/modules/module1/operation-bulletin/calc";
import { seedDecisions } from "./seed-decisions";

const D = (s: string) => parseDay(s)!;

async function wipe() {
  await prisma.alert.deleteMany(); // no foreign key, so not covered by the cascade below
  // CASCADE clears dependants; RESTART IDENTITY is harmless (ids are cuids).
  await prisma.$executeRawUnsafe(
    `TRUNCATE "AuditLog","FeasibilityRun","CapacityAllocation","CalendarException","EfficiencyRevision","ProductionLine",
     "PriceFloorCalc","CostRateCard","FxRate","TrimItem","ConsumptionBasis","BulletinOperation","Bulletin","OperationSmvVersion","Operation",
     "EnquiryBreakdown","Enquiry","Style","FactorySettings","User" RESTART IDENTITY CASCADE`,
  );
}

async function main() {
  await wipe();

  // ---- users (one per role) ----
  const hash = await bcrypt.hash(process.env.SEED_PASSWORD || DEMO_PASSWORD, 10) /* set SEED_PASSWORD for a public deployment */;
  const users: Record<string, string> = {};
  for (const a of DEMO_ACCOUNTS) {
    const u = await prisma.user.create({ data: { email: a.email, name: a.name, role: a.role, passwordHash: hash } });
    users[a.role] = u.id;
  }

  await prisma.factorySettings.create({ data: { id: 1, weeklyOffDays: [5] } });

  // ---- styles ----
  const styleData = [
    { code: "ST-4410", name: "Men's Pique Polo, 220 GSM", category: "Knit top", imageUrl: "/img/style-polo-black.jpg", description: "3-button placket, ribbed collar, side vents" },
    { code: "ST-3305", name: "Crew Neck Tee, 180 GSM", category: "Knit top", imageUrl: "/img/style-tee-white.jpg", description: "Single jersey, tubular body, taped neck" },
    { code: "ST-2201", name: "Oxford Button-Down Shirt", category: "Woven top", imageUrl: "/img/style-polo-rack.jpg", description: "Button-down collar, chest pocket" },
    { code: "ST-5120", name: "Fleece Zip Jacket", category: "Outerwear", imageUrl: "/img/style-rack.jpg", description: "Full zip, two welt pockets" },
    { code: "ST-6010", name: "Kids Jersey Tee", category: "Kids knit", imageUrl: "/img/style-polo-folded.jpg", description: "Soft jersey with snap shoulder" },
  ];
  const styles: Record<string, string> = {};
  for (const s of styleData) styles[s.code] = (await prisma.style.create({ data: s })).id;

  // ---- operation + SMV library (versions never overwritten) ----
  type Op = { code: string; name: string; category: "CUTTING" | "SEWING" | "FINISHING"; machine: string; garment: string; img: string; versions: [number, string][] };
  const ops: Op[] = [
    { code: "CUT-010", name: "Fabric Lay & Spread", category: "CUTTING", machine: "Spreader", garment: "All", img: "/img/op-closeup.jpg", versions: [[0.85, "2026-01-03"]] },
    { code: "CUT-020", name: "Cut Panels", category: "CUTTING", machine: "Straight knife", garment: "All", img: "/img/op-closeup.jpg", versions: [[1.1, "2026-01-03"]] },
    { code: "SEW-110", name: "Attach Collar", category: "SEWING", machine: "SNLS", garment: "Knit top", img: "/img/op-hands.jpg", versions: [[2.2, "2026-01-03"], [2.05, "2026-06-12"], [1.95, "2026-11-01"]] },
    { code: "SEW-120", name: "Side Seam Close", category: "SEWING", machine: "Overlock 4T", garment: "Knit top", img: "/img/op-machine.jpg", versions: [[1.4, "2026-01-03"]] },
    { code: "SEW-130", name: "Attach Sleeve", category: "SEWING", machine: "Overlock 4T", garment: "Knit top", img: "/img/op-machine.jpg", versions: [[1.7, "2026-01-03"], [1.65, "2026-08-01"]] },
    { code: "SEW-140", name: "Hem Bottom", category: "SEWING", machine: "Flatlock", garment: "Knit top", img: "/img/op-presser.jpg", versions: [[0.95, "2026-01-03"]] },
    { code: "SEW-150", name: "Shoulder Join", category: "SEWING", machine: "Overlock 4T", garment: "Knit top", img: "/img/op-machine.jpg", versions: [[0.8, "2026-01-03"]] },
    { code: "SEW-160", name: "Placket Make", category: "SEWING", machine: "SNLS + jig", garment: "Knit top", img: "/img/op-hands.jpg", versions: [[2.1, "2026-01-03"]] },
    { code: "SEW-170", name: "Button Hole", category: "SEWING", machine: "Buttonhole auto", garment: "All", img: "/img/op-closeup.jpg", versions: [[0.55, "2026-01-03"]] },
    { code: "SEW-180", name: "Button Attach", category: "SEWING", machine: "Button stitch", garment: "All", img: "/img/op-closeup.jpg", versions: [[0.6, "2026-01-03"]] },
    { code: "SEW-190", name: "Pocket Attach", category: "SEWING", machine: "SNLS", garment: "Woven top", img: "/img/op-hands.jpg", versions: [[1.25, "2026-01-03"]] },
    { code: "SEW-200", name: "Cuff Attach", category: "SEWING", machine: "Overlock 4T", garment: "Woven top", img: "/img/op-machine.jpg", versions: [[1.15, "2026-01-03"]] },
    { code: "SEW-210", name: "Neck Tape Attach", category: "SEWING", machine: "Flatlock", garment: "Knit top", img: "/img/op-presser.jpg", versions: [[0.9, "2026-01-03"]] },
    { code: "FIN-310", name: "Thread Trim & Clean", category: "FINISHING", machine: "Hand", garment: "All", img: "/img/op-hands.jpg", versions: [[0.7, "2026-01-03"]] },
    { code: "FIN-320", name: "Press & Fold", category: "FINISHING", machine: "Steam press", garment: "All", img: "/img/op-presser.jpg", versions: [[0.9, "2026-01-03"]] },
    { code: "FIN-330", name: "Poly Pack", category: "FINISHING", machine: "Hand", garment: "All", img: "/img/op-hands.jpg", versions: [[0.45, "2026-01-03"]] },
  ];
  type OpIds = { id: string; versionId: string; smv: number; code: string; name: string; machine: string; category: Op["category"] };
  const opByCode: Record<string, OpIds> = {};
  for (const o of ops) {
    const op = await prisma.operation.create({
      data: { code: o.code, name: o.name, category: o.category, machineType: o.machine, garmentCategory: o.garment, imageUrl: o.img },
    });
    let current: OpIds | undefined;
    for (let i = 0; i < o.versions.length; i++) {
      const [smv, from] = o.versions[i];
      const next = o.versions[i + 1];
      const v = await prisma.operationSmvVersion.create({
        data: {
          operationId: op.id, version: i + 1, smv, effectiveFrom: D(from), effectiveTo: next ? D(next[1]) : null,
          note: i === 0 ? "Baseline from the 2026 standard data set" : "Time study re-run",
          createdById: users.INDUSTRIAL_ENGINEER, createdByName: "Jubair Hossain",
        },
      });
      current = { id: op.id, versionId: v.id, smv, code: o.code, name: o.name, machine: o.machine, category: o.category };
    }
    opByCode[o.code] = current!;
  }

  // ---- production lines + efficiency history (figma numbers) ----
  const lineData = [
    { code: "LN-01", name: "Line 1", ops: 42, hours: 10, cats: ["Knit top"], img: "/img/line-wide.jpg", eff: [[60, "2026-06-01"], [68, "2026-11-01"]], active: true },
    { code: "LN-02", name: "Line 2", ops: 46, hours: 10, cats: ["Woven top"], img: "/img/line-machines.jpg", eff: [[61, "2026-06-01"], [64, "2026-11-01"]], active: true },
    { code: "LN-03", name: "Line 3", ops: 48, hours: 10, cats: ["Knit top"], img: "/img/line-floor.jpg", eff: [[57, "2026-06-01"], [59, "2026-07-01"], [58, "2026-08-01"], [60, "2026-09-01"], [61, "2026-10-01"], [62, "2026-11-01"]], active: true },
    { code: "LN-04", name: "Line 4", ops: 40, hours: 10, cats: ["Outerwear"], img: "/img/line-wide.jpg", eff: [[55, "2026-06-01"], [58, "2026-11-01"]], active: true },
    { code: "LN-05", name: "Line 5", ops: 36, hours: 8, cats: ["Kids knit", "Knit top"], img: "/img/line-machines.jpg", eff: [[68, "2026-06-01"], [71, "2026-11-01"]], active: true },
    { code: "LN-06", name: "Line 6", ops: 30, hours: 8, cats: ["Woven top"], img: "/img/line-floor.jpg", eff: [[50, "2026-06-01"]], active: false },
  ] as const;
  const lineId: Record<string, string> = {};
  for (const l of lineData) {
    const line = await prisma.productionLine.create({
      data: { code: l.code, name: l.name, operatorCount: l.ops, hoursPerDay: l.hours, categories: [...l.cats], imageUrl: l.img, active: l.active, floorNote: "Sewing floor 2" },
    });
    lineId[l.code] = line.id;
    for (const [pct, from] of l.eff) {
      await prisma.efficiencyRevision.create({ data: { lineId: line.id, efficiencyPct: pct, effectiveFrom: D(from), createdByName: "Moshfiqul Amin", reason: "Monthly line efficiency review" } });
    }
  }

  // ---- calendar exceptions (March 2027, as in the Figma calendar) ----
  const ex = [
    { type: "EID_SHUTDOWN", s: "2027-03-08", e: "2027-03-11", reason: "Eid shutdown, notified to buyers" },
    { type: "HOLIDAY", s: "2027-03-17", e: "2027-03-17", reason: "National holiday" },
    { type: "COMPENSATING_DAY", s: "2027-03-19", e: "2027-03-19", reason: "Compensates the Eid block" },
    { type: "MAINTENANCE", s: "2027-03-23", e: "2027-03-23", reason: "Scheduled machine maintenance", line: "LN-04" },
    { type: "OVERTIME", s: "2027-03-24", e: "2027-03-24", reason: "Approved overtime, +2 h", extra: 2 },
    { type: "OVERTIME", s: "2027-03-30", e: "2027-03-30", reason: "Approved overtime, +2 h", extra: 2 },
  ] as const;
  for (const e of ex) {
    await prisma.calendarException.create({
      data: { type: e.type, startDate: D(e.s), endDate: D(e.e), reason: e.reason, createdByName: "Moshfiqul Amin",
        lineId: "line" in e ? lineId[e.line] : null, extraHours: "extra" in e ? e.extra : null },
    });
  }

  // ---- Module 3: two versions of the cost rate card + one stored FX rate (used as the offline fallback) ----
  const cm = users.COMMERCIAL_MANAGER;
  await prisma.costRateCard.create({ data: { effectiveFrom: D("2026-01-01"), costMinuteRate: 3.0, overheadRatePerMin: 1.0, commissionPct: 4, freightPerPc: 6, freightCurrency: "BDT", minMarginPct: 8, note: "Initial 2026 rate card", createdById: cm, createdByName: "Mehjabin Tabassum" } });
  await prisma.costRateCard.create({ data: { effectiveFrom: D("2026-07-01"), costMinuteRate: 3.2, overheadRatePerMin: 1.1, commissionPct: 5, freightPerPc: 7, freightCurrency: "BDT", minMarginPct: 10, note: "Mid-year wage and freight review", createdById: cm, createdByName: "Mehjabin Tabassum" } });
  await prisma.fxRate.create({ data: { quote: "BDT", rate: 122.0, source: "SEED", sourceUpdatedAt: new Date("2026-12-01T00:00:00Z") } });

  // ---- enquiries, bulletins, consumption ----
  const plan = await loadPlanningContext();
  const colours = ["White", "Navy", "Olive"];
  const sizes = ["S", "M", "L", "XL", "XXL"];
  type Enq = { ref: string; buyer: string; style: string; qty: number; price: number; ship: string; status: "OPEN" | "CONFIRMED" | "QUOTED"; grid: number[][]; bulletin: string[]; fabric: [string, "PER_PIECE" | "PER_DOZEN", number, number, number]; trims: [string, string, number][] };
  // MODULE 3 demo prices (BDT): [fabric price per unit, [trim prices in the order the trims are listed]].
  // ENQ-0044 is priced so the target sits BELOW cost, to show the loss-making state.
  const PRICES: Record<string, [number, number[]]> = {
    "ENQ-2027-0041": [620, [120, 1.2, 2.5, 2.5]],
    "ENQ-2027-0042": [560, [120, 1.0, 2.5]],
    "ENQ-2027-0043": [290, [1.0, 18, 2.5]],
    "ENQ-2027-0044": [1100, [95, 120]],
    "ENQ-2027-0045": [560, [120, 1.0, 2.5]],
    "ENQ-2027-0046": [560, [120, 1.0, 2.5]],
    "ENQ-2027-0047": [560, [120, 1.0, 2.5]],
  };
  const tee = (ref: string, buyer: string, qty: number, price: number, ship: string): Enq => ({
    ref, buyer, style: "ST-3305", qty, price, ship, status: "OPEN",
    grid: [[100, 200, 200, 100, 100], [100, 200, 200, 100, 100], [100, 200, 200, 100, 100]],
    bulletin: ["CUT-010", "CUT-020", "SEW-150", "SEW-130", "SEW-120", "SEW-210", "SEW-140", "FIN-310", "FIN-320", "FIN-330"],
    fabric: ["180 GSM single jersey", "PER_PIECE", 0.26, 4, 20], trims: [["Sewing thread", "cone", 0.003], ["Neck label", "pcs", 1], ["Poly bag", "pcs", 1]],
  });
  const enquiries: Enq[] = [
    { ref: "ENQ-2027-0041", buyer: "Northwind Apparel", style: "ST-4410", qty: 40000, price: 4.1, ship: "2027-04-15", status: "OPEN",
      grid: [[1400, 3200, 4000, 2600, 1000], [1600, 3600, 4400, 2800, 1200], [1600, 3400, 4400, 3000, 1800]],
      bulletin: ["CUT-010", "CUT-020", "SEW-150", "SEW-130", "SEW-120", "SEW-110", "SEW-160", "SEW-170", "SEW-180", "SEW-140", "FIN-310", "FIN-320", "FIN-330"],
      fabric: ["220 GSM cotton pique", "PER_DOZEN", 3.1, 5, 45], trims: [["Sewing thread", "cone", 0.004], ["Buttons", "pcs", 3], ["Neck tape", "m", 0.7], ["Poly bag", "pcs", 1]] },
    { ref: "ENQ-2027-0042", buyer: "Lindberg Retail", style: "ST-3305", qty: 18000, price: 3.2, ship: "2027-03-25", status: "CONFIRMED",
      grid: [[900, 1500, 1800, 900, 300], [900, 1500, 1800, 900, 300], [900, 1500, 1800, 900, 300]].map((r) => r.map((n) => n)),
      bulletin: ["CUT-010", "CUT-020", "SEW-150", "SEW-130", "SEW-120", "SEW-210", "SEW-140", "FIN-310", "FIN-320", "FIN-330"],
      fabric: ["180 GSM single jersey", "PER_PIECE", 0.26, 4, 30], trims: [["Sewing thread", "cone", 0.003], ["Neck label", "pcs", 1], ["Poly bag", "pcs", 1]] },
    { ref: "ENQ-2027-0043", buyer: "Marchetti SpA", style: "ST-2201", qty: 12000, price: 6.8, ship: "2027-04-30", status: "QUOTED",
      grid: [[800, 1200, 1100, 600, 300], [800, 1200, 1100, 600, 300], [400, 600, 550, 300, 150]],
      bulletin: ["CUT-010", "CUT-020", "SEW-190", "SEW-200", "SEW-170", "SEW-180", "FIN-310", "FIN-320", "FIN-330"],
      fabric: ["Oxford cotton 140 GSM", "PER_PIECE", 1.45, 5, 40], trims: [["Buttons", "pcs", 8], ["Interlining", "m", 0.15], ["Poly bag", "pcs", 1]] },
    { ref: "ENQ-2027-0044", buyer: "Northwind Apparel", style: "ST-5120", qty: 6000, price: 14.5, ship: "2027-02-20", status: "OPEN",
      grid: [[500, 800, 800, 600, 300], [300, 500, 500, 400, 300], [100, 200, 200, 150, 150]],
      bulletin: ["CUT-010", "CUT-020", "SEW-130", "SEW-120", "FIN-310", "FIN-330"],
      fabric: ["Polar fleece 280 GSM", "PER_PIECE", 1.9, 6, 55], trims: [["Zipper", "pcs", 1], ["Sewing thread", "cone", 0.006]] },
    tee("ENQ-2027-0045", "Harbor & Co", 3000, 3.4, "2027-04-20"),
    tee("ENQ-2027-0046", "Kestrel Sport", 2500, 3.0, "2027-05-05"),
    tee("ENQ-2027-0047", "Delta Basics", 4000, 1.2, "2027-05-12"),
  ];

  for (const q of enquiries) {
    // keep the grid honest: force the sum to equal the quantity by adjusting the biggest cell
    const flat = q.grid.flat();
    const gap = q.qty - flat.reduce((a, b) => a + b, 0);
    q.grid[0][2] += gap;

    const enquiry = await prisma.enquiry.create({
      data: { reference: q.ref, buyerName: q.buyer, styleId: styles[q.style], quantity: q.qty, targetPricePerPc: q.price,
        shipmentDate: D(q.ship), status: q.status, createdById: users.MERCHANDISER,
        breakdown: { create: q.grid.flatMap((row, ci) => row.map((quantity, si) => ({ colour: colours[ci], size: sizes[si], quantity }))) } },
    });

    // bulletin (SMV snapshotted from the current version of each library operation)
    const lines = q.bulletin.map((c) => opByCode[c]);
    const smv = totalSmv(lines.map((l) => ({ smv: l.smv })));
    const mins = totalMinutes(smv, q.qty);
    await prisma.bulletin.create({
      data: { enquiryId: enquiry.id, totalSmv: smv, totalMinutes: mins, updatedById: users.INDUSTRIAL_ENGINEER,
        operations: { create: lines.map((l, i) => ({ sequence: i + 1, operationId: l.id, smvVersionId: l.versionId, code: l.code, name: l.name, machineType: l.machine, category: l.category, smv: l.smv })) } },
    });

    // consumption basis
    const [fabricName, unit, cons, wastage, leadDays] = q.fabric;
    const perPc = fabricPerPiece(unit, cons);
    const category = styleData.find((s) => s.code === q.style)!.category;
    const eligible = plan.lines.filter((l) => l.active && l.categories.includes(category));
    const { latestFabric } = latestFabricIgnoringLoad({ shipmentDate: D(q.ship), requiredMinutes: mins, lead: plan.lead, lines: eligible, ctx: plan.ctx });
    await prisma.consumptionBasis.create({
      data: { enquiryId: enquiry.id, fabricName, fabricUnit: unit, fabricConsumption: cons, wastagePct: wastage, supplierLeadDays: leadDays,
        fabricUnitPrice: PRICES[q.ref][0], fabricPriceCurrency: "BDT", fabricPerPiece: perPc, totalFabricRequired: withWastage(perPc, q.qty, wastage), latestFabricInhouse: latestFabric,
        trims: { create: q.trims.map(([name, u, per], ti) => ({ name, unit: u, perPiece: per, totalRequired: withWastage(per, q.qty, wastage), unitPrice: PRICES[q.ref][1][ti], priceCurrency: "BDT" })) } },
    });

    // confirmed order: commit its minutes across the eligible lines for 4 weeks in March
    if (q.status === "CONFIRMED") {
      const eligibleLines = eligible.filter((l) => l.code === "LN-01" || l.code === "LN-03");
      const weeks = ["2027-02-27", "2027-03-06", "2027-03-13", "2027-03-20"];
      const cells = eligibleLines.length * weeks.length;
      for (const l of eligibleLines) {
        for (const w of weeks) {
          const avail = lineWeeks(l, plan.ctx, D(w), addDays(D(w), 6))[0].minutes;
          const minutes = Math.min(Math.ceil(mins / cells), avail);
          await prisma.capacityAllocation.create({ data: { enquiryId: enquiry.id, lineId: l.id, weekStart: weekStartSat(D(w)), minutes, status: "COMMITTED", createdByName: "Moshfiqul Amin" } });
        }
      }
    }
    // quoted order: a tentative hold on Line 2 that expires in a few days
    if (q.status === "QUOTED") {
      const l2 = plan.lines.find((l) => l.code === "LN-02")!;
      for (const w of ["2027-03-27", "2027-04-03", "2027-04-10"]) {
        const avail = lineWeeks(l2, plan.ctx, D(w), addDays(D(w), 6))[0].minutes;
        await prisma.capacityAllocation.create({ data: { enquiryId: enquiry.id, lineId: l2.id, weekStart: D(w), minutes: Math.min(Math.ceil(mins / 3), avail), status: "HELD", expiresAt: addDays(new Date(), 5), createdByName: "Moshfiqul Amin" } });
      }
    }
  }

  await seedDecisions();

  await prisma.auditLog.create({ data: { actorId: users.ADMIN, actorName: "Factory Admin", actorRole: "ADMIN", action: "seed.load", entity: "System", entityId: "seed", reason: "Initial demo data loaded", after: { enquiries: enquiries.length } } });
  console.log(`Seeded. Weeks anchor example: ${toISODay(weekStartSat(D("2027-03-10")))}`);
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
