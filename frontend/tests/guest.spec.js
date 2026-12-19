import { test, expect } from "@playwright/test";

const click = (page, name) =>
  page.getByRole("button", { name, exact: true }).click();

test("the guest rehearsal works without keys or access to the workspace", async ({
  page,
  context,
}) => {
  const requests = [];
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (r.url().includes("/api/"))
      requests.push([new URL(r.url()).pathname, r.method(), r.postData()]);
  });
  await page.goto("/demo");
  await expect(
    page.getByRole("heading", { name: "Northstar rollout review" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Private workspace" }),
  ).toHaveAttribute("href", "/workspace");
  await expect(
    page.getByText(/Sample records · Hindsight unavailable/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Why did the pilot change?" }),
  ).toHaveCount(0);
  await expect(page.locator(".guestCount")).toHaveText("2");
  await page
    .getByRole("checkbox", { name: "Complete Send revised data terms" })
    .click();
  await expect(page.locator(".guestCount")).toHaveText("1");
  await expect(page.locator(".points")).not.toContainText(
    "Send revised data terms",
  );
  const other = await context.newPage();
  await other.goto("/demo");
  await expect(other.locator(".guestCount")).toHaveText("2");
  await other.close();
  await click(page, "Compare");
  await expect(page.locator(".compareSide.off")).toContainText(
    "0 sources · 0 open follow-ups",
  );
  await expect(page.locator(".compareSide.on")).toContainText(
    "3 sources · 1 open follow-up",
  );
  await click(page, "Inspect sources");
  await page.getByRole("dialog").getByText("Pilot scope review").click();
  await expect(page.getByRole("dialog")).toContainText("20-store pilot");
  await page.keyboard.press("Escape");
  await page.getByRole("switch").click();
  await expect(
    page.getByRole("heading", { name: "Meeting objective" }),
  ).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await click(page, "Reset demo");
  await expect(page.locator(".guestCount")).toHaveText("2");
  expect(errors).toEqual([]);
  expect(requests).toEqual([["/api/v1/guest/recall", "POST", null]]);
});

test("guest on mobile inspects grounded reflection and compares matched drafts", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  let sample;
  await page.route("**/api/v1/guest/recall", async (route) => {
    const response = await route.fetch();
    sample = await response.json();
    const drafts = {
      on: {
        points: ["Review the 20 stores."],
        opening: "Mira, shall we discuss the 20 stores?",
      },
      off: {
        points: ["Review the objective."],
        opening: "Mira, what should we cover?",
      },
      status: "cached",
    };
    await route.fulfill({
      json: {
        ...sample,
        drafts,
        status: "cached",
        retrieved: Math.floor(Date.now() / 1000),
      },
    });
  });
  await page.route("**/api/v1/guest/reflect", async (route) => {
    expect(route.request().postData()).toBeNull();
    await route.fulfill({
      json: {
        answer: "Training capacity limited the pilot.",
        sources: sample.sources.slice(1),
        status: "live",
        retrieved: Math.floor(Date.now() / 1000),
      },
    });
  });
  await page.goto("/demo");
  await expect(page.getByText("Groq · Cached agenda")).toBeVisible();
  await expect(page.locator(".points")).toContainText("Review the 20 stores.");
  await click(page, "Why did the pilot change?");
  await expect(page.getByRole("dialog")).toContainText(
    "Training capacity limited the pilot.",
  );
  await page.getByRole("dialog").getByText("Pilot scope review").click();
  await expect(page.getByRole("dialog")).toContainText("Original notes");
  await page.keyboard.press("Escape");
  await click(page, "Compare");
  await expect(page.locator(".compareSide.on")).toContainText("Groq");
  await expect(page.locator(".compareSide.off")).not.toContainText("20 stores");
  await click(page, "Sources (3)");
  await expect(page.locator(".source")).toHaveCount(3);
  await click(page, "Brief");
  await page.getByRole("checkbox").first().click();
  await expect(page.locator(".guestWriter")).toContainText("Updated locally");
  await click(page, "Reset demo");
  await expect(page.locator(".guestWriter")).toContainText("Groq");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
