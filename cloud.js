(() => {
  "use strict";

  const SESSION_KEY = "rinklab-cloud-session-v1";
  const config = window.RINKLAB_CLOUD_CONFIG || {};

  const decodeJwt = token => {
    try {
      const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      return JSON.parse(decodeURIComponent(atob(payload).split("").map(char => `%${char.charCodeAt(0).toString(16).padStart(2, "0")}`).join("")));
    } catch { return {}; }
  };

  class RinkLabCloudClient {
    constructor() {
      this.url = String(config.url || "").replace(/\/$/, "");
      this.publishableKey = String(config.publishableKey || "");
      this.session = null;
      this.team = null;
      this.role = null;
    }

    get enabled() { return this.url.endsWith(".supabase.co") && this.publishableKey.startsWith("sb_publishable_"); }
    get signedIn() { return Boolean(this.session?.accessToken && this.session?.user?.id); }
    get user() { return this.session?.user || null; }

    authHeaders(accessToken = null) {
      const headers = { apikey: this.publishableKey };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
      return headers;
    }

    normalizeSession(data) {
      const claims = decodeJwt(data.access_token);
      const user = data.user || { id: claims.sub, email: claims.email };
      return {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        expiresAt: data.expires_at ? Number(data.expires_at) * 1000 : Date.now() + Number(data.expires_in || 3600) * 1000,
        user: { id: user.id, email: user.email || claims.email || "" }
      };
    }

    persistSession() {
      if (this.session) localStorage.setItem(SESSION_KEY, JSON.stringify(this.session));
      else localStorage.removeItem(SESSION_KEY);
    }

    captureAuthCallback() {
      const params = new URLSearchParams(location.hash.replace(/^#/, ""));
      if (!params.get("access_token")) return false;
      this.session = this.normalizeSession({
        access_token: params.get("access_token"),
        refresh_token: params.get("refresh_token"),
        expires_in: params.get("expires_in")
      });
      this.persistSession();
      history.replaceState(null, "", `${location.pathname}${location.search}`);
      return true;
    }

    async parseResponse(response) {
      const text = await response.text();
      let data = null;
      if (text) { try { data = JSON.parse(text); } catch { data = text; } }
      if (!response.ok) {
        const message = data?.msg || data?.message || data?.error_description || data?.error || `Error HTTP ${response.status}`;
        const error = new Error(message); error.status = response.status; error.data = data; throw error;
      }
      return data;
    }

    async authRequest(path, options = {}) {
      const response = await fetch(`${this.url}/auth/v1${path}`, {
        ...options,
        headers: { ...this.authHeaders(options.accessToken), "Content-Type": "application/json", ...(options.headers || {}) }
      });
      return this.parseResponse(response);
    }

    async signIn(email, password) {
      const data = await this.authRequest("/token?grant_type=password", { method: "POST", body: JSON.stringify({ email, password }) });
      this.session = this.normalizeSession(data); this.persistSession();
      try { await this.loadMembership(); }
      catch (error) { this.clearSession(); throw error; }
      return this.session;
    }

    // Registro de una cuenta nueva. No inicia sesión: sin equipo no hay nada que ver hasta que un administrador la añada.
    async signUp(email, password) {
      const data = await this.authRequest("/signup", { method: "POST", body: JSON.stringify({ email, password }) });
      return { needsConfirmation: !data?.access_token };
    }

    async restoreSession() {
      this.captureAuthCallback();
      if (!this.session) {
        try { this.session = JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch { this.session = null; }
      }
      if (!this.session?.refreshToken) return false;
      if (this.session.expiresAt <= Date.now() + 60_000) await this.refreshSession();
      await this.loadMembership();
      return true;
    }

    async refreshSession() {
      if (!this.session?.refreshToken) throw new Error("La sesión ha caducado. Inicia sesión de nuevo.");
      try {
        const data = await this.authRequest("/token?grant_type=refresh_token", { method: "POST", body: JSON.stringify({ refresh_token: this.session.refreshToken }) });
        this.session = this.normalizeSession(data); this.persistSession(); return this.session;
      } catch (error) {
        this.clearSession(); throw error;
      }
    }

    async ensureSession() {
      if (!this.session) throw new Error("Inicia sesión para acceder a la biblioteca compartida.");
      if (this.session.expiresAt <= Date.now() + 60_000) await this.refreshSession();
    }

    clearSession() {
      this.session = null; this.team = null; this.role = null; this.persistSession();
    }

    async signOut() {
      try {
        if (this.session?.accessToken) await this.authRequest("/logout", { method: "POST", accessToken: this.session.accessToken });
      } finally { this.clearSession(); }
    }

    async dataRequest(path, options = {}, retried = false) {
      await this.ensureSession();
      const response = await fetch(`${this.url}/rest/v1${path}`, {
        ...options,
        headers: { ...this.authHeaders(this.session.accessToken), "Content-Type": "application/json", ...(options.headers || {}) }
      });
      if (response.status === 401 && !retried) { await this.refreshSession(); return this.dataRequest(path, options, true); }
      return this.parseResponse(response);
    }

    async loadMembership() {
      const userId = this.session?.user?.id;
      if (!userId) throw new Error("No se pudo identificar al usuario.");
      const query = columns => `/team_members?select=team_id,role,teams(${columns})&user_id=eq.${encodeURIComponent(userId)}&limit=1`;
      let rows;
      try { rows = await this.dataRequest(query("id,name,slug,share_token")); }
      catch (error) {
        // Si aún no se ha ejecutado supabase/share-link.sql la columna no existe: seguimos sin la función de enlace.
        if (error.status !== 400) throw error;
        rows = await this.dataRequest(query("id,name,slug"));
      }
      const membership = rows?.[0];
      if (!membership?.teams) throw new Error("Tu usuario todavía no pertenece al equipo HCCocentainta.");
      this.team = membership.teams; this.role = membership.role;
      return { team: this.team, role: this.role };
    }

    async listPlays() {
      if (!this.team) await this.loadMembership();
      const query = columns => `/plays?select=${columns}&team_id=eq.${encodeURIComponent(this.team.id)}&order=created_at.desc`;
      const base = "id,name,duration_ms,payload,created_at,updated_at,created_by";
      if (this.playShareSupported !== false) {
        try { const rows = await this.dataRequest(query(`${base},share_token`)); this.playShareSupported = true; return rows; }
        catch (error) {
          // Sin ejecutar supabase/share-play.sql la columna no existe: seguimos sin compartir jugadas sueltas.
          if (error.status !== 400) throw error;
          this.playShareSupported = false;
        }
      }
      return this.dataRequest(query(base));
    }

    cleanPlay(play) {
      const { cloudId, createdBy, updatedAt, syncStatus, dirty, readOnly, shareToken, ...clean } = play;
      return clean;
    }

    async createPlay(play) {
      if (!this.team) await this.loadMembership();
      const body = {
        team_id: this.team.id,
        created_by: this.user.id,
        name: String(play.name || "Jugada").slice(0, 80),
        duration_ms: Math.max(0, Math.round(play.duration || 0)),
        payload: this.cleanPlay(play),
        version: 1
      };
      const rows = await this.dataRequest("/plays", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(body) });
      return rows?.[0];
    }

    async updatePlay(playId, play) {
      if (!this.team) await this.loadMembership();
      const body = { name: String(play.name || "Jugada").slice(0, 80), duration_ms: Math.max(0, Math.round(play.duration || 0)), payload: this.cleanPlay(play), version: 1 };
      const rows = await this.dataRequest(`/plays?id=eq.${encodeURIComponent(playId)}&team_id=eq.${encodeURIComponent(this.team.id)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(body) });
      if (!rows?.length) throw new Error("No tienes permiso para modificar esta jugada o ya no existe.");
      return rows[0];
    }

    async setPlayShareToken(playId, token) {
      if (!this.team) await this.loadMembership();
      if (this.playShareSupported === false) throw new Error("Falta ejecutar supabase/share-play.sql en Supabase para compartir jugadas sueltas.");
      const rows = await this.dataRequest(`/plays?id=eq.${encodeURIComponent(playId)}&team_id=eq.${encodeURIComponent(this.team.id)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ share_token: token }) });
      if (!rows?.length) throw new Error("No tienes permiso para compartir esta jugada.");
      return rows[0].share_token;
    }

    async getSharedPlay(token) {
      const response = await fetch(`${this.url}/rest/v1/rpc/get_shared_play`, {
        method: "POST",
        headers: { ...this.authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ p_token: token })
      });
      return this.parseResponse(response);
    }

    // Lectura pública por token (sin sesión). Devuelve null si el token no existe o fue desactivado.
    async getSharedLibrary(token) {
      const response = await fetch(`${this.url}/rest/v1/rpc/get_shared_library`, {
        method: "POST",
        headers: { ...this.authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ p_token: token })
      });
      return this.parseResponse(response);
    }

    async setShareToken(token) {
      if (!this.team) await this.loadMembership();
      const rows = await this.dataRequest(`/teams?id=eq.${encodeURIComponent(this.team.id)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ share_token: token }) });
      if (!rows?.length) throw new Error("Solo un administrador puede gestionar el enlace para jugadores.");
      this.team.share_token = rows[0].share_token;
      return this.team.share_token;
    }

    // Gestión de miembros (solo administradores; ver supabase/members.sql). Los errores llegan como código en el mensaje.
    async rpc(name, body = {}) {
      await this.ensureSession();
      const call = async () => fetch(`${this.url}/rest/v1/rpc/${name}`, { method: "POST", headers: { ...this.authHeaders(this.session.accessToken), "Content-Type": "application/json" }, body: JSON.stringify(body) });
      let response = await call();
      if (response.status === 401) { await this.refreshSession(); response = await call(); }
      return this.parseResponse(response);
    }
    listMembers() { return this.rpc("list_team_members"); }
    addMember(email, role) { return this.rpc("add_team_member", { p_email: email, p_role: role }); }
    setMemberRole(userId, role) { return this.rpc("set_team_member_role", { p_user_id: userId, p_role: role }); }
    removeMember(userId) { return this.rpc("remove_team_member", { p_user_id: userId }); }

    async deletePlay(playId) {
      if (!this.team) await this.loadMembership();
      return this.dataRequest(`/plays?id=eq.${encodeURIComponent(playId)}&team_id=eq.${encodeURIComponent(this.team.id)}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
    }
  }

  window.RinkLabCloud = new RinkLabCloudClient();
})();

