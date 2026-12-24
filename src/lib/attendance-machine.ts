/** The office attendance machine (ZKTeco, bought 2026-12) talking straight
 *  to this dashboard — no ZKTeco software, no USB export in between.
 *
 *  The machine is set to "Cloud Server / ADMS" with this site's address and
 *  then calls us by itself (the PUSH protocol — plain HTTP requests under
 *  /iclock/…, each carrying its serial number as ?SN=):
 *
 *    GET  /iclock/cdata?SN=…&options=all      hello — we answer with settings
 *    POST /iclock/cdata?SN=…&table=ATTLOG     punches:  PIN <tab> date time <tab> …
 *    POST /iclock/cdata?SN=…&table=OPERLOG    user records ("USER PIN=… Name=…")
 *    GET  /iclock/getrequest?SN=…             heartbeat — "any command for me?"
 *    POST /iclock/devicecmd?SN=…              result of a command
 *    (newer firmware also: /iclock/registry, /iclock/push, table=rtlog)
 *
 *  What we do with it:
 *    • Only a machine whose serial number an admin ACCEPTED on
 *      Attendance → Machine is listened to. Any other caller is refused and
 *      only remembered as "wants to connect", so the admin can accept it.
 *    • A punch names the person by the User ID typed on the machine, which is
 *      a number, while staff are keyed by employee code — so the admin tells
 *      us once which machine ID is whom (config.pins). Punches of an ID that
 *      is not matched yet are HELD, and written the moment it is matched.
 *    • A day's first punch is the check-in, its last one (5+ minutes later)
 *      the check-out, and the day is marked present — or late, when a late
 *      time is set. Leave / holiday marks are never overwritten. Sending the
 *      same punch twice changes nothing.
 *
 *  Storage, without a migration: two rows of org_settings —
 *    attendance_machine        what the ADMIN decides (machines, IDs, late time)
 *    attendance_machine_state  what the MACHINE reports (last seen, held
 *                              punches, the last requests for diagnosis)
 *  — kept apart so a heartbeat can never overwrite an admin's change.
 *  Biometric data is never stored: we ask the machine not to send any, and
 *  ignore it if it does.
 *
 *  Server-only. The protocol part is pure and works on a small Store
 *  interface, so it is tested without a database. */

import "server-only";
import type { getAdmin } from "@/lib/admin-guard";
import { STAFF_ROSTER } from "@/lib/staff-roster";

type Admin = NonNullable<ReturnType<typeof getAdmin>>;

export const MACHINE_CONFIG_KEY = "attendance_machine";
export const MACHINE_STATE_KEY = "attendance_machine_state";

export type MachineConfig = {
  /** Serial numbers that may send attendance. */
  devices: { sn: string; added_by: string; added_at: string }[];
  /** Machine User ID → staff attendance ref (employee code, or uid:<id>). */
  pins: Record<string, string>;
  /** "HH:MM" — a first punch after this is late; null = never marks late. */
  lateAfter: string | null;
};

export type MachineState = {
  /** Accepted machines, by serial number. */
  devices: Record<string, { first_seen: string; last_seen: string; info?: string; pushver?: string; ip?: string; stamp?: string; punches?: number }>;
  /** Machines that called but are not accepted (newest first, a handful). */
  pending: { sn: string; first_seen: string; last_seen: string; ip?: string }[];
  /** Machine User ID → the name typed on the machine (a hint for matching). */
  names: Record<string, string>;
  /** IDs that punched but are matched to nobody yet. */
  unmatched: Record<string, { count: number; last: string }>;
  /** Their punches, kept until the ID is matched. */
  held: Punch[];
  /** The latest punches, newest first — "did my test punch arrive?". */
  recent: { at: string; sn: string; pin: string; ref: string | null }[];
  /** The latest requests, newest first — for diagnosis. */
  log: { at: string; sn: string; m: string; p: string; q: string; b: string; r: string }[];
};

/** One punch as the machine reports it, in Bangladesh wall-clock time. */
export type Punch = { pin: string; d: string; t: string };

