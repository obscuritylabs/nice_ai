import { expect, test } from "@playwright/test";
import evidence from "../data/evidence.json" with { type: "json" };

const finding = evidence.find(record => record.id === "talos-log-review-medium");

async function expectFinding(page) {
  const panel = page.getByRole("complementary", { name: finding.title, exact: true });
  await expect(panel.getByRole("heading", { name: finding.title, exact: true })).toBeVisible();
  await expect(panel.getByText(finding.result, { exact: true })).toBeVisible();
  await expect(panel.getByText(finding.citation.locator, { exact: true })).toBeVisible();
  for (const path of [`nice/${finding.niceId}`, `models/${finding.variantId}`]) {
    await expect(panel.locator(`a[href="#/${path}"]`)).toBeVisible();
  }
}

test("both browse paths and a standalone link open the same finding", async ({ page, context, baseURL }) => {
  const unexpected = [];
  await context.route("**/*", route => {
    const url = route.request().url();
    if (url.startsWith(baseURL)) return route.continue();
    unexpected.push(url);
    return route.abort();
  });

  await page.goto("./");
  for (const [tab, view, id] of [
    ["NICE framework", "nice", finding.niceId],
    ["Models", "models", finding.variantId],
  ]) {
    await page.getByRole("link", { name: tab, exact: true }).click();
    await page.getByRole("searchbox").fill(id);
    const path = `#/${view}/${id}`;
    await page.locator(`a:is([href="${path}"], [href^="${path}?"])`).click();
    await page.getByRole("searchbox").fill(finding.id);
    await page.getByRole("link", { name: finding.title, exact: true }).click();
    expect(new URL(page.url()).hash.split("?")[0]).toBe(path);
    await expectFinding(page);
  }

  const freshTab = await context.newPage();
  await freshTab.goto(`./#/evidence/${finding.id}`);
  await expectFinding(freshTab);
  expect(unexpected).toEqual([]);
});

test("standalone offline catalog passes its embedded checks", async ({ context, page }) => {
  await context.setOffline(true);
  const url = new URL("../offline/index.html?test", import.meta.url);
  await page.goto(url.href);
  const report = page.locator("#test-report");
  await expect(report).toBeVisible();
  await expect(report, await report.innerText()).toHaveAttribute("data-result", "pass");
});
