# Smart Campus Transport (OAU)

Digital bus ticketing, virtual queues and live bus dispatch for Obafemi Awolowo University. It replaces paper tickets and tally queues.

- **Students** use WhatsApp (no app download) to buy a ticket, pay, receive a QR ticket, and join a virtual queue at their bus stop.
- **Coordinators** see how many students are waiting at each stop, get alerts when demand crosses a threshold, and approve the recommended bus.
- **Drivers** receive pickups, share GPS from their phone, and scan QR tickets. Each ticket boards once, and buses never exceed capacity.

## Repository layout

| Folder | What it is |
|---|---|
| [`backend/`](backend) | Node.js + TypeScript + Express 5 + Prisma 7 + PostgreSQL API, Socket.IO real-time, WhatsApp bot, Novac payments |
| [`backend/public/`](backend/public) | The three web apps, served by the API: coordinator dashboard (`/admin`), driver app (`/driver`), student WhatsApp-style chat (`/student`) |
| [`docs/`](docs) | Clickable demo prototype (single HTML page). Served by GitHub Pages |
| `render.yaml` | One-click free deployment of the API + Postgres on Render |

## How it works

```
Student (WhatsApp) ──► WhatsApp Cloud API ──► /webhooks/whatsapp ──► Bot ──┐
                                                                          ▼
Novac ──(webhook + verify API)──► /api/v1/payments ──►  Backend (Express + Prisma) ◄──► PostgreSQL
                                                          │  Socket.IO
                              ┌───────────────────────────┴───────────────────────────┐
                        Coordinator dashboard                                     Driver web app
                  (demand per stop, approve dispatch)                    (GPS, QR scan, passenger count)
```

1. A student messages the transport number and picks **Buy a ticket**, a destination, and pays.
2. Novac calls our webhook. We re-check the payment with Novac's verify API, mark the ticket paid (idempotently), and send a QR code on WhatsApp.
3. The student joins the virtual queue at a stop, by picking it or sharing their location (we snap to the nearest stop).
4. When a stop reaches the alert level, the dashboard recommends the nearest idle bus. The coordinator approves it.
5. The driver's phone sends GPS. Near the stop, the bus switches to boarding and students are notified.
6. The driver scans QR codes. Each scan is an all-or-nothing transaction: valid, paid, unused, not expired, seat available.

See [`backend/README.md`](backend/README.md) for setup, the API reference and deployment.

## Web apps

Once the API is running (locally `http://localhost:4000`, or your Render URL), open:

| URL | Who | What it does |
|---|---|---|
| `/` | everyone | Landing page linking the three apps |
| `/student/` | students | WhatsApp-style chat with the real bot: buy ticket, pay, QR code, join queue, live bus updates |
| `/admin/` | coordinator | Live map, students waiting per stop, alerts with recommended bus, one-tap dispatch / recall, fleet, live activity, alert threshold |
| `/driver/` | drivers | Pickup assignment, live GPS (or "Simulate drive" for demos), camera QR scanning, passenger count, depart / complete |

Logins: `admin@campustransport.test`, `driver1@…` to `driver3@campustransport.test`, password `Password123!`. Each app keeps its own login, so all three can be open in one browser for a demo.

### 2-minute demo

1. `/student/`: enter a phone number → **Buy a ticket** → Main Gate → **Pay now** → pay on the test checkout. The QR ticket appears in the chat.
2. **Join queue** → Moremi Hall. Once 5 or more students are waiting there, the coordinator gets an alert. Lower the threshold in Settings for a quick demo.
3. `/admin/`: click **Approve dispatch**. The student gets "BUS-0X has been assigned…" in the chat.
4. `/driver/` (log in as that bus's driver): **Simulate drive**. The bus moves on the map and switches to **Boarding** at the stop, and the student is told it has arrived.
5. Scan the student's QR with the camera, or type its reference. You get a green check and the passenger count goes up. Scan it again for a red "Already used".

> The camera needs HTTPS (Render gives you that) or `localhost`.

## Team split

| Member | Owns |
|---|---|
| Backend | `backend/src`: API, database, Novac payments, WhatsApp webhook |
| Frontend 1 | `backend/public/admin`: coordinator dashboard polish, charts, settings |
| Frontend 2 | `backend/public/driver` + `backend/public/student`: driver app and student chat polish, then the real WhatsApp number |

## License

MIT
