# Smart Campus Transport (OAU)

Digital bus ticketing, virtual queues and live bus dispatch for Obafemi Awolowo University. It replaces paper tickets and tally queues.

- **Students** use WhatsApp (no app download) to buy a ticket, pay, receive a QR ticket, and join a virtual queue at their bus stop.
- **Coordinators** see how many students are waiting at each stop, get alerts when demand crosses a threshold, and approve the recommended bus.
- **Drivers** receive pickups, share GPS from their phone, and scan QR tickets. Each ticket boards once, and buses never exceed capacity.

## Repository layout

| Folder | What it is |
|---|---|
| [`backend/`](backend) | Node.js + TypeScript + Express 5 + Prisma 7 + PostgreSQL API, Socket.IO real-time, WhatsApp bot, Novac payments |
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

## Team split

| Member | Owns |
|---|---|
| Backend | `backend/`: API, database, payments, WhatsApp webhook (done; extend and deploy) |
| Frontend 1 | Coordinator dashboard: login, `GET /dispatches/dashboard`, approve dispatch, live updates via Socket.IO |
| Frontend 2 | Driver app: login, assignment, GPS (`navigator.geolocation`), QR camera scanner. Plus a student web chat using `POST /chat/simulate` |

## License

MIT
