import { useEffect, useRef, useState } from "react";
import type { CutoutConfig, CutoutRect, StageCutoutLayout } from "../types/studio";

interface CutoutResizeOverlayProps {
  enabled: boolean;
  cutoutConfig: CutoutConfig;
  onChangeCutoutConfig: React.Dispatch<React.SetStateAction<CutoutConfig>>;
  cutoutLayoutRef: React.MutableRefObject<StageCutoutLayout | null>;
  onDone: () => void;
}

type HandleDir = "move" | "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
type CutoutKey = "leftEye" | "rightEye" | "mouth" | "fullFace";

interface ScreenBox {
  key: CutoutKey;
  label: string;
  color: string;
  x: number; // CSS px center
  y: number;
  w: number;
  h: number;
  rotation: number;
}

const STAGE_W = 1280;
const STAGE_H = 720;

const HANDLE_CURSORS: Record<Exclude<HandleDir, "move">, string> = {
  nw: "nwse-resize",
  n: "ns-resize",
  ne: "nesw-resize",
  e: "ew-resize",
  se: "nwse-resize",
  s: "ns-resize",
  sw: "nesw-resize",
  w: "ew-resize",
};

const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

export function CutoutResizeOverlay({
  enabled,
  cutoutConfig,
  onChangeCutoutConfig,
  cutoutLayoutRef,
  onDone,
}: CutoutResizeOverlayProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [boxes, setBoxes] = useState<ScreenBox[]>([]);
  const [activeKey, setActiveKey] = useState<CutoutKey | null>(null);

  const dragRef = useRef<{
    key: CutoutKey;
    dir: HandleDir;
    startClientX: number;
    startClientY: number;
    startRect: CutoutRect;
    startConfig: CutoutConfig;
    stageScale: number;
  } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let rafId = 0;

    const syncBoxes = () => {
      const container = containerRef.current;
      const layout = cutoutLayoutRef.current;
      if (container && layout) {
        const rect = container.getBoundingClientRect();
        const scale = Math.min(rect.width / STAGE_W, rect.height / STAGE_H);
        const offsetX = (rect.width - STAGE_W * scale) * 0.5;
        const offsetY = (rect.height - STAGE_H * scale) * 0.5;

        const next: ScreenBox[] = [];
        const addIfVisible = (key: CutoutKey, label: string, color: string, r: CutoutRect) => {
          if (!r.visible || r.w <= 2 || r.h <= 2) return;
          next.push({
            key,
            label,
            color,
            x: offsetX + r.x * scale,
            y: offsetY + r.y * scale,
            w: r.w * scale,
            h: r.h * scale,
            rotation: r.rotation,
          });
        };

        addIfVisible("leftEye", "L Eye", "#F59E0B", layout.leftEye);
        addIfVisible("rightEye", "R Eye", "#F59E0B", layout.rightEye);
        addIfVisible("mouth", "Mouth", "#22C55E", layout.mouth);
        addIfVisible("fullFace", "Face", "#38BDF8", layout.fullFace);
        setBoxes(next);
      }
      rafId = requestAnimationFrame(syncBoxes);
    };

    rafId = requestAnimationFrame(syncBoxes);
    return () => cancelAnimationFrame(rafId);
  }, [cutoutLayoutRef, enabled]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;

      const dxStage = (e.clientX - drag.startClientX) / drag.stageScale;
      const dyStage = (e.clientY - drag.startClientY) / drag.stageScale;

      // Rotate delta into cutout's local orientation
      const cosR = Math.cos(-drag.startRect.rotation);
      const sinR = Math.sin(-drag.startRect.rotation);
      const localDx = dxStage * cosR - dyStage * sinR;
      const localDy = dxStage * sinR + dyStage * cosR;

      const sc = drag.startConfig;
      const baseW = Math.max(18, drag.startRect.w);
      const baseH = Math.max(18, drag.startRect.h);

      if (drag.dir === "move") {
        onChangeCutoutConfig((prev) => {
          if (drag.key === "mouth") {
            return {
              ...prev,
              mouthYOffset: clamp(sc.mouthYOffset + dyStage / 145, -0.35, 0.35),
            };
          }
          if (drag.key === "fullFace") {
            return {
              ...prev,
              eyeYOffset: clamp(sc.eyeYOffset + dyStage / 145, -0.35, 0.35),
            };
          }
          const sideSign = drag.key === "leftEye" ? -1 : 1;
          return {
            ...prev,
            eyeYOffset: clamp(sc.eyeYOffset + dyStage / 145, -0.35, 0.35),
            eyeSpacing: clamp(sc.eyeSpacing + (sideSign * dxStage) / 90, 0.45, 1.85),
          };
        });
        return;
      }

      // Compute symmetric scale multiplier from edge/corner drag
      let sxMult = 1;
      let syMult = 1;
      if (drag.dir.includes("e")) sxMult = (baseW + localDx * 2) / baseW;
      if (drag.dir.includes("w")) sxMult = (baseW - localDx * 2) / baseW;
      if (drag.dir.includes("s")) syMult = (baseH + localDy * 2) / baseH;
      if (drag.dir.includes("n")) syMult = (baseH - localDy * 2) / baseH;

      sxMult = clamp(sxMult, 0.3, 3.0);
      syMult = clamp(syMult, 0.3, 3.0);

      onChangeCutoutConfig((prev) => {
        if (drag.key === "mouth") {
          return {
            ...prev,
            mouthWidth: clamp(sc.mouthWidth * sxMult, 0.35, 2.4),
            mouthHeight: clamp(sc.mouthHeight * syMult, 0.35, 2.4),
          };
        }
        return {
          ...prev,
          eyeWidth: clamp(sc.eyeWidth * sxMult, 0.35, 2.4),
          eyeHeight: clamp(sc.eyeHeight * syMult, 0.35, 2.4),
        };
      });
    };

    const handlePointerUp = () => {
      if (dragRef.current) {
        dragRef.current = null;
        setActiveKey(null);
      }
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [onChangeCutoutConfig]);

  if (!enabled) return null;

  const startDrag = (e: React.PointerEvent, key: CutoutKey, dir: HandleDir) => {
    e.stopPropagation();
    e.preventDefault();
    const container = containerRef.current;
    const layout = cutoutLayoutRef.current;
    if (!container || !layout) return;

    const rect = container.getBoundingClientRect();
    const stageScale = Math.min(rect.width / STAGE_W, rect.height / STAGE_H);
    const startRect = layout[key];
    if (!startRect) return;

    setActiveKey(key);
    dragRef.current = {
      key,
      dir,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startRect: { ...startRect },
      startConfig: { ...cutoutConfig },
      stageScale,
    };
  };

  const handles: { dir: Exclude<HandleDir, "move">; style: React.CSSProperties }[] = [
    { dir: "nw", style: { left: -5, top: -5 } },
    { dir: "n", style: { left: "50%", top: -5, transform: "translateX(-50%)" } },
    { dir: "ne", style: { right: -5, top: -5 } },
    { dir: "e", style: { right: -5, top: "50%", transform: "translateY(-50%)" } },
    { dir: "se", style: { right: -5, bottom: -5 } },
    { dir: "s", style: { left: "50%", bottom: -5, transform: "translateX(-50%)" } },
    { dir: "sw", style: { left: -5, bottom: -5 } },
    { dir: "w", style: { left: -5, top: "50%", transform: "translateY(-50%)" } },
  ];

  return (
    <div ref={containerRef} className="absolute inset-0 z-10 pointer-events-none select-none">
      {/* Compact edit bar */}
      <div className="absolute top-3 left-3 z-20 pointer-events-auto flex items-center gap-2 rounded-lg bg-[#0B0E14]/90 border border-amber-500/40 px-2.5 py-1.5 shadow-lg">
        <span className="text-[11px] font-medium text-amber-300">
          Drag center to move · Drag handles to resize
        </span>
        <button
          type="button"
          onClick={onDone}
          className="px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-semibold transition-colors"
        >
          Done
        </button>
      </div>

      {boxes.map((b) => (
        <div
          key={b.key}
          onPointerDown={(e) => startDrag(e, b.key, "move")}
          style={{
            left: b.x,
            top: b.y,
            width: b.w,
            height: b.h,
            transform: `translate(-50%, -50%) rotate(${b.rotation}rad)`,
            borderColor: b.color,
          }}
          className={`absolute pointer-events-auto border-2 border-dashed rounded-md cursor-move transition-shadow ${
            activeKey === b.key ? "shadow-[0_0_0_1px_rgba(255,255,255,0.65)]" : ""
          }`}
        >
          <span
            style={{ backgroundColor: b.color }}
            className="absolute -top-5 left-0 px-1.5 py-0.5 rounded text-[10px] font-semibold text-slate-950 whitespace-nowrap leading-none"
          >
            {b.label}
          </span>

          {handles.map((h) => (
            <div
              key={h.dir}
              onPointerDown={(e) => startDrag(e, b.key, h.dir)}
              style={{
                ...h.style,
                borderColor: b.color,
                cursor: HANDLE_CURSORS[h.dir],
              }}
              className="absolute w-2.5 h-2.5 rounded-sm bg-[#0B0E14] border-2 hover:scale-125 transition-transform"
            />
          ))}
        </div>
      ))}
    </div>
  );
}
