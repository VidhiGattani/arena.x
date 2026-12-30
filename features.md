# features.md

## Approved features
| Feature | Version | Done when |
|---|---|---|
| Seat-view preview | V1 (one stadium) | Any seat opens a view from its eye position, labelled as a simulation |
| Seat filters: price, distance, angle, shade, accessibility | V1 | Filters combine and update the map |
| Seat hold with timer | V1 | Held seats are unavailable to others and free themselves on expiry |
| Rotating QR ticket | V1 signed QR, V2 rotating | A ticket admits once; old rotating codes are rejected |
| Waitlist | V2 | A freed seat is offered with a timed hold, then passed on |
| Gate and seat directions | V2 | Route from gate to seat, including a step-free option |
| Food pre-orders and parking | Later | Needs venue partners |

"Shade" here means a fixed seat attribute (covered or open), not a time-of-day sun forecast.

## Supporting work (required by the features above)
- V1: sign-in, match list, seat map, payment, "my tickets", gate scanner, minimal admin data load
- V2: booking cancellation and refund (the waitlist needs freed seats)

## Approved booking improvements

- Best available adjacent groups within a total budget.
- Mobile-first 2D Quick pick, with 3D exploration on demand.
- Nearby replacement suggestions when a selected seat becomes unavailable.

## Not approved yet
Seat comparison, obstruction check, sun forecast, plain-language search, virtual waiting room,
split payment, resale and transfer, dynamic pricing.

## Roadmap
1. Schema, seat data, sign-in, seat map
2. Holds, payment, signed QR, concurrency tests
3. 3D preview and filters
4. Load test, security pass, launch V1
5. V2: cancellation, waitlist, rotating QR, directions

## Feature verification checklist

Checked on 2026-12-30 using the local practice match, PostgreSQL, Valkey and
Chrome. A checked item passed in that test environment.

### V1

- [x] **3D seat preview** — orbit, zoom, seat-level view, replay and 2D fallback. Gray seats open preview only. Back to seats retains the stand and selection.
- [x] **Seat filters** — price, distance, angle, cover and accessibility combine and persist on reload.
- [x] **Timed seat holds** — countdown survives reload, expired checkout stops payment, and 500 competing requests produce exactly one hold.
- [x] **Sign-in** — email verification and session sign-in with a local test mailbox.
- [x] **Match list** — the practice fixture and its four stands load.
- [x] **Seat map and availability** — 48 sample seats across four stands. A hold reduces the count and blocks selection from another tab.
- [x] **Checkout and payment** — server price, duplicate order protection, confirmation from a signed server event, and demo decline feedback.
- [x] **My tickets** — ticket and QR appear after confirmation and survive reload. Ticket details are restricted to the owner.
- [x] **Gate scanner** — the scan API requires staff, accepts a valid ticket once, and rejects a repeat. The browser also displays the result.
- [x] **Admin catalog import** — the sample manifest imports successfully and repeat import creates no duplicate match.

### V2

- [x] **Rotating QR** — current and previous 30-second codes work within the admission rules. Tampered and older codes are rejected.
- [x] **Cancellation and refunds** — cancellation invalidates tickets, retries a failed refund submission, and shows queued, processing and completed states. Refunds are simulated.
- [x] **Waitlist** — a freed seat gets a 15-minute offer, the deadline passes the seat to the next fan, and a claim goes through checkout.
- [x] **Gate and step-free directions** — the owner can open both routes on sample data. The step-free route uses the ramp and excludes stairs.

### Deferred features

- [ ] **Food pre-orders** — pending a venue partner.
- [ ] **Parking** — pending a venue partner.

### Production verification

- [ ] If real payments are introduced, verify provider capture, signed delivery and refunds in staging.
- [ ] Verify Resend email delivery for account verification and waitlist offers.
- [ ] Validate real stadium geometry and step-free routes with the venue.
- [ ] Test QR scanning with a physical gate device and run the staging load, security and backup-restore checks.
