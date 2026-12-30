const token = process.env.ARENAX_MAINTENANCE_TOKEN;
const base = process.env.BETTER_AUTH_URL;
if (!token || !base)
  throw new Error("Set ARENAX_MAINTENANCE_TOKEN and BETTER_AUTH_URL.");
const response = await fetch(new URL("/api/v1/maintenance", base), {
  method: "POST",
  headers: { Authorization: "Bearer " + token },
  signal: AbortSignal.timeout(45000),
});
if (!response.ok)
  throw new Error("Booking maintenance returned " + response.status);
const outcome = await response.json();
console.log(outcome);
if (outcome.refundsFailed || outcome.emailsFailed) process.exitCode = 1;
