// Verdict, quotation, override, holds, variance, reports and alerts, driven through the real screens.
import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { enquiryId, login, logout, type DemoRole } from "./helpers";

// start from clean demo data: the earlier specs change the same enquiries
test.beforeAll(() => { execSync("npm run db:seed", { stdio: "ignore" }); });

const as = async (page: Page, role: DemoRole, url: string) => {
  await page.context().clearCookies();
  await login(page, role);
  await page.goto(url);
};
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" }).first();
const seen = (page: Page, text: string | RegExp) => expect(page.getByText(text).first()).toBeVisible({ timeout: 30_000 });

async function verdictFor(page: Page, ref: string) {
  const id = await enquiryId(ref);
  await as(page, "Merchandiser", `/enquiries/${id}/costing`);
  await button(page, /Calculate price floor|Recalculate/).click();
  await seen(page, /Price floor calculated/);
  await page.goto(`/enquiries/${id}/verdict`);
  await button(page, /Produce (a new )?verdict/).click();
  await seen(page, /Verdict: /);
  return id;
}

test("verdict, quotation versions, buyer response, hold extension and confirmation", async ({ page }) => {
  const id = await verdictFor(page, "ENQ-2027-0041");
  await expect(page.locator(".og-verdict-t")).toHaveText("Accept");

  await page.goto(`/enquiries/${id}/quotations`);
  await button(page, "Issue quotation and hold capacity").click();
  await seen(page, "Issued ENQ-2027-0041-Q1 and held capacity");
  await button(page, "Issue quotation and hold capacity").click();
  await seen(page, "Issued ENQ-2027-0041-Q2 and held capacity");
  await expect(page.locator("tr", { hasText: "ENQ-2027-0041-Q1" })).toContainText("superseded");
  await page.locator("select[name=buyerResponse]").selectOption("ACCEPTED");
  await button(page, "Save response").click();
  await seen(page, "Buyer response saved");

  await as(page, "Production Planner", "/holds");
  const hold = page.locator(".og-panel", { hasText: "ENQ-2027-0041-Q2" });
  await expect(hold).toContainText("Buyer response: accepted");
  await hold.getByRole("button", { name: "Extend" }).click();
  await seen(page, "Hold extended by 3 days");
  await hold.getByRole("button", { name: "Confirm order" }).click();
  await seen(page, "Hold converted to committed capacity");
  await expect(hold).toHaveCount(0);
});

test("a declined enquiry needs a commercial manager override with a written reason", async ({ page }) => {
  const id = await verdictFor(page, "ENQ-2027-0044");
  await expect(page.locator(".og-verdict-t")).toHaveText("Decline");
  await page.goto(`/enquiries/${id}/quotations`);
  await seen(page, /must override it/);
  await logout(page);

  await as(page, "Commercial Manager", `/enquiries/${id}/verdict`);
  await page.locator("textarea[name=reason]").fill("short");
  await button(page, "Save override").click();
  await expect(page.getByText("Override recorded")).toHaveCount(0); // the browser blocks a short reason
  await page.locator("textarea[name=reason]").fill("Strategic buyer, approved below the floor for this season");
  await button(page, "Save override").click();
  await seen(page, "Override recorded");
  await seen(page, "Decline to Accept");
  await page.goto("/alerts");
  await seen(page, "Verdict overridden on ENQ-2027-0044");
});

test("variance review updates the line efficiency profile", async ({ page }) => {
  await as(page, "Industrial Engineer", "/variance");
  await expect(page.locator("tr", { hasText: "ENQ-2027-0047" })).toContainText("loss");
  await page.getByRole("link", { name: "ENQ-2027-0042" }).click();
  await page.locator("input[name^=smv_]").first().fill("9.5");
  await page.locator("input[name^=eff_]").first().fill("55");
  await button(page, "Save actuals").click();
  await seen(page, "Actuals saved");
  await button(page, /^Update LN-/).click();
  await seen(page, "Line efficiency profile updated");
});

test("reports, CSV export and alert check", async ({ page }) => {
  await as(page, "Merchandiser", "/reports");
  for (const [type, title] of [["pipeline", "Enquiry pipeline"], ["winloss", "Win and loss"], ["utilisation", "Capacity utilisation"], ["margin", "Margin variance"]]) {
    await page.locator("select[name=type]").selectOption(type);
    await button(page, "Generate report").click();
    await expect(page).toHaveURL(new RegExp(`type=${type}`));
    await expect(page.locator("h2", { hasText: title })).toBeVisible();
    await expect(page.locator("tbody tr").first()).toBeVisible();
    const res = await page.request.get(`/api/reports/csv?type=${type}`);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/csv");
  }
  await page.goto("/alerts");
  await button(page, "Check now").click();
  await seen(page, /need attention|needs attention/);
  await seen(page, "Capacity hold for ENQ-2027-0045-Q1 is about to expire");
  const count = await page.locator(".og-panel").count();
  await button(page, "Check now").click(); // the same events are not raised twice
  await page.waitForTimeout(2500);
  await page.reload();
  await expect(page.locator(".og-panel")).toHaveCount(count);
});

test("the alert check route and report export refuse anonymous callers", async ({ request }) => {
  expect((await request.get("/api/cron/alerts")).status()).toBe(401);
  const csv = await request.get("/api/reports/csv", { maxRedirects: 0 });
  expect([307, 302, 401, 403]).toContain(csv.status());
});
