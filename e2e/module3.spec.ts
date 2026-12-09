// Module 3 (features 1 and 2) end to end, across roles.
import { expect, test } from "@playwright/test";
import { enquiryId, field, login, logout } from "./helpers";

test("only the commercial manager can add a rate card version; invalid percentages are rejected", async ({ page }) => {
  await login(page, "Merchandiser");
  await page.goto("/rate-cards");
  await expect(page.getByRole("heading", { name: "Cost rate cards" })).toBeVisible();
  await expect(page.getByRole("button", { name: "New version" })).toHaveCount(0); // read only for a merchandiser
  await logout(page);

  await login(page, "Commercial Manager");
  await page.goto("/rate-cards");
  await page.getByRole("button", { name: "New version" }).click();
  await field(page, "Commission").fill("60");
  await field(page, "Minimum acceptable margin").fill("45");
  await page.getByRole("button", { name: "Save version" }).click();
  await expect(page.getByText("Commission plus minimum margin must be below 100%")).toBeVisible();

  await field(page, "Commission").fill("5");
  await field(page, "Minimum acceptable margin").fill("12");
  await field(page, "Reason or note").fill("E2E version");
  await page.getByRole("button", { name: "Save version" }).click();
  await expect(page.getByText("Rate card version saved")).toBeVisible();
  await expect(page.getByText("E2E version")).toBeVisible();

  // the same effective date twice is refused
  await page.getByRole("button", { name: "New version" }).click();
  await page.getByRole("button", { name: "Save version" }).click();
  await expect(page.getByText("A rate card already starts on that date").first()).toBeVisible();
});

test("price floor: calculates with a stored exchange rate, then a missing price blocks it", async ({ page }) => {
  const id = await enquiryId("ENQ-2027-0041");
  await login(page, "Merchandiser");
  await page.goto(`/enquiries/${id}/costing`);
  await page.getByRole("button", { name: "Calculate price floor" }).click();
  await expect(page.getByText(/Price floor calculated/).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Exchange rate used")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Price floor", exact: true })).toBeVisible();

  // clear the fabric price on the consumption basis -> the floor must refuse to run
  await page.goto(`/enquiries/${id}/consumption`);
  await field(page, "Fabric price").fill("");
  await page.getByRole("button", { name: "Save consumption basis" }).click();
  await expect(page.getByText("Consumption basis saved").first()).toBeVisible();
  await page.goto(`/enquiries/${id}/costing`);
  await expect(page.getByText("Not ready to calculate")).toBeVisible();
  await expect(page.getByText(/Enter the missing price: fabric price/)).toBeVisible();
});

test("commercial manager sees the loss-making state and the audit trail records the calculation", async ({ page }) => {
  const id = await enquiryId("ENQ-2027-0044");
  await login(page, "Commercial Manager");
  await page.goto(`/enquiries/${id}/costing`);
  await page.getByRole("button", { name: "Calculate price floor" }).click();
  await expect(page.getByText("Target below cost")).toBeVisible({ timeout: 30_000 });
  await page.goto("/admin/audit");
  await expect(page.getByText("pricefloor.calculate").first()).toBeVisible();
});
