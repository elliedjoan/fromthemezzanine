import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
import { localDashboard } from "./dashboard-dev.js";
import { token } from "../server/dashboard/access.js";
import { extractProduct } from "../server/dashboard/products.js";

const passcode = "0427",
  productLink = "https://shop.example.mt/dress";
let amount = 80,
  availability = "InStock",
  currency = "EUR",
  sku = "black-38";
function inspect(url) {
  if (url !== productLink) throw Error("Blocked retailer");
  const product = {
    "@type": "Product",
    name: "Linen dress",
    sku,
    offers: {
      "@type": "Offer",
      price: amount,
      priceCurrency: currency,
      availability: "https://schema.org/" + availability,
    },
  };
  return extractProduct(
    '<script type="application/ld+json">' +
      JSON.stringify(product) +
      "</script>",
    url,
  );
}
const local = await localDashboard({ memory: true, inspect, passcode });
process.env.CRON_SECRET = token();
const server = createServer((req, res) =>
  local.middleware(req, res, async () => {
    const route = new URL(req.url, "http://localhost").pathname;
    const path = route.startsWith("/assets/")
      ? route
      : /^\/dashboard\/(wishlist-action\.json|app\.webmanifest|sw\.js|icon-(180|192|512)\.png)$/.test(
            route,
          )
        ? route
        : "/dashboard/index.html";
    try {
      const content = await readFile("dist" + path);
      if (path === "/dashboard/sw.js")
        res.setHeader("Service-Worker-Allowed", "/dashboard");
      res.setHeader(
        "content-type",
        path.endsWith(".html")
          ? "text/html"
          : path.endsWith(".js")
            ? "application/javascript"
            : path.endsWith(".json")
              ? "application/json"
              : path.endsWith(".webmanifest")
                ? "application/manifest+json"
                : path.endsWith(".png")
                  ? "image/png"
                  : path.endsWith(".ttf")
                    ? "font/ttf"
                    : "text/css",
      );
      res.end(content);
    } catch {
      res.writeHead(404);
      res.end();
    }
  }),
);
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const origin = "http://127.0.0.1:" + server.address().port;
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.DASHBOARD_TEST_BROWSER || "msedge",
    headless: true,
  });
  const page = await browser.newPage({
    viewport: { width: 1366, height: 900 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const label = (name) => page.getByLabel(name, { exact: true });
  await page.clock.setFixedTime(new Date("2026-03-02T12:00:00Z"));
  await page.goto(origin + "/dashboard");
  await expect(
    page.getByRole("heading", { name: "Unlock dashboard" }),
  ).toBeVisible();
  assert.equal((await fetch(origin + "/api/dashboard")).status, 401);
  const login = (value) =>
    fetch(origin + "/api/dashboard?op=login", {
      method: "POST",
      headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify({ passcode: value }),
    });
  assert.equal((await login(427)).status, 400);
  for (let i = 0; i < 5; i++) assert.equal((await login("6543")).status, 401);
  assert.equal((await login(passcode)).status, 429);
  await local.db.query(
    "update dashboard_private.access set since=now()-interval '16 minutes'",
  );
  await button("9").click();
  await button("Delete last digit").click();
  for (const digit of passcode) await button(digit).click();
  await expect(button("Week")).toHaveAttribute("aria-pressed", "true");
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.addStyleTag({
    content: ".time-scroll { scrollbar-gutter: stable; }",
  });
  const alignment = await page.evaluate(() => {
    const heads = [...document.querySelectorAll(".grid-head button")];
    const cols = [...document.querySelectorAll(".time-grid .day-col")];
    return heads.map((head, i) => {
      const h = head.getBoundingClientRect(),
        c = cols[i].getBoundingClientRect();
      return Math.max(Math.abs(h.left - c.left), Math.abs(h.right - c.right));
    });
  });
  assert.equal(alignment.length, 7);
  assert.ok(alignment.every((delta) => delta < 1));
  await expect(page.locator(".brand svg, .aside-heading")).toHaveCount(0);
  const workerScope = await page.evaluate(
    async () => (await navigator.serviceWorker.ready).scope,
  );
  assert.equal(workerScope, origin + "/dashboard");
  const cdp = await page.context().newCDPSession(page);
  const { errors: manifestErrors } = await cdp.send("Page.getAppManifest");
  assert.deepEqual(manifestErrors, []);
  await button("Day").click();
  await button("Previous period").click();
  const scheduled = await page
    .locator(".grid-head button")
    .getAttribute("aria-label");
  await button("Week").click();
  await expect(page.locator(".grid-head .chosen")).toHaveAttribute(
    "aria-label",
    scheduled,
  );
  await button("Month").click();
  await page.locator(".month-grid .selected").click();
  await expect(button("Day")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".grid-head .chosen")).toHaveAttribute(
    "aria-label",
    scheduled,
  );
  await label("Add a task").fill("Review dates");
  await label("Add a task").press("Enter");
  await button("Complete Review dates").click();
  await expect(button("Uncheck Review dates")).toBeVisible();
  await button("Today").click();
  await expect(page.getByText("Completed this day")).toBeVisible();
  await button("Previous period").click();
  await expect(button("Uncheck Review dates")).toBeVisible();
  await button("Today").click();
  await button("Undo completion of Review dates").click();
  await expect(page.getByText("Completed this day")).toHaveCount(0);
  await page.locator(".slot").nth(10).click();
  await label("Title").fill("Pilates");
  await label("Repeat weekly").check();
  await button("Save event").click();
  await page.locator(".cal-event").click();
  await label("Start").fill("09:30");
  await button("Save event").click();
  await expect(page.locator(".cal-event")).toContainText("09:30");
  await page.locator(".cal-event").click();
  await button("Delete series").click();
  await expect(page.locator(".cal-event")).toHaveCount(0);
  console.log(
    "PASS calendar views, selected date, recurring event edits, completion history and undo",
  );
  await page.getByLabel("Repeat daily", { exact: true }).check();
  await label("Add a task").fill("Daily glass");
  await label("Add a task").press("Enter");
  await button("Complete Daily glass").click();
  await expect(button("Uncheck Daily glass")).toBeVisible();
  await button("Next period").click();
  await expect(button("Complete Daily glass")).toBeDisabled();
  await page.clock.setFixedTime(new Date("2026-03-03T12:00:00Z"));
  await button("Today").click();
  await page.reload();
  await button("Complete Daily glass").click();
  await expect(
    page.getByRole("row", { name: /Daily glass/ }).locator("td"),
  ).toHaveText(["2", "2d"]);
  await button("Uncheck Daily glass").click();
  await expect(page.getByRole("row", { name: /Daily glass/ })).toHaveCount(0);
  await button("Day").click();
  await button("Previous period").click();
  await expect(button("Uncheck Daily glass")).toBeVisible();
  await button("Today").click();
  await page
    .getByRole("button", { name: /Stop repeating after .*Daily glass/ })
    .click();
  await button("Next period").click();
  await expect(button("Complete Daily glass")).toHaveCount(0);
  await page.clock.setFixedTime(new Date("2026-03-02T12:00:00Z"));
  console.log(
    "PASS independent daily ticks, streaks, undo, stopping a series, PWA manifest and worker scope",
  );
  // A 36-day run ending on Sunday crosses two month boundaries.
  const tasks = Array.from({ length: 36 }, (_, i) => ({
    id: "water-" + i,
    title: "3L water",
    date: "2026-01-01",
    completed: new Date(Date.UTC(2026, 2, 1 - i)).toISOString().slice(0, 10),
  }));
  tasks.push(
    { ...tasks[0], id: "duplicate" },
    { ...tasks[0], id: "single", title: "One-off" },
    { ...tasks[0], id: "earlier-1", completed: "2026-01-03" },
    { ...tasks[0], id: "earlier-2", completed: "2026-01-04" },
  );
  const waterEvent = {
    id: "class",
    title: "  3L WATER ",
    date: "2026-02-23",
    time: "09:00",
    end: "10:00",
    weekly: true,
  };
  await local.db.query(
    "update dashboard_private.sections set body=$1,revision=revision+1 where name='calendar'",
    [JSON.stringify({ tasks, events: [waterEvent] })],
  );
  await page.reload();
  const totals = page.getByRole("region", { name: "Running totals" });
  await expect(totals.locator("tbody tr")).toHaveCount(0);
  await page.locator(".cal-event").click();
  await page.getByRole("checkbox", { name: /^Attended/ }).check();
  await button("Save event").click();
  const values = totals.getByRole("row", { name: /3L water/i }).locator("td");
  await expect(values).toHaveText(["1", "37d"]);
  await button("Month").click();
  await expect(values).toHaveText(["2", "37d"]);
  await button("Previous period").click();
  await expect(values).toHaveText(["28", "37d"]);
  await button("All time").click();
  await expect(values).toHaveText(["39", "37d"]);
  await expect(totals.getByText("One-off")).toHaveCount(0);
  await page.reload();
  await expect(values).toHaveText(["1", "37d"]);
  await page.locator(".cal-event").click();
  await page.getByRole("checkbox", { name: /^Attended/ }).uncheck();
  await button("Save event").click();
  await expect(totals.locator("tbody tr")).toHaveCount(0);
  console.log(
    "PASS scrollbar alignment, attendance, deduplication and streak totals across weeks and months",
  );
  await button("Day").click();
  await button("Today").click();
  await label("Add a task").fill("Read");
  await label("Add a task").press("Enter");
  await button("Edit task · Read").click();
  await label("Task name").fill("Read a chapter");
  await button("Save task").click();
  await button("Repeat daily · Read a chapter").click();
  await button("Next period").click();
  await button("Edit task · Read a chapter").click();
  await page.getByRole("dialog").getByRole("combobox").selectOption("series");
  await label("Task name").fill("Reading");
  await button("Save task").click();
  await button("Edit task · Reading").click();
  await label("Task name").fill("Read outside");
  await button("Save task").click();
  await button("Edit task · Read outside").click();
  await button("Delete task").click();
  await button("Confirm deletion").click();
  await expect(button("Edit task · Read outside")).toHaveCount(0);
  await expect(button("Edit task · Reading")).toHaveCount(0);
  await button("Next period").click();
  await expect(button("Edit task · Reading")).toBeVisible();
  await button("Today").click();
  await button("Edit task · Reading").click();
  await page.getByRole("dialog").getByRole("combobox").selectOption("series");
  await button("Delete series").click();
  await button("Confirm deletion").click();
  await expect(button("Edit task · Reading")).toHaveCount(0);
  console.log(
    "PASS daily task editing, single-day exceptions, series renaming and deletion",
  );

  await button("Projects").click();
  await button("New project").click();
  await label("Project name").fill("Practice week");
  await label("Target date").fill("2026-03-05");
  await label("Daily item 1").fill("Warm up");
  await button("Add item").click();
  await label("Daily item 2").fill("Practice");
  await button("Save project").click();
  const stats = page.locator(".project-stats dd");
  await expect(stats).toHaveText(["0", "4"]);
  await label("Warm up").check();
  await expect(label("Warm up")).toBeChecked();
  await expect(stats).toHaveText(["0", "4"]);
  await label("Practice").check();
  await expect(stats).toHaveText(["1", "3"]);
  await page.clock.setFixedTime(new Date("2026-03-03T12:00:00Z"));
  await page.reload();
  await button("Projects").click();
  await expect(label("Practice")).not.toBeChecked();
  await button("Edit project · Practice week").click();
  await label("Daily item 2").fill("Study");
  await button("Remove daily item 1").click();
  await button("Add item").click();
  await label("Daily item 2").fill("Stretch");
  await button("Save project").click();
  await expect(label("Study")).toBeVisible();
  await expect(stats).toHaveText(["1", "3"]);
  await label("Study").check();
  await expect(label("Study")).toBeChecked();
  await label("Stretch").check();
  await expect(stats).toHaveText(["2", "2"]);
  await button("Previous project day").click();
  await expect(label("Warm up")).toBeChecked();
  await expect(label("Practice")).toBeChecked();
  await button("Next project day").click();
  await label("Study").uncheck();
  await expect(stats).toHaveText(["1", "3"]);
  await page.clock.setFixedTime(new Date("2026-03-06T12:00:00Z"));
  await page.reload();
  await button("Projects").click();
  await expect(stats).toHaveText(["1", "0"]);
  await expect(button("Next project day")).toBeDisabled();
  await page.clock.setFixedTime(new Date("2026-03-02T12:00:00Z"));
  console.log(
    "PASS project creation, dated checklists, historical edits, calendar countdown and reload",
  );
  await button("Calendar").click();
  await button("Day").click();
  const log = page.getByRole("region", { name: "Daily log", exact: true });
  const logField = (name) =>
    log.getByRole("button", { name: new RegExp("^" + name + " ") });
  await logField("Activity").click();
  await label("Activity").fill('=Walk, "canal"');
  await label("Activity minutes").fill("25");
  await page.getByRole("combobox").selectOption("Light");
  await label("Weight (kg)").fill("70.25");
  await button("Save daily log").click();
  await expect(logField("Weight")).toContainText("70.25 kg");
  await button("Previous period").click();
  await expect(logField("Activity")).toHaveText("ActivityAdd");
  await logField("Weight").click();
  await label("Weight (kg)").fill("70.75");
  await button("Save daily log").click();
  await expect(logField("Weight")).toContainText("70.75 kg");
  await page.reload();
  await button("Daily log history and export").click();
  await expect(page.locator(".log-stats dd")).toHaveText(["1", "1", "-0.5 kg"]);
  const download = page.waitForEvent("download");
  await button("Export CSV").click();
  const csv = await readFile(await (await download).path(), "utf8");
  assert.ok(csv.includes('2026-03-02,"\'=Walk, ""canal""",25,Light,70.25'));
  await label("From").fill("2026-03-02");
  await expect(page.getByRole("row")).toHaveCount(2);
  await label("To").fill("2026-03-01");
  await expect(button("Export CSV")).toBeDisabled();
  await button("All dates").click();
  await expect(page.getByRole("row")).toHaveCount(3);
  await button("Close").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await button("Month").click();
  const loggedDate = button("Monday, 2 March 2026");
  await expect(loggedDate.locator(".month-log svg")).toHaveCount(3);
  await expect(loggedDate).toHaveAccessibleDescription(
    /Activity:.*Period: Light.*Weight: 70.25 kg/,
  );
  await expect(
    button("Sunday, 1 March 2026").locator(".month-log svg"),
  ).toHaveCount(1);
  await expect(
    button("Tuesday, 3 March 2026").locator(".month-log svg"),
  ).toHaveCount(0);
  assert.ok(
    await loggedDate.evaluate((cell) =>
      [...cell.querySelectorAll(".month-log svg")].every(
        (icon) =>
          icon.getBoundingClientRect().right <=
          cell.getBoundingClientRect().right,
      ),
    ),
  );
  await loggedDate.click();
  await page.setViewportSize({ width: 1024, height: 768 });
  await logField("Period").click();
  await expect(page.getByRole("combobox")).toHaveValue("Light");
  await page.getByRole("combobox").selectOption("");
  await button("Save daily log").click();
  await expect(logField("Period")).toContainText("Add");
  await expect(logField("Activity")).toContainText("25 min");
  await button("Month").click();
  await expect(loggedDate.locator(".month-log svg")).toHaveCount(2);
  console.log(
    "PASS independent daily entries, reload, history, clearing a field, and date-filtered CSV",
  );
  await button("To-do").click();
  for (const name of ["First task", "Second task"]) {
    await label("Add a to-do").fill(name);
    await label("Add a to-do").press("Enter");
    await expect(button("Complete " + name)).toBeVisible();
  }
  await button("Move Second task (up or down)").dragTo(
    page.locator(".todo-row").first(),
  );
  await expect(page.locator(".todo-row").first()).toContainText("Second task");
  await button("Complete Second task").click();
  await button("Archive Second task").click();
  await button("Archive").click();
  await expect(button("Uncheck Second task")).toBeVisible();
  await button("Restore Second task").click();
  await button("List").click();
  await button("Delete First task").click();
  await expect(page.locator(".todo-row")).toHaveCount(1);
  console.log(
    "PASS undated to-do drag, completion, archive, restore and delete",
  );
  await button("Decisions").click();
  await button("Map").click();
  await label("Starting question").fill("Which route?");
  await button("Create map").click();
  await button("Add branch").click();
  await expect(label("Node")).toHaveValue("New branch");
  await label("Node").fill("Walk");
  await button("Save node").click();
  await expect(button("Walk")).toBeVisible();
  await button("Add branch").click();
  await expect(label("Node")).toHaveValue("New branch");
  await label("Node").fill("Arrive early");
  await label("Likelihood").selectOption("Likely");
  await button("Save node").click();
  await button("Remove branch").click();
  await button("Undo removal").click();
  await page.reload();
  await button("Decisions").click();
  await page.locator(".map-row").click();
  await expect(page.locator(".node")).toHaveCount(3);
  await expect(page.locator(".canvas")).toContainText("Arrive early");
  console.log(
    "PASS saved branching map, removal, undo and reopening after refresh",
  );
  await button("Signals").click();
  await button("Signal").click();
  await label("Title").fill("New reference");
  await button("Save signal").click();
  await expect(page.locator(".record")).toHaveCount(1);
  await button("Wishlist").click();
  await label("Product link").fill(productLink);
  await button("Save link").click();
  await expect(label("Product name")).toHaveValue("Linen dress");
  await button("Close").click();
  await label("Product link").fill(productLink);
  await button("Save link").click();
  await button("Close").click();
  await expect(page.locator(".wish-row")).toHaveCount(1);
  const cron = async () =>
    assert.equal(
      (
        await fetch(origin + "/api/dashboard-cron", {
          headers: { authorization: "Bearer " + process.env.CRON_SECRET },
        })
      ).status,
      200,
    );
  amount = 65;
  await cron();
  await cron();
  availability = "OutOfStock";
  amount = 5;
  await cron();
  availability = "InStock";
  currency = "USD";
  await cron();
  currency = "EUR";
  sku = "red-40";
  await cron();
  const data = await page.evaluate(
    async () => await (await fetch("/api/dashboard")).json(),
  );
  const w = data.sections.wishlist.body;
  assert.equal(w.alerts.length, 1);
  assert.equal(w.alerts[0].previous, 80);
  assert.equal(w.alerts[0].price, 65);
  assert.equal(w.items[0].history.length, 3);
  await label("Product link").fill("https://blocked.example.mt/product");
  await button("Save link").click();
  await label("Product name").fill("Manual item");
  await button("Save details").click();
  await expect(page.getByText("Manual item", { exact: true })).toBeVisible();
  console.log(
    "PASS wishlist deduplication, blocked retailer fallback, sale baseline, repeated drop, stock, currency and variant guards",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await button("Calendar").click();
  await expect(page.locator(".week-strip")).toBeVisible();
  await button("Daily log history and export").click();
  await expect(button("Export CSV")).toBeVisible();
  assert.equal(
    await page
      .locator(".log-history")
      .evaluate((dialog) => dialog.getBoundingClientRect().right <= innerWidth),
    true,
  );
  await button("Close").click();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    ),
    false,
  );
  const otherSession = (await login(passcode)).headers
    .get("set-cookie")
    .split(";")[0];
  await button("Change passcode").click();
  await label("New 4-digit passcode").fill("0035");
  await label("Confirm new passcode").fill("0034");
  await expect(page.getByRole("alert")).toContainText("match");
  await label("Confirm new passcode").fill("0035");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  assert.equal(
    (
      await fetch(origin + "/api/dashboard", {
        headers: { cookie: otherSession },
      })
    ).status,
    401,
  );
  assert.equal((await login(passcode)).status, 401);
  await button("Lock").click();
  await expect(label("4-digit passcode")).toBeVisible();
  await label("4-digit passcode").pressSequentially("0035");
  await expect(button("Calendar")).toBeVisible();
  await button("Lock").click();
  assert.equal(
    (await page.request.get(origin + "/api/dashboard")).status(),
    401,
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS mobile layout, server-side lock, sign-out and browser console",
  );
} finally {
  await browser?.close();
  server.close();
  await local.db.close();
}
