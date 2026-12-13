// Content blocks of a dossier page. Each block is a plain object from web/content/<id>.json
// with a `type`; each renderer returns one DOM element. Text fields accept **bold**,
// {n:night value} and {d:day value} (see dom.js), never raw HTML.
import { el, rich } from "./dom.js";
import { getData, lineCharts } from "./charts.js";
import { state, setBet } from "../story/state.js";

const NOTEBOOK_URL = "https://github.com/theanalysts-ada/Project_ADA_Stock_Markets_TheAnalysts/blob/main/results.ipynb";

function kicker(block) { return el("p", "paper-kicker", rich(block.text)); }
function label(block) { return el("p", "paper-label", rich(block.text)); }
function heading(block) { return el("h2", "paper-heading", rich(block.text)); }
function subheading(block) { return el("h3", "paper-subheading", rich(block.text)); }
function lead(block) { return el("p", "paper-lead", rich(block.text)); }
function paragraph(block) { return el("p", "paper-text", rich(block.text)); }
function caption(block) { return el("p", "paper-caption", rich(block.text)); }
function closing(block) { return el("p", "paper-closing", rich(block.text)); }
function list(block) { return el("ul", "paper-list", block.items.map(item => el("li", "", rich(item)))); }

function bigStat(block) {
  return el("div", "paper-stats", block.items.map(item =>
    el("div", "paper-stat", [el("p", "paper-stat-value", rich(item.value)), el("p", "paper-stat-label", rich(item.label))])));
}

function bigNumber(block) {
  return el("div", "paper-big", [el("p", "paper-big-value", rich(block.value)), el("p", "paper-text", rich(block.text))]);
}

// Horizontal bars. rows: [{ label, value, display, tone }], tone = night | day | neutral.
// Negative values grow to the left of a zero line. Every value stays readable as text.
function barChart(block) {
  const values = block.rows.map(row => row.value);
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const span = high - low || 1;
  const rows = block.rows.map(row => {
    const bar = el("span", `bar bar--${row.tone || "neutral"}`);
    bar.style.setProperty("--from", `${((Math.min(row.value, 0) - low) / span) * 100}%`);
    bar.style.setProperty("--size", `${(Math.abs(row.value) / span) * 100}%`);
    const track = el("span", "bar-track", [bar]);
    if (low < 0) {
      const axis = el("span", "bar-zero");
      axis.style.left = `${(-low / span) * 100}%`;
      track.append(axis);
    }
    return el("div", "bar-row", [el("span", "bar-label", rich(row.label)), track, el("span", "bar-value", [row.display ?? String(row.value)])]);
  });
  const figure = el("figure", "paper-chart", [el("figcaption", "paper-chart-title", rich(block.title)), el("div", "bar-rows", rows)]);
  if (block.note) figure.append(el("p", "paper-chart-note", rich(block.note)));
  return figure;
}

function chart(block) {
  if (block.kind === "bars") return barChart(block);
  const draw = lineCharts[block.kind];
  if (!draw) return placeholder({ text: `[Chart: ${block.kind}]` });
  const figure = el("figure", "paper-chart paper-chart--wide");
  if (block.title) figure.append(el("figcaption", "paper-chart-title", rich(block.title)));
  figure.append(draw(block));
  if (block.caption) figure.append(el("p", "paper-chart-note", rich(block.caption)));
  return figure;
}

// The opening bet: two envelopes. The result stays hidden until the reader picks one.
function choice(block) {
  const result = el("div", "bet-result");
  result.setAttribute("aria-live", "polite");
  const show = id => {
    const option = block.options.find(o => o.id === id);
    result.replaceChildren(el("p", "paper-text", rich(option.result)), el("p", "paper-source", [block.source]));
    result.hidden = false;
  };
  const buttons = block.options.map(option => {
    const button = el("button", `envelope envelope--${option.id}`, [
      el("span", "envelope-flap"),
      el("span", "envelope-name", [option.name]),
      el("span", "envelope-text", [option.label]),
    ]);
    button.type = "button";
    button.setAttribute("aria-pressed", String(state.bet === option.id));
    button.addEventListener("click", () => {
      buttons.forEach(b => b.setAttribute("aria-pressed", String(b === button)));
      setBet(option.id);
      show(option.id);
    });
    return button;
  });
  result.hidden = !state.bet;
  if (state.bet) show(state.bet);
  const group = el("div", "envelopes", buttons);
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "Place your bet");
  return el("div", "bet", [group, el("p", "bet-hint", [block.hint]), result]);
}

