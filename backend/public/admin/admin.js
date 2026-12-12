{
  const $ = (s) => document.querySelector(s);
  const { el, naira, statusLabel } = API;
  const PERIOD = { MORNING_PEAK: "Morning peak: gate → campus", EVENING_PEAK: "Evening peak: campus → gate", OFF_PEAK: "Off-peak" };
  let map, stopLayer, busMarkers = {}, state = null, refreshTimer = null;

  const start = async () => {
    const user = await API.requireRole("ADMIN", $("#login"), $("#app"));
    $("#who").textContent = user.fullName;
    $("#logout").classList.remove("hidden");
    $("#logout").onclick = API.logout;

    map = L.map("map", { zoomControl: true });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map);
    stopLayer = L.layerGroup().addTo(map);

    const { settings } = await API.get("/admin/settings");
    $("#settings").demandThreshold.value = settings.demandThreshold;
    $("#settings").onsubmit = async (e) => {
      e.preventDefault();
      try {
        await API.patch("/admin/settings", { demandThreshold: Number(e.target.demandThreshold.value) });
        API.toast("Settings saved");
        load();
      } catch (err) { API.toast(err.message); }
    };

    await load(true);
    connectSocket();
    setInterval(load, 30000); // safety net if a socket event is missed
  };

  const load = async (fit) => {
    state = await API.get("/dispatches/dashboard");
    render(fit);
  };
  const scheduleLoad = () => { clearTimeout(refreshTimer); refreshTimer = setTimeout(load, 400); };

  function render(fit) {
    const { stats, period, threshold, demand, recommendations, activeDispatches, buses } = state;
    $("#period").textContent = PERIOD[period] || period;
    $("#thr").textContent = `(alert at ${threshold})`;

    $("#kpis").replaceChildren(
      ...[[stats.waitingNow, "Students waiting"], [stats.ticketsSoldToday, "Tickets sold today"], [naira(stats.revenueToday), "Revenue today"], [stats.boardedToday, "Boarded by QR today"], [stats.busesAvailable, "Buses available"]]
        .map(([v, l]) => el("div", { class: "kpi" }, el("b", {}, v), el("span", {}, l)))
    );

    // dispatch alerts with recommended bus
    $("#alerts").replaceChildren(
      ...recommendations.map((r) => {
        const options = [r.recommendedBus, ...r.alternatives].filter(Boolean);
        const select = el("select", { "aria-label": "Bus to send" },
          ...options.map((b, i) => el("option", { value: b.busId }, `${b.label}${i === 0 ? " (recommended)" : ""} · ${b.seatsLeft} seats${b.etaMinutes ? ` · ~${b.etaMinutes} min` : ""}`)));
        const approve = el("button", { class: "btn", onclick: async () => {
          approve.disabled = true;
          try {
            const res = await API.post("/dispatches", { busId: select.value, stopId: r.stop.id });
            API.toast(`${res.dispatch.bus.label} dispatched · ${res.studentsAssigned} students notified`);
            load();
          } catch (err) { API.toast(err.message); approve.disabled = false; }
        } }, "Approve dispatch");
        return el("div", { class: "alert" },
          el("p", {}, el("b", {}, `${r.stop.name}: ${r.waiting} waiting`), r.mainDestination ? ` · mostly to ${r.mainDestination}` : "", el("br"),
            r.recommendedBus ? `Recommended: ${r.recommendedBus.label}` : "No free bus right now"),
          options.length ? select : null, options.length ? approve : null);
      })
    );

    // demand bars
    const max = Math.max(threshold * 2, ...demand.map((d) => d.waiting + d.assigned));
    $("#demand").replaceChildren(...demand.map((d) => {
      const bar = el("i", { class: d.waiting >= threshold ? "hot" : "" });
      bar.style.width = `${((d.waiting + d.assigned) / max) * 100}%`;
      const label = el("span", {}, d.stop.name, d.activeDispatch ? el("span", { class: "muted" }, ` · ${d.activeDispatch.bus.label} coming for ${d.assigned}`) : null);
      return el("div", { class: "bar", title: d.byDestination.map((x) => `${x.count} to ${x.destinationName}`).join(", ") }, label, el("div", { class: "trk" }, bar), el("b", {}, d.waiting + d.assigned));
    }));

    // fleet
    $("#fleet").replaceChildren(...buses.map((b) => {
      const dispatch = activeDispatches.find((d) => d.bus.id === b.id);
      const cancel = dispatch ? el("button", { class: "btn ghost sm", onclick: async () => {
        try { await API.patch(`/dispatches/${dispatch.id}/cancel`); API.toast(`${b.label} recalled`); load(); } catch (err) { API.toast(err.message); }
      } }, "Recall") : null;
      return el("tr", {},
        el("td", {}, el("b", {}, b.label), el("br"), el("span", { class: "muted" }, b.driver ? b.driver.fullName : "No driver")),
        el("td", {}, el("span", { class: `pill ${b.status}` }, statusLabel(b.status))),
        el("td", {}, b.currentStop ? b.currentStop.name : "–"),
        el("td", {}, `${b.passengerCount}/${b.capacity}`),
        el("td", {}, cancel));
    }));

    // map
    stopLayer.clearLayers();
    const bounds = [];
    demand.forEach((d) => {
      bounds.push([d.stop.latitude, d.stop.longitude]);
      L.circleMarker([d.stop.latitude, d.stop.longitude], {
        radius: 8 + Math.min(d.waiting + d.assigned, 15), color: "#fff", weight: 2,
        fillColor: d.waiting >= threshold ? "#d7263d" : "#0b3d91", fillOpacity: 0.85,
      }).bindTooltip(`${d.stop.name}: ${d.waiting + d.assigned} waiting`, { permanent: d.waiting + d.assigned > 0, direction: "top" }).addTo(stopLayer);
    });
    buses.forEach((b) => placeBus({ busId: b.id, label: b.label, latitude: b.latitude, longitude: b.longitude, status: b.status }));
    if (fit && bounds.length) map.fitBounds(bounds, { padding: [30, 30] });
  }

  function placeBus(b) {
    if (b.latitude == null || b.longitude == null) return;
    const icon = L.divIcon({ className: "", html: `<div class="bus-icon">${b.label}</div>`, iconSize: [52, 20] });
    if (busMarkers[b.busId]) busMarkers[b.busId].setLatLng([b.latitude, b.longitude]).setIcon(icon);
    else busMarkers[b.busId] = L.marker([b.latitude, b.longitude], { icon }).addTo(map);
  }

  function log(text) {
    const feed = $("#feed");
    if (feed.firstChild && feed.firstChild.classList?.contains("muted")) feed.replaceChildren();
    feed.prepend(el("div", {}, `${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · ${text}`));
  }

  function connectSocket() {
    const socket = API.socket();
    socket.on("demand:updated", scheduleLoad);
    socket.on("dispatch:created", (d) => { log(`${d.bus.label} dispatched to ${d.stop.name}`); scheduleLoad(); });
    socket.on("dispatch:updated", scheduleLoad);
    socket.on("ticket:paid", (t) => { log(`Ticket ${t.reference} paid · ${naira(t.fare)} to ${t.destination}`); scheduleLoad(); });
    socket.on("ticket:scanned", (t) => { log(`${t.reference} boarded ${t.busLabel} (${t.passengerCount} on board)`); scheduleLoad(); });
    socket.on("bus:updated", (b) => {
      const prev = state?.buses.find((x) => x.id === b.busId)?.status;
      placeBus(b);
      if (b.status && b.status !== prev) scheduleLoad();
    });
  }

  start();
}
