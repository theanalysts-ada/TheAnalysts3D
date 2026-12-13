// Interactive charts of the dossiers, ported from the scrolling site's Plotly charts
// (assets/js/crime.js) to small SVG drawings on paper. Data files are copies of the site's
// docs/assets/data/crime/*.json, loaded when a dossier page opens.
import { el, rich } from "./dom.js";

const NS = "http://www.w3.org/2000/svg";
const W = 600;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const files = new Map();

export function getData(path) {
  if (!files.has(path)) {
    files.set(path, fetch(`data/${path}`, { cache: "no-cache" }).then(response => {
      if (!response.ok) throw new Error(`data/${path}: ${response.status}`);
      return response.json();
    }).catch(error => { files.delete(path); throw error; }));
  }
  return files.get(path);
}

function svg(tag, attrs = {}, children = []) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}
function scale(d0, d1, r0, r1) { return v => r0 + ((v - d0) / (d1 - d0 || 1)) * (r1 - r0); }
function niceStep(range, most = 6) {
  return [.05, .1, .2, .25, .5, 1, 2, 5, 10, 20, 25, 50, 100].find(s => range / s <= most) || 100;
}
function linearTicks(lo, hi) {
  const step = niceStep(hi - lo);
  const ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) ticks.push(+v.toFixed(4));
  return ticks;
}
const day = time => new Date(time).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
function dateTicks(t0, t1) {
  const years = (t1 - t0) / 3.156e10;
  const ticks = [];
  if (years < 1) {
    const d = new Date(t0);
    for (let m = d.getUTCMonth() + 1; ; m += 1) {
      const t = Date.UTC(d.getUTCFullYear(), m, 1);
      if (t > t1) break;
      ticks.push([t, new Date(t).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })]);
    }
    return ticks;
  }
  const step = years > 12 ? 5 : years > 5 ? 2 : 1;
  for (let y = Math.ceil(new Date(t0).getUTCFullYear() / step) * step; Date.UTC(y, 0, 1) <= t1; y += step) {
    if (Date.UTC(y, 0, 1) >= t0) ticks.push([Date.UTC(y, 0, 1), String(y)]);
  }
  return ticks;
}

function chartBox(label, height) {
  const box = svg("svg", { viewBox: `0 0 ${W} ${height}`, class: "chart-svg", role: "img", "aria-label": label });
  return box;
}
function readout(hint) {
  const p = el("p", "chart-readout", [hint]);
  p.setAttribute("aria-hidden", "true");
  p.dataset.hint = hint;
  return p;
}
function loading(host) {
  host.replaceChildren(el("p", "chart-loading", ["Loading the exhibit…"]));
}
function failed(host, error) {
  console.error(error);
  host.replaceChildren(el("p", "chart-loading", ["This chart could not be loaded."]));
}
function legendButtons(series, onToggle) {
  const group = el("div", "chart-legend");
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "Show or hide a line");
  for (const s of series) {
    const button = el("button", `legend-item legend-item--${s.tone}${s.dash ? " legend-item--dash" : ""}`, [el("span", "legend-swatch"), s.name]);
    button.type = "button";
    button.setAttribute("aria-pressed", "true");
    button.addEventListener("click", () => {
      const on = button.getAttribute("aria-pressed") !== "true";
      button.setAttribute("aria-pressed", String(on));
      onToggle(s, on);
    });
    group.append(button);
  }
  return group;
}
export function toggleGroup(label, options, active, onPick) {
  const group = el("div", "paper-toggles");
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", label);
  const buttons = options.map(([key, text]) => {
    const button = el("button", "paper-toggle", [text]);
    button.type = "button";
    button.setAttribute("aria-pressed", String(key === active));
    button.addEventListener("click", () => {
      buttons.forEach(b => b.setAttribute("aria-pressed", String(b === button)));
      onPick(key);
    });
    return button;
  });
  group.append(...buttons);
  return group;
}

/* Lines over time. series: [{ name, tone, values, dash, hidden }]. `count` draws only the first
   points (used by the crash replay); the axes always cover the whole data. */
