# Hackathon submission: Smart Campus Transport (OAU)

Copy-paste material for the submission form.

## One-liner

WhatsApp bus ticketing, virtual queues and live bus dispatch for OAU. No paper tickets, no tally queue, and buses sent where students are actually waiting.

## Problem

At OAU, students buy paper tickets from vendors, then queue again at a tally station before boarding, which is slowest in the 8 AM and 3–6 PM peaks. Transport coordinators can't see how many students are waiting at each stop, so buses are sent by guesswork. The school also has no reliable record of passenger numbers, revenue or busy periods.

## Solution

A hybrid system that meets each user where they already are:

- **Students: WhatsApp, no app to download.** Message the transport number, pick a destination, pay with Novac, and get a QR ticket. Then join a virtual queue at your stop by picking it or sharing your location. You're told when a bus is assigned, when it arrives, and when your ticket is scanned.
- **Coordinators: live web dashboard.** A map and bars show students waiting per stop and where they're heading. When a stop crosses the alert level, the system recommends the nearest free bus, weighted for the morning (gate → campus) and evening (campus → gate) peaks. The coordinator approves with one tap, so a person always stays in control.
- **Drivers: phone web app.** It receives the pickup and shares GPS (arrival is detected automatically within 75 m). The driver scans QR tickets with the camera. Each ticket boards once, the passenger count updates live, and the bus can't be overfilled.

## How it works (tech)

- **Backend:** Node.js, TypeScript, Express 5, Prisma 7, PostgreSQL, Zod validation, Socket.IO real-time
- **Payments:** Novac checkout. The webhook is never trusted alone: every payment is re-verified with Novac's verify API, and confirmation is idempotent
- **Messaging:** WhatsApp Business Cloud API webhook and an interactive-list bot, plus a web simulator that uses the same bot
- **Integrity:**
  - Ticket scan = one database transaction with conditional updates (paid → used, seat available). A double scan or two phones scanning together can't board twice.
  - The bus claim on dispatch is atomic.
- **Hosting:** Render free tier (API + Postgres), GitHub Pages (prototype)

## What's working in the demo

1. A student buys a ticket in the chat, pays on checkout, and the QR code arrives in the chat
2. The student joins the queue at a stop, by picking it or sharing their location (snapped to the nearest stop)
3. The dashboard shows the alert with a recommended bus, and the coordinator approves
4. The student gets "bus assigned"; the driver's app shows the pickup; the bus moves on the map
5. On arrival, the student is notified and the driver scans the QR: accepted, then rejected on rescan
6. The dashboard updates live: waiting counts, boarded today, revenue, activity feed
7. The coordinator can add or edit stops (pick on map), buses, drivers, peak hours and the alert threshold

## Impact

- No double queue: pay and queue from your phone, board with a QR
- Buses go where demand is, with the busiest stops in each peak prioritised
- Every boarding is counted digitally, giving the school passenger numbers, revenue and busy-stop data to plan with

## Roadmap

Official WhatsApp number with approved message templates · offline QR verification with sync · demand prediction from queue history to pre-position buses · road-based ETAs · refunds · student OTP verification · reports for the transport office.

## Links

- Repo: https://github.com/Eritage/smart-campus-transport
- Live app: https://campus-transport-api.onrender.com
- Prototype: https://eritage.github.io/smart-campus-transport/

## Demo video shot list (about 2 minutes)

Record the screen with three windows side by side: the student chat on a phone (or a narrow window), the dashboard and the driver app.

| Time | Show | Say |
|---|---|---|
| 0:00 | Title / dashboard | "Students at OAU queue twice for buses: once to buy a paper ticket, again at the tally. Coordinators can't see who's waiting where." |
| 0:15 | Student chat: Buy a ticket → Main Gate → Pay | "Students use WhatsApp. No app to install. They pick a destination and pay with Novac." |
| 0:35 | QR arrives in the chat | "Payment is verified server-side with Novac, and the QR ticket arrives instantly." |
| 0:45 | Join queue → Moremi Hall | "They join a virtual queue at their stop. No standing in line." |
| 0:55 | Dashboard: red alert, recommended bus → Approve | "The coordinator sees demand per stop live. When a stop crosses the threshold, we recommend the nearest free bus, and they approve with one tap." |
| 1:10 | Student gets "bus assigned"; driver app: Simulate drive | "The student is notified. The driver's phone shares GPS and the bus moves on the map." |
| 1:25 | Bus arrives; student notified; driver scans the QR → green | "On arrival the student is told to board. The driver scans the QR, and the passenger count updates." |
| 1:35 | Scan again → red "Already used" | "A ticket can never be used twice, and a bus can't be overfilled." |
| 1:45 | Dashboard KPIs + Manage tab | "The school gets live counts, revenue and busy-stop data, and manages stops, buses and peak hours here." |
| 1:55 | End card with repo link | "Smart Campus Transport: WhatsApp for students, live dispatch for the school." |
