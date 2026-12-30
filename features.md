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

## Not approved yet
Seat comparison, obstruction check, sun forecast, plain-language search, virtual waiting room,
group "best available", split payment, resale and transfer, dynamic pricing.

## Roadmap
1. Schema, seat data, sign-in, seat map
2. Holds, payment, signed QR, concurrency tests
3. 3D preview and filters
4. Load test, security pass, launch V1
5. V2: cancellation, waitlist, rotating QR, directions
