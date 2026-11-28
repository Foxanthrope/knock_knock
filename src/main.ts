import { device } from "@shared/device";
import { loadValues, type SettingsValues } from "@shared/settings";
import { formatHM } from "@shared/datetime";
import { generateXpm2 } from "@busy-app/busy-lib";
import manifest from "./appmeta/manifest.json";

/**
 * Knock Knock: a doorbell for your desk, for when you focus and for when you are away.
 *
 * FOCUS: you are at your desk with headphones on. AWAY: you stepped out. Either way the BUSY Bar tells the room until
 * when, and anyone who comes by leaves their name instead of tapping your shoulder or leaving unseen: they turn the
 * wheel to their name (from your team list), pick how urgent it is, and press START. The choice shows on both displays,
 * so it works from the room (back) and from your empty desk (front). You see who came, when, and how urgent.
 *
 * Owner: wheel sets the length, OK switches FOCUS / AWAY, START begins, BACK ends the session (you are back), OK clears
 * the list, BACK again quits. Visitor: START (or the wheel) to knock, wheel to choose, START or OK to confirm.
 */

const APP = manifest.id;
const STORE_KEY = "knock_state";
const MAX_KNOCKS = 20;
const MAX_TEAM = 24;
const IDLE_MS = 20000; // a visitor who walks away mid-knock: back to the session screen
const THANKS_MS = 5000;
const FLASH_MS = 4000;
const MIN_MINUTES = 5;
const MAX_MINUTES = 240;
const OTHER = "OTHER";
const DEFAULT_TEAM = "Alice, Bob, Chloe, David, Emma";

type Urgency = 0 | 1 | 2;
type Kind = "focus" | "away";
type Mode = "setup" | "session" | "who" | "urgency" | "thanks" | "summary";

interface Knock {
  at: number; // ms since epoch
  who: string;
  urgency: Urgency;
}

// label: on the back, for the visitor; short: on the 72 px front, where about 12 tiny letters fit.
const URGENCY: { label: string; short: string; color: string }[] = [
  { label: "CAN WAIT", short: "LATER", color: "#4CD964FF" },
  { label: "TODAY", short: "TODAY", color: "#FFCC00FF" },
  { label: "URGENT", short: "URGENT", color: "#FF453AFF" },
];

// --- Look -----------------------------------------------------------------------------------------
const WHITE = "#FFFFFFFF";
const DIM = "#FFFFFF99";
const FAINT = "#FFFFFF40";
const BLACK = "#000000FF";
const AMBER = "#FF9F0AFF";
const BLUE = "#3EC6FFFF";
const GREEN = "#4CD964FF";
const RED = "#FF453AFF";

const DOOR_CLOSED = [
  "..########..",
  "..#......#..",
  "..#......#..",
  "..#......#..",
  "..#......#..",
  "..#....#.#..",
  "..#......#..",
  "..#......#..",
  "..#......#..",
  "..#......#..",
  "..#......#..",
  "############",
];
const DOOR_OPEN = [
  "..########..",
  "..##.....#..",
  "..#.##...#..",
  "..#..##..#..",
  "..#..##..#..",
  "..#.###..#..",
  "..#..##..#..",
  "..#..##..#..",
  "..#..##..#..",
  "..#..#...#..",
  "..#.#....#..",
  "############",
];

const iconCache: Record<string, string> = {};
function icon(grid: string[], color: string): string {
  const key = `${grid === DOOR_OPEN ? "o" : "c"}${color}`;
  if (!iconCache[key]) iconCache[key] = generateXpm2({ palette: { "#": color.slice(0, 7), ".": "none" }, grid });
  return iconCache[key];
}

