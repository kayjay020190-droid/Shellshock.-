import { useState } from "react";
import { Check, Copy, X } from "lucide-react";
import type { BackgroundMode } from "../types/studio";

interface ObsGuideModalProps {
  open: boolean;
  backgroundMode: BackgroundMode;
  onClose: () => void;
  onEnterObsStage: () => void;
}

export function ObsGuideModal({
  open,
  backgroundMode,
  onClose,
  onEnterObsStage,
}: ObsGuideModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const obsBg = backgroundMode === "studio" ? "chroma-green" : backgroundMode;
  const obsUrl = `${window.location.origin}${window.location.pathname}?obs=1&bg=${obsBg}&cam=1`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(obsUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="obs-guide-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#131720] border border-white/12 p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 id="obs-guide-title" className="text-lg font-bold text-slate-100 font-display">
            Stream Capture in OBS Studio
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close OBS setup guide"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ol className="space-y-3 text-sm text-slate-300 leading-relaxed">
          <li>
            <span className="font-semibold text-amber-400">1. Switch Background to Green Key:</span>{" "}
            Select <span className="font-semibold text-slate-100">Green Key</span> or{" "}
            <span className="font-semibold text-slate-100">Magenta</span> below the stage so your
            floating peanut isolates cleanly from gameplay.
          </li>
          <li>
            <span className="font-semibold text-amber-400">2. Launch Clean OBS Stage:</span> Click{" "}
            <span className="font-semibold text-slate-100">Clean OBS Stage</span> to hide all
            controls, then capture this window in OBS using{" "}
            <span className="font-semibold text-slate-100">Window Capture</span> or{" "}
            <span className="font-semibold text-slate-100">Browser Source</span>.
          </li>
          <li>
            <span className="font-semibold text-amber-400">3. Apply Chroma Key Filter:</span> In
            OBS, right-click the source &rarr; <span className="font-semibold text-slate-100">Filters</span>{" "}
            &rarr; <span className="font-semibold text-slate-100">Chroma Key</span> (Green) and
            position your talking peanut over your gameplay corner.
          </li>
        </ol>

        <div className="space-y-2 pt-2 border-t border-white/10">
          <label className="text-xs font-semibold text-slate-400 block">
            Direct Clean Stage URL
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={obsUrl}
              className="flex-1 rounded-lg bg-[#0B0E14] border border-white/10 px-3 py-2 text-xs font-mono-tabular text-slate-200 select-all"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B212E] hover:bg-[#252D3D] border border-white/10 px-3 py-2 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Copied" : "Copy URL"}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:bg-white/10 transition-colors"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onEnterObsStage();
            }}
            className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 transition-colors"
          >
            Enter Clean OBS Stage
          </button>
        </div>
      </div>
    </div>
  );
}
