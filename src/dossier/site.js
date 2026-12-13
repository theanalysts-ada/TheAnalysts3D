// Chapters of the scrolling site shown as dossier pages, with the site's own text, styles and
// chart scripts (copied by scripts/sync-site.mjs). The site stays the single source of the story.
import { state, setBet } from "../story/state.js";

const PLOTLY = "https://cdn.plot.ly/plotly-basic-2.35.2.min.js";
// Chart scripts of each chapter (the site's assets/js files).
const SCRIPTS = {
  bet: ["story"], scene: ["crime"], suspects: [], risk: ["risk"], news: ["news"], crowd: ["crowd"], experiment: ["experiment"],
  "act-verdict": ["verdict"], lineup: ["verdict"], stopped: ["crime", "verdict"], witness: ["verdict"],
  costs: ["costs"], verdict: ["story"],
};

// The crowd chapter is read in two steps: the interrogation ends with the hangover after quiet
// spikes, and the ticker mix-up is opened later, when the phone rings (06:30).
const PARTS = {
  crowd: { chapter: "crowd", until: "The experiment" },
  experiment: { chapter: "crowd", from: "The experiment", clock: "06:30 · Interrogation n°3 · The crowd · The mix-up", title: "A wrong number" },
};
function cut(sheet, part) {
  const section = sheet.querySelector("section");
  const blocks = [...section.children];
  const at = blocks.findIndex(el => el.textContent.trim().startsWith(part.until || part.from));
  if (part.until) blocks.slice(at).forEach(el => el.remove());
  else {
    blocks.slice(0, at).filter(el => !el.matches(".clock, h2")).forEach(el => el.remove());
    section.querySelector(".clock").textContent = part.clock;
    section.querySelector("h2").textContent = part.title;
  }
}

const text = path => fetch(path, { cache: "no-cache" }).then(response => {
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.text();
});
const once = new Map();
const cached = (key, make) => { if (!once.has(key)) once.set(key, make()); return once.get(key); };

function addScript(src) {
  return new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement("script"), { src, onload: resolve, onerror: () => reject(new Error(src)) });
    document.head.append(script);
  });
}

// Styles, Plotly and the site's chart helpers (NightHeist), loaded when the first chapter opens.
function ready() {
  return cached("ready", async () => {
    document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href: "site/story.css" }));
    await Promise.all([addScript(PLOTLY), addScript("site/js/style.js")]);
    const NH = window.NightHeist;
    NH.dataUrl = path => `data/${path}`;
    // The charts are printed on paper: dark ink, the darker series colours, light hover labels.
    Object.assign(NH.colors, INK);
    const layout = NH.layout;
    const axis = { gridcolor: INK.grid, zerolinecolor: "rgba(28, 26, 23, .35)", linecolor: "rgba(28, 26, 23, .3)", tickfont: { color: INK.muted } };
    NH.layout = (extra = {}) => ({
      ...layout(extra),
      font: { family: "Inter, system-ui, sans-serif", size: 14, color: INK.ink, ...(extra.font || {}) },
      hoverlabel: { bgcolor: "#fbf8f1", bordercolor: INK.neutral, font: { family: "IBM Plex Mono, monospace", size: 13, color: INK.ink } },
      xaxis: { automargin: true, ...axis, ...(extra.xaxis || {}) },
      yaxis: { automargin: true, ...axis, ...(extra.yaxis || {}) },
    });
    // The sheet is on screen as soon as it is mounted: draw at the next frame.
    NH.whenVisible = (el, draw) => { if (el) requestAnimationFrame(() => draw(el)); };
    return NH;
  });
}

const sections = () => cached("sections", () => text("site/sections.json").then(JSON.parse));

// The site's scripts wait for DOMContentLoaded, which has long passed here: they get a document
// that runs those listeners at once, and is the real document for everything else.
const doc = new Proxy(document, {
  get(target, key) {
    if (key === "addEventListener") {
      return (type, listener, options) => (type === "DOMContentLoaded" ? listener() : target.addEventListener(type, listener, options));
    }
    const value = target[key];
    return typeof value === "function" ? value.bind(target) : value;
  },
});
// Colours written in the chart scripts themselves, for a dark page, and their paper version.
const INK = { night: "#2b4c9a", day: "#8a4f00", neutral: "#6b665c", stamp: "#b03a2e", ink: "#1c1a17", muted: "#5a544a", grid: "rgba(28, 26, 23, .1)" };
const ON_PAPER = [["#7399EE", INK.night], ["#D08A1C", INK.day], ["#0A0F1C", "#f1ebde"], ["rgba(201, 196, 186, 0.45)", "rgba(107, 102, 92, 0.3)"], ["rgba(201, 196, 186, 0.85)", "rgba(107, 102, 92, 0.6)"]];
async function run(name) {
  const source = await cached(`js:${name}`, () => text(`site/js/${name}.js`));
  const code = ON_PAPER.reduce((js, [dark, paper]) => js.split(dark).join(paper), source);
  new Function("document", code)(doc);
}

