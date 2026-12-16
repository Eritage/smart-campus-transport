// "Manage" panel: bus stops (with pick-on-map), buses, drivers and settings.
{
  const $ = (s) => document.querySelector(s);
  const { el, naira } = API;
  let tab = "stops";

  const field = (label, input) => el("label", {}, label, input);
  const input = (name, attrs = {}) => el("input", { name, ...attrs });
  const fail = (err) => API.toast(err.errors?.length ? `${err.errors[0].path}: ${err.errors[0].message}` : err.message);
  const done = (msg) => { API.toast(msg); render(); window.AdminApp.reload(); };

  function setTab(name) {
    tab = name;
    document.querySelectorAll("#manage [data-tab]").forEach((b) => b.className = `btn sm ${b.dataset.tab === name ? "" : "ghost"}`);
    render();
  }

  async function render() {
    const body = $("#manageBody");
    try {
      body.replaceChildren(await { stops, buses, drivers, settings }[tab]());
    } catch (err) { body.replaceChildren(el("p", { class: "muted" }, err.message)); }
  }

  // ---------- stops
  let picking = null;
  function pickOnMap(form) {
    picking = form;
    document.body.classList.add("picking");
    API.toast("Click the exact stop location on the live map");
    document.querySelector("#map").scrollIntoView({ behavior: "smooth", block: "center" });
  }
  function onMapClick(e) {
    if (!picking) return;
    picking.latitude.value = e.latlng.lat.toFixed(6);
    picking.longitude.value = e.latlng.lng.toFixed(6);
    document.body.classList.remove("picking");
    picking.scrollIntoView({ behavior: "smooth", block: "center" });
    API.toast("Location set. Press Save to keep it");
    picking = null;
  }

  function stopForm(stop) {
    const f = el("form", { class: "form" },
      field("Name", input("name", { value: stop?.name ?? "", required: true })),
      field("Code", input("code", { value: stop?.code ?? "", required: true, placeholder: "e.g. MOREMI" })),
      field("Type", el("select", { name: "type" }, el("option", { value: "CAMPUS", selected: stop?.type !== "GATE" }, "Campus"), el("option", { value: "GATE", selected: stop?.type === "GATE" }, "Gate"))),
      field("Fare to here (₦)", input("fare", { type: "number", min: 0, step: 10, value: stop?.fare ?? 100, required: true })),
      field("Latitude", input("latitude", { type: "number", step: "any", value: stop?.latitude ?? "", required: true })),
      field("Longitude", input("longitude", { type: "number", step: "any", value: stop?.longitude ?? "", required: true })),
      stop ? field("Active", el("select", { name: "isActive" }, el("option", { value: "true", selected: stop.isActive }, "Yes"), el("option", { value: "false", selected: !stop.isActive }, "No"))) : null,
      el("div", { class: "row" },
        el("button", { type: "button", class: "btn ghost sm", onclick: () => pickOnMap(f) }, "📍 Pick on map"),
        el("button", { class: "btn sm" }, stop ? "Save" : "Add stop"))
    );
    f.onsubmit = async (e) => {
      e.preventDefault();
      const body = { name: f.name.value, code: f.code.value, type: f.type.value, fare: Number(f.fare.value), latitude: Number(f.latitude.value), longitude: Number(f.longitude.value) };
      if (stop) body.isActive = f.isActive.value === "true";
      try {
        stop ? await API.patch(`/stops/${stop.id}`, body) : await API.post("/stops", body);
        done(stop ? `${body.name} updated` : `${body.name} added`);
      } catch (err) { fail(err); }
    };
    return f;
  }

  async function stops() {
    const { stops } = await API.get("/stops/all");
    const holder = el("div");
    const table = el("table", {}, el("thead", {}, el("tr", {}, ...["Stop", "Type", "Fare", "Location", ""].map((h) => el("th", {}, h)))),
      el("tbody", {}, ...stops.map((s) => el("tr", {},
        el("td", {}, el("b", {}, s.name), el("br"), el("span", { class: "muted" }, s.code + (s.isActive ? "" : " · inactive"))),
        el("td", {}, s.type === "GATE" ? "Gate" : "Campus"),
        el("td", {}, naira(s.fare)),
        el("td", { class: "muted" }, `${s.latitude.toFixed(4)}, ${s.longitude.toFixed(4)}`),
        el("td", {}, el("button", { class: "btn ghost sm", onclick: () => holder.replaceChildren(stopForm(s)) }, "Edit"))))));
    return el("div", {},
      el("p", { class: "muted" }, "Tip: click Edit, then “Pick on map” and click the real spot on the map to fix a stop's GPS position."),
      el("div", { class: "row" }, el("button", { class: "btn gold sm", onclick: () => holder.replaceChildren(stopForm()) }, "+ Add stop")),
      holder, el("div", { style: "overflow-x:auto" }, table));
  }

  // ---------- buses
  async function buses() {
    const [{ buses }, { drivers }] = await Promise.all([API.get("/buses"), API.get("/admin/drivers")]);
    const driverSelect = (current) => el("select", { name: "driverId" },
      el("option", { value: "" }, "No driver"),
      ...drivers.filter((d) => !d.bus || d.id === current).map((d) => el("option", { value: d.id, selected: d.id === current }, d.fullName)));

    const add = el("form", { class: "form" },
      field("Label", input("label", { placeholder: "BUS-04", required: true })),
      field("Plate number", input("plateNumber", { placeholder: "OAU-104-OS", required: true })),
      field("Seats", input("capacity", { type: "number", min: 1, max: 100, value: 18, required: true })),
      field("Driver", driverSelect(null)),
      el("button", { class: "btn sm" }, "Add bus"));
    add.onsubmit = async (e) => {
      e.preventDefault();
      try {
        await API.post("/buses", { label: add.label.value, plateNumber: add.plateNumber.value, capacity: Number(add.capacity.value), driverId: add.driverId.value || undefined });
        done("Bus added");
      } catch (err) { fail(err); }
    };

    const rows = buses.map((b) => {
      const f = el("form", { class: "row" },
        input("capacity", { type: "number", min: 1, max: 100, value: b.capacity, style: "width:80px", "aria-label": "Seats" }),
        driverSelect(b.driver?.id ?? null),
        el("select", { name: "isActive", "aria-label": "In service" }, el("option", { value: "true", selected: b.isActive }, "In service"), el("option", { value: "false", selected: !b.isActive }, "Out of service")),
        el("button", { class: "btn ghost sm" }, "Save"));
      f.onsubmit = async (e) => {
        e.preventDefault();
        try {
          await API.patch(`/buses/${b.id}`, { capacity: Number(f.capacity.value), driverId: f.driverId.value || null, isActive: f.isActive.value === "true" });
          done(`${b.label} updated`);
        } catch (err) { fail(err); }
      };
      return el("tr", {}, el("td", {}, el("b", {}, b.label), el("br"), el("span", { class: "muted" }, b.plateNumber)), el("td", {}, f));
    });
    return el("div", {}, add, el("table", {}, el("tbody", {}, ...rows)));
  }

  // ---------- drivers
  async function drivers() {
    const { drivers } = await API.get("/admin/drivers");
    const add = el("form", { class: "form" },
      field("Full name", input("fullName", { required: true })),
      field("Email (login)", input("email", { type: "email", required: true })),
      field("Phone", input("phone", { type: "tel" })),
      field("Password", input("password", { type: "text", minlength: 8, required: true, placeholder: "min 8 characters" })),
      el("button", { class: "btn sm" }, "Add driver"));
    add.onsubmit = async (e) => {
      e.preventDefault();
      try {
        await API.post("/admin/drivers", { fullName: add.fullName.value, email: add.email.value, phone: add.phone.value || undefined, password: add.password.value });
        done("Driver added. Assign them a bus in the Buses tab");
      } catch (err) { fail(err); }
    };
    return el("div", {}, add, el("table", {}, el("thead", {}, el("tr", {}, ...["Driver", "Login", "Bus"].map((h) => el("th", {}, h)))),
      el("tbody", {}, ...drivers.map((d) => el("tr", {}, el("td", {}, d.fullName), el("td", { class: "muted" }, d.email), el("td", {}, d.bus ? d.bus.label : "–"))))));
  }

  // ---------- settings
  async function settings() {
    const { settings, currentPeriod } = await API.get("/admin/settings");
    const f = el("form", { class: "form" },
      field("Alert when waiting ≥", input("demandThreshold", { type: "number", min: 1, max: 200, value: settings.demandThreshold })),
      field("Morning peak starts", input("morningPeakStart", { type: "time", value: settings.morningPeakStart })),
      field("Morning peak ends", input("morningPeakEnd", { type: "time", value: settings.morningPeakEnd })),
      field("Evening peak starts", input("eveningPeakStart", { type: "time", value: settings.eveningPeakStart })),
      field("Evening peak ends", input("eveningPeakEnd", { type: "time", value: settings.eveningPeakEnd })),
      field("Ticket valid for (hours)", input("ticketValidityHours", { type: "number", min: 1, max: 72, value: settings.ticketValidityHours })),
      el("button", { class: "btn sm" }, "Save settings"));
    f.onsubmit = async (e) => {
      e.preventDefault();
      try {
        await API.patch("/admin/settings", {
          demandThreshold: Number(f.demandThreshold.value), ticketValidityHours: Number(f.ticketValidityHours.value),
          morningPeakStart: f.morningPeakStart.value, morningPeakEnd: f.morningPeakEnd.value,
          eveningPeakStart: f.eveningPeakStart.value, eveningPeakEnd: f.eveningPeakEnd.value,
        });
        done("Settings saved");
      } catch (err) { fail(err); }
    };
    return el("div", {}, el("p", { class: "muted" }, `Right now: ${currentPeriod.replace("_", " ").toLowerCase()}. In the morning peak, gate stops get priority. In the evening peak, students heading to the gate get priority.`), f);
  }

  const init = () => {
    document.querySelectorAll("#manage [data-tab]").forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));
    window.AdminApp.map.on("click", onMapClick);
    render();
  };
  window.AdminApp ? init() : window.addEventListener("admin:ready", init, { once: true });
}
