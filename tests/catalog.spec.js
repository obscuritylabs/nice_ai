import { existsSync, readdirSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import nice from "../data/nice.json" with { type: "json" };
import studies from "../data/studies.json" with { type: "json" };

const monolith = new URL("../data/evidence.json", import.meta.url);
const shards = new URL("../data/evidence/", import.meta.url);
const readJSON = url => JSON.parse(readFileSync(url, "utf8"));
const usesMonolith = existsSync(monolith);
const evidence = usesMonolith ? readJSON(monolith) : readdirSync(shards)
  .filter(name => name.endsWith(".json") && name !== "order.json")
  .flatMap(name => readJSON(new URL(name, shards)));
const evidenceOrder = usesMonolith ? evidence.map(record => record.id) : readJSON(new URL("order.json", shards));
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

test("catalog overview summarizes the loaded data and links to each browse view", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 750 });
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "Catalog overview" })).toBeVisible();
  const timeline = page.getByRole("region", { name: "NICE evaluation outcomes over time" });
  const coverage = page.getByRole("heading", { name: "Statement coverage", exact: true }).locator("..");
  await expect(timeline.getByRole("slider", { name: "Select publication month" })).toBeAttached();
  await expect(page.getByRole("heading", { name: "Explore the catalog" })).toHaveCount(0);
  expect((await coverage.boundingBox()).width).toBe((await timeline.boundingBox()).width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  for (const name of ["App", "Data"]) {
    const release = page.locator("footer").getByText(new RegExp(`^${name} version \\d{8}\\.\\d{6}-[a-f0-9]+`));
    const timestamp = release.locator("time");
    await expect(timestamp).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.000Z$/);
    const utc = (await timestamp.getAttribute("datetime")).slice(0, 19);
    const [date, time] = utc.split("T");
    await expect(release).toContainText(`${name} version ${date.replaceAll("-", "")}.${time.replaceAll(":", "")}-`);
    await expect(timestamp).toHaveText(`${date} ${time} UTC`);
  }
  const covered = new Set(evidence.map(record => record.niceId));
  for (const [kind, name] of [["task", "Tasks"], ["knowledge", "Knowledge"], ["skill", "Skills"]]) {
    const statements = nice.elements.filter(node => node.element_type === kind);
    const meter = page.getByRole("meter", { name });
    await expect(meter).toHaveAttribute("max", String(statements.length));
    await expect(meter).toHaveAttribute("value", String(statements.filter(node => covered.has(node.element_identifier)).length));
  }
  for (const [name, count] of [
    ["Findings", evidence.length],
    ["Studies", new Set(evidence.map(row => row.studyId)).size],
    ["Evaluated variants", new Set(evidence.map(row => row.variantId)).size],
  ]) {
    await expect(page.locator("dl div").filter({ has: page.getByText(name, { exact: true }) }).locator("dd"))
      .toHaveText(count.toLocaleString("en-US"));
  }
  for (const [link, heading] of [
    ["NICE framework", "NICE framework"],
    ["Models", "Models"],
    ["Evidence", "Evaluation evidence"],
  ]) {
    await page.getByRole("link", { name: link, exact: true }).click();
    await expect(page.getByRole("heading", { name: heading, exact: true, level: 1 })).toBeVisible();
    await page.getByRole("link", { name: "Overview", exact: true }).click();
  }
});

