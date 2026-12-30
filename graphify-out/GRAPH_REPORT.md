# Graph Report - ArenaX  (2026-12-30)

## Corpus Check
- 85 files · ~34,471 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 2, .example 1, .css 1)

## Summary
- 510 nodes · 1122 edges · 28 communities (21 shown, 7 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 9 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e2bcf7c9`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- schema.ts
- devDependencies
- three
- compilerOptions
- frontend
- AGENTS.md
- scripts
- frontend.md
- ArenaX
- skills.md
- backend.md
- architecture.md
- features.md
- booking-http.mjs
- database.md
- health/route.ts
- endpoints.md
- techstack.md (checked December 2026; recheck limits before launch)
- 0000_regular_skreet.sql
- dependencies
- @zxing/browser
- catalog.tsx
- eslint.config.mjs
- catalog.tsx
- [...booking]/route.ts
- vitest

## God Nodes (most connected - your core abstractions)
1. `database()` - 30 edges
2. `reject()` - 28 edges
3. `handle()` - 23 edges
4. `request()` - 22 edges
5. `explain()` - 22 edges
6. `react` - 20 edges
7. `SeatBrowser()` - 17 edges
8. `lockMatch()` - 17 edges
9. `compilerOptions` - 16 edges
10. `getSecrets()` - 15 edges

## Surprising Connections (you probably didn't know these)
- `handle()` --calls--> `errorResponse()`  [EXTRACTED]
  app/api/v1/[...booking]/route.ts → lib/api.ts
- `handle()` --calls--> `getAuth()`  [EXTRACTED]
  app/api/v1/[...booking]/route.ts → lib/auth.ts
- `Page()` --calls--> `Checkout()`  [EXTRACTED]
  app/checkout/[id]/page.tsx → components/checkout.tsx
- `Page()` --calls--> `MatchScreen()`  [EXTRACTED]
  app/matches/[id]/page.tsx → components/catalog.tsx
- `Page()` --calls--> `MatchScreen()`  [EXTRACTED]
  app/matches/[id]/seats/page.tsx → components/catalog.tsx

## Import Cycles
- None detected.

## Communities (28 total, 7 thin omitted)

### Community 0 - "schema.ts"
Cohesion: 0.08
Nodes (44): dynamic, GET(), POST(), runtime, dynamic, GET(), runtime, dynamic (+36 more)

### Community 1 - "devDependencies"
Cohesion: 0.12
Nodes (22): devDependencies, drizzle-kit@^0.31.11, eslint@^9.39.0, eslint-config-next@^15.5.31, @types/node@^22.20.8, @types/qrcode@^1.5.6, @types/react@^19.3.4, @types/react-dom@^19.3.0 (+14 more)

### Community 3 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 4 - "frontend"
Cohesion: 0.15
Nodes (12): baseDirectory, files, commands, paths, frontend, artifacts, cache, phases (+4 more)

### Community 5 - "AGENTS.md"
Cohesion: 0.18
Nodes (9): Commands (create these scripts when scaffolding), Done means, graphify, graphify, Layout, Project, Read first, Rules that must never break (+1 more)

### Community 6 - "scripts"
Cohesion: 0.15
Nodes (13): scripts, booking:maintain, build, catalog:import, db:generate, db:migrate, dev, lint (+5 more)

### Community 7 - "frontend.md"
Cohesion: 0.20
Nodes (8): Accessibility and mobile, Filters, Implemented first slice, Pages, Seat map, Seat view, State, States to design

### Community 8 - "ArenaX"
Cohesion: 0.10
Nodes (16): AWS Amplify Hosting, Before deploying, API, ArenaX, Backend status, Booking integration tests, Catalog import, Checks (+8 more)

### Community 9 - "skills.md"
Cohesion: 0.22
Nodes (7): 1. graphify (codebase knowledge graph), 2. booking-concurrency, 3. payment-webhooks, 4. seat-view-3d, 5. db-migrations, 6. load-testing, 7. security-review

### Community 10 - "backend.md"
Cohesion: 0.25
Nodes (6): Confirming payment (one transaction), Holds (Redis), Main tables, Security, Tickets, Waitlist (V2)

### Community 11 - "architecture.md"
Cohesion: 0.29
Nodes (5): Availability updates, Booking flow, Choice: modular monolith, Failure cases, Seat view

### Community 12 - "features.md"
Cohesion: 0.18
Nodes (9): Approved features, Deferred features, Feature verification checklist, Not approved yet, Production verification, Roadmap, Supporting work (required by the features above), V1 (+1 more)

### Community 13 - "booking-http.mjs"
Cohesion: 0.11
Nodes (11): postgres@^4.3.0, postgres, db, geometry, m, manifest, seat, account() (+3 more)

### Community 14 - "database.md"
Cohesion: 0.40
Nodes (3): Redis keys, Relationships, Schema

### Community 19 - "0000_regular_skreet.sql"
Cohesion: 0.09
Nodes (22): "accounts", "audit_log", "booking_seats", "match_seats", "matches", one_active_booking_per_seat, "orders", orders_by_user (+14 more)

### Community 20 - "dependencies"
Cohesion: 0.09
Nodes (22): dependencies, @aws-sdk/client-ssm@^3.1197.0, drizzle-orm@^0.45.4, ioredis@^6.2.0, next@^15.5.31, qrcode@^1.5.4, react@^19.3.1, react-dom@^19.3.1 (+14 more)

### Community 22 - "catalog.tsx"
Cohesion: 0.05
Nodes (60): metadata, RootLayout(), Page(), Page(), Home(), SampleStadium(), stands, Choice (+52 more)

### Community 24 - "eslint.config.mjs"
Cohesion: 0.40
Nodes (4): compat, config, @eslint/eslintrc@^3.3.7, @eslint/eslintrc

### Community 25 - "catalog.tsx"
Cohesion: 0.13
Nodes (29): Page(), Scanner(), validate(), SignIn(), submit(), Ticket, Tickets(), BookingCart() (+21 more)

### Community 26 - "[...booking]/route.ts"
Cohesion: 0.13
Nodes (55): dynamic, handle(), runtime, cancelBooking(), sendRefund(), BookingError, database(), ids (+47 more)

### Community 27 - "vitest"
Cohesion: 0.33
Nodes (3): totalPaise(), vitest@^5.1.2, vitest

## Knowledge Gaps
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `catalog.tsx` to `catalog.tsx`, `dependencies`, `devDependencies`?**
  _High betweenness centrality (0.108) - this node is a cross-community bridge._
- **Should `schema.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07662337662337662 - nodes in this community are weakly interconnected._
- **Why does `drizzle-orm` connect `schema.ts` to `devDependencies`, `[...booking]/route.ts`, `dependencies`, `booking-http.mjs`?**
  _High betweenness centrality (0.072) - this node is a cross-community bridge._
- **Should `devDependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.11594202898550725 - nodes in this community are weakly interconnected._
- **Why does `zod` connect `[...booking]/route.ts` to `schema.ts`, `devDependencies`, `dependencies`, `booking-http.mjs`?**
  _High betweenness centrality (0.054) - this node is a cross-community bridge._
- **Should `compilerOptions` be split into smaller, more focused modules?**
  _Cohesion score 0.10526315789473684 - nodes in this community are weakly interconnected._
- **Should `ArenaX` be split into smaller, more focused modules?**
  _Cohesion score 0.1 - nodes in this community are weakly interconnected._