// Loads a dossier from web/content/<id>.json and turns one of its pages into a sheet.
// Two formats:
//   { "id": "data", "title": "The Data", "pages": [ [block, block, ...], [...] ] }   written for the office
//   { "id": "risk", "title": "Risk", "site": ["risk"] }   one page per chapter of the scrolling site
import { renderBlock } from "./blocks.js";
import { siteSheet } from "./site.js";

const cache = new Map();

export function loadDossier(id) {
  if (!cache.has(id)) {
    cache.set(id, fetch(`content/${id}.json`, { cache: "no-cache" }).then(response => {
      if (!response.ok) throw new Error(`content/${id}.json: ${response.status}`);
      return response.json();
    }).then(dossier => (dossier.site ? { ...dossier, pages: dossier.site.map(site => ({ site })) } : dossier)).catch(error => {
      cache.delete(id);
      throw error;
    }));
  }
  return cache.get(id);
}

export function renderPage(dossier, number) {
  const page = dossier.pages[number - 1];
  if (page.site) {
    const sheet = siteSheet(page.site);
    sheet.setAttribute("aria-label", `${dossier.title}, page ${number} of ${dossier.pages.length}`);
    return sheet;
  }
  const sheet = document.createElement("article");
  sheet.className = "paper";
  sheet.setAttribute("aria-label", `${dossier.title}, page ${number} of ${dossier.pages.length}`);
  sheet.append(...page.map(renderBlock));
  return sheet;
}
