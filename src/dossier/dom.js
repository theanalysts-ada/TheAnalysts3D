// Small DOM helpers shared by the dossier blocks and charts.

export function el(tag, className, children = []) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

// Text fields allow three marks and nothing else (never raw HTML):
//   **bold**, {n:night value} in the night colour, {d:day value} in the day colour.
export function rich(text = "") {
  return String(text).split(/(\*\*.+?\*\*|\{[nd]:.+?\})/g).filter(Boolean).map(part => {
    if (part.startsWith("**") && part.endsWith("**")) return el("strong", "", [part.slice(2, -2)]);
    const tone = part.match(/^\{([nd]):(.+)\}$/);
    if (tone) return el("strong", tone[1] === "n" ? "tone-night" : "tone-day", [tone[2]]);
    return document.createTextNode(part);
  });
}
