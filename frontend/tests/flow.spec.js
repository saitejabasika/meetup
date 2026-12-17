import { test, expect } from "@playwright/test";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const click = (page, name) => button(page, name).click();
const heading = (page, name) =>
  page.getByRole("heading", { name, exact: true });
const ready = async (page) => {
  await page.goto("/?meeting=review");
  await expect(heading(page, "Where you left off")).toBeVisible();
};
const problems = new Map();
test.beforeEach(async ({ page }) => {
  const log = [];
  problems.set(page, log);
  page.on("pageerror", (e) => log.push(e.message));
  page.on("console", (e) => {
    if (["error", "warning"].includes(e.type())) log.push(e.text());
  });
  page.on("request", (req) => {
    if (!req.url().startsWith("http://127.0.0.1:4312/"))
      log.push("external request");
  });
  await ready(page);
});
test.afterEach(async ({ page }) => {
  expect(problems.get(page)).toEqual([]);
  problems.delete(page);
});

test("same objective comparison, evidence drill-down and real memory switch", async ({
  page,
}) => {
  await click(page, "Compare");
  await expect(heading(page, "Memory on")).toBeVisible();
  await expect(page.locator(".compareSide.off")).toContainText(
    "0 sources · 0 open follow-ups",
  );
  await expect(page.locator(".compareSide.on")).toContainText(
    "3 sources · 2 open follow-ups",
  );
  await click(page, "Inspect recall");
  await page.getByRole("dialog").getByText("Pilot scope review").click();
  await expect(page.getByRole("dialog")).toContainText(
    "Replace the 50-store proposal with a 20-store pilot.",
  );
  await page.keyboard.press("Escape");
  await page.getByRole("switch").click();
  await expect(heading(page, "Meeting objective")).toBeVisible();
  await expect(page.locator("main")).not.toContainText("20 stores");
  await click(page, "Compare");
  await expect(page.locator("main")).toContainText("Turn memory on");
  await page.getByRole("switch").click();
  await expect(button(page, "3 past meetings")).toBeVisible();
});

test("completion, cancellation, history and reopening", async ({ page }) => {
  const box = page.getByRole("checkbox", {
    name: "Complete Send revised data terms",
  });
  await box.click();
  await expect(heading(page, "Where you left off")).toBeVisible();
  await expect(box).toHaveCount(0);
  await click(page, "View all follow-ups");
  await click(page, "Completed");
  await expect(page.getByText("Send revised data terms")).toBeVisible();
  await click(page, "Reopen");
  await click(page, "Overdue");
  await click(page, "Cancel");
  await click(page, "Cancelled");
  await click(page, "Reopen");
  await click(page, "Overdue");
  await expect(box).toBeVisible();
  await page.getByText("Mira Patel · Legal and launch readiness").click();
  await expect(page.getByRole("dialog")).toContainText("Original notes");
});

test("style learning survives a reload and can be reset", async ({ page }) => {
  const style = page.getByLabel("Brief style");
  await style.selectOption("Action-first");
  await expect(page.locator(".points")).toContainText(
    "You — Send revised data terms",
  );
  await page.reload();
  await expect(style).toHaveValue("Action-first");
  await click(page, "Settings");
  await click(page, "Reset style history");
  await click(page, "Save settings");
  await expect(style).toHaveValue("Concise");
});