export type DayRow = { staff_ref: string; date: string; check_in: string | null; check_out: string | null; status: string; note: string | null };
export type DayWrite = { staff_ref: string; date: string; check_in: string; check_out: string | null; status: string; note: string };

const MAX_HELD = 3000;
const MAX_RECENT = 30;
const MAX_LOG = 40;
const MAX_NAMES = 500;
const MAX_PENDING = 5;
/** A later punch counts as leaving only this long after arriving (a face
 *  recognised twice in a row is not a check-out). */
const MIN_STAY_MS = 5 * 60 * 1000;

export const emptyConfig = (): MachineConfig => ({ devices: [], pins: {}, lateAfter: null });
export const emptyState = (): MachineState => ({ devices: {}, pending: [], names: {}, unmatched: {}, held: [], recent: [], log: [] });

// ── small pure helpers ────────────────────────────────────────────

/** A machine User ID as we key it: digits without leading zeros ("007" = "7"),
 *  anything else upper-cased letters and digits. Empty = not a person. */
export function normPin(raw: string): string {
  const s = String(raw ?? "").trim();
  if (/^\d+$/.test(s)) return s.replace(/^0+/, "");
  return s.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export const sameSn = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase();

/** The Bangladesh calendar day of a moment. */
export const bdDay = (now: Date) => new Date(now.getTime() + 6 * 3600 * 1000).toISOString().slice(0, 10);
/** The Bangladesh clock time (HH:MM:SS) of a stored timestamp. */
const bdClock = (iso: string) => new Date(Date.parse(iso) + 6 * 3600 * 1000).toISOString().slice(11, 19);

const WHEN = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/;
function punchOf(pinRaw: string, whenRaw: string): Punch | null {
  const pin = normPin(pinRaw);
  const m = WHEN.exec(String(whenRaw ?? "").trim());
  if (!pin || !m) return null;
  const [mo, da, hh, mi, ss] = [+m[2], +m[3], +m[4], +m[5], +(m[6] ?? "0")];
  if (mo < 1 || mo > 12 || da < 1 || da > 31 || hh > 23 || mi > 59 || ss > 59) return null;
  return { pin, d: `${m[1]}-${m[2]}-${m[3]}`, t: `${m[4]}:${m[5]}:${m[6] ?? "00"}` };
}

/** table=ATTLOG — one punch per line: PIN <tab> YYYY-MM-DD HH:MM:SS <tab> … */
export function parseAttLog(body: string): Punch[] {
  const out: Punch[] = [];
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    let f = line.split("\t");
    if (f.length < 2) {
      const m = line.match(/^(\S+)\s+(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?)/);
      if (!m) continue;
      f = [m[1], m[2]];
    }
    const p = punchOf(f[0], f[1]);
    if (p) out.push(p);
  }
  return out;
}

/** "a=1 <tab> b=2" → { a: "1", b: "2" } (keys lower-cased). */
function fieldsOf(line: string): Record<string, string> {
  const o: Record<string, string> = {};
  for (const part of line.split("\t")) {
    const i = part.indexOf("=");
    if (i > 0) o[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim();
  }
  return o;
}

/** table=rtlog (newer firmware) — one event per line: time=… <tab> pin=… <tab> … */
export function parseRtLog(body: string): Punch[] {
  const out: Punch[] = [];
  for (const raw of body.split(/\r?\n/)) {
    const o = fieldsOf(raw.trim());
    if (!o.pin || !o.time || o.pin === "0") continue; // pin 0 = a door event, nobody
    const p = punchOf(o.pin, o.time);
    if (p) out.push(p);
  }
  return out;
}

/** User records ("USER PIN=3 <tab> Name=Rafi …") → { "3": "Rafi" }. Nothing
 *  else of the record is kept. */
export function parseUsers(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    if (!/^user\s/i.test(line)) continue;
    const o = fieldsOf(line.replace(/^user\s+/i, ""));
    const pin = normPin(o.pin ?? "");
    const name = (o.name ?? "").trim().slice(0, 60);
    if (pin && name) out[pin] = name;
  }
  return out;
}

