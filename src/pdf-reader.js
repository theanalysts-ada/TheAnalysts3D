import { getDocument, TextLayer } from "pdfjs-dist/legacy/build/pdf.mjs";
import "pdfjs-dist/legacy/build/pdf.worker.mjs";

export function loadPdf(url) {
  return getDocument({url, useWasm:false, isEvalSupported:false});
}

function addLinks(annotations, viewport, container) {
  const links = document.createDocumentFragment();
  for (const item of annotations) {
    if (item.subtype !== "Link" || !item.url || !/^https?:\/\//i.test(item.url)) continue;
    const [x0,y0,x1,y1] = viewport.convertToViewportRectangle(item.rect);
    const a = document.createElement("a");
    a.href = item.url;
    a.target = "_blank";
    a.rel = "noreferrer";
    a.setAttribute("aria-label", "Open source link");
    a.style.left = `${(Math.min(x0,x1)/viewport.width)*100}%`;
    a.style.top = `${(Math.min(y0,y1)/viewport.height)*100}%`;
    a.style.width = `${(Math.abs(x1-x0)/viewport.width)*100}%`;
    a.style.height = `${(Math.abs(y1-y0)/viewport.height)*100}%`;
    links.append(a);
  }
  container.append(links);
}

const pageSizes = new WeakMap();
const dimensions = new ResizeObserver(([entry]) => {
  if (!entry) return;
  const { overlay, originalWidth, originalScale } = pageSizes.get(entry.target);
  overlay.style.setProperty("--total-scale-factor", String(originalScale * entry.contentRect.width / originalWidth));
});

export function watchPdfPage(page) {
  dimensions.disconnect();
  if (page) dimensions.observe(page);
}

export async function drawPdfPage(pdf, pageNumber, host, isCurrent) {
  const page = await pdf.getPage(pageNumber);
  if (!isCurrent()) return null;
  const natural = page.getViewport({scale:1});
  const size = Math.min(700,Math.max(160,host.clientWidth-24));
  const scale = size/natural.width;
  const visibleViewport = page.getViewport({scale});
  const viewport = page.getViewport({scale:scale * Math.min(devicePixelRatio || 1,2)});
  const wrapper = document.createElement("figure");
  wrapper.className = "pdf-page";
  wrapper.setAttribute("aria-label", `Page ${pageNumber}`);
  wrapper.style.width = `${size}px`;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  canvas.setAttribute("aria-hidden","true");
  wrapper.append(canvas);
  const textOverlay = document.createElement("div");
  textOverlay.className = "pdf-text-layer";
  const originalScale = scale * visibleViewport.userUnit;
  textOverlay.style.setProperty("--total-scale-factor", String(originalScale));
  pageSizes.set(wrapper, { overlay: textOverlay, originalWidth: size, originalScale });
  wrapper.append(textOverlay);
  const layer = new TextLayer({
    textContentSource: page.streamTextContent(), container: textOverlay, viewport: visibleViewport
  });
  const [annotations] = await Promise.all([
    page.getAnnotations({intent:"display"}),
    layer.render(),
    page.render({canvas,viewport}).promise
  ]);
  if (!isCurrent()) return null;
  addLinks(annotations,visibleViewport,wrapper);
  return wrapper;
}
