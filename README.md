# ArenaX

Cricket stadium ticketing with a simulated 3D seat view. V1 covers one stadium.

## Backend status

The initial backend provides health checks, match and seat catalog reads, and Better Auth email and password authentication with email verification. The PostgreSQL schema includes the unique index that prevents two active bookings for the same match and seat.

V1 includes timed seat holds, idempotent order creation, signature-verified demo payment events, a ticket wallet and one-time gate admission.

## Local setup

1. Install Node.js 22 and enable Corepack.
2. Run `corepack pnpm install --frozen-lockfile`.
3. Copy `.env.example` to `.env.local`. Set a PostgreSQL connection string and a random `BETTER_AUTH_SECRET` of at least 32 characters. Set `BETTER_AUTH_URL` to the URL you use locally. Email verification also needs a Resend API key and a verified sender address.
4. Set `DATABASE_URL` in your shell to the same database URL, then run `corepack pnpm db:migrate`. Drizzle Kit reads the shell environment. Keep credentials out of source control.
5. Run `corepack pnpm dev` and open the URL printed by Next.js.

The catalog starts empty. Load verified stadium, section, seat, match and match seat data before using the catalog. No venue measurements have been supplied yet.

## API

- `GET /api/v1/health` reports whether the app is responding.
- `GET /api/v1/matches` lists matches.
- `GET /api/v1/matches/{id}` returns match and stadium details.
- `GET /api/v1/matches/{id}/seats?section={id}` lists sellable seats and prices in paise.
- `/api/auth/*` handles Better Auth requests.

Use `GET /api/v1/health/ready` to check PostgreSQL connectivity. Readiness and catalog requests return 503 if the database is unavailable or unconfigured.

## Checks

Run `corepack pnpm lint`, `corepack pnpm typecheck`, and `corepack pnpm test`. Generate schema migrations with `corepack pnpm db:generate` and review the SQL before applying it. The booking integration suite requires the test services described below.

See [hosting.md](hosting.md) for AWS Amplify Hosting setup.

## Deploy to Vercel

Import `VidhiGattani/ArenaX` in Vercel and use `main` as the production branch.
Keep the Next.js framework preset, repository root, and default build settings.
The project pins Node.js 22 and uses the checked-in pnpm lockfile.

Add these values under the Vercel project's **Settings → Environment Variables**
for **Production**.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Connection URL for a hosted PostgreSQL database |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Upstash credentials for seat holds |
| `BETTER_AUTH_SECRET` | Random secret with at least 32 characters |
| `BETTER_AUTH_URL` | Full production HTTPS origin, such as `https://arenax.vercel.app` |
| `RESEND_API_KEY`, `EMAIL_FROM` | Resend credentials and a verified sender for sign-up emails |
| `ARENAX_MAINTENANCE_TOKEN` | Shared secret for the V2 maintenance scheduler, if used |

Run the migration and import a match from a trusted shell with the hosted
`DATABASE_URL` set.

```sh
corepack pnpm db:migrate
corepack pnpm catalog:import examples/sample-match.json
```

Redeploy after setting or changing production variables. Check
`/api/v1/health/ready` and `/api/v1/matches`, then verify an account, pick a seat
from the imported match, and complete demo checkout. The QR ticket should appear
under **My tickets**. The built-in gateway requires no payment credentials.

## V1 booking configuration

Set a local `REDIS_URL` or both Upstash REST variables. Holds last eight minutes.
Starting checkout extends an active hold once. The server permits one current
hold of up to six seats per account. Browsing remains available during outages.

ArenaX uses a built-in demo payment gateway. **Pay** simulates a successful
payment. **Simulate payment failure** exercises the decline path. No card
details, external credentials, or money are involved. The server signs and
verifies the payment event before confirming the booking.

Fans sign in at `/sign-in`, hold seats from a match, pay at checkout and open
their signed QR at `/tickets`. Staff use `/scan` with a camera or QR reader.
A database administrator assigns the staff role to a verified user. The sample
at `/stadium` is independent of bookable match inventory.

For local email testing, `ARENAX_LOCAL_MAILBOX` can point to a private file
outside the project. When the auth origin is localhost or 127.0.0.1 and SSM is
disabled, verification links are delivered there. Keep this file private.

## Catalog import

From a trusted operator shell with DATABASE_URL set, run
`pnpm catalog:import path/to/match.json`. The import is transactional and a
repeat of the same importId is a no-op. Supply verified venue measurements for
real matches. [Example manifest](examples/sample-match.json)

## Booking integration tests

Set `ARENAX_TEST_POSTGRES` to a disposable PostgreSQL server with permission
to create databases, and `ARENAX_TEST_REDIS` to a dedicated test Redis
database. Run `pnpm test`. Tests create and remove an isolated PostgreSQL
database and exercise actual Redis scripts with 500 competing hold requests.
To run browser tests, build then run `pnpm test:e2e`.

After a production build, use `pnpm test:booking-http` with the same test
services and a Playwright browser. This test starts an isolated app, imports
a fixture, verifies email, signs in, completes demo checkout in a browser,
opens the wallet QR, and
checks staff-only admission. Set `PLAYWRIGHT_CHANNEL=chrome` to use installed
Google Chrome.

To add missing inventory to an existing match, use
`pnpm catalog:import path/to/match.json --add-seats-to MATCH_ID`.
The target must match the manifest's stadium, title and start time. Existing
seats and prices are preserved. The illustrative sample fixture has four stands.

## V2 booking operations

Apply the V2 migration before starting the app. Fans can cancel an unused
booking before the match starts from My tickets. Cancellation releases every
seat in that booking, invalidates the QR codes and requests a full refund.
The demo gateway records the refund locally.

Schedule `pnpm booking:maintain` every minute from an existing scheduler with
`BETTER_AUTH_URL` and a matching `ARENAX_MAINTENANCE_TOKEN`. The app also reads
the token from its encrypted runtime configuration. This advances expired
offers, retries refund submissions and sends offer notifications when Resend
is configured. The offer itself lives in PostgreSQL and can be claimed from
My tickets within 15 minutes. [Resend idempotency](https://resend.com/changelog/idempotency-keys)

Gate directions read the venue's `stadium.geometry.directions` graph. Edges
are directed and label each segment level, stairs, ramp or lift. A step-free
route requires a verified accessible seat and skips stairs. The example
manifest includes an illustrative route graph. Real venues need verified
directions data before publishing them.