/** Whose punch is it: the admin's matching first; else a machine ID that IS
 *  an employee code (a machine set up with codes instead of numbers). */
export function refOfPin(pin: string, cfg: MachineConfig): string | null {
  const hit = cfg.pins[pin];
  if (hit) return hit;
  const want = pin.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (want.length < 4) return null; // "1", "25" are machine numbers, never a code
  const e = STAFF_ROSTER.find((x) => x.idNo.toUpperCase().replace(/[^A-Z0-9]/g, "") === want);
  return e ? e.idNo : null;
}

/** A day's row after these punches. Pure — see the rules at the top. */
export function mergeDay(ex: DayRow | null, ref: string, d: string, earliest: string, latest: string, lateAfter: string | null): DayWrite {
  const at = (t: string) => Date.parse(`${d}T${t}+06:00`);
  const first = at(earliest), last = at(latest);
  const exIn = ex?.check_in ? Date.parse(ex.check_in) : NaN;
  const exOut = ex?.check_out ? Date.parse(ex.check_out) : NaN;
  const inMs = Number.isFinite(exIn) && exIn < first ? exIn : first;
  const lastSeen = Math.max(last, Number.isFinite(exOut) ? exOut : -Infinity, Number.isFinite(exIn) ? exIn : -Infinity);
  const checkIn = new Date(inMs).toISOString();
  const checkOut = lastSeen - inMs >= MIN_STAY_MS ? new Date(lastSeen).toISOString() : null;
  let status: string;
  if (ex && (ex.status === "leave" || ex.status === "holiday")) status = ex.status;
  else if (lateAfter) status = bdClock(checkIn) > `${lateAfter}:00` ? "late" : "present";
  else status = ex?.status === "late" ? "late" : "present";
  return { staff_ref: ref, date: d, check_in: checkIn, check_out: checkOut, status, note: ex?.note || "From machine" };
}