function betCallback(block) {
  return el("p", "paper-lead", rich(block[state.bet || "none"]));
}

function cases(block) {
  return el("div", "case-cards", block.items.map((item, i) => el("div", "case-card", [
    el("p", "paper-label", [`Case ${i + 1}`]),
    el("p", "case-name", [item.name]),
    el("p", "case-pair", [el("span", "tone-night", [`Night $${item.night}`]), el("span", "tone-day", [`Day $${item.day}`])]),
  ])));
}

// "Investigate your stock": the night and day record of one ticker, same wording as the site.
function tickerSearch(block) {
  const input = el("input", "paper-input");
  input.type = "text";
  input.id = "ticker-input";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.placeholder = "Type a ticker, e.g. AAPL";
  const intro = el("p", "", rich(block.intro));
  const out = el("div", "ticker-result", [intro]);
  out.setAttribute("aria-live", "polite");
  const pct = v => `${v > 0 ? "+" : ""}${v.toFixed(1)}% a year`;
  const row = (term, value, tone) => [el("dt", "", [term]), el("dd", tone ? `tone-${tone}` : "", [value])];
  input.addEventListener("input", () => {
    getData("crime/tickers.json").then(tickers => {
      const key = input.value.trim().toUpperCase();
      if (!key) { out.replaceChildren(intro); return; }
      const t = tickers[key];
      if (!t) {
        out.replaceChildren(el("p", "", [el("strong", "", [key]), ": not in our sample (we keep liquid US stocks and ETFs with at least one year of data, 1998–2020)."]));
        return;
      }
      out.replaceChildren(
        el("p", "", [el("strong", "", [key]), `${t.name ? ` · ${t.name}` : ""} (${t.type === "etf" ? "ETF" : "stock"})`]),
        el("dl", "", [...row("Night", pct(t.night), "night"), ...row("Day", pct(t.day), "day"), ...row("Gap", pct(t.gap)), ...row("Days", t.n_days.toLocaleString("en"))]),
        el("p", "", [t.gap > 0 ? `At night, ${key} earned more than during the day.` : `During the day, ${key} earned more than at night: one of the exceptions.`]),
      );
    }).catch(() => out.replaceChildren(el("p", "", ["The ticker list could not be loaded."])));
  });
  const field = el("label", "paper-label", ["Investigate your stock"]);
  field.htmlFor = "ticker-input";
  return el("div", "ticker-search", [field, input, out]);
}

function policeReport(block) {
  return el("div", "police-report", [
    el("p", "paper-label", [block.label || "Police report · Facts established"]),
    el("ol", "", block.items.map(item => el("li", "", rich(item)))),
  ]);
}

function suspects(block) {
  const cards = block.items.map(s => el("article", "suspect-card", [
    el("p", "paper-label", [s.tag]),
    el("h3", "suspect-name", [s.name]),
    el("p", "", [el("strong", "", ["Motive: "]), ...rich(s.motive)]),
    el("p", "", [el("strong", "", ["Alibi to check: "]), ...rich(s.alibi)]),
    stamp({ state: s.state, text: s.stamp }),
  ]));
  if (block.cold) {
    cards.push(el("article", "suspect-card suspect-card--cold", [
      el("p", "paper-label", ["Cold case"]),
      el("h3", "suspect-name", [block.cold.name]),
      el("p", "", rich(block.cold.text)),
      stamp({ state: "open", text: "Open" }),
    ]));
  }
  return el("div", "suspects", cards);
}

