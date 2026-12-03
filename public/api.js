// Data layer. The app talks to one small interface; two backends implement it:
//   "local"    -> the Node server in server/local.mjs (default, for localhost)
//   "supabase" -> a hosted Supabase project (for deployment)
(function () {
  "use strict";
  const cfg = window.VAKIL_CONFIG || {};
  const TOKEN_KEY = "vakil-token";

  function local() {
    let token = null;
    try { token = localStorage.getItem(TOKEN_KEY); } catch (e) { /* storage blocked */ }
    const setToken = (t) => { token = t; try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch (e) { /* ignore */ } };
    async function call(method, path, body) {
      let r;
      try {
        r = await fetch("/api" + path, { method, headers: Object.assign({ "Content-Type": "application/json" }, token ? { Authorization: "Bearer " + token } : {}), body: body ? JSON.stringify(body) : undefined });
      } catch (e) { throw new Error("Cannot reach the server. Is it still running?"); }
      let data = null;
      try { data = await r.json(); } catch (e) { /* empty body */ }
      if (!r.ok) throw new Error((data && data.error) || "Request failed (" + r.status + ")");
      return data;
    }
    return {
      kind: "local",
      async session() { if (!token) return null; try { return (await call("GET", "/auth/me")).user; } catch (e) { setToken(null); return null; } },
      async signUp(f) { const d = await call("POST", "/auth/signup", f); setToken(d.token); return { user: d.user }; },
      async signIn(email, password) { const d = await call("POST", "/auth/signin", { email, password }); setToken(d.token); return d.user; },
      async signOut() { try { await call("POST", "/auth/signout"); } catch (e) { /* ignore */ } setToken(null); },
      async aiOn() { try { return (await call("GET", "/health")).ai; } catch (e) { return null; } },
      list: (t) => call("GET", "/db/" + t),
      insert: (t, o) => call("POST", "/db/" + t, o),
      update: (t, id, o) => call("PATCH", "/db/" + t + "/" + id, o),
      setProc: (o) => call("PUT", "/db/process_status", o),
      fn: (n, b) => call("POST", "/fn/" + n, b),
    };
  }

  function supa() {
    const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    const toUser = (x) => x ? { id: x.id, email: x.email, name: (x.user_metadata && x.user_metadata.full_name) || x.email, role: (x.user_metadata && x.user_metadata.role) || "" } : null;
    const ok = (r) => { if (r.error) throw new Error(r.error.message); return r.data; };
    return {
      kind: "supabase",
      async session() { const r = await sb.auth.getSession(); return toUser(r.data.session && r.data.session.user); },
      async signUp(f) {
        const r = await sb.auth.signUp({ email: f.email, password: f.password, options: { data: { full_name: f.name, role: f.role } } });
        if (r.error) throw new Error(r.error.message);
        return r.data.session ? { user: toUser(r.data.user) } : { user: null, message: "Check your email to confirm your account, then sign in." };
      },
      async signIn(email, password) { const r = await sb.auth.signInWithPassword({ email, password }); if (r.error) throw new Error(r.error.message); return toUser(r.data.user); },
      async signOut() { await sb.auth.signOut(); },
      async aiOn() { return typeof cfg.AI === "boolean" ? cfg.AI : null; },
      async list(t) { return ok(await sb.from(t).select(t === "runs" ? "id,client_id,name,run_date,row_count,pass_count,fails,cleared,mode,by_name,created_at" : "*")); },
      async insert(t, o) { return ok(await sb.from(t).insert(o).select().single()); },
      async update(t, id, o) { return ok(await sb.from(t).update(o).eq("id", id)); },
      async setProc(o) { return ok(await sb.from("process_status").upsert(o)); },
      async fn(n, b) {
        if (cfg.FUNCTIONS === "api") { // functions hosted next to the web app (Vercel)
          const s = await sb.auth.getSession(), token = s.data.session && s.data.session.access_token;
          if (!token) throw new Error("Your session has ended. Sign in again.");
          const res = await fetch("/api/" + n, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(b) });
          let data = null;
          try { data = await res.json(); } catch (e) { /* empty body */ }
          if (!res.ok) throw new Error((data && data.error) || "Request failed (" + res.status + ")");
          return data;
        }
        const r = await sb.functions.invoke(n, { body: b });
        if (r.error) {
          let msg = r.error.message;
          try { const j = await r.error.context.json(); if (j && j.error) msg = j.error; } catch (e) { /* keep message */ }
          throw new Error(msg);
        }
        return r.data;
      },
    };
  }

  window.VakilApi = { create: () => (cfg.BACKEND === "supabase" ? supa() : local()) };
})();