/** A date the machine's clock can honestly have produced. */
const saneDay = (d: string, today: string) => d >= "2020-01-01" && d <= new Date(Date.parse(`${today}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);

// ── storage ───────────────────────────────────────────────────────

export type Store = {
  readConfig(): Promise<MachineConfig>;
  readState(): Promise<MachineState>;
  writeState(s: MachineState): Promise<void>;
  readDays(refs: string[], dates: string[]): Promise<DayRow[]>;
  writeDays(rows: DayWrite[]): Promise<void>;
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

export function configFrom(value: unknown): MachineConfig {
  const v = obj(value);
  const pins: Record<string, string> = {};
  for (const [k, r] of Object.entries(obj(v.pins))) if (typeof r === "string" && r && normPin(k)) pins[normPin(k)] = r;
  const late = typeof v.lateAfter === "string" && /^\d{2}:\d{2}$/.test(v.lateAfter) ? v.lateAfter : null;
  return {
    devices: arr<MachineConfig["devices"][number]>(v.devices).filter((d) => d && typeof d.sn === "string" && d.sn.trim()),
    pins,
    lateAfter: late,
  };
}

export function stateFrom(value: unknown): MachineState {
  const v = obj(value);
  return {
    devices: obj(v.devices) as MachineState["devices"],
    pending: arr<MachineState["pending"][number]>(v.pending).filter((p) => p && typeof p.sn === "string"),
    names: obj(v.names) as Record<string, string>,
    unmatched: obj(v.unmatched) as MachineState["unmatched"],
    held: arr<Punch>(v.held).filter((p) => p && typeof p.pin === "string" && typeof p.d === "string" && typeof p.t === "string"),
    recent: arr<MachineState["recent"][number]>(v.recent),
    log: arr<MachineState["log"][number]>(v.log),
  };
}

export async function readMachineConfig(admin: Admin): Promise<MachineConfig> {
  const { data } = await admin.from("org_settings").select("value").eq("key", MACHINE_CONFIG_KEY).maybeSingle();
  return configFrom((data as { value?: unknown } | null)?.value);
}
export async function writeMachineConfig(admin: Admin, cfg: MachineConfig): Promise<void> {
  const { error } = await admin.from("org_settings").upsert([{ key: MACHINE_CONFIG_KEY, value: cfg as unknown as Record<string, unknown> }], { onConflict: "key" });
  if (error) throw new Error(error.message);
}
export async function readMachineState(admin: Admin): Promise<MachineState> {
  const { data } = await admin.from("org_settings").select("value").eq("key", MACHINE_STATE_KEY).maybeSingle();
  return stateFrom((data as { value?: unknown } | null)?.value);
}
export async function writeMachineState(admin: Admin, s: MachineState): Promise<void> {
  const { error } = await admin.from("org_settings").upsert([{ key: MACHINE_STATE_KEY, value: s as unknown as Record<string, unknown> }], { onConflict: "key" });
  if (error) throw new Error(error.message);
}

export function supabaseStore(admin: Admin): Store {
  return {
    readConfig: () => readMachineConfig(admin),
    readState: () => readMachineState(admin),
    writeState: (s) => writeMachineState(admin, s),
    async readDays(refs, dates) {
      const out: DayRow[] = [];
      for (let i = 0; i < dates.length; i += 200) {
        const { data, error } = await admin.from("attendance").select("staff_ref, date, check_in, check_out, status, note").in("staff_ref", refs).in("date", dates.slice(i, i + 200));
        if (error) throw new Error(error.message);
        out.push(...((data ?? []) as unknown as DayRow[]));
      }
      return out;
    },
    async writeDays(rows) {
      for (let i = 0; i < rows.length; i += 500) {
        const { error } = await admin.from("attendance").upsert(rows.slice(i, i + 500), { onConflict: "staff_ref,date" });
        if (error) throw new Error(error.message);
      }
    },
  };
}

// ── punches → attendance ──────────────────────────────────────────

/** Writes the punches of matched IDs to the attendance days and holds the
 *  rest in `state` (mutated). Returns how many punches were written / held. */
export async function applyPunches(store: Store, cfg: MachineConfig, state: MachineState, punches: Punch[], sn: string, now: Date): Promise<{ written: number; held: number; skipped: number }> {
  const today = bdDay(now);
  const days = new Map<string, { ref: string; d: string; earliest: string; latest: string }>();
  let written = 0, held = 0, skipped = 0;
  const heldKeys = new Set(state.held.map((p) => `${p.pin}|${p.d}|${p.t}`));
  for (const p of punches) {
    if (!saneDay(p.d, today)) { skipped++; continue; } // a machine clock gone wrong
    const ref = refOfPin(p.pin, cfg);
    if (!ref) {
      const k = `${p.pin}|${p.d}|${p.t}`;
      if (!heldKeys.has(k)) { heldKeys.add(k); state.held.push(p); }
      const u = state.unmatched[p.pin] ?? { count: 0, last: "" };
      const when = `${p.d} ${p.t}`;
      state.unmatched[p.pin] = { count: u.count + 1, last: when > u.last ? when : u.last };
      held++;
      continue;
    }
    const k = `${ref}|${p.d}`;
    const cur = days.get(k);
    if (!cur) days.set(k, { ref, d: p.d, earliest: p.t, latest: p.t });
    else { if (p.t < cur.earliest) cur.earliest = p.t; if (p.t > cur.latest) cur.latest = p.t; }
    written++;
  }
  if (state.held.length > MAX_HELD) state.held = state.held.slice(-MAX_HELD);
  if (days.size) {
    const list = [...days.values()];
    const existing = await store.readDays([...new Set(list.map((x) => x.ref))], [...new Set(list.map((x) => x.d))]);
    const byKey = new Map(existing.map((r) => [`${r.staff_ref}|${String(r.date).slice(0, 10)}`, r]));
    await store.writeDays(list.map((x) => mergeDay(byKey.get(`${x.ref}|${x.d}`) ?? null, x.ref, x.d, x.earliest, x.latest, cfg.lateAfter)));
  }
  // the newest few, for the "did it arrive?" list
  const newest = [...punches].sort((a, b) => (`${a.d} ${a.t}` < `${b.d} ${b.t}` ? 1 : -1)).slice(0, 10);
  state.recent = [...newest.map((p) => ({ at: `${p.d} ${p.t}`, sn, pin: p.pin, ref: refOfPin(p.pin, cfg) })), ...state.recent]
    .filter((r, i, a) => a.findIndex((x) => x.at === r.at && x.pin === r.pin) === i)
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, MAX_RECENT);
  return { written, held, skipped };
}

/** After the admin matched more IDs: write the punches that were held for
 *  them. Mutates `state`; returns how many punches left the hold. */
export async function releaseHeld(store: Store, cfg: MachineConfig, state: MachineState, now: Date): Promise<number> {
  const ready = state.held.filter((p) => refOfPin(p.pin, cfg));
  if (!ready.length) return 0;
  state.held = state.held.filter((p) => !refOfPin(p.pin, cfg));
  for (const pin of Object.keys(state.unmatched)) if (refOfPin(pin, cfg)) delete state.unmatched[pin];
  const keep = state.recent;
  await applyPunches(store, cfg, state, ready, "", now);
  // old punches leaving the hold are not "recent" news; only their match is
  state.recent = keep.map((r) => ({ ...r, ref: refOfPin(r.pin, cfg) }));
  return ready.length;
}

// ── the protocol ──────────────────────────────────────────────────

export type IclockRequest = { method: "GET" | "POST"; path: string; query: URLSearchParams; body: string; ip: string | null };
export type IclockResponse = { status: number; body: string };

/** What the machine is told when it says hello (PUSH 2.x). Realtime = send
 *  each punch at once; TransFlag = attendance + user names only, no
 *  fingerprints, faces or photos; TimeZone 6 = Bangladesh. */
function helloV2(sn: string, stamp: string | undefined): string {
  return [
    `GET OPTION FROM: ${sn}`,
    `ATTLOGStamp=${stamp ?? "None"}`,
    "OPERLOGStamp=9999",
    "ATTPHOTOStamp=9999",
    "ErrorDelay=60",
    "Delay=30",
    "TransTimes=00:00;14:05",
    "TransInterval=1",
    "TransFlag=TransData AttLog\tEnrollUser\tChgUser",
    "TimeZone=6",
    "Realtime=1",
    "Encrypt=None",
    "ServerVer=2.4.1",
    "PushProtVer=2.4.1",
    "",
  ].join("\n");
}

/** The same for firmware that speaks PUSH 3.x. */
function helloV3(sn: string): string {
  return [
    "registry=ok",
    `RegistryCode=${registryCode(sn)}`,
    "ServerVersion=3.1.1",
    "ServerName=ADMS",
    "PushVersion=3.1.1",
    "ErrorDelay=60",
    "RequestDelay=30",
    "TransTimes=00:00;14:05",
    "TransInterval=1",
    "TransTables=User\tTransaction",
    "Realtime=1",
    `SessionID=${registryCode(sn)}`,
    "TimeoutSec=10",
    "",
  ].join("\n");
}

function registryCode(sn: string): string {
  let h = 5381;
  for (const c of sn) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0;
  return `PPD${h.toString(36).toUpperCase()}`;
}

/** A request body as it may be kept for diagnosis: its start only, with
 *  anything that could be a biometric template or a photo cut out. */
function safeBody(body: string): string {
  return body.slice(0, 600).replace(/\b(tmp|template|content|photo|facedata|fpdata)=[^\t\n]*/gi, "$1=[…]").slice(0, 240);
}

/** One request from a machine → our answer. Reads and writes through `store`. */
export async function handleIclock(store: Store, r: IclockRequest, now: Date = new Date()): Promise<IclockResponse> {
  const sn = (r.query.get("SN") ?? r.query.get("sn") ?? "").trim();
  if (!sn || sn.length > 40 || !/^[A-Za-z0-9_-]+$/.test(sn)) return { status: 400, body: "ERROR: no serial number\n" };
  const what = r.path.toLowerCase().replace(/\.(aspx|php|html?)$/, "");
  const table = (r.query.get("table") ?? "").toLowerCase();
  const nowIso = now.toISOString();

  const [cfg, state] = await Promise.all([store.readConfig(), store.readState()]);

  // ── a machine nobody accepted: refuse, and remember that it knocked ──
  if (!cfg.devices.some((d) => sameSn(d.sn, sn))) {
    const p = state.pending.find((x) => sameSn(x.sn, sn));
    if (!p) {
      state.pending = [{ sn, first_seen: nowIso, last_seen: nowIso, ip: r.ip ?? undefined }, ...state.pending].slice(0, MAX_PENDING);
      await store.writeState(state);
    } else if (Date.parse(nowIso) - Date.parse(p.last_seen) > 60_000) {
      p.last_seen = nowIso;
      p.ip = r.ip ?? p.ip;
      await store.writeState(state);
    }
    return { status: 403, body: "ERROR: this machine is not accepted yet\n" };
  }

  const dev = state.devices[sn] ?? (state.devices[sn] = { first_seen: nowIso, last_seen: "" });
  const heartbeat = what === "getrequest" || what === "ping";
  let dirty = false;
  let res: IclockResponse = { status: 200, body: "OK\n" };

  if (what === "cdata" && r.method === "GET") {
    // hello — may come again after every reboot or lost connection
    const ver = r.query.get("pushver") ?? "";
    dev.pushver = ver || dev.pushver;
    res = { status: 200, body: ver.startsWith("3") ? helloV3(sn) : helloV2(sn, dev.stamp) };
    dirty = true;
  } else if (what === "cdata" && r.method === "POST") {
    if (table === "attlog" || table === "rtlog") {
      const punches = table === "attlog" ? parseAttLog(r.body) : parseRtLog(r.body);
      if (punches.length) {
        await applyPunches(store, cfg, state, punches, sn, now);
        dev.punches = (dev.punches ?? 0) + punches.length;
      }
      const stamp = r.query.get("Stamp") ?? r.query.get("stamp");
      if (table === "attlog" && stamp && /^\d+$/.test(stamp)) dev.stamp = stamp;
      res = { status: 200, body: `OK: ${punches.length}\n` };
    } else if (table === "operlog" || table === "tabledata" || table === "user" || table === "userinfo") {
      const names = parseUsers(r.body);
      for (const [pin, name] of Object.entries(names)) state.names[pin] = name;
      const keys = Object.keys(state.names);
      if (keys.length > MAX_NAMES) for (const k of keys.slice(0, keys.length - MAX_NAMES)) delete state.names[k];
      const n = r.body.split(/\r?\n/).filter((l) => l.trim()).length;
      const tablename = (r.query.get("tablename") ?? "").toLowerCase();
      res = { status: 200, body: table === "tabledata" && tablename ? `${tablename}=${n}\n` : `OK: ${n}\n` };
    }
    dirty = true;
  } else if (what === "getrequest") {
    const info = r.query.get("INFO") ?? r.query.get("info");
    if (info && info.slice(0, 200) !== dev.info) { dev.info = info.slice(0, 200); dirty = true; }
  } else if (what === "registry") {
    res = { status: 200, body: `RegistryCode=${registryCode(sn)}\n` };
    dirty = true;
  } else if (what === "push") {
    res = { status: 200, body: helloV3(sn) };
    dirty = true;
  }

  // last seen: on every real message, and once a minute for heartbeats
  if (dirty || !dev.last_seen || Date.parse(nowIso) - Date.parse(dev.last_seen) > 60_000) {
    dev.last_seen = nowIso;
    dev.ip = r.ip ?? dev.ip;
    dirty = true;
  }
  // the request itself, for diagnosis — heartbeats only now and then
  const lastLog = state.log[0];
  const quiet = heartbeat && lastLog && lastLog.p === what && Date.parse(nowIso) - Date.parse(lastLog.at) < 10 * 60_000;
  if (!quiet) {
    state.log = [{ at: nowIso, sn, m: r.method, p: what, q: r.query.toString().slice(0, 220), b: safeBody(r.body), r: res.body.slice(0, 80) }, ...state.log].slice(0, MAX_LOG);
    dirty = true;
  }
  if (dirty) await store.writeState(state);
  return res;
}