/** Letters the BUSY Bar's fonts can draw: accents are dropped (Chloé -> Chloe), anything else becomes "?". */
function ascii(s: string, max: number): string {
  const from = "àáâäãåçèéêëìíîïñòóôöõùúûüýÿÀÁÂÄÃÅÇÈÉÊËÌÍÎÏÑÒÓÔÖÕÙÚÛÜÝłŁøØšŠžŽčČćĆńŃśŚźŹżŻ";
  const to = "aaaaaaceeeeiiiinooooouuuuyyAAAAAACEEEEIIIINOOOOOUUUUYlLoOsSzZcCcCnNsSzZzZ";
  let out = "";
  for (let i = 0; i < s.length && out.length < max; i++) {
    const ch = s.charAt(i);
    const k = from.indexOf(ch);
    const c = s.charCodeAt(i);
    out += k >= 0 ? to.charAt(k) : c >= 32 && c < 127 ? ch : "?";
  }
  return out;
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "S"}`;
}

/** "Alice, Bob,  chloé" -> ["ALICE", "BOB", "CHLOE"], without empties or doubles. */
function parseTeam(raw: string): string[] {
  const out: string[] = [];
  for (const part of raw.split(/[,;\n]/)) {
    // Letters the fonts lack are dropped (not shown as "?"); a name with nothing left is skipped.
    const name = ascii(part.trim(), 40).replace(/\?/g, "").replace(/\s+/g, " ").trim().slice(0, 20).trim().toUpperCase();
    if (name && out.indexOf(name) < 0 && name !== OTHER) out.push(name);
    if (out.length >= MAX_TEAM) break;
  }
  return out;
}

// --- State ------------------------------------------------------------------------------------------
interface State {
  mode: Mode;
  kind: Kind;
  minutes: number;
  endAt: number; // session end, ms since epoch; 0 when no session
  knocks: Knock[];
  team: string[]; // the names a visitor can pick, OTHER added at the end
  who: number; // index in team while knocking
  pick: Urgency;
  view: number; // which knock the summary shows
  flash: boolean;
  name: string;
  urgentAlert: boolean;
  showCount: boolean;
  showNames: boolean; // the visitors' names and urgency on the back, for the room and for you when you walk back in
}

const state: State = {
  mode: "setup",
  kind: "focus",
  minutes: 25,
  endAt: 0,
  knocks: [],
  team: [OTHER],
  who: 0,
  pick: 0,
  view: 0,
  flash: false,
  name: "",
  urgentAlert: true,
  showCount: true,
  showNames: true,
};

function maxUrgency(): Urgency | -1 {
  let top: Urgency | -1 = -1;
  for (const k of state.knocks) if (k.urgency > top) top = k.urgency;
  return top;
}

const overdue = () => state.endAt > 0 && Date.now() >= state.endAt;

/** The session and the knocks are kept, so a session survives the app being closed by mistake. */
function save(): void {
  try {
    localStorage.setItem(
      STORE_KEY,
      JSON.stringify({ m: state.minutes, t: state.kind, e: state.endAt, live: state.mode !== "summary" && state.mode !== "setup", k: state.knocks }),
    );
  } catch {
    // storage is a convenience: the app works without it
  }
}

function restore(): boolean {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return false;
    const s = JSON.parse(raw) as { m?: unknown; t?: unknown; e?: unknown; live?: unknown; k?: unknown };
    if (typeof s.m === "number" && s.m >= MIN_MINUTES && s.m <= MAX_MINUTES) state.minutes = s.m;
    if (s.t === "away" || s.t === "focus") state.kind = s.t;
    if (Array.isArray(s.k)) {
      state.knocks = (s.k as Knock[])
        .filter((k) => k && typeof k.at === "number" && typeof k.who === "string" && (k.urgency === 0 || k.urgency === 1 || k.urgency === 2))
        .slice(-MAX_KNOCKS);
    }
    const endAt = typeof s.e === "number" ? s.e : 0;
    if (s.live === true && endAt > 0) {
      state.endAt = endAt;
      // An away session waits for you even past its time; a focus session that ran out shows its summary.
      state.mode = state.kind === "away" || endAt > Date.now() ? "session" : "summary";
    } else if (state.knocks.length > 0) {
      state.mode = "summary";
    }
    return true;
  } catch {
    return false; // a damaged store starts fresh
  }
}

// --- Elements ---------------------------------------------------------------------------------------
type El = Record<string, unknown> & { id: string; type: string };

/** A text element; with a width, a text too long for it scrolls (a long first name on the 72 px front). */
const text = (id: string, t: string, font: string, color: string, x: number, y: number, align: string, width?: number): El => {
  // z_index 1: a text stays above the boxes behind it, even when only a box is redrawn (the list highlight).
  const e: El = { id, type: "text", text: t || " ", font, color, x, y, align, z_index: 1 };
  if (width) {
    e.width = width;
    e.scroll_rate = 400;
    e.scroll_start_delay = 1000;
    e.scroll_repeat_delay = 1500;
  }
  return e;
};

const rect = (id: string, x: number, y: number, w: number, h: number, fill: string, border?: string): El => ({
  id,
  type: "rectangle",
  x,
  y,
  width: w,
  height: h,
  fill: "solid",
  fill_colors: [fill],
  border_width: border ? 1 : 0,
  border_color: border ?? fill,
  align: "top_left",
  z_index: 0,
});

function front(): El[] {
  const els: El[] = [];
  const n = state.knocks.length;
  const top = maxUrgency();
  const accent = state.kind === "away" ? BLUE : AMBER;
  // The second line scrolls when it is longer than the space left of the summary dots.
  const at = (title: El, sub: string, color: string) => {
    els.push(title);
    els.push(text("f_sub", sub, "tiny", color, 17, 10, "top_left", 51));
  };
  switch (state.mode) {
    case "setup":
      els.push({ id: "f_icon", type: "xpmbitmap", data: icon(DOOR_OPEN, GREEN), x: 2, y: 2, align: "top_left" });
      at(text("f_title", `${state.kind === "away" ? "AWAY" : "FOCUS"} ${state.minutes}M`, "small", WHITE, 17, 0, "top_left"), state.kind === "away" ? "OK: FOCUS" : "OK: AWAY", DIM);
      break;
    case "session":
    case "who":
    case "urgency":
    case "thanks": {
      els.push({ id: "f_icon", type: "xpmbitmap", data: icon(DOOR_CLOSED, state.flash ? RED : accent), x: 2, y: 2, align: "top_left" });
      const title: El = overdue()
        ? text("f_title", "BACK SOON", "small", state.flash ? RED : WHITE, 17, 0, "top_left")
        : {
            id: "f_title",
            type: "countdown",
            timestamp: String(Math.floor(state.endAt / 1000)),
            direction: "time_left",
            show_hours: "when_non_zero",
            font: "small",
            color: state.flash ? RED : WHITE,
            x: 17,
            y: 0,
            align: "top_left",
          };
      if (state.flash) at(title, "URGENT KNOCK", RED);
      else if (state.mode === "who") at(title, `> ${state.team[state.who]}`, WHITE);
      else if (state.mode === "urgency") at(title, `> ${URGENCY[state.pick].short}`, URGENCY[state.pick].color);
      else if (state.mode === "thanks") at(title, "THANKS!", GREEN);
      else if (state.showCount && n > 0) at(title, plural(n, "KNOCK"), top >= 0 ? URGENCY[top].color : DIM);
      else at(title, overdue() ? "START: KNOCK" : `${state.kind === "away" ? "BACK" : "UNTIL"} ${formatHM(new Date(state.endAt))}`, DIM);
      break;
    }
    case "summary": {
      els.push({ id: "f_icon", type: "xpmbitmap", data: icon(DOOR_OPEN, GREEN), x: 2, y: 2, align: "top_left" });
      if (n === 0) at(text("f_title", "NO KNOCKS", "small", WHITE, 17, 0, "top_left"), "OK: NEW", DIM);
      else {
        const k = state.knocks[Math.min(state.view, n - 1)];
        at(text("f_title", plural(n, "KNOCK"), "small", WHITE, 17, 0, "top_left"), `${k.who} ${formatHM(new Date(k.at))}`, URGENCY[k.urgency].color);
      }
      break;
    }
  }
  // Summary: one dot per knock (the one shown lit), at most 5.
  if (state.mode === "summary" && n > 1) {
    const dots = Math.min(n, 5);
    const first = Math.max(0, Math.min(state.view - 2, n - dots));
    const y0 = Math.floor((16 - (dots * 3 - 1)) / 2);
    for (let i = 0; i < dots; i++) {
      const k = state.knocks[first + i];
      els.push(rect(`f_dot${i}`, 69, y0 + i * 3, 2, 2, first + i === state.view ? URGENCY[k.urgency].color : FAINT));
    }
  }
  return els;
}

/** A list of up to 4 rows with the chosen one highlighted, scrolled so the choice stays visible. */
/** Index into a ring of n items; works for any delta, even a fast backward spin bigger than n. */
function wrap(i: number, n: number): number {
  return ((i % n) + n) % n;
}

function list(els: El[], items: string[], chosen: number): void {
  const rows = Math.min(4, items.length);
  const first = Math.max(0, Math.min(chosen - 1, items.length - rows));
  for (let r = 0; r < 4; r++) {
    const i = first + r;
    const y = 21 + r * 12;
    if (r >= rows) continue;
    const on = i === chosen;
    els.push(rect(`b_row${r}`, 24, y, 100, 11, on ? WHITE : BLACK, on ? undefined : FAINT));
    els.push(text(`b_rtx${r}`, items[i], "small", on ? BLACK : DIM, 74, y + 5, "center"));
  }
  if (first > 0) els.push(text("b_up", "^", "tiny", DIM, 132, 22, "center"));
  if (first + rows < items.length) els.push(text("b_dn", "v", "tiny", DIM, 132, 52, "center"));
}

/** The back display faces the room. Its right 12 px are the firmware's status bar: content stays left of x = 148. */
function back(): El[] {
  const els: El[] = [];
  const cx = 74;
  const time = formatHM(new Date(state.endAt));
  const away = state.kind === "away";
  switch (state.mode) {
    case "summary":
      if (state.showNames && state.knocks.length > 0) {
        // Who came while you were away or focused: name, time, urgency, in order. The wheel moves the ">" marker
        // here and the knock shown on the front together.
        const n = state.knocks.length;
        els.push(text("b_l1", "AVAILABLE", "bold", WHITE, cx, 7, "center"));
        els.push(text("b_l2", `${plural(n, "knock").toLowerCase()} ${away ? "while away" : "during focus"}`, "small", DIM, cx, 19, "center"));
        els.push(rect("b_rule", 6, 26, 136, 1, FAINT));
        const rows = Math.min(4, n);
        const first = Math.max(0, Math.min(state.view - 1, n - rows));
        for (let r = 0; r < rows; r++) {
          const i = first + r;
          const k = state.knocks[i];
          const y = 30 + r * 11;
          const on = i === state.view;
          els.push(text(`b_km${r}`, on ? ">" : " ", "small", WHITE, 2, y, "top_left"));
          els.push(text(`b_kn${r}`, k.who, "small", on ? WHITE : DIM, 10, y, "top_left", 56));
          els.push(text(`b_kt${r}`, formatHM(new Date(k.at)), "small", on ? WHITE : DIM, 70, y, "top_left"));
          els.push(text(`b_ku${r}`, URGENCY[k.urgency].short, "small", k.urgency === 2 || on ? WHITE : DIM, 102, y, "top_left"));
          if (k.urgency === 2) els.push(rect(`b_kb${r}`, 99, y - 1, 40, 11, BLACK, WHITE));
        }
        if (first > 0) els.push(text("b_up", "^", "tiny", DIM, 144, 31, "center"));
        if (first + rows < n) els.push(text("b_dn", "v", "tiny", DIM, 144, 70, "center"));
        break;
      }
      els.push(text("b_l1", "AVAILABLE", "bold", WHITE, cx, 30, "center"));
      els.push(text("b_l2", "Come on in", "small", DIM, cx, 48, "center"));
      break;
    case "setup":
      els.push(text("b_l1", "AVAILABLE", "bold", WHITE, cx, 30, "center"));
      els.push(text("b_l2", "Come on in", "small", DIM, cx, 48, "center"));
      break;
    case "session": {
      const who = state.name ? ascii(state.name, 16).toUpperCase() : away ? "AWAY" : "IN FOCUS";
      let line2 = overdue() ? "back soon" : away ? `back at ${time}` : `until ${time}`;
      if (state.name) line2 = `${away ? "is away" : "is focusing"}, ${line2}`;
      if (state.showNames && state.knocks.length > 0) {
        // Compact header, then who already came: the most urgent first, then the oldest.
        els.push(text("b_l1", who, "bold", WHITE, cx, 7, "center"));
        els.push(text("b_l2", line2, "small", DIM, cx, 19, "center"));
        els.push(text("b_l3", away ? "START: leave your name" : "START: knock", "small", WHITE, cx, 30, "center"));
        els.push(rect("b_rule", 14, 37, 120, 1, FAINT));
        const sorted = state.knocks.slice().sort((a, b) => b.urgency - a.urgency || a.at - b.at);
        const more = sorted.length > 3 ? sorted.length - 2 : 0;
        const rows = more > 0 ? sorted.slice(0, 2) : sorted;
        rows.forEach((k, r) => {
          const y = 41 + r * 11;
          els.push(text(`b_kn${r}`, k.who, "small", WHITE, 16, y, "top_left", 80));
          els.push(text(`b_ku${r}`, URGENCY[k.urgency].short, "small", k.urgency === 2 ? WHITE : DIM, 102, y, "top_left"));
          if (k.urgency === 2) els.push(rect(`b_kb${r}`, 99, y - 1, 40, 11, BLACK, WHITE)); // a frame marks urgent
        });
        if (more > 0) els.push(text("b_kn2", `+${more} more`, "small", DIM, 16, 63, "top_left"));
      } else {
        els.push(text("b_l1", who, "bold", WHITE, cx, 9, "center"));
        els.push(text("b_l2", line2, "small", DIM, cx, 23, "center"));
        els.push(rect("b_rule", 24, 33, 100, 1, FAINT));
        els.push(text("b_l3", "Press START", "bold", WHITE, cx, 48, "center"));
        els.push(text("b_l4", away ? "to leave your name" : "to knock", "small", DIM, cx, 62, "center"));
      }
      break;
    }
    case "who":
      els.push(text("b_l1", "WHO ARE YOU?", "bold", WHITE, cx, 8, "center"));
      list(els, state.team, state.who);
      els.push(text("b_l4", "WHEEL: CHOOSE  START: OK", "tiny", FAINT, cx, 73, "center"));
      break;
    case "urgency":
      els.push(text("b_l1", "HOW URGENT?", "bold", WHITE, cx, 8, "center"));
      list(els, URGENCY.map((u) => u.label), state.pick);
      els.push(text("b_l4", "WHEEL: CHOOSE  START: SEND", "tiny", FAINT, cx, 73, "center"));
      break;
    case "thanks": {
      const last = state.knocks[state.knocks.length - 1];
      const who = last && last.who !== OTHER ? last.who : "";
      let line = away ? "I'll see it when I'm back." : `I'll come by after ${time}.`;
      if (last && last.urgency === 2) line = "Marked urgent.";
      if (who.length > 12) {
        // "THANKS, <long name>!" would not fit the 148 px in bold: the name gets its own line.
        els.push(text("b_l1", "THANKS!", "bold", WHITE, cx, 16, "center"));
        els.push(text("b_l3", who, "bold", WHITE, cx, 32, "center"));
        els.push(text("b_l2", line, "small", DIM, cx, 50, "center"));
      } else {
        els.push(text("b_l1", who ? `THANKS, ${who}!` : "THANKS!", "bold", WHITE, cx, 24, "center"));
        els.push(text("b_l2", line, "small", DIM, cx, 42, "center"));
      }
      break;
    }
  }
  for (const e of els) e.display = "back";
  return els;
}

