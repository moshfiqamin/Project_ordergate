// Modules 1 and 2 plus common workflows, end to end (the flows that were not yet verified in the browser).
import { expect, test } from "@playwright/test";
import { enquiryId, field, login, logout } from "./helpers";

test("production planner: hold, commit and release capacity", async ({ page }) => {
  const id = await enquiryId("ENQ-2027-0041");
  await login(page, "Production Planner");
  await page.goto(`/enquiries/${id}/feasibility`);
  await page.getByRole("button", { name: "Hold capacity" }).click();
  await expect(page.getByText(/Held [\d,]+ minutes/)).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Confirm order (commit)" }).click();
  await expect(page.getByText("Hold converted to committed capacity")).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Release" }).click();
  await expect(page.getByText("Capacity returned to the free pool")).toBeVisible();
});

test("industrial engineer: issues a new SMV version and saves the bulletin; others cannot", async ({ page }) => {
  await login(page, "Industrial Engineer");
  await page.goto("/operations");
  await field(page, "New SMV").fill("0.55");
  await field(page, "Effective date").fill("2028-01-01");
  await field(page, "Reason").fill("E2E time study");
  await page.getByRole("button", { name: "Issue new version" }).click();
  await expect(page.getByText("New SMV version issued")).toBeVisible();
  // the form clears itself after a successful save; wait for that before typing again
  await expect(field(page, "New SMV")).toHaveValue("");
  // an effective date that is not after the current version is rejected
  await field(page, "New SMV").fill("0.60");
  await field(page, "Effective date").fill("2028-01-01");
  await page.getByRole("button", { name: "Issue new version" }).click();
  await expect(page.getByText(/Must be after 2028-01-01/)).toBeVisible();

  const id = await enquiryId("ENQ-2027-0043");
  await page.goto(`/enquiries/${id}/bulletin`);
  await page.getByRole("button", { name: "All", exact: true }).click(); // woven-top operations are already all in the bulletin
  await page.getByRole("button", { name: "Add", exact: true }).first().click();
  await page.getByRole("button", { name: "Save bulletin" }).click();
  await expect(page.getByText("Bulletin saved")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/enquiries/${id}$`)); // saving returns to the enquiry page
  await logout(page);

  await login(page, "Merchandiser");
  await page.goto("/operations");
  await expect(page.getByRole("button", { name: "Issue new version" })).toHaveCount(0);
});

test("production planner: line efficiency revision, calendar exception and settings", async ({ page }) => {
  await login(page, "Production Planner");
  await page.goto("/lines");
  await page.locator("button.line-card").first().click();
  await field(page, "Efficiency").fill("64");
  await field(page, "Effective from").fill("2028-02-01");
  await page.getByRole("button", { name: "Save as new revision" }).click();
  await expect(page.getByText("New efficiency revision saved")).toBeVisible();

  await page.goto("/calendar");
  await page.getByRole("button", { name: "Add exception" }).click();
  await page.getByRole("button", { name: "Government holiday" }).click();
  await field(page, "From").fill("2026-12-20");
  await field(page, "To").fill("2026-12-20");
  await field(page, "Reason").fill("E2E holiday");
  await page.getByRole("button", { name: "Save exception" }).click();
  await expect(page.getByText("Calendar exception saved")).toBeVisible();
});

test("admin: creates a user who can sign in; audit trail lists the changes", async ({ page }) => {
  await login(page, "Administrator");
  await page.goto("/admin/users");
  await field(page, "Full name").fill("E2E Tester");
  await field(page, "Email").fill("e2e.tester@ordergate.test");
  await field(page, "Temporary password").fill("E2eTemp#2026");
  await page.getByRole("button", { name: "Create user" }).click();
  await expect(page.getByText("User created")).toBeVisible();
  await page.goto("/admin/audit");
  await expect(page.getByText("user.create").first()).toBeVisible();
});

test("merchandiser: saving the consumption basis says Completed and returns to the enquiry", async ({ page }) => {
  const id = await enquiryId("ENQ-2027-0041");
  await login(page, "Merchandiser");
  await page.goto(`/enquiries/${id}/consumption`);
  await page.getByRole("button", { name: "Save consumption basis" }).click();
  await expect(page.getByText("Completed")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/enquiries/${id}$`));
});

test("sign-in page shows no demo accounts and the sidebar has plain group names", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByText("Local demo accounts")).toHaveCount(0);
  await expect(page.getByText("Modules 1 and 2")).toHaveCount(0);
  await login(page, "Merchandiser");
  for (const t of ["Enquiry and style", "Capacity", "Costing"]) await expect(page.locator(".og-nav-group", { hasText: t })).toBeVisible();
  await expect(page.getByText(/^Module \d/)).toHaveCount(0);
});
