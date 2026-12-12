# Campus Transport API

TypeScript · Express 5 · Prisma 7 (PostgreSQL) · Zod · Socket.IO · Pino

## Run locally

```bash
cd backend
cp .env.example .env            # set DATABASE_URL to your Postgres (local, Neon or Supabase)
npm install
npx prisma migrate dev          # creates tables + generates the Prisma client
npm run seed                    # stops, 3 buses, admin + 3 drivers
npm run dev                     # http://localhost:4000
```

In a second terminal, `npm run demo:flow` runs the whole journey against the API: buy, pay, queue, dispatch, GPS, scan, rescan rejected, depart. It prints a check for each step.

**Seeded logins** (password `Password123!`):
- Admin: `admin@campustransport.test`
- Drivers: `driver1@campustransport.test` (BUS-01), `driver2@…` (BUS-02), `driver3@…` (BUS-03)

> Stop coordinates in `prisma/seed.ts` are approximate. Replace them with real GPS readings before a pilot.

Then open `http://localhost:4000` for the web apps: `/student/`, `/admin/`, `/driver/`. They're plain HTML + JS in `public/`, served by Express, so there's no separate frontend build. Leaflet and the QR scanner are served from `node_modules` under `/vendor`.

## Configuration

| Variable | Notes |
|---|---|
| `DATABASE_URL` | Postgres connection string |
| `APP_URL` | Public URL of the API (payment callbacks, QR image links). Defaults to `RENDER_EXTERNAL_URL` on Render |
| `APP_ORIGIN` | Allowed frontend origin(s), comma separated, or `*` |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | ≥ 32 characters |
| `PAYMENT_PROVIDER` | `MOCK` (built-in test checkout, no keys) or `NOVAC` |
| `NOVAC_PUBLIC_KEY`, `NOVAC_SECRET_KEY` | From the Novac dashboard (use test keys first). Public key starts checkout, secret key verifies payments |
| `NOVAC_WEBHOOK_IPS`, `NOVAC_ENFORCE_WEBHOOK_IP` | Novac sends webhooks from `18.233.137.110`. Set enforce to `true` to reject other IPs |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | From Meta's free WhatsApp Cloud API test number. Leave empty to use only the simulator |
| `WHATSAPP_VERIFY_TOKEN` | Must match what you enter in the Meta webhook settings |
| `WHATSAPP_APP_SECRET` | Optional. Enables webhook signature checks |

## Project structure

```
src/
  config/        env (zod-validated), logger, prisma client
  constants/     http status codes, MessageKey enum + messages
  middleware/    requireAuth, authorize(role), errorHandler, rate limiter
  realtime/      Socket.IO server, rooms and events
  modules/
    shared/auth           login / logout / me (cookie or Bearer token)
    admin/settings        alert threshold, peak periods, ticket validity
    admin/driver          create / list drivers
    transport/stop        bus stops + nearest-stop lookup
    transport/bus         fleet management + public live positions
    student/ticket        buy ticket, ticket status, QR PNG
    student/queue         join / status / leave virtual queue
    payment               Novac checkout, webhook + verify, callback, mock checkout
    dispatch              demand per stop, recommendations, approve / cancel, dashboard
    driver/trip           assignment, GPS, arrived, scan, depart, complete
    whatsapp              Cloud API webhook, bot state machine, simulator
    notification          push messages to WhatsApp + web
```

Each feature folder follows `*.schema.ts` (zod) → `*.controller.ts` (catchErrors + apiResponse) → `*.service.ts` (business logic + appAssert) → `*.routes.ts`.

## API reference

