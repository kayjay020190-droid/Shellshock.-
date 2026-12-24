import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  Play,
  Type,
  Wand2,
} from "lucide-react";
import { SVG_RIG_PRESETS } from "../data/svgPresets";
import {
  exportSvgFile,
  moveSvgLayer,
  parseSvgStructure,
  restyleSvgLayer,
  sanitizeSvg,
  toggleSvgLayer,
  updateSvgText,
} from "../utils/svgLayers";
import type { RigMode, SvgRigPreset } from "../types/studio";

interface LayerStudioPanelProps {
  rigMode: RigMode;
  onSelectRigMode: (mode: RigMode) => void;
  activeSvg: string;
  onChangeSvg: (nextSvg: string) => void;
  svgFaceOffset: { x: number; y: number; scale: number };
  onChangeSvgFaceOffset: (next: { x: number; y: number; scale: number }) => void;
  onApplyPreset: (preset: SvgRigPreset) => void;
}

export function LayerStudioPanel({
  rigMode,
  onSelectRigMode,
  activeSvg,
  onChangeSvg,
  svgFaceOffset,
  onChangeSvgFaceOffset,
  onApplyPreset,
}: LayerStudioPanelProps) {
  const [prompt, setPrompt] = useState(
    "A roasted tactical peanut mascot with shades and a stream banner"
  );
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sanitizedSvg = useMemo(() => sanitizeSvg(activeSvg), [activeSvg]);
  const { layers, texts } = useMemo(() => parseSvgStructure(sanitizedSvg), [sanitizedSvg]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || generating) return;

    setGenerating(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/svg-layers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: trimmed }),
      });
      const data = (await res.json()) as { svg?: string; error?: string };
      if (!res.ok || !data.svg) {
        setErrorMsg(data.error || "Could not generate layered SVG.");
        return;
      }
      const clean = sanitizeSvg(data.svg);
      onChangeSvg(clean);
      onSelectRigMode("svg-rig");
    } catch {
      setErrorMsg("Network error contacting the layered SVG generator.");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* AI Layered SVG Generator */}
      <form onSubmit={handleGenerate} className="space-y-2.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="svg-prompt"
            className="text-xs font-semibold text-slate-300 tracking-wide"
          >
            Generate Editable Avatar Rig
          </label>
          <span className="text-[11px] text-slate-400">Layered SVG</span>
        </div>
        <textarea
          id="svg-prompt"
          rows={2}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Describe a custom stream mascot or prop..."
          className="w-full rounded-lg bg-[#0B0E14] border border-white/10 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500/70 resize-none"
        />
        <div className="flex items-center gap-2">
          <button
            type="submit"
            disabled={generating || !prompt.trim()}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed px-3 py-2 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap"
          >
            {generating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Generating Layers...
              </>
            ) : (
              <>
                <Wand2 className="w-3.5 h-3.5" />
                Generate Layered SVG
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => exportSvgFile(sanitizedSvg)}
            title="Export .SVG"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B212E] hover:bg-[#252D3D] border border-white/10 px-3 py-2 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            .SVG
          </button>
        </div>
        {errorMsg && (
          <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-2 leading-relaxed">
            {errorMsg}
          </p>
        )}
      </form>

      {/* Built-in Multi-Layer Rig Presets */}
      <div className="pt-3 border-t border-white/8 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-300">Rig Presets</span>
          <button
            type="button"
            onClick={() => onSelectRigMode(rigMode === "svg-rig" ? "3d-peanut" : "svg-rig")}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              rigMode === "svg-rig"
                ? "bg-amber-500 text-slate-950"
                : "bg-[#1B212E] text-slate-200 hover:bg-[#252D3D] border border-white/10"
            }`}
          >
            <Play className="w-3 h-3" />
            {rigMode === "svg-rig" ? "Mounted on Stage" : "Mount to Stage"}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {SVG_RIG_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                onApplyPreset(preset);
                onSelectRigMode("svg-rig");
              }}
              className="text-left rounded-lg bg-[#0B0E14] hover:bg-[#1B212E] border border-white/8 px-2.5 py-2 transition-colors"
            >
              <div className="text-xs font-semibold text-slate-100 truncate">{preset.name}</div>
              <div className="text-[11px] text-slate-400 truncate">{preset.subtitle}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Live Preview Thumbnail */}
      <div className="pt-3 border-t border-white/8 space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="font-semibold text-slate-300">Sanitized SVG Preview</span>
          <span className="font-mono-tabular">{layers.length} layers</span>
        </div>
        <div
          className="w-full h-36 rounded-lg checkerboard-bg border border-white/10 flex items-center justify-center p-2 overflow-hidden"
          dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
        />
      </div>

      {/* Face Slot Alignment for Layered SVG Mode */}
      {rigMode === "svg-rig" && (
        <div className="pt-3 border-t border-white/8 space-y-2.5">
          <span className="text-xs font-semibold text-slate-300 block">
            Face Cutout Alignment on SVG
          </span>
          <div className="space-y-2 text-xs">
            <label className="flex items-center justify-between gap-3 text-slate-400">
              <span className="w-16 shrink-0">Offset X</span>
              <input
                type="range"
                min={-0.3}
                max={0.3}
                step={0.01}
                value={svgFaceOffset.x}
                onChange={(e) =>
                  onChangeSvgFaceOffset({ ...svgFaceOffset, x: parseFloat(e.target.value) })
                }
                className="studio-slider flex-1"
              />
              <span className="font-mono-tabular w-11 text-right text-slate-200">
                {svgFaceOffset.x.toFixed(2)}
              </span>
            </label>
            <label className="flex items-center justify-between gap-3 text-slate-400">
              <span className="w-16 shrink-0">Offset Y</span>
              <input
                type="range"
                min={-0.3}
                max={0.3}
                step={0.01}
                value={svgFaceOffset.y}
                onChange={(e) =>
                  onChangeSvgFaceOffset({ ...svgFaceOffset, y: parseFloat(e.target.value) })
                }
                className="studio-slider flex-1"
              />
              <span className="font-mono-tabular w-11 text-right text-slate-200">
                {svgFaceOffset.y.toFixed(2)}
              </span>
            </label>
            <label className="flex items-center justify-between gap-3 text-slate-400">
              <span className="w-16 shrink-0">Rig Scale</span>
              <input
                type="range"
                min={0.6}
                max={1.4}
                step={0.02}
                value={svgFaceOffset.scale}
                onChange={(e) =>
                  onChangeSvgFaceOffset({ ...svgFaceOffset, scale: parseFloat(e.target.value) })
                }
                className="studio-slider flex-1"
              />
              <span className="font-mono-tabular w-11 text-right text-slate-200">
                {svgFaceOffset.scale.toFixed(2)}
              </span>
            </label>
          </div>
        </div>
      )}

      {/* Editable <g> Layer Stack */}
      <div className="pt-3 border-t border-white/8 space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
          <Layers className="w-3.5 h-3.5 text-amber-400" />
          <span>Layer Stack</span>
        </div>
        {layers.length === 0 ? (
          <p className="text-xs text-slate-400 py-2">
            No grouped &lt;g&gt; layers detected in this SVG.
          </p>
        ) : (
          <div className="space-y-1.5">
            {layers.map((layer) => (
              <div
                key={`${layer.id}-${layer.index}`}
                className="flex items-center justify-between gap-2 rounded-lg bg-[#0B0E14] border border-white/8 px-2.5 py-1.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => onChangeSvg(toggleSvgLayer(sanitizedSvg, layer.index))}
                    aria-label={layer.visible ? `Hide ${layer.label}` : `Show ${layer.label}`}
                    className="p-1 rounded hover:bg-white/10 text-slate-300"
                  >
                    {layer.visible ? (
                      <Eye className="w-3.5 h-3.5 text-amber-400" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                    )}
                  </button>
                  <span
                    className={`text-xs truncate ${
                      layer.visible ? "text-slate-100 font-medium" : "text-slate-500 line-through"
                    }`}
                  >
                    {layer.label}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <input
                    type="color"
                    value={layer.fill}
                    title="Restyle Fill"
                    onChange={(e) =>
                      onChangeSvg(
                        restyleSvgLayer(sanitizedSvg, layer.index, { fill: e.target.value })
                      )
                    }
                    className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
                  />
                  <input
                    type="color"
                    value={layer.stroke}
                    title="Restyle Stroke"
                    onChange={(e) =>
                      onChangeSvg(
                        restyleSvgLayer(sanitizedSvg, layer.index, { stroke: e.target.value })
                      )
                    }
                    className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
                  />
                  <button
                    type="button"
                    disabled={layer.index === layers.length - 1}
                    onClick={() => onChangeSvg(moveSvgLayer(sanitizedSvg, layer.index, "up"))}
                    aria-label={`Move ${layer.label} forward`}
                    className="p-1 rounded hover:bg-white/10 disabled:opacity-30 text-slate-300"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={layer.index === 0}
                    onClick={() => onChangeSvg(moveSvgLayer(sanitizedSvg, layer.index, "down"))}
                    aria-label={`Move ${layer.label} backward`}
                    className="p-1 rounded hover:bg-white/10 disabled:opacity-30 text-slate-300"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live <text> Copy Editor */}
      {texts.length > 0 && (
        <div className="pt-3 border-t border-white/8 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
            <Type className="w-3.5 h-3.5 text-amber-400" />
            <span>Live Text Copy</span>
          </div>
          <div className="space-y-1.5">
            {texts.map((t) => (
              <div key={`${t.id}-${t.index}`} className="flex items-center gap-2">
                <input
                  type="text"
                  value={t.content}
                  onChange={(e) =>
                    onChangeSvg(updateSvgText(sanitizedSvg, t.index, e.target.value))
                  }
                  className="w-full rounded-lg bg-[#0B0E14] border border-white/10 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-500/70"
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