test("new contact, file import, editable extraction, recap, next brief and exclusion", async ({
  page,
}) => {
  await click(page, "Contacts");
  await click(page, "New contact");
  await page.getByLabel("Full name").fill("Nora Bell");
  await page.getByLabel("Company").fill("Cedar");
  await click(page, "Create contact");
  await page.getByLabel("Search contacts").fill("Cedar");
  await page.getByText("Nora Bell").click();
  await click(page.getByRole("dialog"), "New meeting");
  await page.getByLabel("Meeting title").fill("Cedar kickoff");
  await page.getByLabel("Time", { exact: true }).fill("17:30");
  const kickoffDay = await page
    .getByLabel("Date", { exact: true })
    .inputValue();
  await click(page, "Create meeting");
  await expect(heading(page, "Meeting objective")).toBeVisible();
  await click(page, "Edit meeting");
  await page.getByLabel("Meeting objective").fill("Agree on the trial region");
  await click(page, "Save changes");
  await expect(page.locator(".lead")).toContainText(
    "Agree on the trial region",
  );
  await click(page, "Add notes");
  const input = page.getByLabel("Import file");
  await input.setInputFiles({
    name: "not-notes.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("sample"),
  });
  await expect(page.getByRole("alert")).toContainText("Choose a .txt");
  const notes =
    "Cedar approved the northern pilot.\nDecision: Begin with the north.\nYou will send contacts by 2030-12-01.\nPreference: Send notes in advance.\nWhich office opens first?";
  await input.setInputFiles({
    name: "kickoff.md",
    mimeType: "text/markdown",
    buffer: Buffer.from(notes),
  });
  await click(page, "Review notes");
  await expect(page.getByLabel("Commitments 1", { exact: true })).toHaveValue(
    "Send contacts",
  );
  await page
    .getByLabel("Commitments 1", { exact: true })
    .fill("Send regional contacts");
  await click(page, "Confirm locally");
  await expect(heading(page, "Confirmed notes")).toBeVisible();
  await click(page, "Draft recap");
  await expect(page.getByLabel("Recap draft")).toHaveValue(
    /Send regional contacts/,
  );
  await page.keyboard.press("Escape");
  await click(page, "Schedule next");
  const next = await page.getByLabel("Date", { exact: true }).inputValue();
  expect(Date.parse(next) - Date.parse(kickoffDay)).toBe(86400000);
  await expect(page.getByLabel("Time", { exact: true })).toHaveValue("17:30");
  await page.getByLabel("Meeting title").fill("Cedar follow-up");
  await click(page, "Create meeting");
  await expect(page.locator(".lead")).toContainText("Cedar approved");
  await page.reload();
  await expect(heading(page, "Cedar follow-up")).toBeVisible();
  await expect(page.locator("main")).toContainText("Send regional contacts");
  await expect(page.locator("main")).not.toContainText("Mira");
  await click(page, "Compare");
  await expect(page.locator(".compareSide.on .evidenceLine")).toContainText(
    "1 source · 1 open follow-up · Local history",
  );
  await click(page, "Brief");
  await click(page, "Add notes");
  await expect(page.getByText(/Add notes on the meeting day/)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await click(page, "1 past meeting");
  await page.getByRole("dialog").getByText("Cedar kickoff").click();
  await click(page, "Forget this memory");
  await click(page, "Remove memory");
  await expect(heading(page, "Meeting objective")).toBeVisible();
  await expect(page.locator("main")).not.toContainText(
    "Send regional contacts",
  );
  await click(page, "History (1)");
  await expect(page.getByText("Excluded")).toBeVisible();
});

test("copy and print contain only the selected meeting context", async ({
  page,
}) => {
  // Keep the real computer clipboard untouched.
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text) => {
          window.copied = text;
        },
      },
    });
  });
  await click(page, "Copy brief");
  await expect
    .poll(() => page.evaluate(() => window.copied))
    .toContain("Legal and launch readiness");
  await expect
    .poll(() => page.evaluate(() => window.copied))
    .not.toContain("Design sync");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".rail")).toBeHidden();
  await expect(heading(page, "Open follow-ups")).toBeVisible();
  const pdf = await page.pdf({ format: "A4" });
  expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
  await page.emulateMedia({ media: "screen" });
  await page.getByRole("switch").click();
  await expect(heading(page, "Meeting objective")).toBeVisible();
  await click(page, "Copy brief");
  await expect
    .poll(() => page.evaluate(() => window.copied))
    .not.toContain("Legal and launch readiness");
});

test("contact filters and small-screen navigation stay separate", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".rail")).toHaveCount(0);
  await click(page, "Toggle navigation");
  await click(page, "All meetings");
  await page.getByLabel("Filter by contact").selectOption("leo");
  await expect(page.locator("main")).toContainText("Design direction");
  const rows = page.locator("main .listRow");
  await expect(rows).toHaveCount(3);
  await expect(rows.filter({ hasText: "Leo Park" })).toHaveCount(3);
  await expect(rows.filter({ hasText: "Northstar" })).toHaveCount(0);
  await page.getByText("Design sync", { exact: true }).click();
  await expect(page.locator(".lead")).toContainText("keyboard navigation");
  await click(page, "History (2)");
  await click(page, "Inspect memory");
  await expect(page.getByRole("dialog")).toContainText(
    "Enable memory and connected mode",
  );
  await expect(page.getByRole("dialog")).not.toContainText("Mira");
});

