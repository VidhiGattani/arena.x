import { expect, test } from "@playwright/test";
const id = "a3111613-469f-49bb-8340-abbf501d97a5";
test("checkout retains the server deadline on reload and blocks expired payment", async ({
  page,
}) => {
  const expiresAt = Date.now() + 60000;
  let serverNow = expiresAt - 60000;
  await page.route("**/api/v1/holds/" + id, (route) =>
    route.fulfill({
      json: {
        seats: [{ id: 4, section: "West stand", rowLabel: "B", seatNumber: 4 }],
        matchTitle: "Practice match",
        matchId: 1,
        amountPaise: 1055,
        expiresAt,
        serverNow,
      },
    }),
  );
  await page.route("**/api/v1/orders/" + id, (route) =>
    route.fulfill({ status: 404, json: { error: { message: "No order" } } }),
  );
  await page.goto("/checkout/" + id);
  await expect(page.getByRole("button", { name: /Pay ₹10.55/ })).toBeEnabled();
  await expect(page.getByText("Row B · Seat 4")).toBeVisible();
  await expect(page.getByText("West stand")).toBeVisible();
  await expect(page.getByText("Total", { exact: true })).toBeVisible();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.clock.install();
  await page.clock.setFixedTime(new Date(expiresAt - 10000));
  serverNow = expiresAt - 10000;
  await page.reload();
  await expect(page.getByText("Time remaining 0:10")).toBeVisible();
  await page.clock.setFixedTime(new Date(expiresAt + 1000));
  await expect(page.getByText("Hold expired")).toBeVisible();
  await expect(page.getByRole("button", { name: /Pay ₹10.55/ })).toBeDisabled();
});
test("staff scanner presents the admission result and rejects a repeated ticket", async ({
  page,
}) => {
  let scanned = 0;
  await page.route("**/api/v1/tickets/validate", async (route) => {
    scanned++;
    await route.fulfill(
      scanned === 1
        ? { json: { admitted: true } }
        : {
            status: 409,
            json: {
              error: {
                message: "This ticket has already admitted a spectator.",
              },
            },
          },
    );
  });
  await page.goto("/scan");
  await page.getByLabel("Ticket code").fill("test-code");
  await page.getByRole("button", { name: "Validate ticket" }).click();
  await expect(page.getByRole("status")).toContainText("Ticket accepted");
  await page.getByLabel("Ticket code").fill("test-code");
  await page.getByRole("button", { name: "Validate ticket" }).click();
  await expect(page.getByRole("status")).toContainText("already admitted");
});

test("wallet brings seat offers, refund status and step-free directions into view", async ({
  page,
}) => {
  const serverNow = Date.now(),
    localNow = new Date(serverNow + 3600000);
  await page.clock.install({ time: localNow });
  await page.route("**/api/v1/tickets", (route) =>
    route.fulfill({
      json: {
        tickets: [
          {
            id,
            title: "Practice match",
            section: "West stand",
            gate: "B",
            row: "A",
            number: 3,
            usedAt: null,
          },
        ],
      },
    }),
  );
  await page.route("**/api/v1/holds/active", (route) =>
    route.fulfill({ json: { hold: null } }),
  );
  await page.route("**/api/v1/waitlist", (route) =>
    route.fulfill({
      json: {
        serverNow,
        entries: [
          {
            id,
            status: "offered",
            title: "Practice match",
            section: "West stand",
            expiresAt: new Date(serverNow + 4000).toISOString(),
          },
        ],
      },
    }),
  );
  await page.route("**/api/v1/orders", (route) =>
    route.fulfill({
      json: {
        orders: [
          {
            id: "queued",
            title: "Morning match",
            status: "refund_pending",
            amountPaise: 25000,
            cancelledByFan: true,
            refundSubmittedAt: null,
          },
          {
            id: "processing",
            title: "Afternoon match",
            status: "refund_pending",
            amountPaise: 50000,
            cancelledByFan: true,
            refundSubmittedAt: new Date(serverNow).toISOString(),
          },
          {
            id: "refunded",
            title: "Evening match",
            status: "refunded",
            amountPaise: 75000,
            cancelledByFan: true,
            refundSubmittedAt: new Date(serverNow).toISOString(),
          },
        ],
      },
    }),
  );
  await page.route(
    "**/api/v1/tickets/" + id + "/directions?stepFree=true",
    (route) =>
      route.fulfill({
        json: {
          metres: 40,
          gate: "B",
          row: "A",
          seatNumber: 3,
          illustrative: true,
          steps: [{ instruction: "Follow the ramp to Row A.", kind: "ramp" }],
        },
      }),
  );
  await page.goto("/tickets");
  await expect(
    page.getByRole("heading", { name: "Seat offers" }),
  ).toBeVisible();
  await expect(
    page.getByRole("timer", { name: "Time left to claim" }),
  ).toHaveText(/0:0[234]/);
  await expect(page.getByRole("button", { name: "Claim seat" })).toBeEnabled();
  await page
    .getByRole("button", { name: "Step-free directions", exact: true })
    .click();
  await expect(page.getByText("Follow the ramp to Row A.")).toBeVisible();
  for (const text of ["Refund queued", "Refund processing", "Refund completed"])
    await expect(page.getByText(text, { exact: true })).toBeVisible();
  await page.clock.fastForward(4500);
  await expect(page.getByText("Offer expired", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Claim seat" })).toHaveCount(0);
});

test("checkout explains a failed payment and offers no ticket", async ({
  page,
}) => {
  await page.route("**/api/v1/holds/" + id, (route) =>
    route.fulfill({
      status: 404,
      json: { error: { message: "Hold expired or unavailable." } },
    }),
  );
  await page.route("**/api/v1/orders/" + id, (route) =>
    route.fulfill({ json: { status: "failed" } }),
  );
  await page.goto("/checkout/" + id);
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    /payment failed/i,
  );
  await expect(
    page.getByRole("heading", { name: "Booking confirmed" }),
  ).toHaveCount(0);
  await expect(page.getByRole("img", { name: /Ticket QR/ })).toHaveCount(0);
});
