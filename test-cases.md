# test-cases.md

Tools: Vitest (unit), Vitest with real test Postgres and Redis (integration),
Playwright (feature), k6 (load). The payment gateway is mocked or in test mode.

## Unit tests
| ID | Area | Case | Expected |
|---|---|---|---|
| U01 | Pricing | Total for several seats | Exact integer paise |
| U02 | Pricing | Client sends its own amount | Ignored; server price used |
| U03 | Holds | 7 seats requested | Rejected, limit is 6 |
| U04 | Holds | Empty or duplicate seat IDs | Validation error |
| U05 | Filters | Price + covered + accessible | Only seats matching all |
| U06 | Filters | Value exactly on a price limit | Included |
| U07 | Geometry | Distance and angle for a known seat | Within set tolerance |
| U08 | Geometry | Camera position | Seat position plus eye height |
| U09 | Webhook | Valid and tampered signature | Accepted; rejected |
| U10 | QR | Altered signed code | Rejected |
| U11 | QR (V2) | Current, previous, older 30 s code | Accept, accept, reject |

## Integration tests
| ID | Case | Expected |
|---|---|---|
| I01 | 500 parallel holds on one seat | Exactly one succeeds |
| I02 | Multi-seat hold with one seat taken | No seats held |
| I03 | Hold expires | Seat can be held again |
| I04 | Two active bookings inserted for one seat | Database rejects the second |
| I05 | Same webhook delivered twice | One booking, one ticket per seat |
| I06 | Late payment, seat still free | Confirmed |
| I07 | Late payment, seat held or sold to another | Refunded once |
| I08 | Same Idempotency-Key sent twice | One order |
| I09 | Redis unavailable | Holds and checkout refused; browsing works |

## Feature tests (end to end)
| ID | Feature | Steps | Expected |
|---|---|---|---|
| F01 | Seat view | Select seat, open view | View loads, labelled "Simulated view" |
| F02 | Seat view | Browser without WebGL | 2D fallback, booking still possible |
| F03 | Filters | Apply, reload page | Same filters and results |
| F04 | Hold timer | Hold, reload checkout | Timer continues from server time |
| F05 | Hold timer | Let it expire | Payment blocked, seat released |
| F06 | Booking | Sign in, hold, pay | Ticket and QR in "My tickets" |
| F07 | Booking | Payment fails | No ticket; clear message |
| F08 | Security | Open another user's ticket | Access denied |
| F09 | Gate | Staff scans a ticket twice | Admit once, then reject |
| F10 | Cancel (V2) | Cancel a booking | Refund started; old QR rejected |
| F11 | Waitlist (V2) | Seat cancelled | First person gets a 15 minute hold |
| F12 | Waitlist (V2) | Offer expires | Next person gets it |
| F13 | Directions (V2) | Choose step-free | Route has no stairs |

Food pre-orders and parking have no tests until they are designed.

## Release gate
All tests for the version pass, zero double bookings under load, and no open security failures.

## Running V1 checks

The real-storage integration suite exercises I01–I09 with an isolated
PostgreSQL database, a dedicated Redis test database and mock payment calls.
The HTTP/browser booking test uses the actual sign-in, hold, checkout, webhook,
wallet and scan routes. Razorpay responses and the checkout widget are mocked.
See [README.md](README.md) for commands. Staging payment delivery, venue
measurements, production load testing, security review and backup restoration
remain launch checks.
