// Online play over WebRTC with PeerJS (vendor/peerjs.min.js, loaded as a plain script).
// The host's browser runs the one true race. Guests send their controls 60 times a second
// and get the whole race state back 20 times a second. Guests also run the race themselves
// between updates so their own kart reacts at once (prediction), then correct to the host.
//
// Messages (JSON):
//   guest -> host  hello {char}            join the room
//                  char  {char}            picked another racer in the lobby
//                  in    {q, c}            controls for one step: q = step number, c = [steer, throttle, brake, drift, item]
//   host -> guest  lobby {players, track, laps, difficulty}
//                  start {opts, you}       race settings and which player number you are
//                  snap  {s, a, c}         race state, last control step used per player, current controls per player
//                  back  {}                host went back to the lobby
//                  full / busy {}          room is full / race already running

const PREFIX = 'hayride-havoc-v1-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const MAX_PLAYERS = 8;

export const netAvailable = () => typeof window.Peer === 'function' && typeof RTCPeerConnection === 'function';

export function makeCode() {
  let c = '';
  const a = new Uint32Array(5);
  crypto.getRandomValues(a);
  for (const v of a) c += CODE_CHARS[v % CODE_CHARS.length];
  return c;
}
export const cleanCode = s => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);

export const packCmd = c => [Math.round(c.steer * 100) / 100, Math.round(c.throttle * 100) / 100, Math.round(c.brake * 100) / 100, c.drift ? 1 : 0, c.item ? 1 : 0];
export const unpackCmd = a => (a ? { steer: a[0], throttle: a[1], brake: a[2], drift: !!a[3], item: !!a[4] } : null);

// Inside a sandboxed frame (like the Claude artifact page) WebRTC and outside connections are blocked.
export const inFrame = (() => { try { return window.self !== window.top; } catch { return true; } })();
export const BLOCKED = 'Online racing is blocked on this page. Open the game on its own website to race online.';

const friendly = err => {
  const t = err?.type || '';
  if (inFrame && t !== 'peer-unavailable' && t !== 'unavailable-id') return BLOCKED;
  if (t === 'peer-unavailable') return 'No room with that code. Check the code and try again.';
  if (t === 'unavailable-id') return 'That room code is taken, try again.';
  if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') return 'Could not reach the connection service. Check your internet connection.';
  if (t === 'browser-incompatible') return 'This browser cannot do online play.';
  return 'Connection problem: ' + (err?.message || t || 'unknown');
};

function newPeer(id) {
  return id ? new window.Peer(id, { debug: 0 }) : new window.Peer({ debug: 0 });
}

// ---------- host ----------
export class Host {
  constructor(handlers) {
    this.h = handlers; // { onJoin(id, msg), onLeave(id), onMessage(id, msg), onError(text) }
    this.conns = new Map();
    this.code = null;
    this.peer = null;
  }
  open(tries = 3) {
    return new Promise((resolve, reject) => {
      const code = makeCode();
      const peer = newPeer(PREFIX + code);
      let opened = false;
      setTimeout(() => { if (!opened && !peer.destroyed) { peer.destroy(); reject(new Error(inFrame ? BLOCKED : 'Could not reach the connection service. Check your internet connection.')); } }, 12000);
      peer.on('open', () => { opened = true; this.peer = peer; this.code = code; resolve(code); });
      peer.on('error', err => {
        if (!opened && err.type === 'unavailable-id' && tries > 1) { peer.destroy(); this.open(tries - 1).then(resolve, reject); return; }
        if (!opened) { peer.destroy(); reject(new Error(friendly(err))); return; }
        if (err.type !== 'peer-unavailable') this.h.onError?.(friendly(err));
      });
      peer.on('disconnected', () => { if (opened && !peer.destroyed) peer.reconnect(); });
      peer.on('connection', conn => {
        conn.on('open', () => this.conns.set(conn.peer, conn));
        conn.on('data', msg => {
          if (!msg || typeof msg !== 'object') return;
          if (msg.t === 'hello') this.h.onJoin?.(conn.peer, msg);
          else this.h.onMessage?.(conn.peer, msg);
        });
        const gone = () => { if (this.conns.delete(conn.peer)) this.h.onLeave?.(conn.peer); };
        conn.on('close', gone);
        conn.on('error', gone);
      });
    });
  }
  send(id, msg) { const c = this.conns.get(id); if (c && c.open) c.send(msg); }
  broadcast(msg) { for (const c of this.conns.values()) if (c.open) c.send(msg); }
  kick(id) { const c = this.conns.get(id); if (c) { this.conns.delete(id); setTimeout(() => c.close(), 200); } }
  close() { for (const c of this.conns.values()) c.close(); this.conns.clear(); this.peer?.destroy(); this.peer = null; }
}

// ---------- guest ----------
export class Guest {
  constructor(handlers) {
    this.h = handlers; // { onMessage(msg), onClose(), onError(text) }
    this.peer = null;
    this.conn = null;
  }
  join(code, hello) {
    return new Promise((resolve, reject) => {
      const peer = newPeer();
      this.peer = peer;
      let done = false;
      const fail = text => { if (!done) { done = true; peer.destroy(); reject(new Error(text)); } else this.h.onError?.(text); };
      const timer = setTimeout(() => fail(inFrame && !this.conn ? BLOCKED : 'No answer from that room. Check the code and try again.'), 15000);
      peer.on('error', err => fail(friendly(err)));
      peer.on('open', () => {
        const conn = peer.connect(PREFIX + code, { serialization: 'json', reliable: true });
        this.conn = conn;
        conn.on('open', () => { clearTimeout(timer); done = true; conn.send({ t: 'hello', ...hello }); resolve(); });
        conn.on('data', msg => { if (msg && typeof msg === 'object') this.h.onMessage?.(msg); });
        conn.on('close', () => { if (done) this.h.onClose?.(); });
        conn.on('error', () => { if (done) this.h.onClose?.(); });
      });
    });
  }
  send(msg) { if (this.conn && this.conn.open) this.conn.send(msg); }
  close() { this.conn?.close(); this.peer?.destroy(); this.peer = null; this.conn = null; }
}