export function siteSheet(id) {
  const sheet = document.createElement("article");
  sheet.className = "paper site-sheet";
  sheet.setAttribute("aria-busy", "true");
  // Called once the sheet is in the page: the scripts look their elements up by id.
  sheet.mount = async () => {
    const [NH, { sections: html }] = await Promise.all([ready(), sections()]);
    const part = PARTS[id];
    sheet.innerHTML = html[part?.chapter || id] ?? `<p class="chart-fallback">This chapter is missing: ${id}.</p>`;
    if (part) cut(sheet, part);
    sheet.removeAttribute("aria-busy");
    for (const name of SCRIPTS[id] || []) await run(name);
    connect(sheet, NH, html);
  };
  return sheet;
}

// What the office adds to a chapter: the bet moves the envelopes on the desk, the verdict recalls it,
// and the red threads of the verdict board are drawn.
function connect(sheet, NH, html) {
  const bets = [...sheet.querySelectorAll("#bet-buttons button")];
  bets.forEach(button => button.addEventListener("click", () => setBet(button.dataset.choice)));
  if (state.bet) bets.find(b => b.dataset.choice === state.bet && b.getAttribute("aria-pressed") !== "true")?.click();
  NH.bet = state.bet;
  if (state.bet) sheet.querySelectorAll("[data-bet-callback]").forEach(el => { el.textContent = el.dataset[state.bet]; });
  const board = sheet.querySelector("#verdict-board");
  if (board) drawThreads(board);
  const file = sheet.querySelector("#file-board");
  if (file) stampFile(file, html);
}

// The case file (06:59): each suspect gets the stamp its interrogation ended with, then the file is closed.
function stampFile(file, html) {
  const ended = id => {
    const chapter = document.createElement("div");
    chapter.innerHTML = html[id] || "";
    return chapter.querySelector(".chapter > .stamp")?.textContent.trim();
  };
  const cards = [...file.querySelectorAll(".suspect-card")];
  const stamps = ["risk", "news", "crowd"].map((id, i) => {
    const stamp = Object.assign(document.createElement("span"), { className: "stamp stamp--verdict card-stamp", textContent: ended(id) || "" });
    cards[i]?.append(stamp);
    return stamp;
  });
  file.classList.add("is-waiting");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const later = (ms, then) => (still ? then() : setTimeout(then, ms));
  stamps.forEach((stamp, i) => later(900 + i * 900, () => stamp.classList.add("is-down")));
  later(900 + stamps.length * 900 + 1400, () => file.classList.remove("is-waiting"));
}

// Same drawing as the site's night.js: a sagging string from the top of one card to another.
function drawThreads(board) {
  const svg = board.querySelector("svg.threads");
  const pairs = JSON.parse(board.dataset.threads || "[]");
  const draw = () => {
    const box = board.getBoundingClientRect();
    const pin = el => { const r = el.getBoundingClientRect(); return [r.left - box.left + r.width / 2, r.top - box.top + 6]; };
    svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
    svg.replaceChildren(...pairs.map(([from, to]) => {
      const a = board.querySelector(`[data-card="${from}"]`);
      const b = board.querySelector(`[data-card="${to}"]`);
      if (!a || !b) return document.createComment("");
      const [x1, y1] = pin(a);
      const [x2, y2] = pin(b);
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", `M${x1},${y1} Q${(x1 + x2) / 2},${Math.max(y1, y2) + 30 + Math.abs(x2 - x1) * .08} ${x2},${y2}`);
      path.setAttribute("pathLength", "1");
      path.setAttribute("class", "thread");
      return path;
    }));
  };
  draw();
  new ResizeObserver(draw).observe(board);
  setTimeout(() => board.classList.add("is-drawn"), 300);
}

// Free the charts of a page that is replaced.
export function unmount(container) {
  container.querySelectorAll(".js-plotly-plot").forEach(el => window.Plotly?.purge(el));
}
