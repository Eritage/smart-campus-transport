/**
 * End-to-end check of the main hackathon journey against a running API.
 *   npm run dev   (in another terminal)
 *   npm run demo:flow
 * Requires PAYMENT_PROVIDER=MOCK and a seeded database.
 */
import "dotenv/config";

const BASE = process.env.APP_URL ?? "http://localhost:4000";
const API = `${BASE}/api/v1`;

type Json = Record<string, any>;

const call = async (
  method: string,
  path: string,
  body?: Json,
  token?: string
): Promise<{ status: number; json: Json }> => {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, json: (await response.json()) as Json };
};

const step = (label: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "✔" : "✘"} ${label}${detail ? ` - ${detail}` : ""}`);
  if (!ok) process.exitCode = 1;
};

const login = async (email: string) => {
  const { json } = await call("POST", "/auth/login", { email, password: "Password123!" });
  return json.data.accessToken as string;
};

const main = async () => {
  const adminToken = await login("admin@campustransport.test");
  const { json: stopsJson } = await call("GET", "/stops");
  const stops = stopsJson.data.stops as Json[];
  const moremi = stops.find((s) => s.code === "MOREMI")!;
  const gate = stops.find((s) => s.code === "GATE")!;

  // 1. five students buy tickets to the gate and pay
  const phones = ["08030000001", "08030000002", "08030000003", "08030000004", "08030000005"];
  const references: string[] = [];
  for (const phone of phones) {
    const created = await call("POST", "/tickets", { phone, destinationStopId: gate.id });
    const reference = created.json.data.ticket.reference as string;
    const paid = await call("POST", `/payments/mock/${reference}/confirm`, {});
    references.push(reference);
    step(`Ticket ${reference} bought and paid`, created.status === 201 && paid.status === 200);
  }

  const duplicate = await call("POST", `/payments/mock/${references[0]}/confirm`, {});
  step("Repeated payment webhook is ignored", duplicate.json.data?.alreadyProcessed === true);

  // 2. they join the virtual queue at Moremi Hall
  for (const [index, phone] of phones.entries()) {
    const joined = await call("POST", "/queue", { phone, ticketReference: references[index], stopId: moremi.id });
    step(`${phone} joined queue`, joined.status === 201, `position ${joined.json.data?.queue?.position}`);
  }

  // 3. coordinator sees the alert and approves the recommended bus
  const recs = await call("GET", "/dispatches/recommendations", undefined, adminToken);
  const rec = (recs.json.data.recommendations as Json[]).find((r) => r.stop.id === moremi.id);
  step("Moremi Hall flagged for dispatch", Boolean(rec), `${rec?.waiting} waiting, suggest ${rec?.recommendedBus?.label}`);

  const dispatch = await call("POST", "/dispatches", { busId: rec!.recommendedBus.busId, stopId: moremi.id }, adminToken);
  step("Dispatch approved", dispatch.status === 201, `${dispatch.json.data?.studentsAssigned} students assigned`);

  // 4. driver of that bus drives to the stop and boards students
  const driverEmail = { "BUS-01": "driver1", "BUS-02": "driver2", "BUS-03": "driver3" }[rec!.recommendedBus.label as string];
  const driverToken = await login(`${driverEmail}@campustransport.test`);

  const moving = await call("POST", "/driver/location", { latitude: moremi.latitude, longitude: moremi.longitude }, driverToken);
  step("GPS update at the stop auto-marks arrival", moving.status === 200);

  const assignment = await call("GET", "/driver/assignment", undefined, driverToken);
  step("Driver sees boarding state", assignment.json.data?.bus?.status === "BOARDING");

  const scan = await call("POST", "/driver/scan", { reference: references[0] }, driverToken);
  step("Valid ticket accepted", scan.status === 200, `passengers ${scan.json.data?.passengerCount}, seats left ${scan.json.data?.seatsLeft}`);

  const rescan = await call("POST", "/driver/scan", { reference: references[0] }, driverToken);
  step("Same ticket rejected on rescan", rescan.status === 409, rescan.json.errorCode);

  const fake = await call("POST", "/driver/scan", { reference: "OAU-ZZZZZZZZ" }, driverToken);
  step("Unknown ticket rejected", fake.status === 404, fake.json.errorCode);

  const depart = await call("POST", "/driver/depart", {}, driverToken);
  step("Bus departs", depart.status === 200);
  const complete = await call("POST", "/driver/complete", {}, driverToken);
  step("Trip completed, bus idle again", complete.status === 200);

  // 5. the WhatsApp bot (via the simulator endpoint)
  const chat = await call("POST", "/chat/simulate", { phone: "08030000009", text: "hi" });
  step("Bot replies with the main menu", chat.json.data?.replies?.[0]?.type === "list");

  const dashboard = await call("GET", "/dispatches/dashboard", undefined, adminToken);
  step("Dashboard stats", dashboard.status === 200, JSON.stringify(dashboard.json.data?.stats));
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
