import { expect, test } from "@playwright/test";

test("browse a match and retain seat filters after reload", async ({
  page,
}) => {
  const match = {
    id: 1,
    title: "Test fixture",
    startsAt: "2027-01-01T10:00:00Z",
  };
  const seat = {
    id: 1,
    seatNumber: 1,
    rowLabel: "A",
    x: 30,
    y: 4,
    z: 68,
    distanceM: 10,
    angleDeg: 0,
    covered: true,
    accessible: true,
  };
  await page.route("**/api/v1/matches", (route) =>
    route.fulfill({ json: { matches: [match] } }),
  );
  await page.route("**/api/v1/matches/1", (route) =>
    route.fulfill({
      json: {
        match,
        stadium: { name: "Test ground" },
        sections: [{ id: 3, name: "West stand", gate: "B" }],
      },
    }),
  );
  await page.route("**/api/v1/matches/1/seats?section=3", (route) =>
    route.fulfill({
      json: {
        seats: [
          { seat, pricePaise: 1010 },
          { seat: { ...seat, id: 2, seatNumber: 2 }, pricePaise: 1011 },
          {
            seat: { ...seat, id: 3, seatNumber: 3, distanceM: 11 },
            pricePaise: 1010,
          },
          {
            seat: { ...seat, id: 4, seatNumber: 4, angleDeg: -6 },
            pricePaise: 1010,
          },
          {
            seat: { ...seat, id: 5, seatNumber: 5, covered: false },
            pricePaise: 1010,
          },
          {
            seat: { ...seat, id: 6, seatNumber: 6, accessible: false },
            pricePaise: 1010,
          },
        ],
      },
    }),
  );
  await page.route("**/api/v1/matches/1/availability", (route) =>
    route.fulfill({
      json: { stands: { 3: { available: 5, held: [], sold: [2] } } },
    }),
  );
  await page.goto("/");
  await page.getByRole("link", { name: /Test fixture/ }).click();
  await page.getByRole("link", { name: /West stand/ }).click();
  await page.getByText("Seat filters", { exact: true }).click();
  await page.getByLabel("Max price").fill("10.10");
  await page.getByLabel("Max distance").fill("10");
  await page.getByLabel("Max angle").fill("5");
  await page.getByLabel("covered", { exact: true }).check();
  await page.getByLabel("accessible", { exact: true }).check();
  await page.reload();
  await page.getByText("Seat filters", { exact: true }).click();
  await expect(page.getByLabel("Max distance")).toHaveValue("10");
  await expect(page.getByLabel("Max angle")).toHaveValue("5");
  await expect(page.getByLabel("covered", { exact: true })).toBeChecked();
  await expect(page.getByLabel("accessible", { exact: true })).toBeChecked();
  await page.getByText("Seat list and 2D map", { exact: true }).click();
  await page.getByLabel("Seat (1 listed)").selectOption("1");
  await expect(
    page.getByRole("button", { name: /Checkout · ₹10.10/ }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Preview seat view" }).click();
  await expect(
    page.getByRole("heading", { name: "Simulated view" }),
  ).toBeVisible();
  const switchView = page.getByRole("button", { name: "Show 2D view" });
  const overhead = page.getByRole("img", {
    name: "Seat position relative to the pitch",
  });
  await expect(switchView.or(overhead)).toBeVisible();
  if (await switchView.isVisible()) await switchView.click();
  await expect(
    page.getByRole("img", { name: "Seat position relative to the pitch" }),
  ).toBeVisible();
});

test("sample stadium keeps seat selection usable without WebGL", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...args: unknown[]
    ) {
      if (type.includes("webgl")) return null;
      return Reflect.apply(original, this, [type, ...args]);
    } as typeof original;
  });
  await page.goto("/stadium");
  await page.getByText("2D seat map", { exact: true }).click();
  await page.getByRole("button", { name: "South-east stand" }).press("Enter");
  await page
    .getByRole("combobox", { name: "Row", exact: true })
    .selectOption("B");
  await page.getByLabel("Sample seat").selectOption({ label: "Seat 5" });
  await expect(
    page.getByRole("img", { name: "Seat position relative to the pitch" }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Sample seat").locator("option:checked"),
  ).toHaveText("Seat 5");
});

test("3D preview renders from a sample seat and responds to dragging", async ({
  page,
}) => {
  await page.goto("/stadium");
  const scene = page.locator(".scene canvas");
  await expect(scene).toBeVisible();
  await expect
    .poll(() => scene.evaluate((canvas) => (canvas as HTMLCanvasElement).width))
    .toBeGreaterThan(300);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page
    .getByRole("combobox", { name: "Stand", exact: true })
    .selectOption("1");
  await page.getByLabel("Sample seat").selectOption("6");
  const before = await scene.screenshot();
  const bounds = await scene.boundingBox();
  if (!bounds) throw new Error("Missing scene bounds");
  await page.mouse.move(bounds.x + 90, bounds.y + 100);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 170, bounds.y + 100, { steps: 6 });
  await page.mouse.up();
  await expect
    .poll(async () => (await scene.screenshot()).equals(before))
    .toBe(false);
  await page
    .getByRole("combobox", { name: "Row", exact: true })
    .selectOption("B");
  await page.getByLabel("Sample seat").selectOption("18");
  await expect(
    page.getByText(/North-east stand · Row B · Seat 6/),
  ).toBeVisible();
  await scene.focus();
  await page.keyboard.press("ArrowRight");
  await page.getByRole("slider", { name: "Zoom" }).fill("78");
  await page.getByRole("button", { name: "Reset view" }).click();
  await expect(page.getByRole("slider", { name: "Zoom" })).toHaveValue("50");
});