// --- Drawing: only what changed --------------------------------------------------------------------
const shown: Record<string, string> = {}; // id -> the JSON last sent
const shownType: Record<string, string> = {};
let drawing = false;
let pending = false;

async function draw(): Promise<void> {
  if (drawing) {
    pending = true; // one request in flight; the latest state is drawn next
    return;
  }
  drawing = true;
  try {
    do {
      pending = false;
      const els = [...front(), ...back()];
      const next: Record<string, string> = {};
      const changed: El[] = [];
      const gone: string[] = [];
      for (const e of els) {
        const json = JSON.stringify(e);
        next[e.id] = json;
        if (shownType[e.id] !== undefined && shownType[e.id] !== e.type) gone.push(e.id); // a type cannot change in place
        if (shown[e.id] !== json) changed.push(e);
      }
      for (const id in shown) if (next[id] === undefined) gone.push(id);
      if (gone.length > 0) {
        await device.DisplayClear({ application_name: APP, element_ids: gone } as never);
        for (const id of gone) {
          delete shown[id];
          delete shownType[id];
        }
      }
      if (changed.length > 0) {
        await device.DisplayDraw({ application_name: APP, priority: 50, elements: changed } as never);
        for (const e of changed) {
          shown[e.id] = next[e.id];
          shownType[e.id] = e.type;
        }
      }
    } while (pending);
  } finally {
    drawing = false;
  }
}

