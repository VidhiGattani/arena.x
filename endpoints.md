# endpoints.md

Base path /api/v1. JSON. Auth by session cookie.
Errors: { "error": { "code": "SEAT_TAKEN", "message": "..." } }

| Method and path | Auth | Purpose |
|---|---|---|
| GET /matches | public | List matches |
| GET /matches/{id} | public | Match, stadium, sections |
| GET /matches/{id}/seats?section= | public | Seat data, price, filter attributes, camera position |
| GET /matches/{id}/availability?section= | public | Sold and held seat IDs |
| POST /matches/{id}/holds | fan | { seatIds } gives { holdId, expiresAt }; 409 SEAT_TAKEN |
| DELETE /holds/{holdId} | owner | Release |
| POST /orders | owner | { holdId }, header Idempotency-Key; returns gateway order |
| GET /orders/{id} | owner | Status |
| POST /orders/{id}/demo-payment | owner | Simulate success or failure, then process a signed server event |
| GET /tickets | fan | My tickets |
| GET /tickets/{id}/qr | owner | Signed code (rotating in V2) |
| POST /tickets/validate | staff | { code }: admit or reject with reason |

## V2
| Method and path | Auth | Purpose |
|---|---|---|
| POST /orders/{id}/cancel | owner | Cancel and refund |
| POST /matches/{id}/waitlist | fan | Join |
| DELETE /waitlist/{id} | owner | Leave |
| GET /tickets/{id}/directions?stepFree=true | owner | Gate and route |

Food and parking endpoints are deferred until a venue partner exists.
Seat filtering happens on the client, so it needs no separate endpoint.

Checkout restores its timer from the owner's `GET /holds/{holdId}` response,
including server time and expiry. `GET /holds/active` returns the session
owner's current hold for the wallet's resume link. Order and ticket reads,
QR generation and hold mutations require an authenticated owner.

Omit `section` from the match availability request to receive a `stands`
object keyed by section ID. Each entry contains an available count and held
and sold seat IDs. The section-specific response retains its original shape.

V2 waitlist join accepts `{sectionId}`. `GET /waitlist` lists the signed-in
fan's entries and `POST /waitlist/{id}/claim` converts an active offer to its
checkout hold. `GET /orders` lists the owner's bookings and refunds.
`POST /maintenance` requires the configured bearer token.
