import { useState } from "react";
import {
  Check,
  Copy,
  Download,
  FlipHorizontal2,
  MonitorPlay,
  PictureInPicture2,
  Video,
  X,
} from "lucide-react";
import type { BackgroundMode } from "../types/studio";
import {
  downloadObsSceneCollection,
  downloadWindowsVcamLauncher,
  type ObsCaptureMode,
} from "../utils/obsVirtualCamExport";

export type VcamResolution = "720p" | "1080p" | "portrait";

interface VirtualCamModalProps {
  open: boolean;
  backgroundMode: BackgroundMode;
  onChangeBackground: (bg: BackgroundMode) => void;
  vcamMirror: boolean;
  onChangeVcamMirror: (mirror: boolean) => void;
  vcamResolution: VcamResolution;
  onChangeVcamResolution: (res: VcamResolution) => void;
  vcamWakeLock: boolean;
  onChangeVcamWakeLock: (enabled: boolean) => void;
  pipActive: boolean;
  pipSupported: boolean;
  pipError: string | null;
  onTogglePip: () => void;
  onEnterVcamStage: (opts: { autoCam: boolean; autoMic: boolean }) => void;
  onClose: () => void;
}

type GuideAppTab = "window" | "browser" | "discord" | "audio";

const RES_META: Record<VcamResolution, { label: string; width: number; height: number }> = {
  "720p": { label: "1280×720 (16:9)", width: 1280, height: 720 },
  "1080p": { label: "1920×1080 (16:9)", width: 1920, height: 1080 },
  portrait: { label: "1080×1920 (9:16)", width: 1080, height: 1920 },
};