function drawLines(host, info, opts) {
  const { dates, series, log = false, format, height = 300, annotations = [], baseline = null, count = dates.length, label } = opts;
  const times = opts.times || dates.map(d => Date.parse(d));
  const m = { l: 54, r: 14, t: 26, b: 30 };
  const values = series.flatMap(s => s.values);
  let lo = Math.min(...values), hi = Math.max(...values);
  if (baseline !== null) { lo = Math.min(lo, baseline); hi = Math.max(hi, baseline); }
  const pad = (hi - lo) * .04;
  const f = log ? Math.log10 : v => v;
  if (!log) { lo -= pad; hi += pad; }
  const x = scale(times[0], times.at(-1), m.l, W - m.r);
  const yf = scale(f(lo), f(hi), height - m.b, m.t);
  const y = v => yf(f(v));
  const box = chartBox(label, height);
  const yTicks = log ? opts.ticks.filter(v => v >= lo && v <= hi) : linearTicks(lo, hi);
  for (const v of yTicks) {
    box.append(svg("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: "grid" }),
      svg("text", { x: m.l - 8, y: y(v) + 4, class: "tick", "text-anchor": "end" }, [format(v)]));
  }
  for (const [t, text] of dateTicks(times[0], times.at(-1))) {
    box.append(svg("text", { x: x(t), y: height - 8, class: "tick", "text-anchor": "middle" }, [text]));
  }
  if (baseline !== null) box.append(svg("line", { x1: m.l, x2: W - m.r, y1: y(baseline), y2: y(baseline), class: "baseline" }));
  for (const a of annotations) {
    const t = Date.parse(a.date);
    box.append(svg("line", { x1: x(t), x2: x(t), y1: m.t - 6, y2: height - m.b, class: "annotation" }),
      svg("text", { x: x(t), y: m.t - 10, class: "annotation-text", "text-anchor": "middle" }, [a.text]));
  }
  for (const s of series) {
    if (s.hidden) continue;
    const points = s.values.slice(0, count).map((v, i) => `${x(times[i]).toFixed(1)},${y(v).toFixed(1)}`);
    if (points.length > 1) box.append(svg("path", { d: `M${points.join("L")}`, class: `line line--${s.tone}${s.dash ? " line--dash" : ""}` }));
  }
  // Reading the values: a cursor follows the pointer and the line under the chart lists them.
  const cursor = svg("line", { y1: m.t, y2: height - m.b, class: "cursor", visibility: "hidden" });
  const hit = svg("rect", { x: m.l, y: m.t, width: W - m.l - m.r, height: height - m.t - m.b, class: "hit" });
  box.append(cursor, hit);
  hit.addEventListener("pointermove", event => {
    const r = box.getBoundingClientRect();
    const px = ((event.clientX - r.left) / r.width) * W;
    const t = times[0] + ((px - m.l) / (W - m.l - m.r)) * (times.at(-1) - times[0]);
    let i = times.findIndex(v => v >= t);
    if (i < 0) i = times.length - 1;
    if (i > 0 && t - times[i - 1] < times[i] - t) i -= 1;
    if (i >= count) i = count - 1;
    cursor.setAttribute("x1", x(times[i]));
    cursor.setAttribute("x2", x(times[i]));
    cursor.setAttribute("visibility", "visible");
    info.replaceChildren(day(times[i]), ...series.filter(s => !s.hidden).flatMap(s =>
      [" · ", el("span", `tone-${s.tone}`, [`${s.name} ${format(s.values[i], true)}`])]));
  });
  hit.addEventListener("pointerleave", () => {
    cursor.setAttribute("visibility", "hidden");
    info.textContent = info.dataset.hint;
  });
  host.replaceChildren(box);
}

const dollars = (v, exact) => exact ? `$${v.toFixed(2)}` : `$${v}`;
const percent = (v, exact) => exact ? `${v.toFixed(1)}%` : `${v}%`;

/* Exhibit A: value of $1 in SPY, night only, day only, buy and hold (log scale). */
function spy(block) {
  const host = el("div", "chart-host");
  const info = readout("Move over the chart to read the values. Click a legend item to hide a line.");
  const figure = el("div", "chart", [host, info]);
  loading(host);
  getData("crime/spy_value.json").then(d => {
    const series = [
      { name: "Night only", tone: "night", values: d.night },
      { name: "Day only", tone: "day", values: d.day },
      { name: "Buy and hold", tone: "neutral", values: d.buy_hold, dash: true },
    ];
    const draw = () => drawLines(host, info, {
      dates: d.dates, series, log: true, ticks: [.25, .5, 1, 2, 4, 8], format: dollars, height: 320, label: block.alt,
      annotations: [{ date: "2000-03-24", text: "Dot-com crash" }, { date: "2008-09-15", text: "2008 crisis" }, { date: "2020-02-21", text: "COVID crash" }],
    });
    figure.prepend(legendButtons(series, (s, on) => { s.hidden = !on; draw(); }));
    draw();
  }).catch(error => failed(host, error));
  return figure;
}

/* Exhibit B: histogram of the gap per ticker, stocks or ETFs, with its sentence. */
function gaps(block) {
  const host = el("div", "chart-host");
  const info = readout("Move over a bar to read it.");
  const sentence = el("p", "paper-text", rich(block.text.stocks));
  sentence.setAttribute("aria-live", "polite");
  const figure = el("div", "chart", [host, info, sentence]);
  loading(host);
  getData("crime/ticker_gaps.json").then(d => {
    const width = d.edges[1] - d.edges[0];
    const draw = asset => {
      const { counts, total, outside } = d[asset];
      const shares = counts.map(c => (100 * c) / total);
      const H = 290, m = { l: 44, r: 12, t: 14, b: 46 };
      const x = scale(-100, 200, m.l, W - m.r);
      const top = Math.max(...shares) * 1.05;
      const y = scale(0, top, H - m.b, m.t);
      const box = chartBox(block.alt, H);
      for (const v of linearTicks(0, top)) {
        box.append(svg("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: "grid" }),
          svg("text", { x: m.l - 8, y: y(v) + 4, class: "tick", "text-anchor": "end" }, [`${v}%`]));
      }
      for (const v of [-100, -50, 0, 50, 100, 150, 200]) box.append(svg("text", { x: x(v), y: H - 28, class: "tick", "text-anchor": "middle" }, [`${v}%`]));
      box.append(svg("text", { x: (m.l + W - m.r) / 2, y: H - 8, class: "axis-title", "text-anchor": "middle" },
        [`Annualised night − day gap (${outside} tickers beyond −100% or 200% not shown)`]));
      shares.forEach((share, i) => {
        const center = d.edges[i] + width / 2;
        const bar = svg("rect", {
          x: x(d.edges[i]) + .6, width: Math.max(0, x(d.edges[i + 1]) - x(d.edges[i]) - 1.2),
          y: y(share), height: y(0) - y(share), class: `hbar tone-fill-${center > 0 ? "night" : "day"}`,
        });
        bar.addEventListener("pointerenter", () => { info.textContent = `Gap ${center.toFixed(1)}% ± 2.5: ${share.toFixed(1)}% of tickers`; });
        bar.addEventListener("pointerleave", () => { info.textContent = info.dataset.hint; });
        box.append(bar);
      });
      box.append(svg("line", { x1: x(0), x2: x(0), y1: m.t, y2: H - m.b, class: "zero" }),
        svg("text", { x: x(0) + 5, y: m.t + 10, class: "annotation-text" }, ["night = day"]));
      host.replaceChildren(box);
      sentence.replaceChildren(...rich(block.text[asset]));
    };
    figure.prepend(toggleGroup("Show stocks or ETFs", [["stocks", "Stocks"], ["etfs", "ETFs"]], "stocks", draw));
    draw("stocks");
  }).catch(error => failed(host, error));
  return figure;
}

/* Exhibit C: the COVID crash, drawn day by day, with Replay. */
function crash(block) {
  const host = el("div", "chart-host");
  const info = readout("Move over the chart to read the values.");
  const replay = el("button", "paper-toggle", ["Replay"]);
  replay.type = "button";
  const figure = el("div", "chart", [host, info, el("div", "paper-toggles", [replay])]);
  loading(host);
  getData("crime/covid_crash.json").then(d => {
    const series = [
      { name: "Night only", tone: "night", values: d.night },
      { name: "Day only", tone: "day", values: d.day },
    ];
    const n = d.dates.length;
    const draw = count => drawLines(host, info, { dates: d.dates, series, format: dollars, height: 300, baseline: 1, count, label: block.alt });
    let timer = null;
    const play = () => {
      clearInterval(timer);
      if (reduceMotion.matches) { draw(n); return; }
      let i = 2;
      draw(i);
      timer = setInterval(() => {
        if (!figure.isConnected || i >= n) { clearInterval(timer); return; }
        i += 1;
        draw(i);
      }, 80);
    };
    replay.addEventListener("click", play);
    figure.prepend(el("div", "chart-legend", series.map(s =>
      el("span", `legend-item legend-item--${s.tone}`, [el("span", "legend-swatch"), s.name]))));
    requestAnimationFrame(play);
  }).catch(error => failed(host, error));
  return figure;
}

/* Exhibit D: gap and 95% interval, with or without dividends, and the sentence of each state. */
function intervals(block) {
  const host = el("div", "chart-host");
  const button = el("button", "paper-toggle paper-toggle--stamp", ["Remove the dividends"]);
  button.type = "button";
  button.setAttribute("aria-pressed", "false");
  const sentence = el("p", "paper-text", rich(block.text.with));
  sentence.setAttribute("aria-live", "polite");
  const figure = el("div", "chart", [el("div", "paper-toggles", [button]), host, sentence]);
  loading(host);
  getData("crime/gap_intervals.json").then(rows => {
    const H = 44 + rows.length * 54, m = { l: 14, r: 14, t: 16, b: 40 };
    const x = scale(-5, 32, m.l + 190, W - m.r);
    const draw = key => {
      const box = chartBox(block.alt, H);
      for (const v of [0, 10, 20, 30]) {
        box.append(svg("line", { x1: x(v), x2: x(v), y1: m.t, y2: H - m.b, class: v ? "grid" : "zero" }),
          svg("text", { x: x(v), y: H - m.b + 18, class: "tick", "text-anchor": "middle" }, [`${v}%`]));
      }
      box.append(svg("text", { x: x(13.5), y: H - 6, class: "axis-title", "text-anchor": "middle" }, ["Night − day gap (% a year)"]));
      rows.forEach((r, i) => {
        const v = r[key];
        const clear = v.lo > 0;
        const tone = clear ? "night" : "stamp";
        const cy = m.t + 30 + i * 54;
        box.append(
          svg("text", { x: m.l, y: cy + 5, class: "row-label" }, [r.name]),
          svg("line", { x1: x(v.lo), x2: x(v.hi), y1: cy, y2: cy, class: `interval tone-stroke-${tone}` }),
          svg("line", { x1: x(v.lo), x2: x(v.lo), y1: cy - 6, y2: cy + 6, class: `interval tone-stroke-${tone}` }),
          svg("line", { x1: x(v.hi), x2: x(v.hi), y1: cy - 6, y2: cy + 6, class: `interval tone-stroke-${tone}` }),
          clear ? svg("circle", { cx: x(v.est), cy, r: 6, class: `tone-fill-${tone}` })
            : svg("rect", { x: x(v.est) - 5, y: cy - 5, width: 10, height: 10, transform: `rotate(45 ${x(v.est)} ${cy})`, class: `tone-fill-${tone}` }),
          svg("text", { x: x(v.est), y: cy - 12, class: `value-label tone-text-${tone}`, "text-anchor": "middle" },
            [`${v.est}%  [${v.lo}; ${v.hi}]${clear ? "" : "  includes 0"}`]),
        );
      });
      host.replaceChildren(box);
      sentence.replaceChildren(...rich(block.text[key]));
    };
    button.addEventListener("click", () => {
      const removed = button.getAttribute("aria-pressed") !== "true";
      button.setAttribute("aria-pressed", String(removed));
      button.textContent = removed ? "Put the dividends back" : "Remove the dividends";
      draw(removed ? "without" : "with");
    });
    draw("with");
  }).catch(error => failed(host, error));
  return figure;
}

/* Exhibit K: three-year rolling means of night and day returns, one portfolio at a time. */
function rolling(block) {
  const host = el("div", "chart-host");
  const info = readout("Move over the chart to read the values.");
  const figure = el("div", "chart", [host, info]);
  loading(host);
  getData("crime/rolling_3y.json").then(d => {
    const draw = key => drawLines(host, info, {
      dates: d[key].dates, format: percent, height: 300, baseline: 0, label: block.alt,
      series: [{ name: "Night", tone: "night", values: d[key].night }, { name: "Day", tone: "day", values: d[key].day }],
    });
    figure.prepend(toggleGroup("Choose a portfolio", [
      ["stocks_dv", "Stocks, weighted by traded value"], ["stocks_ew", "Stocks, equal-weighted"], ["spy", "SPY"],
    ], "stocks_dv", draw));
    draw("stocks_dv");
  }).catch(error => failed(host, error));
  return figure;
}

export const lineCharts = { spy, gaps, crash, intervals, rolling };
