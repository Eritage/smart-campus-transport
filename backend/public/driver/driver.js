{
  const $ = (s) => document.querySelector(s);
  const { el, statusLabel } = API;
  let data = null, watchId = null, simTimer = null, scanner = null, lastCode = "", lastCodeAt = 0, map, busMarker, stopMarker;

  const ERRORS = {
    TICKET_ALREADY_USED: "Already used: this ticket has boarded before.",
    TICKET_NOT_FOUND: "Not a valid ticket.",
    TICKET_NOT_PAID: "Not paid: ticket payment was never confirmed.",
    TICKET_EXPIRED: "Expired ticket.",
    BUS_FULL: "Bus is full.",
    INVALID_BUS_STATE: "Tap “I've arrived” before scanning.",
    VALIDATION_ERROR: "That QR code is not a campus transport ticket.",
  };

  const start = async () => {
    await API.requireRole("DRIVER", $("#login"), $("#app"));
    $("#logout").classList.remove("hidden");
    $("#logout").onclick = API.logout;
    $("#camBtn").onclick = toggleCamera;
    $("#manual").onsubmit = (e) => { e.preventDefault(); scan(e.target.reference.value.trim().toUpperCase()); e.target.reset(); };
    await load();
    const socket = API.socket();
    socket.on("assignment:updated", () => { API.toast("Assignment updated"); load(); });
    socket.on("bus:updated", (b) => { if (data && b.busId === data.bus.id && b.status !== data.bus.status) load(); });
  };

  const load = async () => {
    data = await API.get("/driver/assignment");
    render();
  };

  function render() {
    const { bus, pickupStop, etaMinutes, waitingAtStop, passengersToPickUp } = data;
    $("#title").textContent = bus.label;
    $("#status").textContent = statusLabel(bus.status);
    $("#status").className = `pill ${bus.status}`;
    $("#pax").replaceChildren(String(bus.passengerCount), el("span", { style: "font-size:18px;color:var(--mut)" }, ` / ${bus.capacity}`));
    $("#seats").textContent = `passengers · ${bus.seatsLeft} seats left`;
    $("#plate").textContent = bus.plateNumber;
    $("#meter").style.width = `${(bus.passengerCount / bus.capacity) * 100}%`;

    const job = $("#job"), actions = $("#actions");
    actions.replaceChildren();
    if (!pickupStop || bus.status === "IDLE") {
      job.replaceChildren(el("p", { class: "muted" }, bus.status === "IDLE" ? "No pickup yet. The coordinator will assign you when a stop gets busy. Keep this page open." : ""));
    } else {
      job.replaceChildren(
        el("div", { class: "banner info" }, `${bus.status === "ON_TRIP" ? "Trip from" : "Pick up at"} ${pickupStop.name}`,
          bus.status !== "ON_TRIP" ? ` · ${waitingAtStop} waiting${etaMinutes ? ` · ~${etaMinutes} min away` : ""}` : "")
      );
    }

    const btn = (label, cls, fn) => el("button", { class: `btn ${cls}`, onclick: async (e) => {
      e.target.disabled = true;
      try { await fn(); } catch (err) { API.toast(err.message); } finally { e.target.disabled = false; }
    } }, label);

    if (bus.status === "ASSIGNED" || bus.status === "EN_ROUTE") {
      actions.append(
        btn(watchId ? "Stop sharing GPS" : "Share live GPS", "", toggleGps),
        btn("Simulate drive (demo)", "ghost", simulateDrive),
        btn("I've arrived", "gold", async () => { await API.post("/driver/arrived"); await load(); })
      );
    }
    if (bus.status === "BOARDING") actions.append(btn("Depart", "green", async () => { stopCamera(); await API.post("/driver/depart"); await load(); }));
    if (bus.status === "ON_TRIP") actions.append(btn("Trip complete", "gold", async () => { await API.post("/driver/complete"); await load(); }));

    $("#scanCard").classList.toggle("hidden", bus.status !== "BOARDING");
    $("#toPick").replaceChildren(...(passengersToPickUp.length
      ? passengersToPickUp.map((p) => el("div", {}, `${p.ticketReference} → ${p.destination}${p.name ? ` (${p.name})` : ""}`))
      : [el("span", {}, "Everyone assigned has boarded. Other paid students at the stop can board too.")]));

    renderMap();
  }

  function renderMap() {
    const { bus, pickupStop } = data;
    const show = pickupStop && bus.latitude != null && ["ASSIGNED", "EN_ROUTE", "BOARDING"].includes(bus.status);
    $("#map").classList.toggle("hidden", !show);
    if (!show) return;
    if (!map) {
      map = L.map("map", { zoomControl: false, attributionControl: false });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(map);
    }
    const icon = L.divIcon({ className: "", html: `<div class="bus-icon">${bus.label}</div>`, iconSize: [52, 20] });
    busMarker ? busMarker.setLatLng([bus.latitude, bus.longitude]) : (busMarker = L.marker([bus.latitude, bus.longitude], { icon }).addTo(map));
    stopMarker ? stopMarker.setLatLng([pickupStop.latitude, pickupStop.longitude]) : (stopMarker = L.circleMarker([pickupStop.latitude, pickupStop.longitude], { radius: 10, color: "#fff", fillColor: "#d7263d", fillOpacity: 0.9 }).addTo(map));
    map.fitBounds([[bus.latitude, bus.longitude], [pickupStop.latitude, pickupStop.longitude]], { padding: [30, 30], maxZoom: 17 });
    setTimeout(() => map.invalidateSize(), 50);
  }

  async function sendLocation(latitude, longitude) {
    const res = await API.post("/driver/location", { latitude, longitude });
    data.bus.latitude = latitude; data.bus.longitude = longitude;
    $("#gpsInfo").textContent = res.distanceToStopMeters != null ? `${res.distanceToStopMeters} m to stop · ETA ~${res.etaMinutes} min` : "";
    if (res.status !== data.bus.status) await load(); else renderMap();
  }

  async function toggleGps() {
    if (watchId) { navigator.geolocation.clearWatch(watchId); watchId = null; $("#gpsInfo").textContent = "GPS sharing stopped"; return render(); }
    if (!navigator.geolocation) return API.toast("This phone has no GPS access in the browser");
    let last = 0;
    watchId = navigator.geolocation.watchPosition(
      (pos) => { if (Date.now() - last > 5000) { last = Date.now(); sendLocation(pos.coords.latitude, pos.coords.longitude).catch((e) => API.toast(e.message)); } },
      (err) => { API.toast(`GPS error: ${err.message}`); },
      { enableHighAccuracy: true }
    );
    $("#gpsInfo").textContent = "Sharing live GPS…";
    render();
  }

  /** Demo helper: moves the bus to the stop in ~12 steps, as if the driver drove there */
  async function simulateDrive() {
    clearInterval(simTimer);
    const { bus, pickupStop } = data;
    const from = bus.latitude != null ? [bus.latitude, bus.longitude] : [pickupStop.latitude + 0.004, pickupStop.longitude + 0.004];
    let i = 0;
    const steps = 12;
    simTimer = setInterval(async () => {
      i++;
      const t = i / steps;
      try {
        await sendLocation(from[0] + (pickupStop.latitude - from[0]) * t, from[1] + (pickupStop.longitude - from[1]) * t);
      } catch (e) { API.toast(e.message); clearInterval(simTimer); }
      if (i >= steps) clearInterval(simTimer);
    }, 1200);
  }

  async function scan(reference) {
    if (!reference) return;
    if (reference === lastCode && Date.now() - lastCodeAt < 3000) return; // camera reads the same code many times a second
    lastCode = reference; lastCodeAt = Date.now();
    const result = $("#result");
    try {
      const res = await API.post("/driver/scan", { reference });
      navigator.vibrate?.(120);
      result.replaceChildren(el("div", { class: "banner ok" }, `✓ Valid · ${res.ticket.reference} to ${res.ticket.destination}. ${res.passengerCount} on board, ${res.seatsLeft} seats left.`));
      await load();
    } catch (err) {
      navigator.vibrate?.([80, 60, 80]);
      result.replaceChildren(el("div", { class: "banner bad" }, `✗ ${ERRORS[err.code] || err.message} (${reference})`));
    }
  }

  async function toggleCamera() {
    if (scanner) return stopCamera();
    $("#reader").classList.remove("hidden");
    scanner = new Html5Qrcode("reader");
    try {
      await scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: 230 }, (text) => scan(text.trim().toUpperCase()));
      $("#camBtn").textContent = "Close camera";
    } catch (err) {
      API.toast("Camera not available. Use HTTPS (or localhost) and allow camera access.");
      stopCamera();
    }
  }

  function stopCamera() {
    if (!scanner) return;
    scanner.stop().catch(() => {}).finally(() => { scanner?.clear(); scanner = null; });
    $("#reader").classList.add("hidden");
    $("#camBtn").textContent = "Open camera";
  }

  start();
}