Base URL: `/api/v1`. All responses use `{ success, message, code, data }`. Errors use `{ success:false, statusCode, errorCode, message, path, errors? }`.

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/health` | public | API + DB status |
| POST | `/auth/login` | staff | `{ email, password }` sets the cookie and returns `accessToken` |
| POST | `/auth/logout` · GET `/auth/me` | staff | |
| GET | `/stops` | public | Active stops with fares |
| GET | `/stops/nearest?latitude=&longitude=` | public | Nearest stop + distance |
| POST · PATCH | `/stops` · `/stops/:stopId` | admin | Manage stops |
| GET | `/buses/live` | public | Bus positions, status, seats left |
| GET · POST · PATCH | `/buses` · `/buses/:busId` | admin | Manage fleet / assign driver |
| GET · POST | `/admin/drivers` | admin | Manage drivers |
| GET · PATCH | `/admin/settings` | admin | Threshold, peak hours, ticket validity |
| POST | `/tickets` | student | `{ phone, destinationStopId }` returns ticket + `checkoutUrl` |
| GET | `/tickets/:reference` | student | Ticket status |
| GET | `/tickets/:reference/qr.png` | student | QR image (paid tickets only) |
| GET | `/tickets/student/:phone` | student | Recent tickets |
| POST | `/payments/novac/webhook` | Novac | Source-IP checked, re-verified with Novac, idempotent |
| GET | `/payments/novac/callback?reference=` | browser | Novac redirects here after paying; verifies and shows the result |
| GET · POST | `/payments/mock/:reference` · `/confirm` | dev | Test checkout (MOCK mode only) |
| POST | `/queue` | student | `{ phone, ticketReference, stopId }` returns position |
| GET | `/queue/:ticketReference` | student | Position, assigned bus, ETA |
| POST | `/queue/leave` | student | `{ phone, ticketReference }` |
| GET | `/dispatches/dashboard` | admin | Stats, demand, recommendations, buses, active dispatches |
| GET | `/dispatches/demand` · `/dispatches/recommendations` | admin | |
| POST | `/dispatches` | admin | `{ busId, stopId }` approves a dispatch |
| PATCH | `/dispatches/:dispatchId/cancel` | admin | Reassign: students go back to waiting |
| GET | `/driver/assignment` | driver | Current pickup, passengers to collect |
| POST | `/driver/location` | driver | `{ latitude, longitude }` (auto-arrives within 75 m) |
| POST | `/driver/arrived` · `/driver/depart` · `/driver/complete` | driver | Trip lifecycle |
| POST | `/driver/scan` | driver | `{ reference }` from the QR code |
| GET · POST | `/webhooks/whatsapp` | Meta | Verify + receive messages |
| POST | `/chat/simulate` | dev / web | `{ phone, text? , replyId?, location? }` returns bot replies |

### Bus lifecycle

`IDLE → ASSIGNED` (dispatch approved) `→ EN_ROUTE` (first GPS update) `→ BOARDING` (within 75 m or "arrived") `→ ON_TRIP` (depart) `→ IDLE` (complete).

### Dispatch recommendation rule

A stop needs a bus when its waiting count is at or above the threshold (default 5) and no bus is already heading there. Stops are ranked by `waiting × period weight`: gate stops get 1.5× in the morning peak, and gate-bound demand gets 1.5× in the evening peak. Each stop is offered the nearest idle bus with a driver and free seats. A coordinator always approves, so nothing is dispatched automatically.

### Real-time (Socket.IO)

Connect to the API origin. Staff are identified by the `accessToken` cookie or `io(url, { auth: { token } })`.

| Event | Room | Payload |
|---|---|---|
| `demand:updated` | admins | `{ demand, period, threshold }` |
| `demand:alert` | admins | `{ recommendations }` |
| `dispatch:created` / `dispatch:updated` | admins | dispatch info |
| `ticket:paid` / `ticket:scanned` | admins | ticket info |
| `bus:updated` | everyone | `{ busId, label, status, latitude, longitude, seatsLeft }` |
| `assignment:updated` | the driver's bus | `{ dispatchId }` (refetch `/driver/assignment`) |
| `student:message` | `student:subscribe` with `{ phone }` | `{ replies }` (same shape as `/chat/simulate`) |

## Deploy for free

**Render (API + Postgres):** push to GitHub → Render dashboard → **New → Blueprint** → select this repo. `render.yaml` creates the web service and a free Postgres, runs migrations and the seed. The free instance sleeps after about 15 minutes idle, so open `/health` a minute before demoing.

Prefer Neon or Supabase for the database? Create a free Postgres there and set `DATABASE_URL` on the web service instead of using the Render database.

**WhatsApp (optional):** create an app at developers.facebook.com → WhatsApp → use the free test number. Add the token and phone number ID to the env, then set the webhook to `{APP_URL}/webhooks/whatsapp` with your verify token, subscribed to `messages`.

**Novac:** in the Novac dashboard go to Settings → API, copy the test public and secret keys, and set the test webhook URL to `{APP_URL}/api/v1/payments/novac/webhook`. Then set `PAYMENT_PROVIDER=NOVAC`. Checkout uses `POST /api/v1/initiate`, and every payment is confirmed with `GET /api/v1/checkout/{ref}/verify` before a ticket is issued.

## Security notes

- Novac webhooks are not signed, so they are never trusted on their own. Each one triggers a server-side call to Novac's verify API, and we check that the status is `successful`, the reference matches, the currency is NGN and `amount` covers the fare. Redirect callbacks are verified the same way.
- Payment confirmation is idempotent (unique reference + conditional update).
- Ticket scanning uses conditional updates inside one transaction. A ticket can't board twice, and a bus can't exceed capacity even with simultaneous scans.
- Student endpoints identify students by phone number. For production, add WhatsApp-OTP verification for the web endpoints.
