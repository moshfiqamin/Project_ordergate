// Follows every internal link each role can see and checks that every page loads and redirects correctly.
import { expect, test } from "@playwright/test";
import { login, logout, type DemoRole } from "./helpers";

const ROLES: DemoRole[] = ["Merchandiser", "Industrial Engineer", "Production Planner", "Commercial Manager", "Administrator"];

test("signed-out visitors are sent to sign in from every section", async ({ page }) => {
  for (const url of ["/", "/enquiries", "/holds", "/variance", "/reports", "/alerts", "/rate-cards", "/admin/users"]) {
    await page.goto(url);
    await expect(page).toHaveURL(/\/login/);
  }
});

for (const role of ROLES) {
  test(`every link works for the ${role}`, async ({ page }) => {
    test.setTimeout(600_000);
    const crashes: string[] = [];
    page.on("pageerror", (e) => crashes.push(`${page.url()}: ${e.message}`));
    await login(page, role);
    const queue = ["/"], done = new Set<string>(), shapes = new Map<string, number>(), broken: string[] = [];
    while (queue.length) {
      const url = queue.shift()!;
      if (done.has(url)) continue;
      done.add(url);
      // visit at most two records of the same kind of page
      const shape = url.replace(/c[a-z0-9]{20,}/g, ":id").replace(/=[^&]*/g, "=");
      shapes.set(shape, (shapes.get(shape) ?? 0) + 1);
      if (shapes.get(shape)! > 2) continue;
      const res = await page.goto(url);
      await page.waitForLoadState("networkidle");
      const text = await page.locator("body").innerText();
      if (!res || res.status() >= 400 || /Application error|Unhandled Runtime Error|could not be found|not permitted|Something went wrong/i.test(text) || /\/login/.test(page.url())) broken.push(`${url} (${res?.status()})`);
      for (const href of await page.locator("a[href^='/']:not([download])").evaluateAll((as) => as.map((a) => a.getAttribute("href")!))) {
        if (!href.startsWith("/api/") && !done.has(href)) queue.push(href);
      }
    }
    expect(broken, "broken pages").toEqual([]);
    expect(crashes, "script errors").toEqual([]);
    await logout(page);
    await expect(page).toHaveURL(/\/login/);
  });
}
