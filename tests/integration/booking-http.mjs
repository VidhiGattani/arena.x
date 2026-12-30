// Starts its own Next production server and database. Only the gateway is mocked.
import { PerspectiveCamera, Vector3 } from "three";
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

if (!process.env.ARENAX_TEST_POSTGRES || !process.env.ARENAX_TEST_REDIS)
  throw new Error(
    "Set ARENAX_TEST_POSTGRES and ARENAX_TEST_REDIS to disposable test services.",
  );
const admin = postgres(process.env.ARENAX_TEST_POSTGRES, { max: 1 });
const name = "arenax_http_" + randomUUID().replaceAll("-", "");
const root = await mkdtemp(join(tmpdir(), "arenax-http-"));
const mailbox = join(root, "mailbox.jsonl");
const base = "http://127.0.0.1:3112",
  webhookSecret = randomUUID();
let db, server, exit, browser;
async function call(path, method = "GET", body, cookie, extra = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Origin: base,
      ...(cookie ? { Cookie: cookie } : {}),
      ...extra,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    status: response.status,
    data: await response.json(),
    cookie: response.headers
      .getSetCookie()
      .map((v) => v.split(";")[0])
      .join("; "),
  };
}
async function account(label) {
  const email = label.toLowerCase() + "-" + randomUUID() + "@example.test",
    password = randomUUID();
  const signup = await call("/api/auth/sign-up/email", "POST", {
    email,
    password,
    name: label,
  });
  assert.equal(
    signup.status,
    200,
    "Sign-up failed: " + JSON.stringify(signup.data?.message),
  );
  const mail = (await readFile(mailbox, "utf8"))
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l))
    .find((m) => m.to === email);
  assert.ok(mail, "Verification email missing");
  assert.equal(new URL(mail.url).origin, base);
  const verification = await fetch(mail.url, { redirect: "manual" });
  assert.ok(verification.status < 400);
  const signin = await call("/api/auth/sign-in/email", "POST", {
    email,
    password,
  });
  assert.equal(signin.status, 200);
  assert.ok(signin.cookie);
  return { email, cookie: signin.cookie };
}
try {
  await admin.unsafe('create database "' + name + '"');
  const url = new URL(process.env.ARENAX_TEST_POSTGRES);
  url.pathname = "/" + name;
  db = postgres(url.href);
  await migrate(drizzle(db), { migrationsFolder: "lib/db/migrations" });
  await db`select setval('matches_id_seq', ${Math.floor(Math.random() * 2000000000) + 1},false)`;
  const env = {
    ...process.env,
    DATABASE_URL: url.href,
    REDIS_URL: process.env.ARENAX_TEST_REDIS,
    BETTER_AUTH_URL: base,
    BETTER_AUTH_SECRET: randomUUID() + randomUUID(),
    ARENAX_LOCAL_MAILBOX: mailbox,
    RAZORPAY_KEY_ID: "rzp_test_local",
    RAZORPAY_KEY_SECRET: randomUUID(),
    RAZORPAY_WEBHOOK_SECRET: webhookSecret,
    ARENA_SECRET_PARAMETER: "",
    NEXT_TELEMETRY_DISABLED: "1",
  };
  execFileSync(
    process.execPath,
    ["scripts/import-match.mjs", "examples/sample-match.json"],
    { env },
  );
  execFileSync(
    process.execPath,
    ["scripts/import-match.mjs", "examples/sample-match.json"],
    { env },
  );
  assert.equal((await db`select count(*)::int as n from matches`)[0].n, 1);
  server = spawn(
    process.execPath,
    [
      "--require",
      resolve("tests/support/razorpay-stub.cjs"),
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3112",
    ],
    { env, stdio: "ignore" },
  );
  exit = once(server, "exit");
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error("Test server exited.");
    try {
      ready = (await fetch(base + "/api/v1/health")).ok;
    } catch {}
    if (ready) break;
    await delay(100);
  }
  assert.ok(ready);
  const fan = await account("Fan"),
    staff = await account("Staff");
  await db`update users set role='staff' where email=${staff.email}`;
  const [match] = await db`select id from matches`,
    [s] =
      await db`select s.* from seats s join match_seats ms on ms.seat_id=s.id order by s.id limit 1`;
  browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  });
  const context = await browser.newContext({ reducedMotion: "reduce" });
  await context.addCookies(
    fan.cookie.split("; ").map((pair) => {
      const i = pair.indexOf("=");
      return { name: pair.slice(0, i), value: pair.slice(i + 1), url: base };
    }),
  );
  const page = await context.newPage();
  await page.route("https://checkout.razorpay.com/v1/checkout.js", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: "window.Razorpay=class {constructor(options){this.options=options}open(){this.options.handler({})}close(){}}",
    }),
  );
  await page.goto(base + "/matches/" + match.id + "/seats");
  const standNames = [
    "North-east stand",
    "South-east stand",
    "South-west stand",
    "North-west stand",
  ];
  const picker = page.getByRole("group", { name: "Choose a stand" });
  for (const name of [...standNames.slice(1), standNames[0]]) {
    const stand = picker.getByRole("button", { name: new RegExp(name) });
    await stand.getByText("12 available", { exact: true }).waitFor();
    await stand.click();
    assert.equal(await stand.getAttribute("aria-pressed"), "true");
    await page.getByText("Seat list and 2D map", { exact: true }).waitFor();
  }
  const canvas = page.locator(".scene canvas");
  await canvas.scrollIntoViewIfNeeded();
  const bounds = await canvas.boundingBox();
  assert.ok(bounds);
  const camera = new PerspectiveCamera(
    62,
    bounds.width / bounds.height,
    0.05,
    1500,
  );
  const radius = Math.hypot(s.x, s.z);
  camera.position.set(
    s.x - (18 * s.x) / radius,
    s.y + 8,
    s.z - (18 * s.z) / radius,
  );
  camera.lookAt(s.x, s.y + 0.5, s.z);
  camera.updateMatrixWorld();
  const chair = new Vector3(
    s.x * (1 + 0.32 / radius),
    s.y + 0.72,
    s.z * (1 + 0.32 / radius),
  ).project(camera);
  const position = {
    x: ((chair.x + 1) * bounds.width) / 2,
    y: ((1 - chair.y) * bounds.height) / 2,
  };
  await canvas.hover({ position });
  await page.getByRole("tooltip").getByText("Row A · Seat 1").waitFor();
  await page
    .getByRole("tooltip")
    .getByText(/Available ·/)
    .waitFor();
  await canvas.click({ position });
  await page
    .getByText("North-east stand · Row A · Seat 1", { exact: true })
    .first()
    .waitFor();
  await page
    .getByText("You’re looking toward the pitch from your seat.")
    .waitFor();
  await page
    .getByRole("button", { name: "Back to seats", exact: true })
    .click();
  assert.equal(
    new URL(page.url()).searchParams.get("section"),
    String(s.section_id),
  );
  assert.equal(
    await page
      .getByRole("button", { name: /^North-east stand/ })
      .getAttribute("aria-pressed"),
    "true",
  );
  await page
    .getByText("Click a marked seat to select it, or a gray seat to preview.")
    .waitFor();
  assert.equal(
    await page.getByRole("button", { name: /Checkout · ₹1,250/ }).isEnabled(),
    true,
  );
  await page.getByRole("button", { name: "Seat colors", exact: true }).click();
  await page.getByRole("list", { name: "3D seat status" }).waitFor();
  await page.getByRole("button", { name: /Checkout · ₹1,250/ }).click();
  await page.waitForURL("**/checkout/*");
  const id = new URL(page.url()).pathname.split("/").at(-1);
  const held = await call("/api/v1/holds/" + id, "GET", undefined, fan.cookie);
  assert.deepEqual(held.data.seatIds, [s.id]);
  assert.equal(held.data.amountPaise, 125000);
  const afterHold = await call("/api/v1/matches/" + match.id + "/availability");
  assert.equal(afterHold.data.stands[s.section_id].available, 11);
  assert.deepEqual(afterHold.data.stands[s.section_id].held, [s.id]);
  const observer = await context.newPage();
  await observer.goto(
    base + `/matches/${match.id}/seats?section=${s.section_id}`,
  );
  const northEast = observer.getByRole("button", { name: /^North-east stand/ });
  await northEast.getByText("11 available", { exact: true }).waitFor();
  const observedCanvas = observer.locator(".scene canvas");
  await observedCanvas.hover({ position });
  await observer
    .getByRole("tooltip")
    .getByText(/Unavailable ·/)
    .waitFor();
  await observedCanvas.click({ position });
  await observer
    .getByRole("status")
    .getByText("Preview only · This seat is unavailable to book.")
    .waitFor();
  await observer
    .getByText("You’re looking toward the pitch from your seat.")
    .waitFor();
  assert.equal(
    await observer
      .getByRole("button", { name: "Checkout", exact: true })
      .isDisabled(),
    true,
  );
  await observer.close();

  assert.equal(held.data.seats[0].seatNumber, 1);
  await page.getByText("Row A · Seat 1", { exact: true }).waitFor();
  const orderReply = page.waitForResponse(
    (r) =>
      r.url() === base + "/api/v1/orders" && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: /Pay ₹/ }).click();
  const response = await orderReply;
  const order = { status: response.status(), data: await response.json() };
  assert.equal(order.status, 200);
  await page.getByText("Waiting for payment confirmation.").waitFor();
  const repeat = await call(
    "/api/v1/orders",
    "POST",
    { holdId: id },
    fan.cookie,
    { "Idempotency-Key": id },
  );
  assert.equal(repeat.data.gatewayOrderId, order.data.gatewayOrderId);
  assert.deepEqual(
    (await call("/api/v1/tickets", "GET", undefined, fan.cookie)).data.tickets,
    [],
  );
  const body = {
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          status: "captured",
          id: "pay_test",
          order_id: order.data.gatewayOrderId,
          amount: order.data.amountPaise,
          currency: "INR",
        },
      },
    },
  };
  const eventId = randomUUID(),
    sig = createHmac("sha256", webhookSecret)
      .update(JSON.stringify(body))
      .digest("hex");
  for (const [signature, expected] of [
    ["invalid", 401],
    [sig, 200],
    [sig, 200],
  ])
    assert.equal(
      (
        await call("/api/v1/webhooks/razorpay", "POST", body, undefined, {
          "x-razorpay-signature": signature,
          "x-razorpay-event-id": eventId,
        })
      ).status,
      expected,
    );
  await page.getByRole("heading", { name: "Booking confirmed" }).waitFor();
  const qrImage = page.getByRole("img", {
    name: "Ticket QR for row A, seat 1",
  });
  await qrImage.waitFor();
  assert.match(new URL(page.url()).pathname, /^\/checkout\//);
  await page.reload();
  await qrImage.waitFor();
  assert.equal(
    (await call("/api/v1/orders/" + id, "GET", undefined, staff.cookie)).status,
    404,
  );
  const tickets = (await call("/api/v1/tickets", "GET", undefined, fan.cookie))
    .data.tickets;
  assert.equal(tickets.length, 1);
  const directions =
    "/api/v1/tickets/" + tickets[0].id + "/directions?stepFree=true";
  assert.equal(
    (await call(directions, "GET", undefined, staff.cookie)).status,
    404,
  );
  const stepFree = await call(directions, "GET", undefined, fan.cookie);
  assert.equal(stepFree.status, 200);
  assert.ok(stepFree.data.steps.some((step) => step.kind === "ramp"));
  assert.ok(stepFree.data.steps.every((step) => step.kind !== "stairs"));
  const path = "/api/v1/tickets/" + tickets[0].id + "/qr";
  assert.equal((await call(path, "GET", undefined, staff.cookie)).status, 404);
  const qr = await call(path, "GET", undefined, fan.cookie);
  assert.match(qr.data.qr, /^data:image\/png/);
  const scan = (cookie) =>
    call("/api/v1/tickets/validate", "POST", { code: qr.data.code }, cookie);
  assert.equal((await scan(fan.cookie)).status, 403);
  assert.equal((await scan(staff.cookie)).status, 200);
  assert.equal((await scan(staff.cookie)).status, 409);
  console.log(
    "Passed: verified sign-in, idempotent import and checkout, signed capture, ticket ownership, staff admission and repeat-scan rejection.",
  );
} finally {
  if (browser) await browser.close();
  if (server && server.exitCode === null) {
    server.kill("SIGTERM");
    await exit;
  }
  if (db) await db.end();
  await admin.unsafe('drop database if exists "' + name + '"');
  await admin.end();
  await rm(root, { recursive: true, force: true });
}
