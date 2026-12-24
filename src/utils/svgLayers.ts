import DOMPurify from "dompurify";
import type { SvgLayerInfo, SvgTextInfo } from "../types/studio";

export function sanitizeSvg(rawSvg: string): string {
  const clean = DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true } });
  // Ensure xmlns exists so Blob URL image rendering never fails
  const doc = new DOMParser().parseFromString(clean, "image/svg+xml");
  const svgEl = doc.querySelector("svg");
  if (!svgEl) return clean;
  if (!svgEl.getAttribute("xmlns")) {
    svgEl.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  }
  return new XMLSerializer().serializeToString(svgEl);
}

function parseDoc(svgString: string): { doc: Document; svgEl: SVGSVGElement } | null {
  const clean = sanitizeSvg(svgString);
  const doc = new DOMParser().parseFromString(clean, "image/svg+xml");
  const svgEl = doc.querySelector("svg");
  if (!svgEl) return null;
  return { doc, svgEl: svgEl as unknown as SVGSVGElement };
}

function serializeSvg(svgEl: SVGSVGElement): string {
  const raw = new XMLSerializer().serializeToString(svgEl);
  return DOMPurify.sanitize(raw, { USE_PROFILES: { svg: true } });
}

function getLayerGroups(svgEl: SVGSVGElement): Element[] {
  // Prefer direct child <g> layers; if none, grab all <g> elements
  const direct = Array.from(svgEl.children).filter(
    (el) => el.tagName.toLowerCase() === "g"
  );
  if (direct.length > 0) return direct;
  return Array.from(svgEl.querySelectorAll("g"));
}

function pickPrimaryColor(el: Element, attr: "fill" | "stroke"): string {
  const own = el.getAttribute(attr);
  if (own && own !== "none" && own.startsWith("#")) return own;
  const child = el.querySelector(`[${attr}]`);
  const cVal = child?.getAttribute(attr);
  if (cVal && cVal !== "none" && cVal.startsWith("#")) return cVal;
  return attr === "fill" ? "#C98D4F" : "#1E293B";
}

export function parseSvgStructure(svgString: string): {
  layers: SvgLayerInfo[];
  texts: SvgTextInfo[];
} {
  const parsed = parseDoc(svgString);
  if (!parsed) return { layers: [], texts: [] };
  const { svgEl } = parsed;

  const groups = getLayerGroups(svgEl);
  const layers: SvgLayerInfo[] = groups.map((g, index) => {
    const id = g.getAttribute("id") || `layer-${index + 1}`;
    const label =
      g.getAttribute("data-layer-name") ||
      g.getAttribute("inkscape:label") ||
      id.replace(/^layer[-_]?/i, "").replace(/[-_]/g, " ") ||
      `Layer ${index + 1}`;
    const display = g.getAttribute("display");
    const style = g.getAttribute("style") || "";
    const visible = display !== "none" && !/display\s*:\s*none/i.test(style);
    return {
      index,
      id,
      label: label.charAt(0).toUpperCase() + label.slice(1),
      visible,
      fill: pickPrimaryColor(g, "fill"),
      stroke: pickPrimaryColor(g, "stroke"),
    };
  });

  const textEls = Array.from(svgEl.querySelectorAll("text"));
  const texts: SvgTextInfo[] = textEls.map((t, index) => ({
    index,
    id: t.getAttribute("id") || `text-${index + 1}`,
    content: (t.textContent || "").trim(),
  }));

  return { layers, texts };
}

export function toggleSvgLayer(svgString: string, layerIndex: number): string {
  const parsed = parseDoc(svgString);
  if (!parsed) return svgString;
  const groups = getLayerGroups(parsed.svgEl);
  const target = groups[layerIndex];
  if (!target) return svgString;

  const isHidden = target.getAttribute("display") === "none";
  if (isHidden) {
    target.removeAttribute("display");
  } else {
    target.setAttribute("display", "none");
  }
  return serializeSvg(parsed.svgEl);
}

export function moveSvgLayer(
  svgString: string,
  layerIndex: number,
  direction: "up" | "down"
): string {
  const parsed = parseDoc(svgString);
  if (!parsed) return svgString;
  const groups = getLayerGroups(parsed.svgEl);
  const current = groups[layerIndex];
  const swapIndex = direction === "up" ? layerIndex + 1 : layerIndex - 1;
  const sibling = groups[swapIndex];
  if (!current || !sibling || !current.parentNode || current.parentNode !== sibling.parentNode) {
    return svgString;
  }

  const parent = current.parentNode;
  if (direction === "up") {
    // Move forward in paint order (rendered higher)
    parent.insertBefore(sibling, current);
  } else {
    // Move backward in paint order (rendered lower)
    parent.insertBefore(current, sibling);
  }
  return serializeSvg(parsed.svgEl);
}

export function restyleSvgLayer(
  svgString: string,
  layerIndex: number,
  updates: { fill?: string; stroke?: string }
): string {
  const parsed = parseDoc(svgString);
  if (!parsed) return svgString;
  const groups = getLayerGroups(parsed.svgEl);
  const target = groups[layerIndex];
  if (!target) return svgString;

  const shapes = [target, ...Array.from(target.querySelectorAll("path, rect, circle, ellipse, polygon, polyline"))];
  shapes.forEach((el) => {
    if (updates.fill) {
      const curr = el.getAttribute("fill");
      if (curr && curr !== "none") {
        el.setAttribute("fill", updates.fill);
      } else if (el === target && !curr) {
        el.setAttribute("fill", updates.fill);
      }
    }
    if (updates.stroke) {
      const currS = el.getAttribute("stroke");
      if (currS && currS !== "none") {
        el.setAttribute("stroke", updates.stroke);
      }
    }
  });
  return serializeSvg(parsed.svgEl);
}

export function updateSvgText(svgString: string, textIndex: number, content: string): string {
  const parsed = parseDoc(svgString);
  if (!parsed) return svgString;
  const textEls = Array.from(parsed.svgEl.querySelectorAll("text"));
  const target = textEls[textIndex];
  if (!target) return svgString;
  target.textContent = content;
  return serializeSvg(parsed.svgEl);
}

export function exportSvgFile(svgString: string, filename = "shellcast-rig.svg"): void {
  const sanitized = sanitizeSvg(svgString);
  const blob = new Blob([sanitized], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
