# skills.md

Working playbooks for the coding agent. To make one auto-loadable, move it into its own
`SKILL.md` folder in the location your tool expects.

## 1. graphify (codebase knowledge graph)
Turns code, schemas and docs into a queryable graph, so the agent can trace connections.
Official repo: github.com/Graphify-Labs/Graphify. The package name has a double y.

    uv tool install graphifyy
    graphify install --project
    /graphify .                 # inside the AI assistant (Codex uses $graphify .)
    graphify query "what connects the payment webhook to booking_seats?"

Use it after the first modules exist, and rebuild after large refactors.
The graph guides reading; check the source before changing code.

## 2. booking-concurrency
Use for any change to holds, orders or bookings.
- Keep multi-seat holds atomic (one Lua script).
- Keep the unique index on active booking seats.
- Test: 500 parallel requests for one seat give exactly one success.
- Test: late payment after hold expiry is confirmed safely or refunded.

## 3. payment-webhooks
Verify the signature on the raw body, deduplicate by event ID, update in one transaction.
Test duplicate, out-of-order, failed and delayed events.

## 4. seat-view-3d
- Generate seat positions from section data; never hand-place thousands of seats.
- Metres as units, pitch centre as origin.
- Use instanced meshes; target under 5 MB model download and 30 fps on a mid-range phone.
- Check sample seats against reference geometry and record the error.

## 5. db-migrations
Versioned, reviewed migrations. Add before removing. Test on a Neon branch first.

## 6. load-testing
k6 against a staging copy with payments mocked. Record p95 latency, error rate and
double bookings (must be 0). Check provider limits and terms before running.

## 7. security-review
Authorisation on every ID, input validation, rate limits, no secrets or personal data in logs.