// --- App --------------------------------------------------------------------------------------------
function main(): void {
  const report = (err: unknown) => console.error(`${APP}: ${err instanceof Error ? err.message : String(err)}`);
  let stopped = false;
  let endTimer: ReturnType<typeof setTimeout> | null = null;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let flashTimer: ReturnType<typeof setTimeout> | null = null;

  const redraw = () => {
    if (!stopped) void draw().catch(report);
  };
  const clear = (t: ReturnType<typeof setTimeout> | null) => {
    if (t !== null) clearTimeout(t);
    return null;
  };

  const toSummary = () => {
    endTimer = clear(endTimer);
    idleTimer = clear(idleTimer);
    state.mode = "summary";
    state.view = 0;
    state.endAt = Math.min(state.endAt, Date.now());
    save();
    redraw();
  };

  /** At the end of its time a focus session shows its summary; an away session switches to "back soon" and waits. */
  const armEnd = () => {
    endTimer = clear(endTimer);
    const left = state.endAt - Date.now();
    const onEnd = () => {
      endTimer = null;
      if (state.kind === "focus") toSummary();
      else redraw();
    };
    if (left <= 0) onEnd();
    else endTimer = setTimeout(onEnd, left);
  };

  const startSession = () => {
    state.knocks = [];
    state.endAt = Date.now() + state.minutes * 60000;
    state.mode = "session";
    state.flash = false;
    save();
    armEnd();
    redraw();
  };

  const toSession = () => {
    idleTimer = clear(idleTimer);
    if (state.mode === "who" || state.mode === "urgency" || state.mode === "thanks") state.mode = "session";
    redraw();
  };

  const touch = () => {
    idleTimer = clear(idleTimer);
    idleTimer = setTimeout(toSession, IDLE_MS);
  };

  const beginKnock = () => {
    state.who = state.team.length - 1; // OTHER, until the wheel moves
    state.pick = 0;
    if (state.team.length > 1) {
      state.who = 0;
      state.mode = "who";
    } else state.mode = "urgency";
    touch();
    redraw();
  };

  const sendKnock = () => {
    state.knocks.push({ at: Date.now(), who: state.team[state.who], urgency: state.pick });
    if (state.knocks.length > MAX_KNOCKS) state.knocks.shift();
    save();
    state.mode = "thanks";
    idleTimer = clear(idleTimer);
    idleTimer = setTimeout(toSession, THANKS_MS);
    if (state.pick === 2 && state.urgentAlert) {
      state.flash = true;
      flashTimer = clear(flashTimer);
      flashTimer = setTimeout(() => {
        flashTimer = null;
        state.flash = false;
        redraw();
      }, FLASH_MS);
    }
    redraw();
  };

  const quit = () => {
    stopped = true;
    endTimer = clear(endTimer);
    idleTimer = clear(idleTimer);
    flashTimer = clear(flashTimer);
    void device.DisplayClear({ application_name: APP } as never).catch(report);
    setTimeout(unbind, 0);
  };

  const hadState = restore();
  void loadValues()
    .then((values) => {
      const v: SettingsValues = values ?? {};
      state.name = typeof v.name === "string" ? v.name.trim() : "";
      state.urgentAlert = v.urgent_alert !== false;
      state.showCount = v.show_count !== false;
      state.showNames = v.show_names !== false;
      state.team = [...parseTeam(typeof v.team === "string" ? v.team : DEFAULT_TEAM), OTHER];
      // The settings' length is the default; once you have picked one, the last length you used wins.
      if (!hadState && typeof v.minutes === "number") state.minutes = Math.max(MIN_MINUTES, Math.min(MAX_MINUTES, v.minutes));
      if (state.mode === "session") armEnd();
      redraw();
    })
    .catch(report);

  const unbind = listen("input", (event) => {
    if (stopped) return;
    const isShort = "action" in event && event.action === "short";
    const tap = isShort && (event.key === "start" || event.key === "ok");
    switch (state.mode) {
      case "setup":
        if (event.key === "encoder") {
          state.minutes = Math.max(MIN_MINUTES, Math.min(MAX_MINUTES, state.minutes + event.delta * 5));
          redraw();
        } else if (event.key === "ok" && isShort) {
          state.kind = state.kind === "focus" ? "away" : "focus";
          redraw();
        } else if (event.key === "start" && isShort) startSession();
        else if (event.key === "back" && isShort) quit();
        break;
      case "session":
        if (tap || event.key === "encoder") beginKnock(); // a visitor who turns the wheel first is welcome too
        else if (event.key === "back" && isShort) toSummary(); // you are back, or done
        break;
      case "who":
        if (event.key === "encoder") {
          const n = state.team.length;
          state.who = wrap(state.who + event.delta, n);
          touch();
          redraw();
        } else if (tap) {
          state.mode = "urgency";
          touch();
          redraw();
        } else if (event.key === "back" && isShort) toSession();
        break;
      case "urgency":
        if (event.key === "encoder") {
          state.pick = wrap(state.pick + event.delta, URGENCY.length) as Urgency;
          touch();
          redraw();
        } else if (tap) sendKnock();
        else if (event.key === "back" && isShort) toSession();
        break;
      case "thanks":
        if (event.key === "back" && isShort) toSession();
        break;
      case "summary":
        if (event.key === "encoder" && state.knocks.length > 1) {
          const n = state.knocks.length;
          state.view = wrap(state.view + event.delta, n);
          redraw();
        } else if (event.key === "ok" && isShort) {
          state.knocks = [];
          state.endAt = 0;
          state.mode = "setup";
          save();
          redraw();
        } else if (event.key === "start" && isShort) startSession();
        else if (event.key === "back" && isShort) quit();
        break;
    }
  });
}

main();