export function VirtualCamModal({
  open,
  backgroundMode,
  onChangeBackground,
  vcamMirror,
  onChangeVcamMirror,
  vcamResolution,
  onChangeVcamResolution,
  vcamWakeLock,
  onChangeVcamWakeLock,
  pipActive,
  pipSupported,
  pipError,
  onTogglePip,
  onEnterVcamStage,
  onClose,
}: VirtualCamModalProps) {
  const [appTab, setAppTab] = useState<GuideAppTab>("window");
  const [autoCam, setAutoCam] = useState(true);
  const [autoMic, setAutoMic] = useState(false);
  const [copied, setCopied] = useState(false);
  const [downloadedNotice, setDownloadedNotice] = useState<string | null>(null);

  if (!open) return null;

  const meta = RES_META[vcamResolution];
  const params = new URLSearchParams();
  params.set("vcam", "1");
  params.set("bg", backgroundMode);
  params.set("res", vcamResolution);
  if (autoCam) params.set("cam", "1");
  if (autoMic) params.set("mic", "1");
  if (vcamMirror) params.set("mirror", "1");

  const vcamUrl = `${window.location.origin}${window.location.pathname}?${params.toString()}`;

  const flashNotice = (msg: string) => {
    setDownloadedNotice(msg);
    window.setTimeout(() => setDownloadedNotice(null), 4000);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(vcamUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures gracefully
    }
  };

  const handleDownloadScene = (mode: ObsCaptureMode) => {
    downloadObsSceneCollection({
      mode,
      vcamUrl,
      resolution: vcamResolution,
      backgroundMode,
    });
    flashNotice(
      mode === "window"
        ? "Downloaded ShellCast-Virtual-Cam-Window.json — import it in OBS under Scene Collection → Import."
        : "Downloaded ShellCast-Virtual-Cam-Browser.json — close this browser tab first so your webcam isn't locked."
    );
  };

  const handleDownloadBat = () => {
    downloadWindowsVcamLauncher();
    flashNotice(
      "Downloaded Start-ShellCast-VirtualCam.bat — double-click it on Windows after importing the scene in OBS."
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vcam-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto studio-scroll rounded-xl bg-[#131720] border border-white/12 p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2
              id="vcam-modal-title"
              className="text-lg font-bold text-slate-100 font-display flex items-center gap-2"
            >
              <Video className="w-4 h-4 text-amber-400" />
              Use ShellCast as a Camera Input
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Web browsers cannot install a virtual webcam driver directly into Windows or macOS. To appear inside{" "}
              <span className="text-slate-200 font-medium">Zoom, Discord, Google Meet, Teams, or Twitch</span>&apos;s Camera menu, bridge your live ShellCast window through free{" "}
              <span className="text-slate-200 font-medium">OBS Virtual Camera</span> (avoids the &ldquo;webcam already in use&rdquo; conflict).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Virtual Camera setup"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-[#0B0E14] border border-white/10 p-4">
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-slate-300 block">
              Output Resolution
            </label>
            <select
              value={vcamResolution}
              onChange={(e) => onChangeVcamResolution(e.target.value as VcamResolution)}
              className="w-full rounded-lg bg-[#131720] border border-white/10 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
            >
              <option value="720p">1280×720 (16:9 HD)</option>
              <option value="1080p">1920×1080 (16:9 Full HD)</option>
              <option value="portrait">1080×1920 (9:16 Portrait)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-slate-300 block">
              Stage Background
            </label>
            <select
              value={backgroundMode}
              onChange={(e) => onChangeBackground(e.target.value as BackgroundMode)}
              className="w-full rounded-lg bg-[#131720] border border-white/10 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
            >
              <option value="studio">Studio Dark</option>
              <option value="chroma-green">Chroma Green Key</option>
              <option value="chroma-magenta">Chroma Magenta Key</option>
              <option value="transparent">Transparent (Alpha)</option>
            </select>
          </div>

          <div className="sm:col-span-2 flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={vcamMirror}
                onChange={(e) => onChangeVcamMirror(e.target.checked)}
                className="accent-amber-500"
              />
              <FlipHorizontal2 className="w-3.5 h-3.5 text-slate-400" />
              Mirror Output
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoCam}
                onChange={(e) => setAutoCam(e.target.checked)}
                className="accent-amber-500"
              />
              Auto-start Webcam
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoMic}
                onChange={(e) => setAutoMic(e.target.checked)}
                className="accent-amber-500"
              />
              Auto-start Mic
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={vcamWakeLock}
                onChange={(e) => onChangeVcamWakeLock(e.target.checked)}
                className="accent-amber-500"
              />
              Keep Screen Awake
            </label>
          </div>
        </div>

        {/* One-click setup kit */}
        <div className="rounded-xl bg-amber-500/8 border border-amber-500/25 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-amber-300">
              1-Click Camera Bridge Kit (OBS Virtual Camera)
            </p>
            <span className="text-[11px] text-slate-400">
              {meta.label}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleDownloadScene("window")}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 px-3.5 py-2.5 text-xs font-semibold text-slate-950 transition-colors"
            >
              <Download className="w-4 h-4" />
              Download OBS Scene (.json)
            </button>
            <button
              type="button"
              onClick={handleDownloadBat}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B212E] hover:bg-[#252D3D] border border-white/12 px-3.5 py-2.5 text-xs font-semibold text-slate-100 transition-colors"
            >
              <Download className="w-4 h-4 text-amber-400" />
              Download Win Launcher (.bat)
            </button>
          </div>
          {downloadedNotice && (
            <p className="text-xs text-emerald-300">{downloadedNotice}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onEnterVcamStage({ autoCam, autoMic });
            }}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B212E] hover:bg-[#252D3D] border border-white/12 px-4 py-2.5 text-xs font-semibold text-slate-100 transition-colors"
          >
            <MonitorPlay className="w-4 h-4 text-amber-400" />
            Enter Clean Camera Stage
          </button>
          <button
            type="button"
            disabled={!pipSupported}
            onClick={onTogglePip}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B212E] hover:bg-[#252D3D] disabled:opacity-50 border border-white/12 px-4 py-2.5 text-xs font-semibold text-slate-100 transition-colors"
          >
            <PictureInPicture2 className="w-4 h-4 text-amber-400" />
            {pipActive ? "Close Floating Video (PiP)" : "Pop Out Floating Video (PiP)"}
          </button>
        </div>
        {pipError && <p className="text-xs text-amber-300">{pipError}</p>}

        <div className="space-y-3 pt-2 border-t border-white/10">
          <div className="flex flex-wrap items-center gap-1 text-xs">
            {(
              [
                { id: "window", label: "Recommended (Window Capture)" },
                { id: "browser", label: "OBS Browser Source" },
                { id: "discord", label: "Discord / Meet" },
                { id: "audio", label: "Voice FX Mic" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setAppTab(t.id)}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                  appTab === t.id
                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {appTab === "window" && (
            <ol className="space-y-2 text-xs text-slate-300 leading-relaxed">
              <li>
                <span className="font-semibold text-amber-400">1.</span> Click{" "}
                <span className="font-semibold text-white">Enter Clean Camera Stage</span> (keep your webcam running inside ShellCast — this tab title changes to{" "}
                <span className="font-mono text-amber-300">ShellCast Virtual Cam</span>).
              </li>
              <li>
                <span className="font-semibold text-amber-400">2.</span> In free{" "}
                <span className="font-semibold text-white">OBS Studio</span> (one-time install), click{" "}
                <span className="font-semibold text-white">Scene Collection &rarr; Import</span> and choose{" "}
                <span className="font-mono text-amber-300">ShellCast-Virtual-Cam-Window.json</span> (or add a{" "}
                <span className="font-semibold text-white">Window Capture</span> source targeting{" "}
                <span className="font-mono text-amber-300">ShellCast Virtual Cam</span>).
              </li>
              <li>
                <span className="font-semibold text-amber-400">3.</span> Click{" "}
                <span className="font-semibold text-white">Start Virtual Camera</span> in OBS (or double-click the{" "}
                <span className="font-mono text-amber-300">.bat</span> launcher on Windows).
              </li>
              <li>
                <span className="font-semibold text-amber-400">4.</span> Open Zoom, Discord, Meet, Teams, or Slack and pick{" "}
                <span className="font-semibold text-white">OBS Virtual Camera</span> as your camera input.
              </li>
            </ol>
          )}

          {appTab === "browser" && (
            <div className="space-y-3">
              <p className="text-xs text-amber-200/90 leading-relaxed">
                On Windows, most webcams only allow one app at a time. Close this browser tab after importing into OBS so OBS can claim your webcam directly.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={vcamUrl}
                  className="flex-1 rounded-lg bg-[#0B0E14] border border-white/10 px-3 py-2 text-xs font-mono-tabular text-slate-200 select-all"
                />
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B212E] hover:bg-[#252D3D] border border-white/10 px-3 py-2 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copied ? "Copied" : "Copy URL"}
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleDownloadScene("browser")}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1B212E] hover:bg-[#252D3D] border border-white/10 px-3 py-2 text-xs font-semibold text-slate-100 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-amber-400" />
                Download Browser Source Scene (.json)
              </button>
            </div>
          )}

          {appTab === "discord" && (
            <ol className="space-y-2 text-xs text-slate-300 leading-relaxed">
              <li>
                <span className="font-semibold text-amber-400">As a real Camera:</span> Use the{" "}
                <span className="font-semibold text-white">Recommended (Window Capture)</span> tab, start{" "}
                <span className="font-semibold text-white">OBS Virtual Camera</span>, then select it under Discord &rarr; Voice &amp; Video &rarr; Camera (or Meet &rarr; Settings &rarr; Video).
              </li>
              <li>
                <span className="font-semibold text-amber-400">Windows Desktop App (.exe):</span> In the desktop app menu, open{" "}
                <span className="font-semibold text-white">ShellCast &rarr; Virtual Cam Window (720p / 1080p)</span> so it stays open in its own frameless window while you edit avatars in the main window.
              </li>
            </ol>
          )}

          {appTab === "audio" && (
            <p className="text-xs text-slate-300 leading-relaxed">
              To send ShellCast&apos;s live Voice FX &amp; soundboard into Zoom, Discord, or Teams as your microphone, install a free virtual audio cable (<span className="font-semibold text-white">VB-Cable</span> on Windows or <span className="font-semibold text-white">BlackHole</span> on macOS), turn on <span className="font-semibold text-white">Mic Monitor</span> in the Soundboard tab, route your browser/app audio output to the virtual cable, and choose that cable as your mic in the other app.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
