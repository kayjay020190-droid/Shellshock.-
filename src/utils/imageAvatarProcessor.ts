/**
 * Processes a portrait avatar image into a transparent-backdrop floating character canvas
 * using edge-connected flood-fill keying (preserving interior colors like forehead gems/eyes)
 * plus optional soft skin-ring patches behind the live eye & mouth cutout zones.
 */
export function buildProcessedAvatarCanvas(
  img: HTMLImageElement,
  options: {
    removeBackdrop: boolean;
    backdropThreshold: number;
    maskStaticFace: boolean;
    leftEyeX: number;
    rightEyeX: number;
    eyeY: number;
    mouthY: number;
  }
): HTMLCanvasElement {
  const maxDim = 640;
  const cropTop = options.removeBackdrop ? 0.035 : 0; // Trim top phone status-bar sliver only on raw screenshots
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const sy = Math.round(srcH * cropTop);
  const sh = Math.max(1, srcH - sy);

  const scale = Math.min(1, maxDim / Math.max(srcW, sh));
  const w = Math.max(64, Math.round(srcW * scale));
  const h = Math.max(64, Math.round(sh * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, sy, srcW, sh, 0, 0, w, h);

  if (options.removeBackdrop) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const total = w * h;
    const visited = new Uint8Array(total);
    const isBg = new Uint8Array(total);

    // Sample median border reference colors from left, right, and top edges
    const borderSamples: [number, number, number][] = [];
    for (let x = 0; x < w; x += 8) {
      const idxTop = x * 4;
      borderSamples.push([data[idxTop], data[idxTop + 1], data[idxTop + 2]]);
    }
    for (let y = 0; y < h; y += 8) {
      const idxL = y * w * 4;
      const idxR = (y * w + (w - 1)) * 4;
      borderSamples.push([data[idxL], data[idxL + 1], data[idxL + 2]]);
      borderSamples.push([data[idxR], data[idxR + 1], data[idxR + 2]]);
    }

    const thresh = options.backdropThreshold;
    const threshSq = thresh * thresh;

    // Protect the interior skull dome, brow, and face/neck core so enclosed purple/dark features never key out
    const isInsideHeadCore = (idx: number): boolean => {
      const x = idx % w;
      const y = (idx - x) / w;
      const nx = x / w;
      const ny = y / h;
      // Elliptical forehead dome shield (y ~ 0.145 to 0.45, x ~ 0.295 to 0.705)
      const dxDome = (nx - 0.5) / 0.205;
      const dyDome = (ny - 0.295) / 0.15;
      if (dxDome * dxDome + dyDome * dyDome <= 1.0) return true;
      // Face, chin, and neck core
      if (ny >= 0.3 && ny <= 0.99 && Math.abs(nx - 0.5) <= 0.22) return true;
      return false;
    };

    const isPurpleAuraPixel = (r: number, g: number, b: number): boolean => {
      // Purple/violet aura always has blue & red substantially higher than green
      return b > g + 26 && r > g + 8 && r < 185;
    };

    const matchesBackdrop = (pixelIdx: number): boolean => {
      if (isInsideHeadCore(pixelIdx)) return false;

      const p = pixelIdx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];

      // Protect character's cyan-blue skin/horns and white/silver shoulder armor
      const isCyanSkin = g >= r - 6 && b > 75 && g > 55;
      const isWhiteArmor = r > 145 && g > 145 && b > 145 && Math.abs(r - g) < 45;
      if (isCyanSkin || isWhiteArmor) return false;

      // Remove bright & dark purple/violet aura surrounding the character
      if (isPurpleAuraPixel(r, g, b)) {
        return true;
      }

      // Check proximity to sampled dark outer border colors
      for (let i = 0; i < borderSamples.length; i += 3) {
        const sr = borderSamples[i][0];
        const sg = borderSamples[i][1];
        const sb = borderSamples[i][2];
        const dr = r - sr;
        const dg = g - sg;
        const db = b - sb;
        if (dr * dr + dg * dg + db * db <= threshSq) {
          return true;
        }
      }

      // Match very dark outer vignette pixels
      if (r < 48 && g < 42 && b < 72) {
        return true;
      }
      return false;
    };

    // BFS flood-fill from all 4 edges
    const queue = new Int32Array(total);
    let qHead = 0;
    let qTail = 0;

    const enqueue = (idx: number) => {
      if (idx < 0 || idx >= total || visited[idx]) return;
      visited[idx] = 1;
      if (matchesBackdrop(idx)) {
        isBg[idx] = 1;
        queue[qTail++] = idx;
      }
    };

    for (let x = 0; x < w; x++) {
      enqueue(x);
      enqueue((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      enqueue(y * w);
      enqueue(y * w + (w - 1));
    }

    while (qHead < qTail) {
      const idx = queue[qHead++];
      const x = idx % w;
      const y = (idx - x) / w;
      if (x > 0) enqueue(idx - 1);
      if (x < w - 1) enqueue(idx + 1);
      if (y > 0) enqueue(idx - w);
      if (y < h - 1) enqueue(idx + w);
    }

    // Clear small floating UI icon islands in the top 22% surrounded by removed backdrop
    const compVisited = new Uint8Array(total);
    const maxTopY = Math.round(h * 0.22);
    const maxIslandArea = Math.round(total * 0.009);
    const compQueue = new Int32Array(total);

    for (let y = 0; y < maxTopY; y++) {
      for (let x = Math.round(w * 0.58); x < w; x++) {
        const start = y * w + x;
        if (isBg[start] || compVisited[start]) continue;

        let cHead = 0;
        let cTail = 0;
        let touchesLowerBody = false;
        compVisited[start] = 1;
        compQueue[cTail++] = start;

        while (cHead < cTail) {
          const cur = compQueue[cHead++];
          const cx = cur % w;
          const cy = (cur - cx) / w;
          if (cy >= maxTopY + 8) {
            touchesLowerBody = true;
          }
          const neighbors = [
            cx > 0 ? cur - 1 : -1,
            cx < w - 1 ? cur + 1 : -1,
            cy > 0 ? cur - w : -1,
            cy < h - 1 ? cur + w : -1,
          ];
          for (let n = 0; n < 4; n++) {
            const nb = neighbors[n];
            if (nb >= 0 && !isBg[nb] && !compVisited[nb]) {
              compVisited[nb] = 1;
              compQueue[cTail++] = nb;
            }
          }
        }

        if (!touchesLowerBody && cTail < maxIslandArea) {
          for (let i = 0; i < cTail; i++) {
            isBg[compQueue[i]] = 1;
          }
        }
      }
    }

    // Apply alpha with 2px soft boundary feather & edge purple halo de-fringe
    const alphaOut = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      alphaOut[i] = isBg[i] ? 0 : 255;
    }

    for (let y = 2; y < h - 2; y++) {
      for (let x = 2; x < w - 2; x++) {
        const idx = y * w + x;
        if (isBg[idx]) continue;
        let bgNeighbors = 0;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            if (isBg[(y + dy) * w + (x + dx)]) bgNeighbors++;
          }
        }
        if (bgNeighbors > 0) {
          alphaOut[idx] = Math.max(0, Math.round(255 * (1 - bgNeighbors / 26)));
          // De-fringe any purple anti-aliased halo on outer boundary outside the forehead dome
          if (!isInsideHeadCore(idx)) {
            const p = idx * 4;
            if (data[p] > data[p + 1] + 10 && data[p + 2] > data[p + 1] + 20) {
              data[p] = Math.min(data[p], data[p + 1]);
            }
          }
        }
      }
    }

    for (let i = 0; i < total; i++) {
      data[i * 4 + 3] = alphaOut[i];
    }
    ctx.putImageData(imgData, 0, 0);
  }

  // Paint soft skin-sampled backing ovals over static eyes & mouth so real webcam features replace them cleanly
  if (options.maskStaticFace) {
    const sampleSkinColor = (nx: number, ny: number): string => {
      const sx = Math.max(4, Math.min(w - 5, Math.round(nx * w)));
      const syPx = Math.max(4, Math.min(h - 5, Math.round(ny * h)));
      const px = ctx.getImageData(sx - 2, syPx - 2, 5, 5).data;
      let r = 0,
        g = 0,
        b = 0,
        count = 0;
      for (let i = 0; i < px.length; i += 4) {
        if (px[i + 3] > 180) {
          r += px[i];
          g += px[i + 1];
          b += px[i + 2];
          count++;
        }
      }
      if (count === 0) return "rgb(14, 130, 224)";
      return `rgb(${Math.round(r / count)}, ${Math.round(g / count)}, ${Math.round(b / count)})`;
    };

    const paintFeatheredMask = (cx: number, cy: number, rx: number, ry: number, color: string) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / Math.max(1, rx));
      const grad = ctx.createRadialGradient(0, 0, rx * 0.45, 0, 0, rx);
      grad.addColorStop(0, color);
      grad.addColorStop(0.75, color);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const lx = (0.5 + options.leftEyeX) * w;
    const rx = (0.5 + options.rightEyeX) * w;
    const ey = (0.5 + options.eyeY) * h;
    const mx = 0.5 * w;
    const my = (0.5 + options.mouthY) * h;

    // Sample cheek/brow tones right below/outside each feature
    const leftCheekColor = sampleSkinColor(0.5 + options.leftEyeX * 0.9, 0.5 + options.eyeY + 0.08);
    const rightCheekColor = sampleSkinColor(0.5 + options.rightEyeX * 0.9, 0.5 + options.eyeY + 0.08);
    const chinColor = sampleSkinColor(0.5, Math.min(0.9, 0.5 + options.mouthY + 0.07));

    paintFeatheredMask(lx, ey, w * 0.115, h * 0.055, leftCheekColor);
    paintFeatheredMask(rx, ey, w * 0.115, h * 0.055, rightCheekColor);
    paintFeatheredMask(mx, my, w * 0.155, h * 0.068, chinColor);
  }

  return canvas;
}