test("an older overdue promise stays discoverable beyond the retrieval cap", async ({
  page,
}) => {
  const send = async (path, data) => {
    const result = await page.request.post("/api/v1/" + path, { data });
    expect(result.ok()).toBeTruthy();
    return result.json();
  };
  const { id: contact_id } = await send("contacts", { name: "June Tan" });
  let id;
  for (let i = 1; i <= 10; i++) {
    const starts = "2020-01-" + String(i).padStart(2, "0") + "T09:30";
    id = (
      await send("meetings", { title: "Planning " + i, contact_id, starts })
    ).id;
    if (i < 10) {
      const notes =
        i === 1
          ? "You will send the missing report by 2020-01-02."
          : "Reviewed the next phase.";
      const { facts } = await send("meetings/" + id + "/analyze", {
        notes,
        use_ai: false,
      });
      await send("meetings/" + id + "/confirm", { notes, facts });
    }
  }
  await page.goto("/?meeting=" + id);
  await expect(button(page, "8 past meetings")).toBeVisible();
  const older = button(page, "1 more open in the local tracker · 1 overdue");
  await expect(older).toBeVisible();
  await expect(page.locator(".points")).not.toContainText("missing report");
  await page.getByRole("switch").click();
  await expect(heading(page, "Meeting objective")).toBeVisible();
  await expect(older).toHaveCount(0);
  await page.getByRole("switch").click();
  await older.click();
  await expect(page.getByLabel("Filter by contact")).toHaveValue(contact_id);
  await expect(page.locator(".task")).toHaveCount(1);
  await expect(page.locator(".task")).toContainText("Send the missing report");
});

test("local rehearsal is an explicit recovery for a failed connected request", async ({
  page,
}) => {
  await page.route("**/api/v1/health", (route) =>
    route.fulfill({ json: { ok: true, groq: true, hindsight: true } }),
  );
  let calls = 0;
  await page.route("**/api/v1/meetings/review/brief", (route) => {
    if (!route.request().postDataJSON().live) return route.continue();
    calls++;
    return route.fulfill({
      status: 502,
      json: { detail: "Hindsight is unavailable." },
    });
  });
  await page.reload();
  await expect(page.getByRole("alert")).toContainText(
    "Hindsight is unavailable.",
  );
  await expect(heading(page, "Where you left off")).toHaveCount(0);
  await click(page, "Use local rehearsal");
  await expect(heading(page, "Where you left off")).toBeVisible();
  await expect(page.locator(".metrics")).toContainText("Local outline");
  await page.reload();
  await expect(heading(page, "Where you left off")).toBeVisible();
  expect(calls).toBe(1);
  const log = problems.get(page);
  if (log.length === 1 && /Failed to load resource.*502/.test(log[0]))
    log.pop();
});

test("custom meeting consent appears before any connected preparation", async ({
  page,
}) => {
  const saved = await page.request.post("/api/v1/meetings", {
    data: {
      title: "A custom agenda",
      contact_id: "mira",
      starts: "2030-05-15T16:00",
      objective: "Confirm a private project detail",
    },
  });
  const { id } = await saved.json();
  let calls = 0;
  page.on("request", (req) => {
    if (req.url().includes("/meetings/" + id + "/brief")) calls++;
  });
  await page.route("**/api/v1/health", (route) =>
    route.fulfill({ json: { ok: true, groq: true, hindsight: true } }),
  );
  await page.goto("/?meeting=" + id);
  await expect(button(page, "Prepare meeting")).toBeVisible();
  await expect(page.locator(".briefGrid")).toHaveCount(0);
  await click(page, "Edit meeting");
  await page
    .getByLabel("Meeting objective")
    .fill("Check a different private detail");
  await click(page, "Save changes");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(button(page, "Prepare meeting")).toBeVisible();
  expect(calls).toBe(0);
});

