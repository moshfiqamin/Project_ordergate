import { expect, type Page } from "@playwright/test";
import { prisma } from "../src/lib/prisma";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "../src/lib/demo-accounts";

export type DemoRole = "Merchandiser" | "Industrial Engineer" | "Production Planner" | "Commercial Manager" | "Administrator";

/** Sign in by typing the demo email and password for a role (the sign-in page no longer lists accounts). */
export async function login(page: Page, role: DemoRole) {
  await page.goto("/login");
  const acct = DEMO_ACCOUNTS.find((a) => a.label === role)!;
  await page.getByLabel("Work email").fill(acct.email);
  await page.getByLabel("Password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Signed in as")).toBeVisible({ timeout: 45_000 });
}

/** A form control inside the og-field whose label contains `label` (labels here are not linked by `for`). */
export const field = (page: Page, label: string) => page.locator(".og-field", { hasText: label }).locator("input, select, textarea").first();

/** Database id of an enquiry by its reference (the URLs use ids). */
export async function enquiryId(reference: string): Promise<string> {
  const e = await prisma.enquiry.findUniqueOrThrow({ where: { reference } });
  return e.id;
}

/** Sign out and wait until the login page is back (the session must really be gone before the next login). */
export async function logout(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/\/login/, { timeout: 30_000 });
}
