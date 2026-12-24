import * as THREE from "three";
import type { AI3DAvatarSpec } from "../types/studio";

function hexToInt(hex: string, fallback = 0x475569): number {
  const clean = (hex || "").replace("#", "").trim();
  const parsed = parseInt(clean, 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function hexToRgb(hex: string, fallback: [number, number, number] = [120, 125, 135]): [number, number, number] {
  const clean = (hex || "").replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

function mixHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const bl = Math.round(b1 + (b2 - b1) * t);
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${bl.toString(16).padStart(2, "0")}`;
}

function seededRand(i: number): number {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export interface RealisticPBRTextures {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Generates high-resolution 1024×1024 PBR maps (albedo + bump + roughness)
 * with anatomical ambient occlusion, organic micro-surface detail, and
 * subtle subsurface warmth so sculpted avatars read as studio-grade 3D.
 */
export function createRealisticPBRTextures(opts: {
  style: AI3DAvatarSpec["textureStyle"];
  primary: string;
  secondary: string;
  accent: string;
  crownColor?: string;
  faceOverlay?: "dog" | "cat" | "saiyan" | "frost" | "skull" | "racer" | "none";
  maxAnisotropy: number;
}): RealisticPBRTextures {
  const size = 1024;
  const cx = size * 0.5;

  const cCanvas = document.createElement("canvas");
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext("2d")!;

  const bCanvas = document.createElement("canvas");
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext("2d")!;

  const rCanvas = document.createElement("canvas");
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext("2d")!;

  const deepTone = mixHex(opts.primary, "#090b10", 0.42);
  const midTone = opts.primary;
  const litTone = mixHex(opts.primary, "#f8fafc", 0.16);

  // Base vertical studio gradient with ambient darkening toward neck/base
  const baseGrad = cCtx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0, mixHex(opts.primary, "#0c1018", 0.16));
  baseGrad.addColorStop(0.28, litTone);
  baseGrad.addColorStop(0.58, midTone);
  baseGrad.addColorStop(0.84, mixHex(midTone, opts.secondary, 0.48));
  baseGrad.addColorStop(1, deepTone);
  cCtx.fillStyle = baseGrad;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = "#a8a8a8";
  rCtx.fillRect(0, 0, size, size);

  // Material micro-structure pass
  if (opts.style === "fur") {
    rCtx.fillStyle = "#c8c8c8";
    rCtx.fillRect(0, 0, size, size);
    // Layered undercoat clumps + directional guard hairs flowing outward from center face
    for (let i = 0; i < 1600; i++) {
      const px = seededRand(i * 5) * size;
      const py = seededRand(i * 5 + 1) * size;
      const rad = 10 + seededRand(i * 5 + 2) * 24;
      cCtx.fillStyle = i % 2 === 0 ? rgba(deepTone, 0.08) : rgba(opts.secondary, 0.09);
      cCtx.beginPath();
      cCtx.ellipse(px, py, rad * 0.65, rad * 1.15, (px - cx) / size * 0.8, 0, Math.PI * 2);
      cCtx.fill();
    }
    for (let i = 0; i < 7200; i++) {
      const x = seededRand(i * 3) * size;
      const y = seededRand(i * 3 + 1) * size;
      const len = 14 + seededRand(i * 3 + 2) * 26;
      const distX = (x - cx) / (size * 0.5);
      const tilt = distX * (y < size * 0.45 ? 12 : 18) + (seededRand(i * 7) - 0.5) * 6;
      const curveX = tilt * 0.55;
      const shade = i % 4;
      cCtx.strokeStyle =
        shade === 0
          ? rgba(mixHex(opts.secondary, "#ffffff", 0.25), 0.26)
          : shade === 1
            ? rgba(deepTone, 0.28)
            : shade === 2
              ? rgba(opts.secondary, 0.2)
              : rgba(midTone, 0.3);
      cCtx.lineWidth = shade === 0 ? 1.15 : 1.9;
      cCtx.beginPath();
      cCtx.moveTo(x, y);
      cCtx.quadraticCurveTo(x + curveX, y + len * 0.52, x + tilt, y + len);
      cCtx.stroke();

      bCtx.strokeStyle = shade === 0 ? "rgba(225,225,225,0.4)" : "rgba(65,65,65,0.4)";
      bCtx.lineWidth = 1.6;
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.quadraticCurveTo(x + curveX, y + len * 0.52, x + tilt, y + len);
      bCtx.stroke();

      rCtx.strokeStyle = shade === 0 ? "rgba(155,155,155,0.35)" : "rgba(225,225,225,0.35)";
      rCtx.lineWidth = 1.5;
      rCtx.beginPath();
      rCtx.moveTo(x, y);
      rCtx.lineTo(x + tilt, y + len);
      rCtx.stroke();
    }
  } else if (opts.style === "carbon") {
    // 2x2 diagonal twill carbon weave
    const step = 10;
    rCtx.fillStyle = "#525252";
    rCtx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const phase = ((x / step) + (y / step)) % 4;
        const bright = phase < 2;
        const grad = cCtx.createLinearGradient(x, y, x + step, y + step);
        if (bright) {
          grad.addColorStop(0, "rgba(255,255,255,0.03)");
          grad.addColorStop(0.5, "rgba(255,255,255,0.12)");
          grad.addColorStop(1, "rgba(0,0,0,0.08)");
        } else {
          grad.addColorStop(0, "rgba(0,0,0,0.22)");
          grad.addColorStop(0.5, "rgba(0,0,0,0.08)");
          grad.addColorStop(1, "rgba(0,0,0,0.25)");
        }
        cCtx.fillStyle = grad;
        cCtx.fillRect(x, y, step, step);
        bCtx.fillStyle = bright ? "#9c9c9c" : "#646464";
        bCtx.fillRect(x, y, step, step);
        rCtx.fillStyle = bright ? "#424242" : "#7a7a7a";
        rCtx.fillRect(x, y, step, step);
      }
    }
  } else if (opts.style === "tactical") {
    // Knit ballistic weave with micro fuzz & seam wear
    rCtx.fillStyle = "#d8d8d8";
    rCtx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 5) {
      for (let x = 0; x < size; x += 6) {
        const odd = ((x / 6 + y / 5) | 0) % 2 === 0;
        cCtx.fillStyle = odd ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.075)";
        cCtx.fillRect(x, y, 5, 3.5);
        bCtx.fillStyle = odd ? "#9c9c9c" : "#626262";
        bCtx.fillRect(x, y, 5, 3.5);
      }
    }
    // Fine mottled dust/fabric variation
    for (let i = 0; i < 650; i++) {
      const x = seededRand(i * 4) * size;
      const y = seededRand(i * 4 + 1) * size;
      const rad = 18 + seededRand(i * 4 + 2) * 52;
      cCtx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.018)" : "rgba(0,0,0,0.045)";
      cCtx.beginPath();
      cCtx.arc(x, y, rad, 0, Math.PI * 2);
      cCtx.fill();
    }
  } else if (opts.style === "bio-armor" || opts.style === "metallic") {
    // Anodized brushed grain + subtle curved machined panel grooves
    rCtx.fillStyle = opts.style === "metallic" ? "#5a5a5a" : "#707070";
    rCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1200; i++) {
      const y = seededRand(i * 2) * size;
      const a = 0.015 + seededRand(i * 2 + 1) * 0.04;
      cCtx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
      cCtx.fillRect(0, y, size, 1.6);
      rCtx.fillStyle = i % 2 === 0 ? "rgba(180,180,180,0.16)" : "rgba(70,70,70,0.16)";
      rCtx.fillRect(0, y, size, 1.8);
    }
    // Recessed sculpted cheek & temple armor seams (curved, never boxy rectangles)
    bCtx.strokeStyle = "#363636";
    bCtx.lineWidth = 4;
    cCtx.strokeStyle = rgba(deepTone, 0.52);
    cCtx.lineWidth = 3.5;
    [-1, 1].forEach((side) => {
      for (const ctx of [bCtx, cCtx]) {
        ctx.beginPath();
        ctx.moveTo(cx + side * 140, size * 0.22);
        ctx.bezierCurveTo(
          cx + side * 210,
          size * 0.36,
          cx + side * 225,
          size * 0.56,
          cx + side * 120,
          size * 0.74
        );
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(cx + side * 78, size * 0.16);
        ctx.quadraticCurveTo(cx + side * 115, size * 0.32, cx + side * 165, size * 0.36);
        ctx.stroke();
      }
    });
    // Center brow ridge specular line
    rCtx.strokeStyle = "#383838";
    rCtx.lineWidth = 10;
    rCtx.beginPath();
    rCtx.moveTo(cx - 110, size * 0.33);
    rCtx.quadraticCurveTo(cx, size * 0.38, cx + 110, size * 0.33);
    rCtx.stroke();
  } else if (opts.style === "roasted") {
    rCtx.fillStyle = "#b8b8b8";
    rCtx.fillRect(0, 0, size, size);
    for (let i = -size; i < size * 2; i += 22) {
      cCtx.strokeStyle = rgba(deepTone, 0.26);
      cCtx.lineWidth = 3;
      cCtx.beginPath();
      cCtx.moveTo(i, 0);
      cCtx.bezierCurveTo(i + size * 0.15, size * 0.35, i + size * 0.3, size * 0.7, i + size * 0.45, size);
      cCtx.stroke();
      bCtx.strokeStyle = "rgba(215,215,215,0.4)";
      bCtx.lineWidth = 3.2;
      bCtx.beginPath();
      bCtx.moveTo(i, 0);
      bCtx.lineTo(i + size * 0.45, size);
      bCtx.stroke();
    }
  } else {
    // Realistic human/stylized skin: soft mottled subsurface warmth + fine pores + T-zone sheen
    rCtx.fillStyle = "#9e9e9e";
    rCtx.fillRect(0, 0, size, size);
    // Warm blush zones on cheeks, nose tip, brow
    const blush = mixHex(opts.primary, "#c95b4b", 0.42);
    const coolShadow = mixHex(opts.primary, "#334155", 0.26);
    [
      { x: cx - 105, y: size * 0.51, r: 95, color: blush, a: 0.22 },
      { x: cx + 105, y: size * 0.51, r: 95, color: blush, a: 0.22 },
      { x: cx, y: size * 0.49, r: 52, color: blush, a: 0.18 },
      { x: cx - 185, y: size * 0.42, r: 120, color: coolShadow, a: 0.16 },
      { x: cx + 185, y: size * 0.42, r: 120, color: coolShadow, a: 0.16 },
    ].forEach((z) => {
      const g = cCtx.createRadialGradient(z.x, z.y, 4, z.x, z.y, z.r);
      g.addColorStop(0, rgba(z.color, z.a));
      g.addColorStop(1, "rgba(0,0,0,0)");
      cCtx.fillStyle = g;
      cCtx.beginPath();
      cCtx.arc(z.x, z.y, z.r, 0, Math.PI * 2);
      cCtx.fill();
    });
    // Subtle organic skin pores & tonal variation
    for (let i = 0; i < 4800; i++) {
      const px = seededRand(i * 3) * size;
      const py = seededRand(i * 3 + 1) * size;
      const pr = 0.8 + seededRand(i * 3 + 2) * 1.8;
      cCtx.fillStyle = i % 3 === 0 ? "rgba(255,255,255,0.035)" : "rgba(60,30,20,0.045)";
      cCtx.beginPath();
      cCtx.arc(px, py, pr, 0, Math.PI * 2);
      cCtx.fill();
      bCtx.fillStyle = i % 2 === 0 ? "rgba(110,110,110,0.32)" : "rgba(145,145,145,0.22)";
      bCtx.fillRect(px, py, pr, pr);
    }
    // Lower roughness along T-zone & cheekbones for natural specular catchlight
    const tZone = rCtx.createRadialGradient(cx, size * 0.44, 10, cx, size * 0.44, 150);
    tZone.addColorStop(0, "rgba(105,105,105,0.55)");
    tZone.addColorStop(1, "rgba(105,105,105,0)");
    rCtx.fillStyle = tZone;
    rCtx.beginPath();
    rCtx.arc(cx, size * 0.44, 150, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Soft anatomical ambient occlusion (eye sockets, nose bridge sides, temples, under-jaw)
  const addAO = (x: number, y: number, rx: number, ry: number, alpha: number) => {
    cCtx.save();
    cCtx.translate(x, y);
    cCtx.scale(1, ry / rx);
    const g = cCtx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    g.addColorStop(0, `rgba(10,12,18,${alpha})`);
    g.addColorStop(1, "rgba(10,12,18,0)");
    cCtx.fillStyle = g;
    cCtx.beginPath();
    cCtx.arc(0, 0, rx, 0, Math.PI * 2);
    cCtx.fill();
    cCtx.restore();
  };

  // Eye socket depth
  addAO(cx - 78, size * 0.42, 68, 44, 0.24);
  addAO(cx + 78, size * 0.42, 68, 44, 0.24);
  // Subtle temple & cheekbone sculpting
  addAO(cx - 190, size * 0.56, 100, 120, 0.22);
  addAO(cx + 190, size * 0.56, 100, 120, 0.22);
  // Under-chin / jawline crease
  addAO(cx, size * 0.78, 220, 95, 0.34);
  // Subtle forehead highlight
  const browLit = cCtx.createRadialGradient(cx, size * 0.34, 10, cx, size * 0.34, 150);
  browLit.addColorStop(0, "rgba(255,255,255,0.11)");
  browLit.addColorStop(1, "rgba(255,255,255,0)");
  cCtx.fillStyle = browLit;
  cCtx.beginPath();
  cCtx.arc(cx, size * 0.34, 150, 0, Math.PI * 2);
  cCtx.fill();

  // Character-specific refined facial markings
  if (opts.faceOverlay === "dog") {
    const mask = cCtx.createRadialGradient(cx, size * 0.58, 24, cx, size * 0.58, size * 0.26);
    mask.addColorStop(0, rgba(opts.secondary, 0.96));
    mask.addColorStop(0.62, rgba(opts.secondary, 0.85));
    mask.addColorStop(1, "rgba(255,255,255,0)");
    cCtx.fillStyle = mask;
    cCtx.beginPath();
    cCtx.ellipse(cx, size * 0.61, size * 0.22, size * 0.25, 0, 0, Math.PI * 2);
    cCtx.fill();

    // Soft forehead blaze
    const blaze = cCtx.createRadialGradient(cx, size * 0.36, 6, cx, size * 0.36, 68);
    blaze.addColorStop(0, rgba(opts.secondary, 0.75));
    blaze.addColorStop(1, "rgba(255,255,255,0)");
    cCtx.fillStyle = blaze;
    cCtx.beginPath();
    cCtx.ellipse(cx, size * 0.35, 32, 84, 0, 0, Math.PI * 2);
    cCtx.fill();
  } else if (opts.faceOverlay === "cat") {
    const cheek = cCtx.createRadialGradient(cx, size * 0.57, 16, cx, size * 0.57, size * 0.2);
    cheek.addColorStop(0, rgba(opts.secondary, 0.94));
    cheek.addColorStop(0.68, rgba(opts.secondary, 0.76));
    cheek.addColorStop(1, "rgba(255,255,255,0)");
    cCtx.fillStyle = cheek;
    cCtx.beginPath();
    cCtx.ellipse(cx, size * 0.58, size * 0.19, size * 0.17, 0, 0, Math.PI * 2);
    cCtx.fill();

    // Feathered curved tabby markings
    cCtx.strokeStyle = rgba(opts.accent, 0.55);
    cCtx.lineCap = "round";
    [-1, 1].forEach((side) => {
      cCtx.lineWidth = 8;
      cCtx.beginPath();
      cCtx.moveTo(cx + side * 26, size * 0.27);
      cCtx.quadraticCurveTo(cx + side * 44, size * 0.22, cx + side * 66, size * 0.25);
      cCtx.stroke();

      for (let s = 0; s < 2; s++) {
        cCtx.lineWidth = 6;
        cCtx.beginPath();
        cCtx.moveTo(cx + side * 145, size * (0.45 + s * 0.04));
        cCtx.quadraticCurveTo(cx + side * 185, size * (0.46 + s * 0.042), cx + side * 215, size * (0.48 + s * 0.045));
        cCtx.stroke();
      }
    });
  } else if (opts.faceOverlay === "saiyan") {
    const hair = opts.crownColor || "#111827";
    cCtx.fillStyle = hair;
    cCtx.beginPath();
    cCtx.moveTo(0, 0);
    cCtx.lineTo(size, 0);
    cCtx.lineTo(size, size * 0.27);
    cCtx.bezierCurveTo(cx + 180, size * 0.21, cx + 100, size * 0.19, cx + 38, size * 0.26);
    cCtx.lineTo(cx, size * 0.33);
    cCtx.lineTo(cx - 38, size * 0.26);
    cCtx.bezierCurveTo(cx - 100, size * 0.19, cx - 180, size * 0.21, 0, size * 0.27);
    cCtx.closePath();
    cCtx.fill();

    // Sculpted sideburns
    [-1, 1].forEach((side) => {
      cCtx.beginPath();
      cCtx.moveTo(cx + side * 195, size * 0.25);
      cCtx.lineTo(cx + side * 245, size * 0.25);
      cCtx.quadraticCurveTo(cx + side * 215, size * 0.44, cx + side * 198, size * 0.54);
      cCtx.closePath();
      cCtx.fill();
    });
  } else if (opts.faceOverlay === "frost") {
    [-1, 1].forEach((side) => {
      const g = cCtx.createLinearGradient(cx + side * 130, size * 0.32, cx + side * 270, size * 0.68);
      g.addColorStop(0, rgba(opts.accent, 0.92));
      g.addColorStop(1, rgba(mixHex(opts.accent, "#090b10", 0.35), 0.92));
      cCtx.fillStyle = g;
      cCtx.beginPath();
      cCtx.moveTo(cx + side * 145, size * 0.36);
      cCtx.quadraticCurveTo(cx + side * 210, size * 0.31, cx + side * 275, size * 0.32);
      cCtx.lineTo(cx + side * 275, size * 0.68);
      cCtx.quadraticCurveTo(cx + side * 195, size * 0.72, cx + side * 124, size * 0.66);
      cCtx.closePath();
      cCtx.fill();
    });
  } else if (opts.faceOverlay === "skull") {
    // Realistic airbrushed tactical skull balaclava paint (organic bone contours, zero blocky rects)
    const bone = "#dde4ec";
    cCtx.save();
    cCtx.filter = "blur(2.5px)";
    // Zygomatic cheekbone arches
    [-1, 1].forEach((side) => {
      const cg = cCtx.createRadialGradient(
        cx + side * 132,
        size * 0.5,
        12,
        cx + side * 132,
        size * 0.5,
        78
      );
      cg.addColorStop(0, rgba(bone, 0.92));
      cg.addColorStop(0.6, rgba(bone, 0.55));
      cg.addColorStop(1, "rgba(221,228,236,0)");
      cCtx.fillStyle = cg;
      cCtx.beginPath();
      cCtx.ellipse(cx + side * 132, size * 0.5, 84, 38, side * 0.34, 0, Math.PI * 2);
      cCtx.fill();
    });

    // Organic nasal cavity & bridge
    cCtx.fillStyle = rgba(bone, 0.9);
    cCtx.beginPath();
    cCtx.moveTo(cx, size * 0.4);
    cCtx.quadraticCurveTo(cx + 32, size * 0.46, cx + 22, size * 0.52);
    cCtx.lineTo(cx, size * 0.5);
    cCtx.lineTo(cx - 22, size * 0.52);
    cCtx.quadraticCurveTo(cx - 32, size * 0.46, cx, size * 0.4);
    cCtx.closePath();
    cCtx.fill();

    // Dark recessed nasal openings
    cCtx.fillStyle = "rgba(10,14,22,0.86)";
    [-1, 1].forEach((side) => {
      cCtx.beginPath();
      cCtx.ellipse(cx + side * 12, size * 0.495, 8, 13, side * 0.25, 0, Math.PI * 2);
      cCtx.fill();
    });

    // Sculpted maxilla teeth curving smoothly along jawline
    for (let t = -3; t <= 3; t++) {
      const tx = cx + t * 23;
      const arch = Math.pow(t / 3.2, 2) * 14;
      const tw = 16 - Math.abs(t) * 1.1;
      const tGrad = cCtx.createLinearGradient(tx, size * 0.54 + arch, tx, size * 0.59 + arch);
      tGrad.addColorStop(0, rgba(bone, 0.88));
      tGrad.addColorStop(1, "rgba(180,192,206,0.35)");
      cCtx.fillStyle = tGrad;
      cCtx.beginPath();
      cCtx.roundRect(tx - tw / 2, size * 0.54 + arch, tw, 36, 7);
      cCtx.fill();
    }
    // Lower mandible bone rim
    cCtx.fillStyle = rgba(bone, 0.72);
    cCtx.beginPath();
    cCtx.moveTo(cx - 102, size * 0.67);
    cCtx.quadraticCurveTo(cx, size * 0.77, cx + 102, size * 0.67);
    cCtx.quadraticCurveTo(cx, size * 0.71, cx - 102, size * 0.67);
    cCtx.closePath();
    cCtx.fill();
    cCtx.restore();
  } else if (opts.faceOverlay === "racer") {
    // Sleek racing helmet livery stripes with pinstripe accents
    cCtx.fillStyle = "rgba(248,250,252,0.92)";
    cCtx.fillRect(cx - 40, 0, 18, size * 0.34);
    cCtx.fillRect(cx + 22, 0, 18, size * 0.34);
    cCtx.fillStyle = opts.accent;
    cCtx.fillRect(cx - 16, 0, 32, size * 0.34);

    // Matte nomex eye-port recess with beveled rubber gasket
    cCtx.fillStyle = "#090d14";
    cCtx.beginPath();
    cCtx.roundRect(cx - 196, size * 0.33, 392, size * 0.28, 64);
    cCtx.fill();
    cCtx.strokeStyle = "#334155";
    cCtx.lineWidth = 10;
    cCtx.stroke();
    rCtx.fillStyle = "#dedede";
    rCtx.beginPath();
    rCtx.roundRect(cx - 196, size * 0.33, 392, size * 0.28, 64);
    rCtx.fill();
  }

  const colorMap = new THREE.CanvasTexture(cCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.ClampToEdgeWrapping;
  colorMap.anisotropy = opts.maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = opts.maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.anisotropy = opts.maxAnisotropy;

  return { colorMap, bumpMap, roughnessMap };
}

/**
 * Smooth 64×64 sculpted anatomical head geometry with recessed orbital eye sockets,
 * cheekbone plane, brow ridge, subtle nose bridge, and tapered jaw/chin flow.
 */
export function buildRealisticHeadGeometry(
  shape: AI3DAvatarSpec["headShape"]
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 64;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 bottom neck base -> 1 crown top
    let y = (t - 0.48) * 2.68;
    let r = Math.sin(t * Math.PI);

    if (shape === "peanut") {
      y = (t - 0.5) * 3.1;
      const waistPinch = 1 - 0.2 * Math.exp(-Math.pow((t - 0.52) / 0.18, 2));
      const lowerBulb = 1 + 0.08 * Math.exp(-Math.pow((t - 0.28) / 0.22, 2));
      const upperBulb = 1 + 0.05 * Math.exp(-Math.pow((t - 0.74) / 0.22, 2));
      r = r * 0.96 * waistPinch * lowerBulb * upperBulb;
    } else if (shape === "canine") {
      const cheek = 1 + 0.17 * Math.exp(-Math.pow((t - 0.41) / 0.19, 2));
      const jawTaper = t < 0.34 ? 0.72 + (t / 0.34) * 0.28 : 1.0;
      const dome = t > 0.78 ? 0.96 : 1.0;
      r = r * 1.1 * cheek * jawTaper * dome;
    } else if (shape === "feline") {
      const cheek = 1 + 0.2 * Math.exp(-Math.pow((t - 0.44) / 0.17, 2));
      const chin = t < 0.3 ? 0.66 + (t / 0.3) * 0.34 : 1.0;
      r = r * 1.08 * cheek * chin;
    } else if (shape === "racer") {
      const chinBar = t < 0.34 ? 0.86 + (t / 0.34) * 0.18 : 1.06;
      r = r * 1.1 * chinBar;
    } else {
      // Realistic human / warrior / tactical / alien proportions:
      // rounded cranial dome, subtle temple taper, defined jaw angle, clean chin
      const cranium = 1 + 0.08 * Math.exp(-Math.pow((t - 0.72) / 0.2, 2));
      const jaw = t < 0.35 ? 0.68 + Math.pow(t / 0.35, 0.72) * 0.34 : 1.0;
      const cheek = 1 + 0.07 * Math.exp(-Math.pow((t - 0.48) / 0.16, 2));
      r = r * 1.02 * cranium * jaw * cheek;
    }

    pts.push(new THREE.Vector2(Math.max(0.004, r), y));
  }

  const geom = new THREE.LatheGeometry(pts, 64, Math.PI, Math.PI * 2);
  const pos = geom.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    let vy = pos.getY(i);
    let vz = pos.getZ(i);

    // Narrow lateral width subtly for lifelike cranial aspect ratio (front-to-back > side-to-side)
    vx *= shape === "canine" || shape === "feline" ? 0.94 : 0.88;

    if (vz > 0) {
      vz *= shape === "peanut" ? 0.93 : 0.94;
      const absX = Math.abs(vx);

      // Subtle brow ridge prominence
      if (vy > 0.3 && vy < 0.62 && absX < 0.68) {
        const browEnv =
          Math.exp(-Math.pow((vy - 0.46) / 0.13, 2)) *
          Math.exp(-Math.pow(absX / 0.56, 2));
        vz += 0.07 * browEnv;
      }

      // Recessed orbital eye sockets so webcam eyes feel seated inside real anatomy
      if (vy > 0.08 && vy < 0.48) {
        const eyeDist = Math.hypot(absX - 0.33, (vy - 0.26) * 1.35);
        if (eyeDist < 0.28) {
          vz -= 0.075 * Math.cos((eyeDist / 0.28) * Math.PI * 0.5);
        }
      }

      // Sculpted zygomatic cheekbones
      if (vy > -0.14 && vy < 0.22 && absX > 0.32 && absX < 0.82) {
        const cheekEnv =
          Math.exp(-Math.pow((vy - 0.03) / 0.14, 2)) *
          Math.exp(-Math.pow((absX - 0.56) / 0.22, 2));
        vz += 0.065 * cheekEnv;
        vx += Math.sign(vx) * 0.03 * cheekEnv;
      }

      // Subtle nose bridge on humanoid shapes (non-snout)
      if (
        (shape === "warrior" || shape === "alien" || shape === "tactical") &&
        absX < 0.16 &&
        vy > -0.06 &&
        vy < 0.36
      ) {
        const bridge =
          Math.exp(-Math.pow(absX / 0.095, 2)) *
          Math.exp(-Math.pow((vy - 0.12) / 0.18, 2));
        vz += 0.085 * bridge;
      }

      // Taper chin cleanly forward & inward for sculpted mandibular silhouette
      if (vy < -0.32) {
        const chinFrac = Math.min(1, (-0.32 - vy) / 0.82);
        vx *= 1 - chinFrac * 0.2;
        if (vy > -0.95 && absX < 0.42) {
          vz += 0.055 * (1 - chinFrac * 0.5) * Math.exp(-Math.pow(absX / 0.28, 2));
        }
      }
    } else {
      // Deeper occipital cranium for natural side-profile balance
      vz *= 1.1;
      if (vy > 0.1 && vy < 0.85) {
        vz -= 0.05 * Math.exp(-Math.pow((vy - 0.42) / 0.36, 2));
      }
      if (vy < -0.25) {
        // Soft curve inward toward nape of neck
        vz *= 0.84;
      }
    }

    pos.setXYZ(i, vx, vy, vz);
  }

  geom.computeVertexNormals();
  geom.computeTangents();
  return geom;
}

/**
 * Helper to create a smoothly tapered curved organic strand/lock/horn along a CatmullRomCurve3.
 */
function buildTaperedTube(
  points: THREE.Vector3[],
  baseRadius: number,
  tipRadius: number,
  tubularSegments = 22,
  radialSegments = 12,
  flattenZ = 1.0,
  ridgeAmp = 0.0,
  ridgeFreq = 0
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const b = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const pt = curve.getPointAt(t);
    const taper = Math.pow(1 - t, 0.72);
    const ridge = ridgeAmp > 0 ? 1 + Math.sin(t * Math.PI * 2 * ridgeFreq) * ridgeAmp * (1 - t * 0.4) : 1;
    const r = (tipRadius + (baseRadius - tipRadius) * taper) * ridge;
    n.copy(frames.normals[i]);
    b.copy(frames.binormals[i]);

    for (let j = 0; j <= radialSegments; j++) {
      const ang = (j / radialSegments) * Math.PI * 2;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang) * flattenZ;
      v.copy(pt).addScaledVector(n, cos * r).addScaledVector(b, sin * r);
      positions.push(v.x, v.y, v.z);
      uvs.push(j / radialSegments, t);
    }
  }

  const row = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * row + j;
      const c = (i + 1) * row + j;
      const d = (i + 1) * row + (j + 1);
      const e = i * row + (j + 1);
      indices.push(a, c, e);
      indices.push(c, d, e);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Anatomical neck + trapezius + curved upper chest bust (eliminates floating heads on boxes).
 */
export function addRealisticBustAndArmor(
  group: THREE.Group,
  style: AI3DAvatarSpec["shoulderStyle"],
  skinOrBodyMat: THREE.Material,
  armorColor: string,
  accentColor: string,
  underHex = "#151a24"
): void {
  // Smooth anatomical neck cylinder curving gently into clavicles
  const neckPts: THREE.Vector2[] = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const y = -1.68 + t * 0.86;
    const r = t < 0.38 ? 0.62 + (0.38 - t) * 1.1 : 0.46 + (1 - t) * 0.2;
    neckPts.push(new THREE.Vector2(r, y));
  }
  neckPts.push(new THREE.Vector2(0.01, -0.82));
  const neckGeo = new THREE.LatheGeometry(neckPts, 36);
  neckGeo.scale(1.06, 1, 0.92);
  const neckMesh = new THREE.Mesh(neckGeo, style === "none" ? skinOrBodyMat : new THREE.MeshStandardMaterial({
    color: hexToInt(underHex, 0x151a24),
    roughness: 0.78,
    metalness: 0.12,
  }));
  neckMesh.position.set(0, -0.02, -0.06);
  group.add(neckMesh);

  // Sculpted trapezius + curved shoulder torso shell (zero rectangular BoxGeometry!)
  const torsoShape = new THREE.Shape();
  torsoShape.moveTo(-1.38, -0.45);
  torsoShape.bezierCurveTo(-1.32, 0.12, -0.96, 0.34, -0.52, 0.44);
  torsoShape.quadraticCurveTo(0, 0.36, 0.52, 0.44);
  torsoShape.bezierCurveTo(0.96, 0.34, 1.32, 0.12, 1.38, -0.45);
  torsoShape.lineTo(1.12, -0.78);
  torsoShape.quadraticCurveTo(0, -0.88, -1.12, -0.78);
  torsoShape.closePath();

  const torsoGeo = new THREE.ExtrudeGeometry(torsoShape, {
    depth: 0.72,
    bevelEnabled: true,
    bevelThickness: 0.26,
    bevelSize: 0.16,
    bevelSegments: 6,
    curveSegments: 24,
  });
  torsoGeo.center();
  // Curve torso front gently around chest & back
  const tp = torsoGeo.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i);
    const z = tp.getZ(i);
    tp.setZ(i, z - (x * x) * 0.18);
  }
  torsoGeo.computeVertexNormals();

  const armorMat = new THREE.MeshPhysicalMaterial({
    color: hexToInt(armorColor, 0x2c3444),
    roughness: style === "fur-collar" ? 0.88 : style === "saiyan-armor" || style === "bio-armor" ? 0.32 : 0.48,
    metalness: style === "fur-collar" ? 0.04 : style === "plate-carrier" ? 0.22 : 0.48,
    clearcoat: style === "saiyan-armor" || style === "bio-armor" || style === "racing-hans" ? 0.55 : 0.08,
    clearcoatRoughness: 0.26,
    sheen: style === "fur-collar" || style === "plate-carrier" ? 0.45 : 0,
  });

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: hexToInt(accentColor, 0xf59e0b),
    roughness: 0.26,
    metalness: 0.78,
    clearcoat: 0.55,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: hexToInt(underHex, 0x111827),
    roughness: 0.72,
    metalness: 0.22,
  });

  const bust = new THREE.Mesh(torsoGeo, style === "none" ? skinOrBodyMat : armorMat);
  bust.scale.set(0.92, 0.72, 0.84);
  bust.position.set(0, -1.68, -0.02);
  group.add(bust);

  if (style === "none") return;

  // Sculpted collar rim framing the base of the neck cleanly
  const collarRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, style === "fur-collar" ? 0.22 : 0.085, 16, 40),
    style === "fur-collar" ? armorMat : darkTrimMat
  );
  collarRing.rotation.x = Math.PI * 0.47;
  collarRing.scale.set(1.12, 0.94, 1);
  collarRing.position.set(0, -1.24, -0.02);
  group.add(collarRing);

  if (style === "fur-collar") {
    // Layered plush fur tufts around collar instead of a bare donut
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const tuft = new THREE.Mesh(
        buildTaperedTube(
          [
            new THREE.Vector3(Math.cos(a) * 0.58, -1.16, Math.sin(a) * 0.52),
            new THREE.Vector3(Math.cos(a) * 0.86, -1.32, Math.sin(a) * 0.74),
            new THREE.Vector3(Math.cos(a) * 0.96, -1.5, Math.sin(a) * 0.8),
          ],
          0.16,
          0.02,
          10,
          8
        ),
        armorMat
      );
      group.add(tuft);
    }
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.055, 14, 36), accentMat);
    strap.rotation.x = Math.PI * 0.48;
    strap.position.set(0, -1.08, 0.02);
    group.add(strap);
    const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.035, 24), accentMat);
    tag.rotation.x = Math.PI * 0.42;
    tag.position.set(0, -1.16, 0.68);
    group.add(tag);
  } else if (style === "bell-collar") {
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.145, 28, 22), accentMat);
    bell.position.set(0, -1.22, 0.66);
    group.add(bell);
    const seam = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.015, 10, 24), darkTrimMat);
    seam.position.set(0, -1.22, 0.66);
    seam.rotation.x = Math.PI * 0.5;
    group.add(seam);
  } else if (style === "saiyan-armor" || style === "bio-armor") {
    // Curved sculpted shoulder pauldrons draping naturally over deltoids
    [-1, 1].forEach((side) => {
      const pauldron = new THREE.Mesh(
        new THREE.SphereGeometry(0.56, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.56),
        style === "saiyan-armor" ? accentMat : armorMat
      );
      pauldron.scale.set(1.18, 0.68, 1.08);
      pauldron.position.set(side * 0.96, -1.32, 0.0);
      pauldron.rotation.z = side * -0.42;
      group.add(pauldron);

      // Curved shoulder strap wrapping from chest to back
      const strapGeo = buildTaperedTube(
        [
          new THREE.Vector3(side * 0.44, -1.68, 0.48),
          new THREE.Vector3(side * 0.5, -1.24, 0.18),
          new THREE.Vector3(side * 0.48, -1.2, -0.24),
          new THREE.Vector3(side * 0.44, -1.62, -0.52),
        ],
        0.1,
        0.095,
        18,
        10,
        0.38
      );
      group.add(new THREE.Mesh(strapGeo, accentMat));
    });

    // Beveled pectoral armor plate / bio core
    const chestPlate = new THREE.Mesh(new THREE.SphereGeometry(0.58, 32, 20), armorMat);
    chestPlate.scale.set(1.38, 0.56, 0.48);
    chestPlate.position.set(0, -1.58, 0.36);
    group.add(chestPlate);

    if (style === "bio-armor") {
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.2, 28, 22), accentMat);
      core.scale.set(1.18, 0.85, 0.58);
      core.position.set(0, -1.54, 0.6);
      group.add(core);
      const coreRim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.028, 12, 28), darkTrimMat);
      coreRim.position.set(0, -1.54, 0.58);
      group.add(coreRim);
    }
  } else if (style === "plate-carrier") {
    // Contoured ballistic shoulder pads + curved webbing straps + molded chest rig pouches
    [-1, 1].forEach((side) => {
      const pad = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
        darkTrimMat
      );
      pad.scale.set(1.22, 0.62, 1.18);
      pad.position.set(side * 0.88, -1.3, 0.0);
      pad.rotation.z = side * -0.35;
      group.add(pad);

      const strap = new THREE.Mesh(
        buildTaperedTube(
          [
            new THREE.Vector3(side * 0.54, -1.78, 0.48),
            new THREE.Vector3(side * 0.58, -1.25, 0.16),
            new THREE.Vector3(side * 0.56, -1.24, -0.26),
            new THREE.Vector3(side * 0.52, -1.72, -0.5),
          ],
          0.11,
          0.11,
          16,
          10,
          0.32
        ),
        accentMat
      );
      group.add(strap);
    });
    // Molded chest PTT / buckle accent
    const buckle = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.045, 20), accentMat);
    buckle.rotation.x = Math.PI * 0.48;
    buckle.position.set(0.42, -1.52, 0.52);
    group.add(buckle);
  } else if (style === "racing-hans") {
    // Contoured FIA carbon-fiber HANS yoke curving tightly around collar
    const hans = new THREE.Mesh(
      buildTaperedTube(
        [
          new THREE.Vector3(-0.56, -1.66, 0.46),
          new THREE.Vector3(-0.62, -1.26, 0.08),
          new THREE.Vector3(0, -1.16, -0.46),
          new THREE.Vector3(0.62, -1.26, 0.08),
          new THREE.Vector3(0.56, -1.66, 0.46),
        ],
        0.13,
        0.13,
        28,
        14,
        0.48
      ),
      darkTrimMat
    );
    group.add(hans);

    [-1, 1].forEach((side) => {
      const belt = new THREE.Mesh(
        buildTaperedTube(
          [
            new THREE.Vector3(side * 0.42, -1.82, 0.48),
            new THREE.Vector3(side * 0.48, -1.32, 0.28),
            new THREE.Vector3(side * 0.46, -1.24, -0.18),
          ],
          0.095,
          0.095,
          14,
          10,
          0.26
        ),
        accentMat
      );
      group.add(belt);
    });
  }
}

/**
 * Realistic sculpted human ears with outer helix curl and inner concha recess.
 */
export function addRealisticHumanEars(group: THREE.Group, skinMat: THREE.Material): void {
  const earShape = new THREE.Shape();
  earShape.moveTo(0, -0.22);
  earShape.bezierCurveTo(0.14, -0.24, 0.22, -0.06, 0.2, 0.14);
  earShape.bezierCurveTo(0.18, 0.3, 0.06, 0.36, -0.04, 0.28);
  earShape.bezierCurveTo(-0.1, 0.14, -0.08, -0.1, 0, -0.22);
  const earGeo = new THREE.ExtrudeGeometry(earShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.025,
    bevelSegments: 4,
    curveSegments: 16,
  });
  earGeo.center();

  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(side * 0.9, 0.12, -0.04);
    ear.rotation.y = side * (Math.PI * 0.42);
    ear.rotation.z = side * -0.08;
    group.add(ear);

    // Subtle outer helix rim
    const helix = new THREE.Mesh(
      buildTaperedTube(
        [
          new THREE.Vector3(0.02, 0.24, 0.02),
          new THREE.Vector3(0.14, 0.14, 0.04),
          new THREE.Vector3(0.13, -0.08, 0.03),
          new THREE.Vector3(0.04, -0.2, 0.02),
        ],
        0.028,
        0.018,
        12,
        8
      ),
      skinMat
    );
    ear.add(helix);
  });
}

/**
 * Curved, ridged, organically tapered ram/dragon horns (zero straight cones).
 */
export function addRealisticHorns(group: THREE.Group, colorHex: string): void {
  const hornMat = new THREE.MeshPhysicalMaterial({
    color: hexToInt(colorHex, 0x1e2430),
    roughness: 0.32,
    metalness: 0.38,
    clearcoat: 0.65,
    clearcoatRoughness: 0.22,
  });

  [-1, 1].forEach((side) => {
    const geo = buildTaperedTube(
      [
        new THREE.Vector3(side * 0.68, 0.84, 0.04),
        new THREE.Vector3(side * 1.12, 1.06, -0.14),
        new THREE.Vector3(side * 1.38, 1.42, -0.44),
        new THREE.Vector3(side * 1.24, 1.78, -0.64),
      ],
      0.16,
      0.018,
      28,
      14,
      0.92,
      0.11,
      9
    );
    group.add(new THREE.Mesh(geo, hornMat));
  });
}

/**
 * Sculpted swept hair locks, ornate beveled crown, curved ballistic helmet,
 * or aerodynamic racing shell (replaces all low-poly cones & boxes).
 */
export function addRealisticCrown(
  group: THREE.Group,
  style: AI3DAvatarSpec["crownStyle"],
  primaryHex: string,
  crownHex: string,
  accentHex: string,
  isSoftwareGl: boolean
): void {
  if (style === "none") return;

  if (style === "saiyan-spikes") {
    const hairMat = new THREE.MeshPhysicalMaterial({
      color: hexToInt(crownHex, 0x12161f),
      roughness: 0.36,
      metalness: 0.25,
      clearcoat: 0.35,
      clearcoatRoughness: 0.42,
      sheen: 0.4,
      sheenColor: new THREE.Color(mixHex(crownHex, "#94a3b8", 0.35)),
    });
    // Base sculpted hair cap wrapping cranium tightly
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.98, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    cap.scale.set(0.94, 1.04, 1.12);
    cap.position.set(0, 0.36, -0.12);
    group.add(cap);

    // Swept arched locks crafted via tapered CatmullRom tubes
    const lockSpecs = [
      { pts: [[0, 1.0, 0.1], [0, 1.65, -0.1], [0.05, 2.25, -0.45]], r: 0.24 },
      { pts: [[-0.28, 1.0, 0.05], [-0.52, 1.6, -0.12], [-0.68, 2.15, -0.5]], r: 0.22 },
      { pts: [[0.28, 1.0, 0.05], [0.52, 1.6, -0.12], [0.68, 2.15, -0.5]], r: 0.22 },
      { pts: [[-0.58, 0.85, 0.0], [-0.95, 1.32, -0.18], [-1.25, 1.72, -0.52]], r: 0.2 },
      { pts: [[0.58, 0.85, 0.0], [0.95, 1.32, -0.18], [1.25, 1.72, -0.52]], r: 0.2 },
      { pts: [[-0.78, 0.62, -0.12], [-1.18, 0.92, -0.36], [-1.36, 1.15, -0.68]], r: 0.18 },
      { pts: [[0.78, 0.62, -0.12], [1.18, 0.92, -0.36], [1.36, 1.15, -0.68]], r: 0.18 },
      { pts: [[-0.22, 1.04, 0.36], [-0.36, 1.32, 0.72], [-0.42, 0.92, 0.92]], r: 0.13 },
      { pts: [[0.22, 1.04, 0.36], [0.36, 1.32, 0.72], [0.42, 0.92, 0.92]], r: 0.13 },
      { pts: [[0, 0.92, -0.45], [0, 1.35, -0.95], [0, 1.62, -1.35]], r: 0.25 },
      { pts: [[-0.38, 0.82, -0.48], [-0.62, 1.18, -0.92], [-0.78, 1.35, -1.28]], r: 0.22 },
      { pts: [[0.38, 0.82, -0.48], [0.62, 1.18, -0.92], [0.78, 1.35, -1.28]], r: 0.22 },
    ];
    for (const l of lockSpecs) {
      const geo = buildTaperedTube(
        l.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
        l.r,
        0.015,
        20,
        10,
        0.72
      );
      group.add(new THREE.Mesh(geo, hairMat));
    }
  } else if (style === "mohawk") {
    const hairMat = new THREE.MeshPhysicalMaterial({
      color: hexToInt(crownHex, 0xf59e0b),
      roughness: 0.42,
      metalness: 0.18,
      sheen: 0.55,
      sheenColor: new THREE.Color(mixHex(crownHex, "#fef3c7", 0.35)),
    });
    // Swept sculpted crest of layered curved hair locks (zero raw cones!)
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      const zStart = 0.48 - t * 1.48;
      const yBase = 1.12 - Math.pow(t - 0.15, 2) * 0.45;
      const height = 0.48 + Math.sin(t * Math.PI * 0.85) * 0.42;
      [-0.08, 0, 0.08].forEach((ox, k) => {
        const lock = buildTaperedTube(
          [
            new THREE.Vector3(ox, yBase - 0.1, zStart),
            new THREE.Vector3(ox * 1.25, yBase + height * 0.62, zStart - 0.18),
            new THREE.Vector3(ox * 0.9, yBase + height, zStart - 0.46),
          ],
          k === 1 ? 0.11 : 0.08,
          0.012,
          16,
          8,
          0.6
        );
        group.add(new THREE.Mesh(lock, hairMat));
      });
    }
  } else if (style === "crown") {
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: hexToInt(crownHex, 0xd4a442),
      roughness: 0.22,
      metalness: 0.92,
      clearcoat: 0.6,
    });
    const gemMat = new THREE.MeshPhysicalMaterial({
      color: hexToInt(accentHex, 0x0ea5e9),
      emissive: hexToInt(accentHex, 0x0369a1),
      emissiveIntensity: 0.35,
      roughness: 0.06,
      metalness: 0.15,
      clearcoat: 1.0,
    });
    // Contoured beveled lower & upper circlet rings
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.055, 16, 48), goldMat);
    band.rotation.x = Math.PI * 0.5;
    band.position.set(0, 1.08, -0.02);
    band.scale.set(0.95, 1.06, 1);
    group.add(band);

    const upperRim = new THREE.Mesh(new THREE.TorusGeometry(0.81, 0.026, 12, 48), goldMat);
    upperRim.rotation.x = Math.PI * 0.5;
    upperRim.position.set(0, 1.22, -0.02);
    upperRim.scale.set(0.95, 1.06, 1);
    group.add(upperRim);

    // Arched gothic spires with inset faceted gems
    for (let p = 0; p < 8; p++) {
      const a = (p / 8) * Math.PI * 2;
      const rx = Math.cos(a) * 0.72;
      const rz = Math.sin(a) * 0.8 - 0.02;
      const isMain = p % 2 === 0;
      const spire = buildTaperedTube(
        [
          new THREE.Vector3(rx, 1.08, rz),
          new THREE.Vector3(rx * 1.08, isMain ? 1.38 : 1.28, rz * 1.08),
          new THREE.Vector3(rx * 1.12, isMain ? 1.62 : 1.42, rz * 1.12),
        ],
        isMain ? 0.075 : 0.052,
        0.012,
        14,
        8,
        0.55
      );
      group.add(new THREE.Mesh(spire, goldMat));

      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(isMain ? 0.068 : 0.045, 0), gemMat);
      gem.position.set(rx * 1.05, 1.15, rz * 1.05);
      group.add(gem);
    }
  } else if (style === "bio-gem") {
    const gemMat = new THREE.MeshPhysicalMaterial({
      color: hexToInt(crownHex, 0x312e81),
      emissive: hexToInt(crownHex, 0x1e1b4b),
      emissiveIntensity: 0.25,
      roughness: 0.06,
      metalness: 0.22,
      clearcoat: 1.0,
    });
    const ridgeMat = new THREE.MeshPhysicalMaterial({
      color: hexToInt(primaryHex, 0xe2e8f0),
      roughness: 0.26,
      metalness: 0.28,
      clearcoat: 0.65,
    });
    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.54, 48, 32), gemMat);
    gem.scale.set(0.96, 0.56, 1.16);
    gem.position.set(0, 0.96, 0.06);
    group.add(gem);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.065, 16, 48), ridgeMat);
    collar.rotation.x = Math.PI * 0.44;
    collar.scale.set(0.98, 1.14, 1);
    collar.position.set(0, 0.93, 0.06);
    group.add(collar);
    addRealisticHorns(group, "#111827");
  } else if (style === "fast-helmet") {
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: hexToInt(crownHex, 0x333c30),
      roughness: 0.62,
      metalness: 0.22,
      clearcoat: 0.14,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x171e29,
      roughness: 0.34,
      metalness: 0.82,
    });
    const opticMat = new THREE.MeshPhysicalMaterial({
      color: hexToInt(accentHex, 0x22d3ee),
      emissive: hexToInt(accentHex, 0x0891b2),
      emissiveIntensity: 0.75,
      roughness: 0.06,
      clearcoat: 1.0,
    });

    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(1.06, 48, 28, 0, Math.PI * 2, 0, Math.PI * 0.56),
      shellMat
    );
    shell.scale.set(0.98, 0.95, 1.16);
    shell.position.set(0, 0.42, -0.04);
    group.add(shell);

    const trim = new THREE.Mesh(new THREE.TorusGeometry(1.04, 0.036, 12, 48), metalMat);
    trim.rotation.x = Math.PI * 0.5;
    trim.scale.set(0.98, 1.16, 1);
    trim.position.set(0, 0.42, -0.04);
    group.add(trim);

    // Curved ARC side rails & beveled Comtac headsets
    [-1, 1].forEach((side) => {
      const rail = buildTaperedTube(
        [
          new THREE.Vector3(side * 0.92, 0.52, 0.42),
          new THREE.Vector3(side * 1.02, 0.56, 0.05),
          new THREE.Vector3(side * 0.92, 0.5, -0.44),
        ],
        0.048,
        0.042,
        16,
        10,
        0.65
      );
      group.add(new THREE.Mesh(rail, metalMat));

      const earCup = new THREE.Mesh(new THREE.SphereGeometry(0.28, 28, 20), metalMat);
      earCup.scale.set(0.45, 1.05, 0.92);
      earCup.position.set(side * 0.94, 0.14, -0.02);
      group.add(earCup);
    });

    // Sculpted NVG mount + quad GPNVG-18 optical tubes above brow
    const mountBridge = buildTaperedTube(
      [
        new THREE.Vector3(-0.46, 0.9, 1.16),
        new THREE.Vector3(0, 0.93, 1.2),
        new THREE.Vector3(0.46, 0.9, 1.16),
      ],
      0.048,
      0.048,
      16,
      10
    );
    group.add(new THREE.Mesh(mountBridge, metalMat));

    [-0.4, -0.15, 0.15, 0.4].forEach((ox) => {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.098, 0.36, 24), metalMat);
      tube.rotation.x = Math.PI * 0.42;
      tube.position.set(ox, 0.9, 1.24);
      group.add(tube);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.015, 10, 24), metalMat);
      ring.position.set(ox, 0.94, 1.4);
      ring.rotation.x = -0.22;
      group.add(ring);

      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.078, 20, 14), opticMat);
      lens.scale.set(1, 1, 0.35);
      lens.position.set(ox, 0.94, 1.39);
      lens.rotation.x = -0.22;
      group.add(lens);
    });
  } else if (style === "f1-aero") {
    const aeroMat = new THREE.MeshPhysicalMaterial({
      color: hexToInt(primaryHex, 0xdc2626),
      roughness: 0.14,
      metalness: 0.45,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    const carbonMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.34,
      metalness: 0.55,
      clearcoat: 0.65,
    });
    const visorMat = new THREE.MeshPhysicalMaterial({
      color: hexToInt(accentHex, 0xf59e0b),
      roughness: 0.04,
      metalness: 0.85,
      clearcoat: 1.0,
      transmission: isSoftwareGl ? 0 : 0.45,
      transparent: true,
      opacity: 0.9,
    });

    // Smooth curved air-intake scoop
    const scoop = buildTaperedTube(
      [
        new THREE.Vector3(0, 1.18, 0.42),
        new THREE.Vector3(0, 1.28, -0.05),
        new THREE.Vector3(0, 1.18, -0.58),
      ],
      0.16,
      0.08,
      20,
      14,
      0.6
    );
    group.add(new THREE.Mesh(scoop, aeroMat));

    // Curved aerodynamic rear winglet
    const wing = buildTaperedTube(
      [
        new THREE.Vector3(-0.56, 0.98, -0.92),
        new THREE.Vector3(0, 1.04, -1.04),
        new THREE.Vector3(0.56, 0.98, -0.92),
      ],
      0.075,
      0.075,
      20,
      12,
      0.38
    );
    group.add(new THREE.Mesh(wing, carbonMat));

    // Raised curved clearcoat polycarbonate visor
    const visorGeo = new THREE.CylinderGeometry(1.02, 1.04, 0.38, 48, 1, true, -Math.PI * 0.36, Math.PI * 0.72);
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.position.set(0, 0.74, 0.08);
    visor.rotation.x = -0.54;
    group.add(visor);
  }
}

/**
 * Contoured, beveled scouter visor (replaces blocky BoxGeometry pods).
 */
export function addRealisticScouter(
  group: THREE.Group,
  isSoftwareGl: boolean,
  lensHex = "#22c55e"
): void {
  const podMat = new THREE.MeshPhysicalMaterial({
    color: 0xdce3ec,
    roughness: 0.24,
    metalness: 0.78,
    clearcoat: 0.65,
  });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: hexToInt(lensHex, 0x22c55e),
    emissive: hexToInt(lensHex, 0x16a34a),
    emissiveIntensity: 0.45,
    roughness: 0.06,
    metalness: 0.1,
    transmission: isSoftwareGl ? 0 : 0.72,
    transparent: true,
    opacity: isSoftwareGl ? 0.42 : 0.85,
    clearcoat: 1.0,
    depthWrite: false,
  });

  const pod = new THREE.Mesh(new THREE.SphereGeometry(0.18, 24, 18), podMat);
  pod.scale.set(0.56, 1.05, 1.05);
  pod.position.set(0.95, 0.26, 0.18);
  group.add(pod);

  const arm = buildTaperedTube(
    [
      new THREE.Vector3(0.94, 0.28, 0.22),
      new THREE.Vector3(0.92, 0.28, 0.68),
      new THREE.Vector3(0.68, 0.26, 0.96),
    ],
    0.042,
    0.032,
    16,
    10
  );
  group.add(new THREE.Mesh(arm, podMat));

  const lensShape = new THREE.Shape();
  lensShape.moveTo(-0.34, -0.17);
  lensShape.quadraticCurveTo(0, -0.2, 0.34, -0.14);
  lensShape.quadraticCurveTo(0.4, 0.02, 0.34, 0.14);
  lensShape.quadraticCurveTo(0, 0.18, -0.28, 0.16);
  lensShape.closePath();

  const lensGeo = new THREE.ExtrudeGeometry(lensShape, {
    depth: 0.025,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 4,
    curveSegments: 16,
  });
  lensGeo.center();
  const lens = new THREE.Mesh(lensGeo, lensMat);
  lens.position.set(0.36, 0.25, 1.04);
  lens.rotation.y = 0.18;
  lens.renderOrder = 2;
  group.add(lens);
}