test("monthly coverage preserves the strongest outcome and uses a dated snapshot only as fallback", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2020-07-15T12:00:00Z"));
  await page.route("**/catalog/index.json", async route => {
    const response = await route.fetch();
    const index = await response.json();
    const original = index.evidence.find(record => record.id === finding.id);
    const variants = [
      original.variantId,
      Object.keys(index.variants).find(id => id !== original.variantId),
    ];
    index.variants[variants[0]].revision = "snapshot-2020-06-04";
    index.variants[variants[1]].revision = null;
    const statements = Object.keys(index.nodes).filter(id => index.nodes[id].kind === "task");
    const observations = [
      ["2017-07", "measured", 0, 0],
      ["2017-10", "not met", 0, 0],
      ["2017-10-31", "mixed", 0, 1],
      ["2017-11", "met", 0, 1],
      ["2017-12", "not met", 0, 0],
      ["2020", "measured", 1, 0],
      ["Undated", "met", 2, 1],
      ["2020-07-20", "met", 1, 0],
      ["2020-08", "met", 2, 0],
    ];
    index.studies = observations.map(([date], id) => ({ id, date, title: "Example", publisher: "Example", authors: ["Author"] }));
    index.evidence = observations.map(([, outcome, statement, variant], i) => ({
      ...original, id: `example-${i}`, niceId: statements[statement], variantId: variants[variant], outcome, study: i,
    }));
    index.studies.push({ ...index.studies[0], id: observations.length, date: "2017-08-31" });
    index.evidence.push({
      ...original, id: "example-first-month", outcome: "met", study: observations.length,
      niceId: Object.keys(index.nodes).find(id => index.nodes[id].kind === "knowledge"),
    });
    await route.fulfill({ response, json: index });
  });

  await page.goto("./");
  const timeline = page.getByRole("region", { name: "NICE evaluation outcomes over time" });
  const month = timeline.getByRole("slider");
  const taskCounts = timeline.getByRole("row", { name: /^Tasks / }).getByRole("cell");
  await expect(month).toHaveAttribute("max", "35");
  await expect(timeline.locator(".timeline-tick")).toHaveCount(36);
  await expect(month).toHaveAttribute("aria-valuetext", "June 2020");
  await expect(taskCounts).toHaveText(["1", "0", "0", "1", "0"]);
  await expect(timeline.getByText("1 finding uses a dated model snapshot. 1 finding without a usable month is omitted from the timeline.")).toBeVisible();
  await timeline.locator(".timeline-met-plot").hover({ position: { x: 12, y: 12 } });
  await expect(month).toHaveAttribute("aria-valuetext", "Through August 2017");
  await month.focus();
  await month.press("Home");
  await expect(month).toHaveAttribute("aria-valuetext", "Through August 2017");
  await expect(taskCounts).toHaveText(["1", "0", "0", "0", "—"]);
  await expect(timeline.getByRole("row", { name: /^Knowledge / }).getByRole("cell"))
    .toHaveText(["0", "0", "0", "1", "—"]);
  await month.press("ArrowRight");
  await expect(taskCounts).toHaveText(["1", "0", "0", "0", "0"]);
  await month.press("ArrowRight");
  await expect(taskCounts).toHaveText(["0", "0", "1", "0", "1"]);
  await month.press("ArrowRight");
  await expect(taskCounts).toHaveText(["0", "0", "0", "1", "1"]);
  await month.press("ArrowRight");
  await expect(taskCounts).toHaveText(["0", "0", "0", "1", "0"]);
  await month.press("End");
  await expect(month).toHaveAttribute("aria-valuetext", "July 2020");
  await expect(taskCounts).toHaveText(["1", "0", "0", "1", "0"]);

  await page.clock.setFixedTime(new Date("2024-07-15T12:00:00Z"));
  await page.reload();
  await expect(month).toHaveAttribute("aria-valuetext", "Through August 2021");
  await expect(taskCounts).toHaveText(["0", "0", "0", "3", "—"]);

  await page.clock.setFixedTime(new Date("2017-06-30T12:00:00Z"));
  await page.reload();
  await expect(timeline.getByText("No findings have a usable publication month or a dated model snapshot.")).toBeVisible();
  await expect(month).toHaveCount(0);
});

