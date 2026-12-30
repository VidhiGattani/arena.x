# techstack.md (checked December 2026; recheck limits before launch)

| Need | Choice | Why |
|---|---|---|
| App | Next.js + TypeScript | One language, one deploy, preview URLs |
| Hosting | AWS Amplify Hosting | Scales without managing servers |
| Database | Neon PostgreSQL + Drizzle | Transactions and unique constraints |
| Holds and limits | Upstash Redis | Atomic scripts and key expiry |
| 3D | Three.js via React Three Fiber | Camera-based views in the browser |
| Payments | Built-in demo gateway | Simulated payment and refunds |
| Auth | Better Auth | Keeps users in your own database |
| Waitlist timers | Durable job service (V2 decision) | Durable waits |
| Email | Removed | Email verification and Resend notifications removed |
| Tests | Vitest, Playwright, k6 | Unit, browser, load |
| CI | GitHub Actions + Amplify Git deploys | Checks before release |
| Monitoring | Amplify logs, Sentry | Errors and latency |

## Amplify notes

Use Amplify Hosting compute for the Next.js server and API routes. The build
configuration is in amplify.yml. See hosting.md for runtime secret access.
Payment reconciliation and V2 waitlist scheduling need a durable scheduling
choice before launch. Keep functions, database and Redis in nearby regions.
