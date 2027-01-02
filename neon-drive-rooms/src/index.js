import { DurableObject } from 'cloudflare:workers';

const MAX = 8, WINDOW = 30000, LATE = 10000, LEAD = 6000, DUR = 180000, GRACE = 5000;
const HOME = ['https://nabil-kabir.github.io'], STUN = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
const allowed = (o, env) => HOME.includes(o) || env.DEV === '1' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o || '');
const num = (x, a, b) => Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : a;
const clean = s => String(s ?? '').replace(/[\p{C}<>&"'`\\]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 12) || 'Rider';

export default {
  async fetch(req, env) {
    const url = new URL(req.url), o = req.headers.get('Origin');
    if (url.pathname === '/') return new Response('Neon Drive race rooms are running.');
    const m = url.pathname.match(/^\/room\/([A-HJ-NP-Z2-9]{5})$/);
    if (!m) return new Response('Not found', { status: 404 });
    if (!allowed(o, env)) return new Response('Only the game can open a room', { status: 403 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
  }
};

/* Phases: open (waiting), count (the window to join is running), race. */
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.r = { phase: 'open', late: false, goAt: 0, startAt: 0, endAt: 0, dur: DUR, seed: 0, grid: [], res: null, n: 0 };
    this.pos = new Map(); this.seen = new Map(); this.rate = new WeakMap(); this.flushed = 0; this.ice = null;
    ctx.blockConcurrencyWhile(async () => { const r = await ctx.storage.get('r'); if (r) this.r = r; });
    this.window = env.DEV === '1' && +env.WINDOW || WINDOW; this.dur = env.DEV === '1' && +env.DUR || DUR;
  }
  async fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }
  // ---- who is here
  who() { return this.ctx.getWebSockets().filter(w => w.readyState === 1).map(w => [w, w.deserializeAttachment()]).filter(([, a]) => a?.id).sort((a, b) => a[1].n - b[1].n); }
  host() { return this.who()[0]?.[1].id; }
  send(w, m) { try { w.send(typeof m === 'string' ? m : JSON.stringify(m)); } catch {} }
  all(m, not) { const s = JSON.stringify(m); for (const [w, a] of this.who()) if (a.id !== not) this.send(w, s); }
  live(id, now) { return now - (this.seen.get(id) ?? now) < 12000; }
  tell() {
    const now = Date.now(), r = this.r, P = this.who(), host = P[0]?.[1].id;
    const m = { t: 'room', now, phase: r.phase, late: r.late, goAt: r.goAt, endAt: r.endAt, host, res: r.res, players: P.map(([, a]) => ({ id: a.id, name: a.name, ready: a.ready, bike: a.bike, paint: a.paint, mic: a.mic, s: a.s, v: a.v })) };
    for (const [w, a] of P) this.send(w, { ...m, you: a.id });
  }
  save() {
    const r = this.r, now = Date.now(), t = !this.who().length ? now + 90000 : r.phase === 'count' ? r.goAt : r.phase === 'race' ? r.endAt + GRACE : 0;
    this.ctx.storage.put('r', r); if (t) this.ctx.storage.setAlarm(t); else this.ctx.storage.deleteAlarm();
  }
  // ---- the window to join
  check() {
    const r = this.r; if (r.phase !== 'open') return;
    const P = this.who(), ready = P.filter(([, a]) => a.ready).length;
    if (r.late ? ready >= 2 : P[0]?.[1].ready) { r.phase = 'count'; r.goAt = Date.now() + (r.late ? Math.min(LATE, this.window) : this.window); r.res = null; }
  }
  go() {
    const r = this.r, now = Date.now(), P = this.who().filter(([, a]) => a.ready && this.live(a.id, now));
    if (P.length < 2) { r.phase = 'open'; r.late = true; r.goAt = 0; this.save(); this.tell(); return; }
    Object.assign(r, { phase: 'race', late: false, goAt: 0, n: r.n + 1, dur: this.dur, seed: crypto.getRandomValues(new Uint32Array(1))[0] % 2147483646 + 1, startAt: now + LEAD, res: null });
    r.endAt = r.startAt + r.dur; r.grid = P.map(([, a]) => ({ id: a.id, name: a.name, bike: a.bike, paint: a.paint, d: null })); this.pos.clear();
    this.save(); this.tell(); this.all(this.race());
  }
  race() { const r = this.r; return { t: 'go', now: Date.now(), startAt: r.startAt, dur: r.dur, seed: r.seed, n: r.n, grid: r.grid.map(({ id, name, bike, paint }) => ({ id, name, bike, paint })) }; }
  finish() {
    const r = this.r, here = new Set(this.who().map(([, a]) => a.id));
    r.res = r.grid.map(g => ({ id: g.id, name: g.name, bike: g.bike, paint: g.paint, d: Math.round((g.d ?? this.pos.get(g.id)?.[1] ?? 0) * 10) / 10, left: g.d == null && !here.has(g.id) })).sort((a, b) => a.left - b.left || b.d - a.d);
    r.phase = 'open'; r.late = false; r.grid = [];
    for (const [w, a] of this.who()) { a.ready = false; w.serializeAttachment(a); }
    this.save(); this.tell();
  }
  async alarm() {
    const r = this.r, now = Date.now();
    if (!this.who().length) { await this.ctx.storage.deleteAll(); this.r = { ...r, phase: 'open', late: false, grid: [], res: null }; return; }
    if (r.phase === 'count') now >= r.goAt - 60 ? this.go() : this.save();
    else if (r.phase === 'race') now >= r.endAt + GRACE - 60 ? this.finish() : this.save();
  }
  // ---- messages
  async webSocketMessage(w, s) {
    if (typeof s !== 'string' || s.length > 12000) return;
    const now = Date.now(), q = this.rate.get(w) || { t: now, n: 0 };
    if (now - q.t > 1000) { q.t = now; q.n = 0; } this.rate.set(w, q); if (++q.n > 80) return;
    let m; try { m = JSON.parse(s); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const a = w.deserializeAttachment(), r = this.r;
    if (m.t === 'ping') { if (a?.id) this.seen.set(a.id, now); return this.send(w, { t: 'pong', c: m.c, s: now }); }
    if (m.t === 'hi') {
      const id = String(m.id || ''); if (a?.id || !/^[a-z0-9]{8,24}$/.test(id)) return;
      const P = this.who(), old = P.find(([, b]) => b.id === id);
      if (!old && P.length >= MAX) { this.send(w, { t: 'full' }); return w.close(4001, 'full'); }
      const s = String(m.s || '').replace(/[^a-z0-9]/g, '').slice(0, 12), v = num(m.v, 0, 99999) | 0;
      const b = old ? { ...old[1], name: clean(m.name), s, v } : { id, name: clean(m.name), ready: false, bike: 3, paint: 0, mic: false, n: now, s, v };
      if (old) { old[0].serializeAttachment(null); old[0].close(4000, 'opened again'); }
      w.serializeAttachment(b); this.seen.set(id, now); this.send(w, { t: 'ice', ice: await this.relay() });
      this.save(); this.tell(); if (r.phase === 'race' && r.grid.some(g => g.id === id)) this.send(w, this.race());
      return;
    }
    if (!a?.id) return; this.seen.set(a.id, now);
    if (m.t === 'p') {
      if (r.phase !== 'race' || !Array.isArray(m.s) || !r.grid.some(g => g.id === a.id)) return;
      this.pos.set(a.id, [a.id, num(m.s[1], -50, 40000), num(m.s[0], -1e4, 1e6), num(m.s[2], -8, 8), num(m.s[3], 0, 140), num(m.s[4], -30, 30), num(m.s[5], 0, 255) | 0]); (this.fresh ??= new Set).add(a.id);
      if (now - this.flushed >= 75) { this.flushed = now; const l = [...this.fresh].map(i => this.pos.get(i)).filter(Boolean); this.fresh.clear(); this.all({ t: 'P', l }); }
      return;
    }
    if (m.t === 'k') { if (r.phase === 'race') this.all({ t: 'k', id: a.id, c: num(m.c, 0, 5000) | 0, d: m.d > 0 ? 1 : -1 }, a.id); return; }
    if (m.t === 'rtc') { const to = this.who().find(([, b]) => b.id === m.to); if (to) this.send(to[0], { t: 'rtc', id: a.id, d: m.d }); return; }
    if (m.t === 'mic') { a.mic = !!m.on; w.serializeAttachment(a); return this.all({ t: 'mic', id: a.id, on: a.mic }); }
    if (m.t === 'ready') {
      if (r.phase === 'race') return; a.ready = !!m.on; a.bike = num(m.bike, 3, 5) | 0; a.paint = num(m.paint, 0, 5) | 0; w.serializeAttachment(a);
      if (r.phase === 'count' && !this.who().some(([, b]) => b.ready)) { r.phase = 'open'; r.late = false; r.goAt = 0; }
      this.check(); this.save(); return this.tell();
    }
    if (m.t === 'start') { if (r.phase !== 'race' && a.id === this.host() && this.who().filter(([, b]) => b.ready).length >= 2) this.go(); return; }
    if (m.t === 'fin') {
      const g = r.phase === 'race' && r.grid.find(g => g.id === a.id); if (!g || now < r.endAt - 1500) return; g.d = num(m.d, 0, 40000);
      const here = new Set(this.who().map(([, b]) => b.id)); if (r.grid.every(g => g.d != null || !here.has(g.id))) this.finish(); else this.save();
    }
  }
  async webSocketClose(w, code) { const a = w.deserializeAttachment(); try { w.close(code === 1006 || code === 1005 ? 1000 : code, 'bye'); } catch {} w.serializeAttachment(null); if (a?.id) this.gone(a.id); }
  async webSocketError(w) { const a = w.deserializeAttachment(); w.serializeAttachment(null); if (a?.id) this.gone(a.id); }
  gone(id) {
    const r = this.r, P = this.who(); this.seen.delete(id);
    if (r.phase === 'count' && !P.some(([, a]) => a.ready)) { r.phase = 'open'; r.late = false; r.goAt = 0; }
    if (r.phase === 'race' && P.length && Date.now() > r.endAt && r.grid.every(g => g.d != null || !P.some(([, a]) => a.id === g.id))) return this.finish();
    this.save(); this.tell();
  }
  // ---- helping voices find each other. The relay is only used if a key has been added in the dashboard.
  async relay() {
    const { TURN_KEY_ID: k, TURN_KEY_API_TOKEN: t } = this.env; if (!k || !t) return STUN;
    if (this.ice && Date.now() - this.ice.at < 36e5) return this.ice.v;
    try {
      const q = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(k)}/credentials/generate-ice-servers`, { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: '{"ttl":14400}' });
      const v = (await q.json()).iceServers; if (q.ok && Array.isArray(v)) { this.ice = { at: Date.now(), v }; return v; }
    } catch {}
    return STUN;
  }
}