test("clicking a rendered chair takes the viewer to that seat", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/stadium");
  const scene = page.locator(".scene canvas");
  await scene.scrollIntoViewIfNeeded();
  const bounds = await scene.boundingBox();
  if (!bounds) throw new Error("Missing seat picker");
  // Project the adjacent chair's backrest into the stand-facing camera.
  const { PerspectiveCamera, Vector3 } = await import("three");
  const { sampleChairs } = await import("../../components/stadium-seats");
  const from = sampleChairs[5],
    to = sampleChairs[6],
    r = Math.hypot(from.x, from.z);
  const camera = new PerspectiveCamera(
    62,
    bounds.width / bounds.height,
    0.05,
    500,
  );
  camera.fov = 50;
  camera.updateProjectionMatrix();
  const distance =
    130 /
    Math.sin(
      Math.atan(
        Math.tan((Math.PI * 25) / 180) *
          Math.min(1, bounds.width / bounds.height),
      ),
    );
  camera.position.set(0.5, 0.85, 0.65).normalize().multiplyScalar(distance);
  camera.lookAt(0, 4, 0);
  camera.updateMatrixWorld();
  const stand = new Vector3(63, 21.9, -63).project(camera);
  await scene.hover({
    position: {
      x: ((stand.x + 1) * bounds.width) / 2,
      y: ((1 - stand.y) * bounds.height) / 2,
    },
  });
  await expect(page.getByRole("tooltip")).toContainText("North-east stand");
  await scene.click({
    position: {
      x: ((stand.x + 1) * bounds.width) / 2,
      y: ((1 - stand.y) * bounds.height) / 2,
    },
  });
  await expect(
    page.getByRole("combobox", { name: "Stand", exact: true }),
  ).toHaveValue("1");
  await expect(page.getByLabel("Sample seat")).toHaveValue("");
  camera.fov = 62;
  camera.updateProjectionMatrix();
  camera.position.set(
    from.x - (18 * from.x) / r,
    from.y + 8,
    from.z - (18 * from.z) / r,
  );
  camera.lookAt(from.x, from.y + 0.5, from.z);
  camera.updateMatrixWorld();
  const point = new Vector3(
    to.x * (1 + 0.32 / r),
    to.y + 0.72,
    to.z * (1 + 0.32 / r),
  ).project(camera);
  await scene.hover({
    position: {
      x: ((point.x + 1) * bounds.width) / 2,
      y: ((1 - point.y) * bounds.height) / 2,
    },
  });
  await expect(page.getByRole("tooltip")).toContainText("Row A · Seat 7");
  await expect(page.getByRole("tooltip")).toContainText(
    "Sample price · ₹1,500",
  );
  await expect(page.getByLabel("Sample seat")).toHaveValue("");
  await scene.click({
    position: {
      x: ((point.x + 1) * bounds.width) / 2,
      y: ((1 - point.y) * bounds.height) / 2,
    },
  });
  await expect(page.getByLabel("Sample seat")).toHaveValue(String(to.id));
  await expect(
    page.getByRole("button", { name: "Pick a seat in 3D" }),
  ).toBeVisible();
  await expect(
    page.getByText("North-east stand · Row A · Seat 7"),
  ).toBeVisible();
});

test("whole stadium can orbit and zoom before choosing a stand", async ({
  page,
}) => {
  await page.goto("/stadium");
  await expect(page.getByLabel("Sample seat")).toHaveCount(0);
  await expect(page.getByText("2D seat map", { exact: true })).toBeVisible();

  const canvas = page.locator(".scene canvas");
  await canvas.scrollIntoViewIfNeeded();
  await expect(canvas).toHaveAttribute("aria-label", /Stadium overview/);
  const before = await canvas.screenshot();
  const b = await canvas.boundingBox();
  if (!b) throw new Error("Missing stadium");
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 90, b.y + b.height / 2 + 15, {
    steps: 8,
  });
  await page.mouse.up();
  await expect
    .poll(async () => (await canvas.screenshot()).equals(before))
    .toBe(false);
  const rotated = await canvas.screenshot();
  await page.mouse.wheel(0, -180);
  await expect
    .poll(async () => (await canvas.screenshot()).equals(rotated))
    .toBe(false);
  await expect(
    page.getByRole("combobox", { name: "Stand", exact: true }),
  ).toHaveValue("");
});

test("cricket delivery replay animates the stadium and finishes", async ({
  page,
}) => {
  await page.goto("/stadium");
  await page
    .getByRole("combobox", { name: "Stand", exact: true })
    .selectOption("1");
  await page.getByLabel("Sample seat").selectOption("6");
  const canvas = page.locator(".scene canvas");
  const play = page.getByRole("button", { name: "Play delivery replay" });
  await play.click();
  await expect(page.getByRole("button", { name: "Stop replay" })).toBeVisible();
  const firstFrame = await canvas.screenshot();
  await expect
    .poll(async () => (await canvas.screenshot()).equals(firstFrame))
    .toBe(false);
  await expect(play).toBeVisible({ timeout: 12000 });
});
