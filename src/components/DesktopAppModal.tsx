import { useState } from "react";
import JSZip from "jszip";
import { Check, Download, Laptop, WifiOff, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";
import desktopPackageJson from "../../desktop/package.json?raw";
import desktopMainCjs from "../../desktop/main.cjs?raw";
import desktopBuildBat from "../../desktop/build-windows.bat?raw";
import desktopReadmeMd from "../../desktop/README-WINDOWS.md?raw";
import windowsWorkflowYml from "../../.github/workflows/build-windows-exe.yml?raw";

interface DesktopAppModalProps {
  open: boolean;
  onClose: () => void;
}

export function DesktopAppModal({ open, onClose }: DesktopAppModalProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [downloadingKit, setDownloadingKit] = useState(false);
  const [kitNotice, setKitNotice] = useState<string | null>(null);

  if (!open) return null;

  const handleDownloadExeKit = async () => {
    if (downloadingKit) return;
    setDownloadingKit(true);
    setKitNotice(null);
    try {
      const zip = new JSZip();
      const desktopFolder = zip.folder("desktop");
      desktopFolder?.file("package.json", desktopPackageJson);
      desktopFolder?.file("main.cjs", desktopMainCjs);
      desktopFolder?.file("build-windows.bat", desktopBuildBat);
      desktopFolder?.file("README-WINDOWS.md", desktopReadmeMd);
      const ghFolder = zip.folder(".github/workflows");
      ghFolder?.file("build-windows-exe.yml", windowsWorkflowYml);

      try {
        const iconRes = await fetch("/pwa-512x512.png");
        if (iconRes.ok) {
          desktopFolder?.file("icon.png", await iconRes.arrayBuffer());
        }
      } catch {
        // Icon fetch optional when offline
      }

      const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ShellCast-Windows-Offline-Builder.zip";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setKitNotice(
        "Downloaded ShellCast-Windows-Offline-Builder.zip. Extract it into your project repo and run desktop\\build-windows.bat on Windows to produce ShellCast-Studio-Setup.exe."
      );
    } catch {
      setKitNotice("Could not package the Windows builder kit right now.");
    } finally {
      setDownloadingKit(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="desktop-app-title"
    >
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto studio-scroll rounded-xl bg-[#131720] border border-white/12 p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2
              id="desktop-app-title"
              className="text-lg font-bold text-slate-100 font-display flex items-center gap-2"
            >
              <Laptop className="w-4 h-4 text-amber-400" />
              Offline Desktop &amp; Windows Installer (.exe)
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              This cloud studio runs on Linux, so it cannot compile or sign a native Windows binary inside the browser. You have two real offline options below.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Desktop App modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl bg-[#0B0E14] border border-white/10 p-4 space-y-3">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-white">
              Option 1: Install Offline Desktop App Right Now
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Caches the app shell, 3D rigs, assets, and face-tracking WASM files locally so ShellCast launches in its own desktop window without internet.
            </p>
          </div>
          {isInstalled ? (
            <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-300">
              <Check className="w-4 h-4" />
              Already running as an installed standalone app.
            </div>
          ) : isInstallable ? (
            <button
              type="button"
              onClick={() => void install()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Install ShellCast Studio
            </button>
          ) : isIOS ? (
            <p className="text-xs text-amber-200 leading-relaxed">
              On iPhone/iPad: tap Safari&apos;s <span className="font-semibold">Share</span> icon and choose <span className="font-semibold">Add to Home Screen</span>.
            </p>
          ) : (
            <p className="text-xs text-slate-300 leading-relaxed">
              In Chrome or Edge on Windows, click the <span className="font-semibold text-white">Install</span> icon inside the browser address bar (or menu &rarr; Save and share &rarr; Install ShellCast Studio).
            </p>
          )}
        </div>

        <div className="rounded-xl bg-[#0B0E14] border border-white/10 p-4 space-y-3">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-white">
              Option 2: Build Standalone Windows Installer (.exe)
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Includes a complete Electron + <span className="font-mono text-slate-200">electron-builder</span> NSIS project, offline loopback server (with bundled MediaPipe WASM), one-click <span className="font-mono text-slate-200">build-windows.bat</span>, and a GitHub Actions workflow that builds <span className="font-mono text-amber-300">ShellCast-Studio-Setup.exe</span> automatically on Windows.
            </p>
          </div>
          <button
            type="button"
            disabled={downloadingKit}
            onClick={() => void handleDownloadExeKit()}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B212E] hover:bg-[#252D3D] disabled:opacity-50 border border-amber-500/40 px-4 py-2 text-xs font-semibold text-amber-200 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-amber-400" />
            {downloadingKit ? "Packaging Builder Kit..." : "Download Windows .exe Builder Kit (.zip)"}
          </button>
          {kitNotice && <p className="text-xs text-emerald-300 leading-relaxed">{kitNotice}</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
          <div className="rounded-lg bg-[#0B0E14] border border-white/8 p-3 space-y-1.5">
            <div className="font-semibold text-emerald-300 inline-flex items-center gap-1.5">
              <WifiOff className="w-3.5 h-3.5" />
              Works 100% Offline
            </div>
            <ul className="space-y-1 text-slate-300">
              <li>Webcam tracking &amp; local WASM</li>
              <li>All 3D rigs, SVG rigs, mic &amp; Voice FX</li>
              <li>Soundboard, `.webm` &amp; `.png` recording</li>
              <li>Local avatar library &amp; `.zip` bundles</li>
              <li>Virtual Cam stage, presets &amp; macros</li>
            </ul>
          </div>
          <div className="rounded-lg bg-[#0B0E14] border border-white/8 p-3 space-y-1.5">
            <div className="font-semibold text-amber-300">Needs Internet</div>
            <ul className="space-y-1 text-slate-400">
              <li>AI WebGL model generator (Gemini API)</li>
              <li>Google Sign-In &amp; cloud avatar sync</li>
              <li>Shared avatar marketplace gallery</li>
              <li>Stripe checkout &amp; billing</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