test("calendar preview lets the user choose a meeting and confirm the contact", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await click(page, "New meeting");
  const file = page.getByLabel("Import calendar invite", { exact: true });
  await file.setInputFiles({
    name: "bad.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("text"),
  });
  await expect(page.getByRole("alert")).toContainText("Choose an .ics");
  const content = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "BEGIN:VEVENT",
    "DTSTART:20200101T103000",
    "SUMMARY:First event",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "DTSTART:20200102T151500",
    "DURATION:PT45M",
    "SUMMARY:Canada review",
    "ATTENDEE;CN=Mira Patel:mailto:mira@example.org",
    "DESCRIPTION:Private details",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  await file.setInputFiles({
    name: "agenda.ics",
    mimeType: "text/calendar",
    buffer: Buffer.from(content),
  });
  await expect(page.getByLabel("Meeting title")).toHaveValue("First event");
  await page.getByLabel("Calendar event").selectOption("1");
  await expect(page.getByLabel("Meeting title")).toHaveValue("Canada review");
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue(
    "2020-01-02",
  );
  await expect(page.getByLabel("Time", { exact: true })).toHaveValue("15:15");
  await expect(page.getByLabel("Minutes")).toHaveValue("45");
  await expect(page.getByLabel("Meeting objective")).toHaveValue("");
  await expect(page.getByRole("dialog")).toContainText(
    "Guests include Mira Patel",
  );
  const contact = page.getByRole("combobox", { name: "Contact", exact: true });
  await expect(contact).toHaveValue("");
  await contact.selectOption("mira");
  expect(
    await page
      .getByRole("dialog")
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await click(page, "Create meeting");
  await expect(heading(page, "Canada review")).toBeVisible();
  await expect(page.locator("main")).not.toContainText("Private details");
});

test("practice reveals sourced answers, learns flagged topics and respects memory off", async ({
  page,
}) => {
  let calls = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/brief")) calls++;
  });
  await click(page, "Practice");
  await expect(
    heading(page, "Which decision replaced the earlier plan?"),
  ).toBeVisible();
  await expect(page.locator(".prompt")).not.toContainText("20-store pilot");
  await click(page, "Reveal answer");
  await expect(page.locator(".response")).toContainText("20-store pilot");
  await page
    .getByRole("button", { name: /Source · Pilot scope review/ })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Original notes");
  await page.keyboard.press("Escape");
  await click(page, "Got it");
  await click(page, "Reveal answer");
  await expect(page.locator(".response")).toContainText(
    "Send revised data terms",
  );
  await expect(page.locator(".response")).toContainText("2 days overdue");
  await click(page, "Review again");
  await click(page, "Reveal answer");
  await expect(page.locator(".response")).toContainText("short written recap");
  await click(page, "Got it");
  await expect(page.locator(".prompt")).toContainText("2 of 3");
  expect(calls).toBe(0);
  await click(page, "Back to brief");
  await page.reload();
  await click(page, "Practice");
  await expect(page.locator(".prompt")).toContainText("Which open promise");
  await page.getByRole("switch").click();
  await expect(page.locator("main")).toContainText(
    "Turn on memory to practice",
  );
  await expect(button(page, "Reveal answer")).toHaveCount(0);
});

for (const width of [320, 390, 768, 1024, 1440]) {
  test("responsive flow at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const fits = async () => {
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          ),
        )
        .toBeLessThanOrEqual(0);
      await expect(page.locator("vite-error-overlay")).toHaveCount(0);
    };
    await fits();
    await click(page, "Practice");
    await click(page, "Reveal answer");
    await expect(page.locator(".response")).toContainText("20-store pilot");
    await fits();
    await click(page, "Compare");
    await expect(heading(page, "Memory on")).toBeVisible();
    await fits();
    await click(page, "Add notes");
    await page
      .getByLabel("Notes or transcript")
      .fill("Decision: Accept the updated scope.\nYou will send the terms.");
    await click(page, "Review notes");
    await expect(
      page.getByLabel("Commitments 1", { exact: true }),
    ).toBeVisible();
    expect(
      await page
        .getByRole("dialog")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    await page.keyboard.press("Escape");
    await click(page, "Brief");
    await click(page, "View all follow-ups");
    await expect(heading(page, "Follow-ups")).toBeVisible();
    await fits();
  });
}