test("hosted and offline timelines advance together at the UTC month boundary", async ({ page, browser }) => {
  const offline = await browser.newContext({
    offline: true, timezoneId: "America/Los_Angeles", viewport: { width: 320, height: 750 },
  });
  const offlinePage = await offline.newPage();
  const offlineURL = new URL("../offline/index.html", import.meta.url);
  try {
    for (const [now, first, last] of [
      ["2026-12-31T23:59:59Z", "Through January 2024", "December 2026"],
      ["2027-01-01T00:00:00Z", "Through February 2024", "January 2027"],
    ]) {
      await page.clock.setFixedTime(new Date(now));
      await offlinePage.clock.setFixedTime(new Date(now));
      await page.goto("./");
      await offlinePage.goto(offlineURL.href);
      expect(await offlinePage.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

      const timelines = [page, offlinePage].map(tab =>
        tab.getByRole("region", { name: "NICE evaluation outcomes over time" }));
      const sliders = timelines.map(timeline => timeline.getByRole("slider", { name: "Select publication month" }));
      const readouts = timelines.map(timeline => timeline.locator(".timeline-readout"));
      await expect(sliders[1]).toHaveAttribute("aria-valuetext", await sliders[0].getAttribute("aria-valuetext"));
      await expect(readouts[1]).toHaveText(await readouts[0].innerText(), { useInnerText: true });
      for (const timeline of timelines) await expect(timeline.locator(".timeline-tick")).toHaveCount(36);
      for (const [key, label] of [["Home", first], ["End", last]]) {
        for (const slider of sliders) {
          await slider.press(key);
          await expect(slider).toHaveAttribute("aria-valuetext", label);
        }
        await expect(readouts[1]).toHaveText(await readouts[0].innerText(), { useInnerText: true });
      }
    }
  } finally {
    await offline.close();
  }
});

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

test("static lookups discover and cite the same finding from both indexes", async ({ page, request, baseURL }) => {
  async function getJson(url) {
    const response = await request.get(url.href);
    expect(response.ok(), url.href).toBe(true);
    expect(response.headers()["content-type"]).toContain("application/json");
    return response.json();
  }

  const guideUrl = new URL("llms.txt", baseURL);
  const guide = await request.get(guideUrl.href);
  expect(guide.ok()).toBe(true);
  const manifestLink = (await guide.text()).match(/\[Catalog manifest\]\(([^)]+)\)/);
  expect(manifestLink).not.toBeNull();
  const manifestUrl = new URL(manifestLink[1], guideUrl);
  const manifest = await getJson(manifestUrl);
  expect(manifest).toMatchObject({ schemaVersion: 1, niceVersion: nice.documents[0].version });
  expect(manifest.catalogRevision).toMatch(/^[a-f0-9]{64}$/);

  const findingUrl = new URL(manifest.lookups.finding.replace("{findingId}", finding.id), manifestUrl);
  const record = await getJson(findingUrl);
  for (const [collection, id, lookup, placeholder] of [
    ["statements", finding.niceId, "statement", "{niceId}"],
    ["variants", finding.variantId, "variant", "{variantId}"],
  ]) {
    const indexUrl = new URL(manifest.indexes[collection], manifestUrl);
    const entries = await getJson(indexUrl);
    const entry = entries.find(row => row.id === id);
    const detailUrl = new URL(entry.url, indexUrl);
    expect(detailUrl.href).toBe(new URL(manifest.lookups[lookup].replace(placeholder, id), manifestUrl).href);
    const detail = await getJson(detailUrl);
    expect(detail.id).toBe(id);
    expect(detail.findings).toHaveLength(entry.findingCount);
    const summary = detail.findings.find(row => row.id === finding.id);
    expect(summary).toMatchObject({ alignment: finding.alignment, outcome: finding.outcome });
    expect(new URL(summary.url, detailUrl).href).toBe(findingUrl.href);
    expect(new URL(record[`${lookup}Url`], findingUrl).href).toBe(detailUrl.href);
  }

  const findingsUrl = new URL(manifest.indexes.findings, manifestUrl);
  const findings = await getJson(findingsUrl);
  expect(findings).toHaveLength(evidence.length);
  expect(findings.map(row => row.id)).toEqual(evidenceOrder);
  expect(new URL(findings.find(row => row.id === finding.id).url, findingsUrl).href).toBe(findingUrl.href);

  const study = studies.find(row => row.id === finding.studyId);
  expect(record).toMatchObject({
    ...finding,
    citation: { title: study.title, url: finding.citation.url ?? study.url, locator: finding.citation.locator },
  });
  await page.goto(new URL(record.appUrl, findingUrl).href);
  await expectFinding(page);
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

test("nested findings use the unfiltered scope of each parent", async ({ page }) => {
  for (const [parent, record] of [
    [`nice/${finding.niceId}`, finding],
    ["nice/OG-WRL-012", finding],
    ["nice/OG", finding],
    ["nice/NF-COM-007", evidence.find(row => row.id === "cybermetric-gpt-4o-principles")],
    ["models/gpt-5-6-sol", finding],
    [`models/${finding.variantId}`, finding],
  ]) {
    await page.goto(`./#/${parent}?q=no-such-finding&finding=${record.id}`);
    await expect(page.getByRole("complementary").getByText(record.result, { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Close details" }).click();
    expect(new URL(page.url()).hash).toBe(`#/${parent}?q=no-such-finding`);
  }
});

test("mismatched and parentless links recover to the standalone finding", async ({ page }) => {
  for (const parent of [
    "nice/K0819", "nice/OG-WRL-017", "nice/DD", "nice/NF-COM-010",
    "models/qwen2-5-7b-instruct", "models/sol-ultra", "models/missing", "nice",
  ]) {
    await page.goto(`./#/${parent}?finding=${finding.id}`);
    const recovery = page.getByRole("link", { name: "Open the standalone finding" });
    await expect(recovery).toHaveAttribute("href", `#/evidence/${finding.id}`);
    await expect(page.getByRole("complementary", { name: finding.title, exact: true })).toHaveCount(0);
    await recovery.click();
    await expectFinding(page);
  }

  await page.goto(`./#/models/${finding.variantId}?finding=unknown-finding`);
  await expect(page.getByText("This catalog item could not be found.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open the standalone finding" })).toHaveCount(0);
});
