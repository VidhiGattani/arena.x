# architecture.md

## Choice: modular monolith
One Next.js application with clear modules (catalog, holds, booking, payment, ticket).
It is easier to build, test and keep consistent than microservices. Split later only if
load tests show one part needs to scale or deploy on its own.

```mermaid
flowchart LR
  U[Browser] --> CDN[Amplify CDN: pages, 3D model]
  U --> API[Next.js API on Amplify Hosting compute]
  API --> R[(Upstash Redis: holds, rate limits)]
  API --> DB[(Neon PostgreSQL: source of truth)]
  API --> PG[Razorpay]
  PG -- webhook --> API
  API --> WF[Durable waitlist jobs, V2]
```

Amplify Hosting manages scaling of the Next.js compute runtime. The database and Redis are the
likely bottlenecks, so use pooled connections and cache read-heavy data.

## Booking flow
```mermaid
sequenceDiagram
  participant U as User
  participant A as API
  participant R as Redis
  participant D as Postgres
  participant P as Razorpay
  U->>A: Hold seats
  A->>D: Check not already sold
  A->>R: Atomic set-if-free with expiry
  U->>A: Checkout
  A->>R: Verify and extend hold
  A->>P: Create order
  U->>P: Pay
  P->>A: Signed webhook
  A->>D: Insert booking seats (unique)
  A->>R: Release hold
  A-->>U: Ticket (via status check)
```

## Failure cases
| Case | Behaviour |
|---|---|
| User abandons | Redis key expires; seat is free |
| Payment fails | Order marked failed; hold lapses or user retries |
| Webhook twice | Event ID already stored; ignore |
| Webhook late, seat free | Confirm |
| Webhook late, seat held or sold to another | Refund |
| Redis down | Stop new holds and checkouts; browsing still works |
| Lost webhook | Reconciliation job asks the gateway about pending orders |

## Availability updates
V1: clients poll a snapshot cached at the CDN for about 2 seconds. A stale map is safe
because the hold request is the real check. V2 option: server-sent events or WebSockets.

## Seat view
One stadium model plus computed camera positions. No image per seat and no AI generation,
so the view follows real geometry, as accurate as the measurements behind the model.
