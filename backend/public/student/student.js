{
  const $ = (s) => document.querySelector(s);
  const chat = $("#chat");
  let phone = null, name = null, socket = null;
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }, del: (k) => { try { localStorage.removeItem(k); } catch {} } };
  const time = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  /** Renders WhatsApp-style text: *bold* and clickable links, built with DOM nodes (no innerHTML) */
  function richText(text) {
    const frag = document.createDocumentFragment();
    text.split(/(https?:\/\/\S+|\*[^*\n]+\*)/g).forEach((part) => {
      if (/^https?:\/\//.test(part)) {
        const a = document.createElement("a");
        a.href = part; a.target = "_blank"; a.rel = "noopener"; a.textContent = part.includes("/payments/") ? "Pay now →" : part;
        frag.append(a);
      } else if (/^\*[^*]+\*$/.test(part)) {
        const b = document.createElement("b"); b.textContent = part.slice(1, -1); frag.append(b);
      } else frag.append(part);
    });
    return frag;
  }

  function bubble(content, mine) {
    const d = document.createElement("div");
    d.className = "m" + (mine ? " me" : "");
    d.append(content);
    const s = document.createElement("small"); s.textContent = time(); d.append(s);
    chat.append(d); chat.scrollTop = chat.scrollHeight;
  }

  function options(items) {
    chat.querySelectorAll(".opt").forEach((b) => (b.disabled = true));
    const wrap = document.createElement("div"); wrap.className = "opts";
    items.forEach(({ id, title, description }) => {
      const b = document.createElement("button");
      b.className = "opt"; b.textContent = title;
      if (description) { const s = document.createElement("small"); s.textContent = description; b.append(s); }
      b.onclick = () => { wrap.querySelectorAll("button").forEach((x) => (x.disabled = true)); send({ replyId: id }, title); };
      wrap.append(b);
    });
    chat.append(wrap); chat.scrollTop = chat.scrollHeight;
  }

  function renderReplies(replies) {
    for (const r of replies) {
      if (r.type === "text") bubble(richText(r.text));
      if (r.type === "image") {
        const f = document.createDocumentFragment();
        const img = document.createElement("img"); img.src = r.url; img.alt = r.caption || "QR ticket";
        f.append(img, r.caption || ""); bubble(f);
      }
      if (r.type === "buttons") { bubble(richText(r.text)); options(r.buttons); }
      if (r.type === "list") { bubble(richText(r.text)); options(r.rows); }
    }
  }

  async function send(input, shown) {
    if (shown) bubble(document.createTextNode(shown), true);
    try {
      const { replies } = await API.post("/chat/simulate", { phone, name: name || undefined, ...input });
      renderReplies(replies);
    } catch (err) { bubble(document.createTextNode(`⚠️ ${err.message}`)); }
  }

  function startChat() {
    $("#setup").classList.add("hidden");
    ["#chat", "#bar", "#reset"].forEach((s) => $(s).classList.remove("hidden"));
    $("#sub").textContent = `Chatting as ${phone}`;
    socket = io();
    socket.emit("student:subscribe", { phone });
    socket.on("connect", () => socket.emit("student:subscribe", { phone }));
    socket.on("student:message", ({ replies }) => renderReplies(replies)); // payment confirmed, bus assigned, arrived…
    send({ text: "hi" });
  }

  $("#setup").onsubmit = (e) => {
    e.preventDefault();
    phone = e.target.phone.value.replace(/\D/g, "").replace(/^0(\d{10})$/, "234$1");
    name = e.target.name.value.trim();
    store.set("ct_phone", phone); store.set("ct_name", name);
    startChat();
  };
  $("#bar").onsubmit = (e) => {
    e.preventDefault();
    const text = $("#msg").value.trim(); if (!text) return;
    $("#msg").value = ""; send({ text }, text);
  };
  $("#loc").onclick = () => {
    const fallback = () => send({ location: { latitude: 7.5196, longitude: 4.5251 } }, "📍 Location (demo: near SUB)");
    if (!navigator.geolocation) return fallback();
    navigator.geolocation.getCurrentPosition(
      (p) => send({ location: { latitude: p.coords.latitude, longitude: p.coords.longitude } }, "📍 My location"),
      fallback, { timeout: 5000 }
    );
  };
  $("#reset").onclick = () => { store.del("ct_phone"); store.del("ct_name"); location.reload(); };

  phone = store.get("ct_phone"); name = store.get("ct_name");
  if (phone) startChat();
}
