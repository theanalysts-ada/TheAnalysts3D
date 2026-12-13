// Loads a dossier from web/content/<id>.json and turns one of its pages into a sheet of paper.
// File format: { "id": "risk", "title": "Risk", "pages": [ [block, block, ...], [...] ] }
import { renderBlock } from "./blocks.js";

const cache = new Map();

export function loadDossier(id) {
  if (!cache.has(id)) {
    cache.set(id, fetch(`content/${id}.json`).then(response => {
      if (!response.ok) throw new Error(`content/${id}.json: ${response.status}`);
      return response.json();
    }).catch(error => {
      cache.delete(id);
      throw error;
    }));
  }
  return cache.get(id);
}

export function renderPage(dossier, number) {
  const sheet = document.createElement("article");
  sheet.className = "paper";
  sheet.setAttribute("aria-label", `${dossier.title}, page ${number} of ${dossier.pages.length}`);
  sheet.append(...dossier.pages[number - 1].map(renderBlock));
  return sheet;
}
