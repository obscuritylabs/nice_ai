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

for (const [view, type] of [["nice", "task"], ["models", "variant"]]) {
  test(`${view} pages the filtered list and restores the page after details`, async ({ page }) => {
    const requests = [];
    page.on("request", request => {
      if (request.url().includes("/catalog/")) requests.push(request.url());
    });
    await page.goto(`./#/${view}?type=${type}`);
    const rows = page.locator(".entity-list li");
    await expect(rows).toHaveCount(20);
    const status = page.locator(".results-heading [aria-live]");
    const count = Number((await status.innerText()).replace(/[^0-9]/g, ""));
    const pages = Math.ceil(count / 20);
    expect(pages).toBeGreaterThan(1);
    const first = await rows.first().innerText();
    await page.getByRole("button", { name: "Next page" }).click();
    await expect(page.getByText(`Page 2 of ${pages}`, { exact: true })).toBeVisible();
    await expect(rows.first()).not.toHaveText(first);
    const secondPage = page.getByText(`Page 2 of ${pages}`, { exact: true });
    const entry = rows.first().getByRole("link");
    const target = await entry.getAttribute("href");
    expect(requests).toHaveLength(1);
    await entry.click();
    await page.getByRole("link", { name: "Close details" }).click();
    await expect(secondPage).toBeVisible();
    await expect(entry).toHaveAttribute("href", target);
    await page.goBack();
    await expect(page.getByRole("complementary")).toBeVisible();
    await page.goBack();
    await expect(secondPage).toBeVisible();
    await page.goForward();
    await page.getByRole("link", { name: "Browse all" }).click();
    await expect(secondPage).toBeVisible();
    const query = decodeURIComponent(target.split("?")[0].split("/").pop());
    await page.getByRole("searchbox").fill(query);
    await expect(page.getByText(/^Page 1 of /)).toBeVisible();
    await expect(rows.first()).toBeVisible();
    expect(page.url()).not.toContain("page=2");

    await page.goto(`./#/${view}?type=${type}&page=999999`);
    await expect(page.getByRole("button", { name: "Next page" })).toBeDisabled();
    await expect(rows).toHaveCount(count - (pages - 1) * 20);
    await page.goto(`./#/${view}?type=${type}&page=abc`);
    await expect(page.getByRole("button", { name: "Previous page" })).toBeDisabled();
    await expect(page).toHaveURL(new RegExp(`type=${type}$`));
  });
}
