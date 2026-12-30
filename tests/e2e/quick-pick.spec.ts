import { expect, test } from "@playwright/test";

test("mobile quick pick finds a group and recovers one lost seat", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const match = {
    id: 1,
    title: "Practice match",
    startsAt: "2030-01-01T10:00:00Z",
  };
  const sections = [
    { id: 3, name: "West stand", gate: "B" },
    { id: 4, name: "East stand", gate: "C" },
  ];
  const seat = (id: number, seatNumber: number, distanceM: number) => ({
    seat: {
      id,
      seatNumber,
      rowLabel: "A",
      x: seatNumber,
      y: 3,
      z: 70,
      distanceM,
      angleDeg: 4,
      covered: true,
      accessible: true,
    },
    pricePaise: 10000,
  });
  let conflict = false;
  await page.route("**/api/v1/matches/1", (r) =>
    r.fulfill({
      json: { match, stadium: { name: "Practice stadium" }, sections },
    }),
  );
  await page.route("**/api/v1/matches/1/seats?section=3", (r) =>
    r.fulfill({
      json: { seats: [seat(1, 1, 20), seat(2, 2, 20), seat(3, 3, 20)] },
    }),
  );
  await page.route("**/api/v1/matches/1/seats?section=4", (r) =>
    r.fulfill({
      json: { seats: [seat(4, 1, 15), seat(5, 2, 15), seat(6, 3, 15)] },
    }),
  );
  await page.route("**/api/v1/matches/1/availability", (r) =>
    r.fulfill({
      json: {
        stands: {
          3: { available: 3, held: [], sold: [] },
          4: {
            available: conflict ? 2 : 3,
            held: conflict ? [4] : [],
            sold: [],
          },
        },
      },
    }),
  );
  let sent: number[] = [];
  await page.route("**/api/v1/matches/1/holds", async (r) => {
    sent = r.request().postDataJSON().seatIds;
    if (!conflict) {
      conflict = true;
      await r.fulfill({
        status: 409,
        json: {
          error: {
            code: "SEAT_TAKEN",
            message: "One or more seats are already held.",
          },
        },
      });
      return;
    }
    await r.fulfill({
      json: { holdId: "a3111613-469f-49bb-8340-abbf501d97a5" },
    });
  });
  await page.goto("/matches/1/seats");
  await expect(
    page.getByRole("button", { name: "Quick pick", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("heading", { name: "Quick pick", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".scene canvas")).toHaveCount(0);
  await page.getByText("Best available seats", { exact: true }).click();
  await page.getByLabel("Total budget").fill("200");
  const best = page
    .getByRole("listitem")
    .filter({ hasText: "East stand · Row A · Seats 1–2" });
  await best.getByRole("button", { name: "Select group" }).click();
  await expect(
    page.getByRole("heading", { name: "Your seats (2)" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Checkout ·/ }).click();
  expect(sent).toEqual([4, 5]);
  await expect(
    page.getByText(/East stand · Row A · Seat 1 is no longer available/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Remove East stand · Row A · Seat 2" }),
  ).toBeVisible();
  const replacements = page.getByRole("group", { name: "Nearby replacements" });
  await replacements.getByRole("button", { name: /Seat 3/ }).click();
  await expect(
    page.getByRole("heading", { name: "Your seats (2)" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Explore in 3D" }).click();
  await expect(page.locator(".scene canvas")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Your seats (2)" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Checkout ·/ }).click();
  await page.waitForURL("**/checkout/*");
  expect(sent).toEqual([6, 5]);
});
