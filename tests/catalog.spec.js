import { existsSync, readdirSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import models from "../data/models.json" with { type: "json" };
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
const evaluations = new URL("../data/evaluations.json", import.meta.url);
const hasAssessments = existsSync(evaluations);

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
  if (hasAssessments) await expect(timeline.getByRole("slider", { name: "Evidence month" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Explore the catalog" })).toHaveCount(0);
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
  await timeline.getByText("Breakdown by statement type", { exact: true }).click();
  const coverage = timeline.getByRole("row", { name: /^With published evidence/ }).getByRole("cell");
  await expect(coverage).toHaveText(["task", "knowledge", "skill"].map(kind => {
    const statements = nice.elements.filter(node => node.element_type === kind);
    const count = statements.filter(node => covered.has(node.element_identifier)).length;
    return `${count.toLocaleString("en-US")} / ${statements.length.toLocaleString("en-US")}`;
  }));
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

test("rubric timelines deduplicate statements and require a qualifying pair of ratings", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2020-07-15T12:00:00Z"));
  await page.route("**/catalog/index.json", async route => {
    const response = await route.fetch();
    const index = await response.json();
    const tasks = Object.keys(index.nodes).filter(id => index.nodes[id].kind === "task");
    const knowledge = Object.keys(index.nodes).find(id => index.nodes[id].kind === "knowledge");
    index.assessments = [
      [tasks[0], "2017-07", "Partial", "Satisfactory", "Unrated", "publication"],
      [knowledge, "2017-08-31", "Full", "Satisfactory", "Unrated", "publication"],
      [tasks[0], "2017-10", "Full", "Unsatisfactory", "Developing", "publication"],
      [tasks[0], "2017-11", "Full", "Satisfactory", "Proficient", "publication"],
      [tasks[0], "2017-12", "Proxy", "Insufficient", "Unrated", "publication"],
      [tasks[1], "2020-06-04", "Full", "Satisfactory", "Unrated", "snapshot"],
      [tasks[2], null, "Full", "Satisfactory", "Advanced", "undated"],
      [tasks[2], "2020-07-20", "Full", "Satisfactory", "Advanced", "publication"],
      [tasks[2], null, "Full", "Satisfactory", "Advanced", "after-cutoff"],
    ].map(([id, date, fit, performance, proficiency, dateSource]) => ({
      id, kind: index.nodes[id].kind, date, fit, performance, proficiency, dateSource, draft: true,
    }));
    await route.fulfill({ response, json: index });
  });

  await page.goto("./");
  const timeline = page.getByRole("region", { name: "NICE evaluation outcomes over time" });
  const month = timeline.getByRole("slider", { name: "Evidence month" });
  const milestones = timeline.locator(".timeline-line-legend strong");
  await expect(month).toHaveAttribute("max", "35");
  await expect(timeline.locator(".timeline-tick")).toHaveCount(36);
  await expect(month).toHaveAttribute("aria-valuetext", "June 2020");
  await expect(timeline.getByText("Draft assessments · Cumulative statements")).toBeVisible();
  await expect(milestones).toHaveText(["3", "3", "1"]);
  await expect(timeline.getByText(/1 assessment uses a dated model snapshot/)).toBeVisible();
  await expect(timeline.getByText(/1 assessment has no usable evidence month/)).toBeVisible();
  await expect(timeline.getByText(/2 assessments fall after an evidence cutoff/)).toBeVisible();
  await timeline.locator(".timeline-plot").hover({ position: { x: 2, y: 12 } });
  await expect(month).toHaveAttribute("aria-valuetext", "Through August 2017");

  await month.focus();
  await month.press("Home");
  await expect(milestones).toHaveText(["1", "1", "0"]);
  await month.press("ArrowRight");
  await month.press("ArrowRight");
  await expect(milestones).toHaveText(["2", "1", "1"]);
  const performance = timeline.getByRole("list", { name: "Performance counts" });
  await expect(performance.getByText("Satisfactory 2", { exact: true })).toBeVisible();
  await month.press("ArrowRight");
  await expect(milestones).toHaveText(["2", "2", "1"]);
  await month.press("ArrowRight");
  await expect(milestones).toHaveText(["2", "2", "1"]);

  await timeline.getByText("Breakdown by statement type", { exact: true }).click();
  await expect(timeline.getByRole("row", { name: /^Satisfactory / }).getByRole("cell")).toHaveText(["1", "1", "0"]);
  await month.focus();
  await month.press("End");
  await expect(month).toHaveAttribute("aria-valuetext", "July 2020");
  await expect(milestones).toHaveText(["3", "3", "1"]);

  await page.clock.setFixedTime(new Date("2024-07-15T12:00:00Z"));
  await page.reload();
  await expect(month).toHaveAttribute("aria-valuetext", "Through August 2021");
  await expect(milestones).toHaveText(["4", "4", "2"]);

  await page.clock.setFixedTime(new Date("2017-06-30T12:00:00Z"));
  await page.reload();
  await expect(timeline.getByText("No assessments have a usable evidence month.")).toBeVisible();
  await expect(month).toHaveCount(0);
});

test("hosted and offline timelines advance together at the UTC month boundary", async ({ page, browser }) => {
  test.skip(!hasAssessments, "The date rollover uses the catalog assessments.");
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
      const sliders = timelines.map(timeline => timeline.getByRole("slider", { name: "Evidence month" }));
      const readouts = timelines.map(timeline => timeline.locator(".timeline-readout"));
      await expect(sliders[1]).toHaveAttribute("aria-valuetext", await sliders[0].getAttribute("aria-valuetext"));
      await expect(readouts[1]).toHaveText(await readouts[0].innerText(), { useInnerText: true });
      for (const timeline of timelines) {
        await expect(timeline.locator(".timeline-tick")).toHaveCount(36);
        const strokes = await timeline.locator(".timeline-plot path").evaluateAll(
          paths => paths.map(path => getComputedStyle(path).stroke),
        );
        const legendColors = await timeline.locator(".timeline-line-legend i").evaluateAll(
          swatches => swatches.map(swatch => getComputedStyle(swatch).borderTopColor),
        );
        expect(strokes).toHaveLength(3);
        expect(strokes).not.toContain("none");
        expect(strokes).toEqual(legendColors);
      }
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
    if (view === "models") await page.getByRole("combobox", { name: "Entry type" }).selectOption("variant");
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

test("Evidence requires one assessment to meet every minimum", async ({ page }) => {
  test.skip(!hasAssessments, "The evidence filters use the catalog assessments.");
  const assessment = readJSON(evaluations).evaluations.find(record => record.scope.findingId === "autocedar-policy-gpt-5-5");
  const rated = evidence.find(record => record.id === assessment.scope.findingId);
  await page.route("**/catalog/index.json", async route => {
    const response = await route.fetch();
    const index = await response.json();
    const summary = index.assessments.find(record => record.findingId === rated.id);
    index.assessments.push({
      ...summary, assessmentId: "test-second-assessment", fit: "Proxy", performance: "Insufficient", proficiency: "Advanced",
    });
    await route.fulfill({ response, json: index });
  });
  await page.setViewportSize({ width: 320, height: 750 });
  await page.goto(`./#/evidence?q=${rated.id}&fit=Partial`);
  await expect(page.getByRole("columnheader", { name: "Catalog assessment" })).toBeVisible();
  const fit = page.getByRole("combobox", { name: "Minimum fit", exact: true });
  const performance = page.getByRole("combobox", { name: "Minimum performance", exact: true });
  const proficiency = page.getByRole("combobox", { name: "Minimum proficiency", exact: true });
  await expect(fit).toHaveValue("Partial");
  await performance.selectOption("Unsatisfactory");
  const ratedLink = page.getByRole("link", { name: rated.title, exact: true });
  await expect(ratedLink).toBeVisible();
  await expect(ratedLink.locator("xpath=ancestor::tr")).toContainText("Draft");
  await proficiency.selectOption("Developing");
  await expect(page.getByText("No evidence matches this view.")).toBeVisible();
  await fit.selectOption("Proxy");
  await expect(page.getByText("No evidence matches this view.")).toBeVisible();
  await performance.selectOption("Insufficient");
  await expect(ratedLink).toBeVisible();
  await fit.selectOption("Partial");
  await proficiency.selectOption("Unrated");
  await ratedLink.click();
  const panel = page.getByRole("complementary", { name: rated.title, exact: true });
  await expect(panel.getByRole("heading", { name: "Assessment summaries" })).toBeVisible();
  await expect(panel.getByText(`Draft · Rubric ${assessment.rubricVersion}`, { exact: true })).toBeVisible();
  for (const dimension of ["fit", "performance", "proficiency"]) {
    await expect(panel.getByText(assessment[dimension].judgeSummary, { exact: true })).toBeVisible();
  }
  await expect(panel.getByRole("heading", { name: "Source classification" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  const legacy = new URLSearchParams({ alignment: finding.alignment, outcome: finding.outcome, q: finding.id });
  await page.goto(`./#/evidence?${legacy}`);
  await expect(page.getByRole("combobox", { name: "Source alignment" })).toHaveValue(finding.alignment);
  await expect(page.getByRole("combobox", { name: "Study outcome" })).toHaveValue(finding.outcome);
  await expect(page.getByRole("link", { name: finding.title, exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: "Study outcome" }).selectOption("");
  await expect(page.getByRole("combobox", { name: "Study outcome" })).toHaveCount(0);
});

test("reported-scale grades display the cited measurement and respect the performance filter", async ({ page }) => {
  const findings = new Map(evidence.map(row => [row.id, row]));
  const grade = readJSON(evaluations).evaluations.find(row => row.performance.value === "Scored"
    && row.performance.measurement.excerpt !== findings.get(row.scope.findingId).result);
  test.skip(!grade, "The catalog has no reported-scale grade with a distinct excerpt.");
  const findingId = grade.scope.findingId;
  const summary = grade.performance.judgeSummary;
  const excerpt = grade.performance.measurement.excerpt;
  const record = findings.get(findingId);

  await page.goto(`./#/evidence?q=${findingId}&performance=Scored`);
  const link = page.getByRole("link", { name: record.title, exact: true });
  await expect(link).toBeVisible();
  const filter = page.getByRole("combobox", { name: "Minimum performance" });
  await filter.selectOption("Satisfactory");
  await expect(link).toHaveCount(0);
  await filter.selectOption("Scored");
  await link.click();
  const panel = page.getByRole("complementary", { name: record.title, exact: true });
  await expect(panel.getByText(summary, { exact: true })).toBeVisible();
  await expect(panel.locator("blockquote")).toHaveText(excerpt);

  const offlineURL = new URL(`../offline/index.html#evidence/${findingId}`, import.meta.url);
  await page.goto(offlineURL.href);
  await expect(page.getByText("Performance · Scored", { exact: true })).toBeVisible();
  await expect(page.getByText(summary, { exact: true })).toBeVisible();
  await expect(page.locator("blockquote")).toHaveText(excerpt);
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
  // Loading and checking the embedded catalog scales with its full data set.
  test.setTimeout(180_000);
  await context.setOffline(true);
  const url = new URL("../offline/index.html?test", import.meta.url);
  await page.goto(url.href);
  const report = page.locator("#test-report");
  await expect(report).toBeVisible();
  await expect(report, await report.innerText()).toHaveAttribute("data-result", "pass");
  if (hasAssessments) {
    await page.getByRole("link", { name: "Evidence", exact: true }).click();
    await page.getByRole("combobox", { name: "Minimum fit", exact: true }).selectOption("Partial");
    await page.getByRole("combobox", { name: "Minimum performance", exact: true }).selectOption("Unsatisfactory");
    await page.getByRole("combobox", { name: "Minimum proficiency", exact: true }).selectOption("Unrated");
    const result = page.locator('#results a[href="#evidence/autocedar-policy-gpt-5-5"]');
    await expect(result).toContainText("Fit Full · Performance Satisfactory · Proficiency Unrated · Draft");
    await result.click();
    await expect(page.getByRole("heading", { name: "Assessment summaries" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Source classification" })).toBeVisible();
  }
});

test("Models groups Astra configurations by family and preserves exact variant access", async ({ page, browser }) => {
  const family = "gpt-6-2-astra";
  const variant = `${family}-arc-agi-2-xhigh`;
  const variantName = "GPT-6.2 Astra in ARC-AGI-2 (XHigh reasoning)";
  const offline = await browser.newContext({ offline: true });
  try {
    const local = await offline.newPage();
    await page.goto("./#/models");
    await local.goto(new URL("../offline/index.html#models", import.meta.url).href);
    for (const [tab, rows, prefix] of [
      [page, page.locator(".entity-list > li"), "#/models/"],
      [local, local.locator("#results > li"), "#models/"],
    ]) {
      const search = tab.getByRole("searchbox");
      const entryType = tab.getByRole("combobox", { name: "Entry type" });
      const familyLink = rows.locator(`a[href^="${prefix}${family}"]`);
      await expect(entryType.locator("option:checked")).toHaveText("Model families");
      await search.fill("Astra");
      await expect(rows.getByRole("link", { name: /^GPT-6 Astra\b/ })).toHaveCount(1);
      await expect(familyLink).toHaveCount(1);
      await expect(familyLink).toContainText(`${models.find(model => model.id === family).variants.length} variants`);
      await search.fill(variant);
      await expect(rows).toHaveCount(1);
      await expect(familyLink).toContainText("GPT-6.2 Astra");
      await entryType.selectOption({ label: "Exact variants" });
      await expect(rows).toHaveCount(1);
      const variantLink = rows.getByRole("link");
      await expect(variantLink).toHaveAttribute("href", `${prefix}${variant}${tab === page ? `?browseQ=${variant}&browseType=variant` : ""}`);
      await expect(variantLink).toContainText(variantName);
      await expect(variantLink).not.toContainText("GPT-6.2 Astra · GPT-6.2 Astra");
    }

    await page.getByRole("combobox", { name: "Entry type" }).selectOption({ label: "Model families" });
    await page.locator(".entity-list a").click();
    await page.getByRole("link", { name: variantName, exact: true }).click();
    await expect(page.getByRole("complementary", { name: variantName, exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Close details" }).click();
    await expect(page.getByRole("searchbox")).toHaveValue(variant);
    await expect(page.locator(".entity-list > li")).toHaveCount(1);
  } finally {
    await offline.close();
  }
});

test("Has evidence excludes families when only an unevaluated variant matches", async ({ page }) => {
  const covered = new Set(evidence.map(record => record.variantId));
  const family = models.find(model => model.variants.some(variant => covered.has(variant.id)) &&
    model.variants.some(variant => !covered.has(variant.id)));
  const variant = family.variants.find(variant => !covered.has(variant.id));
  await page.goto(`./#/models?q=${encodeURIComponent(variant.id)}`);
  const familyLink = page.locator(`.entity-list a[href^="#/models/${family.id}?"]`);
  await expect(familyLink).toBeVisible();
  await page.getByRole("checkbox", { name: "Has evidence" }).check();
  await expect(familyLink).toHaveCount(0);
  await page.getByRole("searchbox").fill(family.id);
  await expect(familyLink).toBeVisible();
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
    const displayedPages = await page.evaluate(total => total.toLocaleString(), pages);
    const first = await rows.first().innerText();
    await page.getByRole("button", { name: "Next page" }).click();
    await expect(page.getByText(`Page 2 of ${displayedPages}`, { exact: true })).toBeVisible();
    await expect(rows.first()).not.toHaveText(first);
    const secondPage = page.getByText(`Page 2 of ${displayedPages}`, { exact: true });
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