// Trading cost slider. rows: [{ label, value, nights, tone }]: $1 becomes value with no cost,
// and value × (1 − c)^nights after c per round trip (nights = 0: traded once, no cost).
let sliders = 0;
function costSlider(block) {
  const id = `cost-${++sliders}`;
  const value = el("span", "", [`${block.start} bp`]);
  const input = el("input", "paper-range");
  Object.assign(input, { type: "range", min: 0, max: 20, step: 1, value: block.start, id });
  input.setAttribute("aria-describedby", `${id}-help`);
  const money = v => (v >= 100 ? `$${Math.round(v).toLocaleString("en")}` : `$${v.toFixed(2)}`);
  const table = el("dl", "cost-rows");
  table.setAttribute("aria-live", "polite");
  const update = () => {
    const c = input.value / 1e4;
    value.textContent = `${input.value} bp`;
    table.replaceChildren(...block.rows.flatMap(row => [
      el("dt", "", rich(row.label)),
      el("dd", row.tone ? `tone-${row.tone}` : "", [money(row.value * (1 - c) ** row.nights)]),
    ]));
  };
  input.addEventListener("input", update);
  update();
  const labelEl = el("label", "", ["Trading cost per round trip: ", value]);
  labelEl.htmlFor = id;
  const help = el("p", "paper-caption", rich(block.help));
  help.id = `${id}-help`;
  return el("div", "cost", [labelEl, input, el("p", "paper-label", [block.title || "What $1 becomes"]), table, help]);
}

function note(block) {
  return el("aside", "paper-note", [el("p", "paper-label", [block.label || "Investigator's note"]), el("p", "", rich(block.text))]);
}

function stamp(block) {
  return el("p", `paper-stamp paper-stamp--${block.state || "pending"}`, [block.text || "Under interrogation"]);
}

function placeholder(block) { return el("div", "paper-placeholder", rich(block.text)); }

function notebookLink(text) {
  const link = el("a", "", [text]);
  link.href = NOTEBOOK_URL;
  link.target = "_blank";
  link.rel = "noreferrer";
  return link;
}

function forensicsLab(block) {
  return el("details", "paper-forensics", [
    el("summary", "", ["Open the forensics lab"]),
    el("p", "", [...rich(block.text), " Full method: ", notebookLink(`notebook, ${block.part}`), "."]),
  ]);
}

function source(block) {
  return el("p", "paper-source", [`Source: TheAnalysts notebook, ${block.part}. `, notebookLink("Read the analysis")]);
}

// A small detective: hat, trench coat, a magnifying glass for the one on duty. One coat colour per member.
const COATS = ["#8a6a4a", "#4f5d6e", "#7d3b33", "#5f6b4a", "#6b5675"];
const detective = (coat, glass) => `<svg viewBox="0 0 80 110" aria-hidden="true">
  <ellipse cx="40" cy="106" rx="24" ry="4" fill="rgba(0,0,0,.15)"/>
  <rect x="29" y="78" width="8" height="27" rx="3" fill="#2b2622"/><rect x="43" y="78" width="8" height="27" rx="3" fill="#2b2622"/>
  <path d="M24 40 Q40 32 56 40 L60 84 Q40 90 20 84 Z" fill="${coat}"/>
  <path d="M33 38 L40 56 L47 38" fill="none" stroke="rgba(0,0,0,.3)" stroke-width="2"/>
  <rect x="22" y="62" width="36" height="4" fill="rgba(0,0,0,.25)"/>
  <circle cx="40" cy="27" r="10" fill="#e3cfb4"/>
  <ellipse cx="40" cy="19" rx="17" ry="3.5" fill="#2b2622"/><path d="M30 19 Q31 6 40 7 Q49 6 50 19 Z" fill="#2b2622"/>
  <rect x="30" y="15" width="20" height="2.5" fill="${coat}"/>
  ${glass ? '<line x1="58" y1="62" x2="66" y2="74" stroke="#2b2622" stroke-width="4" stroke-linecap="round"/><circle cx="62" cy="56" r="8" fill="rgba(255,255,255,.5)" stroke="#2b2622" stroke-width="3"/>' : ""}
</svg>`;
function team(block) {
  const cards = block.members.map((name, i) => {
    const figure = el("span", "team-figure");
    figure.innerHTML = detective(COATS[i % COATS.length], i % 2 === 0);
    return el("li", "team-card", [figure, el("p", "paper-label", [`Investigator n°${i + 1}`]), el("p", "team-name", [name])]);
  });
  return el("div", "team", [el("ul", "team-cards", cards)]);
}

const renderers = {
  team,
  kicker, label, heading, subheading, lead, paragraph, caption, closing, list, bigStat, bigNumber, chart,
  choice, betCallback, cases, tickerSearch, policeReport, suspects, costSlider, note, stamp, placeholder, forensicsLab, source,
};

export function renderBlock(block) {
  const render = renderers[block.type];
  if (render) return render(block);
  console.warn(`Unknown dossier block type: ${block.type}`);
  return placeholder({ text: `[${block.type}]` });
}
