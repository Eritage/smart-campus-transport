// Shared helpers for the web apps. Same origin as the API, so the auth cookie just works.
window.API = (() => {
  const base = "/api/v1";
  // Each app keeps its own token (Bearer header), so the dashboard and the driver app
  // can be open in the same browser during a demo without logging each other out.
  const role = document.body.dataset.role || "";
  const tokenKey = `ct_token_${role}`;
  const storage = { get: () => { try { return localStorage.getItem(tokenKey); } catch { return null; } }, set: (v) => { try { v ? localStorage.setItem(tokenKey, v) : localStorage.removeItem(tokenKey); } catch {} } };
  let token = storage.get();

  async function request(method, path, body) {
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(base + path, {
      method,
      credentials: "include",
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.success === false) {
      const err = new Error(json.message || "Request failed");
      err.code = json.errorCode;
      err.status = res.status;
      err.errors = json.errors;
      throw err;
    }
    return json.data;
  }

  const api = {
    get: (p) => request("GET", p),
    post: (p, b) => request("POST", p, b || {}),
    patch: (p, b) => request("PATCH", p, b || {}),
  };

  function toast(text) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = text;
    document.body.append(el);
    setTimeout(() => el.remove(), 3500);
  }

  /** Shows the login card until a user with `role` is signed in, then resolves with that user */
  async function requireRole(role, loginEl, appEl) {
    if (!token) loginEl.classList.remove("hidden");
    else try {
      const { user } = await api.get("/auth/me");
      if (user.role === role) {
        loginEl.classList.add("hidden");
        appEl.classList.remove("hidden");
        return user;
      }
    } catch {}
    loginEl.classList.remove("hidden");
    appEl.classList.add("hidden");
    return new Promise((resolve) => {
      const form = loginEl.querySelector("form");
      const msg = loginEl.querySelector("[data-msg]");
      form.onsubmit = async (e) => {
        e.preventDefault();
        msg.textContent = "";
        try {
          const data = await api.post("/auth/login", {
            email: form.email.value,
            password: form.password.value,
          });
          if (data.user.role !== role) {
            msg.textContent = `This account is not a ${role.toLowerCase()} account.`;
            return;
          }
          token = data.accessToken;
          storage.set(token);
          location.reload();
          resolve(data.user);
        } catch (err) {
          msg.textContent = err.message;
        }
      };
    });
  }

  async function logout() {
    try { await api.post("/auth/logout"); } catch {}
    storage.set(null);
    location.reload();
  }

  const naira = (n) => "₦" + Number(n || 0).toLocaleString("en-NG", { maximumFractionDigits: 0 });
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") node.className = v;
      else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
      else if (v !== undefined && v !== null && v !== false) node.setAttribute(k, v);
    }
    for (const c of children.flat()) if (c !== null && c !== undefined) node.append(c instanceof Node ? c : String(c));
    return node;
  };
  const statusLabel = (s) => ({ IDLE: "Idle", ASSIGNED: "Assigned", EN_ROUTE: "En route", BOARDING: "Boarding", ON_TRIP: "On trip", OFFLINE: "Offline" })[s] || s;

  /** Socket.IO connection authenticated as this app's user */
  const socket = () => io({ auth: token ? { token } : {}, withCredentials: true });

  return { ...api, toast, requireRole, logout, naira, el, statusLabel, socket };
})();
