import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Check,
  Download,
  Flame,
  Glasses,
  HardHat,
  Headphones,
  Layers,
  Mic,
  MicOff,
  MonitorPlay,
  RotateCcw,
  Save,
  Sliders,
  Square,
  Trash2,
  Video,
  Volume2,
  Droplets,
  Crown,
  Upload,
  Maximize2,
  Sparkles,
  Loader2,
  Cloud,
  LogOut,
  Package,
  User,
  Laptop,
  WifiOff,
  Pin,
} from "lucide-react";
import { StreamStage } from "./components/StreamStage";
import { CutoutResizeOverlay } from "./components/CutoutResizeOverlay";
import { SourcePreview } from "./components/SourcePreview";
import { LayerStudioPanel } from "./components/LayerStudioPanel";
import { ObsGuideModal } from "./components/ObsGuideModal";
import { LandingPage } from "./components/LandingPage";
import { useAuth } from "./contexts/AuthContext";
import { SVG_RIG_PRESETS } from "./data/svgPresets";
import { AVATAR_PRESETS } from "./data/avatarPresets";
import {
  DEFAULT_MANUAL_CALIBRATION,
  FaceTrackerEngine,
  type ManualCalibration,
} from "./engine/faceTracker";
import { SOUNDBOARD_PADS, StudioAudioEngine, type MicDeviceOption } from "./engine/audioEngine";
import type {
  AI3DAvatarSpec,
  AccessoriesState,
  BackgroundMode,
  CutoutConfig,
  DemoMood,
  FaceTrackingFrame,
  ImageAvatarConfig,
  PhysicsConfig,
  RigMode,
  SourceMode,
  StageCutoutLayout,
  SvgRigPreset,
  Uploaded3DModelAsset,
  VoiceFxMode,
} from "./types/studio";
import { sanitizeSvg } from "./utils/svgLayers";
import {
  deleteUploadedModelFromDb,
  isValidAiAvatarSpec,
  loadPinnedMainAvatarIds,
  loadSavedAiAvatars,
  loadSavedUploadedModels,
  persistPinnedMainAvatarIds,
  persistSavedAiAvatars,
  saveUploadedModelToDb,
} from "./utils/savedAvatarsStore";
import {
  deleteCloudAvatar,
  deleteCloudPreset,
  listCloudAvatars,
  listCloudPresets,
  saveCloudAvatar,
  saveCloudPreset,
  type CloudScenePreset,
} from "./utils/cloudAvatars";
import {
  exportAvatarBundleZip,
  importAvatarBundleZip,
} from "./utils/avatarBundleExporter";
import { getSharedAvatarById } from "./utils/sharedGallery";
import { MarketplaceModal } from "./components/MarketplaceModal";
import {
  DEFAULT_EXPRESSION_MACROS,
  DEFAULT_WATERMARK,
  StudioExtrasDrawer,
  type CustomPropOverlay,
  type ExpressionMacro,
  type OverlayCorner,
  type WatermarkConfig,
} from "./components/StudioExtrasDrawer";
import { VirtualCamModal, type VcamResolution } from "./components/VirtualCamModal";
import { DesktopAppModal } from "./components/DesktopAppModal";
import { useOnlineStatus } from "./hooks/usePWAInstall";

const USER_AVATAR_SRC = "/assets/aistudio/Screenshot_20261216_173716_d0bfea42.jpg";

const DEFAULT_IMAGE_AVATAR: ImageAvatarConfig = {
  src: USER_AVATAR_SRC,
  label: "Cosmic Warrior",
  removeBackdrop: true,
  backdropThreshold: 58,
  maskStaticFace: true,
  tintColor: "#0ea5e9",
  scale: 1.0,
  leftEyeX: -0.13,
  rightEyeX: 0.15,
  eyeY: 0.122,
  mouthY: 0.275,
};

type InspectorTab = "face" | "layers" | "audio";

const INITIAL_FRAME: FaceTrackingFrame = {
  detected: true,
  trackingEngine: "demo",
  yaw: 0,
  pitch: 0,
  roll: 0,
  headX: 0,
  headY: 0,
  mouthOpen: 0,
  leftEye: { cx: 0.35, cy: 0.4, w: 0.19, h: 0.14 },
  rightEye: { cx: 0.65, cy: 0.4, w: 0.19, h: 0.14 },
  mouth: { cx: 0.5, cy: 0.68, w: 0.29, h: 0.22 },
  fullFace: { cx: 0.5, cy: 0.5, w: 0.58, h: 0.68 },
};

export default function App() {
  const urlParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const initialVcam = urlParams.get("vcam") === "1";
  const initialObs = urlParams.get("obs") === "1" || initialVcam;
  const initialCam = urlParams.get("cam") === "1";
  const initialMic = urlParams.get("mic") === "1";
  const initialBg = (urlParams.get("bg") as BackgroundMode | null) || "studio";
  const initialMirror = urlParams.get("mirror") === "1";
  const initialResParam = urlParams.get("res");
  const initialVcamRes: VcamResolution =
    initialResParam === "1080p" || initialResParam === "portrait" ? initialResParam : "720p";

  const {
    user,
    profile,
    authReady,
    authBusy,
    authError,
    signInWithGoogle,
    signOutUser,
    clearAuthError,
  } = useAuth();
  const initialViewParam = urlParams.get("view");
  const [activeView, setActiveView] = useState<"studio" | "landing" | "pricing">(
    !initialObs && initialViewParam === "landing"
      ? "landing"
      : !initialObs && initialViewParam === "pricing"
        ? "pricing"
        : "studio"
  );
  const [cloudSyncBusy, setCloudSyncBusy] = useState(false);
  const [bundleBusy, setBundleBusy] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [vcamModalOpen, setVcamModalOpen] = useState(false);
  const [desktopModalOpen, setDesktopModalOpen] = useState(false);
  const isOnline = useOnlineStatus();
  const [vcamMode, setVcamMode] = useState(initialVcam);
  const [vcamMirror, setVcamMirror] = useState(initialMirror);
  const [vcamResolution, setVcamResolution] = useState<VcamResolution>(initialVcamRes);
  const [vcamWakeLock, setVcamWakeLock] = useState(true);
  const [pipActive, setPipActive] = useState(false);
  const [pipError, setPipError] = useState<string | null>(null);
  const pipVideoRef = useRef<HTMLVideoElement | null>(null);
  const pipStreamRef = useRef<MediaStream | null>(null);
  const [presetsBusy, setPresetsBusy] = useState(false);

  const [scenePresets, setScenePresets] = useState<CloudScenePreset[]>(() => {
    try {
      const raw = window.localStorage.getItem("shellcast_presets_v1");
      return raw ? (JSON.parse(raw) as CloudScenePreset[]) : [];
    } catch {
      return [];
    }
  });
  const [expressionMacros, setExpressionMacros] = useState<ExpressionMacro[]>(() => {
    try {
      const raw = window.localStorage.getItem("shellcast_macros_v1");
      const parsed = raw ? (JSON.parse(raw) as ExpressionMacro[]) : null;
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_EXPRESSION_MACROS;
    } catch {
      return DEFAULT_EXPRESSION_MACROS;
    }
  });
  const [customProps, setCustomProps] = useState<CustomPropOverlay[]>(() => {
    try {
      const raw = window.localStorage.getItem("shellcast_custom_props_v1");
      return raw ? (JSON.parse(raw) as CustomPropOverlay[]) : [];
    } catch {
      return [];
    }
  });
  const [watermarkConfig, setWatermarkConfig] = useState<WatermarkConfig>(() => {
    try {
      const raw = window.localStorage.getItem("shellcast_watermark_v1");
      return raw ? { ...DEFAULT_WATERMARK, ...(JSON.parse(raw) as Partial<WatermarkConfig>) } : DEFAULT_WATERMARK;
    } catch {
      return DEFAULT_WATERMARK;
    }
  });

  const [obsCleanStage, setObsCleanStage] = useState(initialObs);
  const [obsModalOpen, setObsModalOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("face");

  // Input sources
  const [sourceMode, setSourceMode] = useState<SourceMode>("demo");
  const [webcamStatus, setWebcamStatus] = useState<"idle" | "starting" | "active" | "error">(
    "idle"
  );
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [demoMood, setDemoMood] = useState<DemoMood>("chatting");
  const [micActive, setMicActive] = useState(false);
  const [micStarting, setMicStarting] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [micGain, setMicGain] = useState(1.0);
  const [micDevices, setMicDevices] = useState<MicDeviceOption[]>([]);
  const [selectedMicId, setSelectedMicId] = useState("");
  const [micMonitor, setMicMonitor] = useState(false);
  const [voiceFx, setVoiceFx] = useState<VoiceFxMode>("off");
  const [micError, setMicError] = useState<string | null>(null);

  // Avatar & Stage settings
  const [rigMode, setRigMode] = useState<RigMode>("3d-warrior");
  const [imageAvatarConfig, setImageAvatarConfig] =
    useState<ImageAvatarConfig>(DEFAULT_IMAGE_AVATAR);
  const [backgroundMode, setBackgroundMode] = useState<BackgroundMode>(
    ["studio", "chroma-green", "chroma-magenta", "transparent"].includes(initialBg)
      ? initialBg
      : "studio"
  );
  const [accessories, setAccessories] = useState<AccessoriesState>({
    helmet: false,
    headset: false,
    shades: false,
    cowboyHat: false,
    rageMode: false,
    sweatDrops: false,
  });

  // Cutout calibration
  const [editCutouts, setEditCutouts] = useState(false);
  const [cutoutConfig, setCutoutConfig] = useState<CutoutConfig>({
    mode: "native",
    eyeScale: 1.0,
    eyeWidth: 1.0,
    eyeHeight: 1.0,
    eyeSpacing: 1.0,
    eyeYOffset: 0.0,
    mouthScale: 1.0,
    mouthWidth: 1.0,
    mouthHeight: 1.0,
    mouthYOffset: 0.0,
    feather: 0.24,
    shellTintBlend: 0.16,
    contrast: 1.1,
    mirrorSource: true,
    lockEyes: true,
  });

  // Physics config
  const [physicsConfig, setPhysicsConfig] = useState<PhysicsConfig>({
    stiffness: 115,
    damping: 12,
    wobbleAmount: 1.05,
    micBounce: 1.0,
    idleFloat: 0.85,
  });

  const [manualCalibration, setManualCalibration] = useState<ManualCalibration>(
    DEFAULT_MANUAL_CALIBRATION
  );

  // Layered SVG state
  const [activeSvg, setActiveSvg] = useState<string>(SVG_RIG_PRESETS[0].svg);
  const [svgFaceOffset, setSvgFaceOffset] = useState({ x: 0, y: -0.06, scale: 1.0 });

  // AI 3D Procedural Avatar Designer state (persisted in-app via localStorage)
  const [custom3dSpecs, setCustom3dSpecs] = useState<AI3DAvatarSpec[]>(() => loadSavedAiAvatars());
  const [activeCustom3dId, setActiveCustom3dId] = useState<string | null>(
    () => loadSavedAiAvatars()[0]?.id ?? null
  );
  const [ai3dPrompt, setAi3dPrompt] = useState(
    "Golden Super Saiyan Fox with cyber scouter and dark armor"
  );
  const [aiAttachedModel, setAiAttachedModel] = useState<Uploaded3DModelAsset | null>(null);
  const [ai3dLoading, setAi3dLoading] = useState(false);
  const [ai3dProgress, setAi3dProgress] = useState(0);
  const [ai3dError, setAi3dError] = useState<string | null>(null);
  const [aiSaveNotice, setAiSaveNotice] = useState<string | null>(null);

  // Uploaded 3D WebGL Models (.glb / .obj / .obj.txt) — persisted via IndexedDB
  const [uploaded3dModels, setUploaded3dModels] = useState<Uploaded3DModelAsset[]>([]);
  const [activeUploaded3dId, setActiveUploaded3dId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pinnedMainAvatarIds, setPinnedMainAvatarIds] = useState<string[]>(() =>
    loadPinnedMainAvatarIds()
  );
  const manuallyUnpinnedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    persistSavedAiAvatars(custom3dSpecs);
  }, [custom3dSpecs]);

  useEffect(() => {
    persistPinnedMainAvatarIds(pinnedMainAvatarIds);
  }, [pinnedMainAvatarIds]);

  const pinMainAvatar = useCallback((id: string) => {
    if (!id) return;
    manuallyUnpinnedIdsRef.current.delete(id);
    setPinnedMainAvatarIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  useEffect(() => {
    const autoPinPattern = /(?:obsidian|osiden|sculptly|sculpt)/i;
    const matchedIds: string[] = [];
    for (const spec of custom3dSpecs) {
      if (autoPinPattern.test(spec.name) && !manuallyUnpinnedIdsRef.current.has(spec.id)) {
        matchedIds.push(spec.id);
      }
    }
    for (const model of uploaded3dModels) {
      if (autoPinPattern.test(model.name) && !manuallyUnpinnedIdsRef.current.has(model.id)) {
        matchedIds.push(model.id);
      }
    }
    if (matchedIds.length === 0) return;
    setPinnedMainAvatarIds((prev) => {
      const missing = matchedIds.filter((id) => !prev.includes(id));
      return missing.length > 0 ? [...prev, ...missing] : prev;
    });
  }, [custom3dSpecs, uploaded3dModels]);

  const togglePinMainAvatar = useCallback((id: string) => {
    setPinnedMainAvatarIds((prev) => {
      if (prev.includes(id)) {
        manuallyUnpinnedIdsRef.current.add(id);
        return prev.filter((item) => item !== id);
      }
      manuallyUnpinnedIdsRef.current.delete(id);
      return [...prev, id];
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadSavedUploadedModels().then((models) => {
      if (cancelled || models.length === 0) return;
      setUploaded3dModels((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const merged = [...prev, ...models.filter((m) => !seen.has(m.id))];
        return merged;
      });
      setActiveUploaded3dId((curr) => curr ?? models[0].id);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const flashSaveNotice = useCallback((msg: string) => {
    setAiSaveNotice(msg);
    window.setTimeout(() => {
      setAiSaveNotice((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    setCloudSyncBusy(true);
    void listCloudAvatars(user.uid)
      .then((cloudSpecs) => {
        if (cancelled || cloudSpecs.length === 0) return;
        setCustom3dSpecs((prev) => {
          const map = new Map<string, AI3DAvatarSpec>();
          for (const item of [...prev, ...cloudSpecs]) {
            const existing = map.get(item.id);
            if (!existing || (item.savedAt ?? 0) >= (existing.savedAt ?? 0)) {
              map.set(item.id, item);
            }
          }
          const merged = Array.from(map.values()).sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0));
          return merged;
        });
        setActiveCustom3dId((curr) => curr ?? cloudSpecs[0]?.id ?? null);
      })
      .catch((err) => {
        console.error("Could not load cloud avatars:", err);
      })
      .finally(() => {
        if (!cancelled) setCloudSyncBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const activeCustom3dSpec = useMemo(
    () => custom3dSpecs.find((s) => s.id === activeCustom3dId) ?? custom3dSpecs[0] ?? null,
    [activeCustom3dId, custom3dSpecs]
  );

  const activeUploaded3dModel = useMemo(
    () => uploaded3dModels.find((m) => m.id === activeUploaded3dId) ?? uploaded3dModels[0] ?? null,
    [activeUploaded3dId, uploaded3dModels]
  );

  const handleAiAttachModelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const lower = file.name.toLowerCase();
    const label = file.name.replace(/(\.obj)?\.[^.]+$/i, "") || "Uploaded Model";
    setAi3dError(null);
    try {
      const buffer = await file.arrayBuffer();
      const headBytes = new Uint8Array(buffer.slice(0, 4));
      const isGlbBinary =
        headBytes[0] === 0x67 && headBytes[1] === 0x6c && headBytes[2] === 0x54 && headBytes[3] === 0x46;

      if (isGlbBinary || lower.endsWith(".glb") || lower.endsWith(".gltf")) {
        setAiAttachedModel({ id: `ai-up-${Date.now()}`, name: label, format: "glb", buffer });
        return;
      }

      const rawText = new TextDecoder().decode(buffer).replace(/^\uFEFF/, "");
      if (lower.endsWith(".obj") || lower.endsWith(".txt") || /^\s*v\s+[-+]?\d/m.test(rawText)) {
        if (!/^\s*v\s+[-+]?\d/m.test(rawText)) {
          setAi3dError("Attached text file does not contain valid OBJ vertex data ('v x y z').");
          return;
        }
        setAiAttachedModel({ id: `ai-up-${Date.now()}`, name: label, format: "obj", text: rawText });
        return;
      }

      setAi3dError("Unsupported 3D attachment. Please attach a .glb, .gltf, .obj, or .obj.txt file.");
    } catch {
      setAi3dError("Could not read the attached 3D file.");
    }
  };

  const handleGenerateAi3dAvatar = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = ai3dPrompt.trim();
    if (!trimmed && !aiAttachedModel) return;
    if (ai3dLoading) return;

    const attached = aiAttachedModel;
    setAi3dLoading(true);
    setAi3dProgress(15);
    setAi3dError(null);
    const progressInterval = setInterval(() => {
      setAi3dProgress((prev) => (prev >= 92 ? 92 : prev + Math.floor(Math.random() * 16) + 12));
    }, 180);

    try {
      const payload: Record<string, unknown> = {
        prompt: trimmed || "Style and enhance this 3D model",
      };
      if (attached) {
        payload.uploadedModel = {
          name: attached.name,
          format: attached.format,
          textSnippet: typeof attached.text === "string" ? attached.text.slice(0, 600) : undefined,
        };
      }
      const res = await fetch("/api/ai-3d-avatar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const rawBody = await res.text();
      let data: { spec?: AI3DAvatarSpec; error?: string } = {};
      if (rawBody) {
        try {
          data = JSON.parse(rawBody) as { spec?: AI3DAvatarSpec; error?: string };
        } catch {
          clearInterval(progressInterval);
          setAi3dError(
            res.status === 413
              ? "The attached 3D file summary was too large to send. Try again with a smaller file or prompt."
              : `AI WebGL Model Generator returned an unexpected response (HTTP ${res.status}). Please try again.`
          );
          return;
        }
      }
      clearInterval(progressInterval);
      setAi3dProgress(100);

      if (!res.ok || !data.spec) {
        setAi3dError(data.error || `Could not generate AI WebGL model (HTTP ${res.status}).`);
        return;
      }

      const savedSpec: AI3DAvatarSpec = {
        ...data.spec,
        savedAt: Date.now(),
        ...(attached ? { linkedUploadedModelId: attached.id } : {}),
      };
      setCustom3dSpecs((prev) => [savedSpec, ...prev.filter((s) => s.id !== savedSpec.id)]);
      setActiveCustom3dId(savedSpec.id);

      if (attached) {
        const savedModel: Uploaded3DModelAsset = {
          ...attached,
          name: savedSpec.name || attached.name,
          savedAt: Date.now(),
        };
        setUploaded3dModels((prev) => [savedModel, ...prev.filter((m) => m.id !== savedModel.id)]);
        setActiveUploaded3dId(savedModel.id);
        void saveUploadedModelToDb(savedModel);
        pinMainAvatar(savedSpec.id);
        pinMainAvatar(savedModel.id);
        selectRigMode("3d-uploaded");
        setAiAttachedModel(null);
      } else {
        selectRigMode("3d-custom");
      }
      flashSaveNotice(
        user ? `Saved "${savedSpec.name}" locally & syncing to cloud` : `Saved "${savedSpec.name}" inside the app`
      );
      if (user) {
        void saveCloudAvatar(user.uid, savedSpec).catch((err) => {
          console.error("Cloud save failed:", err);
        });
      }
    } catch (err: unknown) {
      clearInterval(progressInterval);
      const detail = err instanceof Error ? err.message : "";
      setAi3dError(
        !navigator.onLine
          ? "You appear to be offline. Connect to the internet to generate a new AI WebGL model."
          : detail
            ? `Could not reach AI WebGL Model Generator (${detail}). Please try again.`
            : "Could not reach AI WebGL Model Generator. Please try again."
      );
    } finally {
      setTimeout(() => {
        setAi3dLoading(false);
        setAi3dProgress(0);
      }, 300);
    }
  };

  const handleSaveCurrentSpecInApp = () => {
    const spec = activeCustom3dSpec;
    if (!spec) return;
    const updated: AI3DAvatarSpec = { ...spec, savedAt: Date.now() };
    setCustom3dSpecs((prev) => [updated, ...prev.filter((s) => s.id !== updated.id)]);
    persistSavedAiAvatars([updated, ...custom3dSpecs.filter((s) => s.id !== updated.id)]);
    if (user) {
      setCloudSyncBusy(true);
      void saveCloudAvatar(user.uid, updated)
        .then(() => flashSaveNotice(`Saved "${updated.name}" to your cloud library`))
        .catch((err) => {
          console.error("Cloud avatar save failed:", err);
          flashSaveNotice(`Saved "${updated.name}" locally (cloud sync failed)`);
        })
        .finally(() => setCloudSyncBusy(false));
    } else {
      flashSaveNotice(`Saved "${updated.name}" to your library`);
    }
  };

  const handleSyncLocalToCloud = async () => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    if (custom3dSpecs.length === 0) {
      flashSaveNotice("No local AI avatars to sync yet");
      return;
    }
    setCloudSyncBusy(true);
    try {
      await Promise.all(custom3dSpecs.map((spec) => saveCloudAvatar(user.uid, spec)));
      flashSaveNotice(`Synced ${custom3dSpecs.length} avatar${custom3dSpecs.length === 1 ? "" : "s"} to cloud`);
    } catch (err) {
      console.error("Cloud sync error:", err);
      setAi3dError("Could not sync avatars to cloud. Check your connection and try again.");
    } finally {
      setCloudSyncBusy(false);
    }
  };

  const handleDeleteSavedAiAvatar = (id: string) => {
    const target = custom3dSpecs.find((s) => s.id === id);
    const nextSpecs = custom3dSpecs.filter((s) => s.id !== id);
    setCustom3dSpecs(nextSpecs);
    setPinnedMainAvatarIds((prev) =>
      prev.filter((pid) => pid !== id && pid !== target?.linkedUploadedModelId)
    );
    if (user) {
      void deleteCloudAvatar(user.uid, id).catch((err) => {
        console.error("Cloud delete failed:", err);
      });
    }
    if (activeCustom3dId === id) {
      setActiveCustom3dId(nextSpecs[0]?.id ?? null);
      if (rigMode === "3d-custom") {
        selectRigMode(nextSpecs.length > 0 ? "3d-custom" : "3d-warrior");
      }
    }
    if (target?.linkedUploadedModelId) {
      const modelId = target.linkedUploadedModelId;
      setUploaded3dModels((prev) => prev.filter((m) => m.id !== modelId));
      void deleteUploadedModelFromDb(modelId);
      if (activeUploaded3dId === modelId) {
        setActiveUploaded3dId(null);
        if (rigMode === "3d-uploaded") {
          selectRigMode("3d-warrior");
        }
      }
    }
  };

  const handleDeleteUploadedModel = (id: string) => {
    setPinnedMainAvatarIds((prev) => prev.filter((pid) => pid !== id));
    setUploaded3dModels((prev) => {
      const next = prev.filter((m) => m.id !== id);
      if (activeUploaded3dId === id) {
        setActiveUploaded3dId(next[0]?.id ?? null);
        if (rigMode === "3d-uploaded") {
          selectRigMode(next.length > 0 ? "3d-uploaded" : "3d-warrior");
        }
      }
      return next;
    });
    void deleteUploadedModelFromDb(id);
  };

  const handleSaveAiAvatar = () => {
    const spec = activeCustom3dSpec;
    if (!spec) return;
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(spec, null, 2));
    const dlAnchor = document.createElement("a");
    dlAnchor.setAttribute("href", dataStr);
    dlAnchor.setAttribute("download", `${spec.name.toLowerCase().replace(/\s+/g, "-")}-avatar-spec.json`);
    document.body.appendChild(dlAnchor);
    dlAnchor.click();
    dlAnchor.remove();
  };

  const handleExportBundle = async () => {
    if (bundleBusy) return;
    setBundleBusy(true);
    try {
      let previewDataUrl: string | null = null;
      try {
        previewDataUrl = stageCanvasRef.current?.toDataURL("image/png") ?? null;
      } catch {
        previewDataUrl = null;
      }
      const linkedModel = activeCustom3dSpec?.linkedUploadedModelId
        ? uploaded3dModels.find((m) => m.id === activeCustom3dSpec.linkedUploadedModelId) ?? null
        : rigMode === "3d-uploaded"
          ? activeUploaded3dModel
          : null;
      const bundleName = activeCustom3dSpec?.name || linkedModel?.name || rigMode;
      const filename = await exportAvatarBundleZip({
        name: bundleName,
        rigMode,
        avatarSpec: activeCustom3dSpec,
        uploadedModel: linkedModel,
        backgroundMode,
        voiceFx,
        cutout: cutoutConfig,
        physics: physicsConfig,
        accessories,
        previewDataUrl,
      });
      flashSaveNotice(`Exported ${filename}`);
    } catch (err) {
      console.error("Bundle export failed:", err);
      setAi3dError("Could not export avatar bundle .zip.");
    } finally {
      setBundleBusy(false);
    }
  };

  const selectRigMode = useCallback((nextMode: RigMode) => {
    setRigMode(nextMode);
    if (
      nextMode === "3d-bat" ||
      nextMode === "3d-sculpt" ||
      nextMode === "3d-knight" ||
      nextMode === "3d-warrior" ||
      nextMode === "3d-obsidian" ||
      nextMode === "3d-frose" ||
      nextMode === "3d-zenofrost" ||
      nextMode === "3d-uploaded"
    ) {
      setCutoutConfig((c) => (c.mode === "native" ? c : { ...c, mode: "native" }));
      setEditCutouts(false);
    } else {
      setCutoutConfig((c) => (c.mode === "native" ? { ...c, mode: "eyes-mouth" } : c));
    }
    if (nextMode === "svg-rig") setInspectorTab("layers");
  }, []);

  const handleUploadAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    setUploadError(null);
    const lower = file.name.toLowerCase();
    const label = file.name.replace(/\.[^.]+$/, "") || "Uploaded Avatar";

    try {
      if (lower.endsWith(".zip")) {
        const { manifest, uploadedModel } = await importAvatarBundleZip(file);
        if (manifest.studioSettings) {
          setBackgroundMode(manifest.studioSettings.backgroundMode);
          setVoiceFx(manifest.studioSettings.voiceFx);
          setCutoutConfig(manifest.studioSettings.cutout);
          setPhysicsConfig(manifest.studioSettings.physics);
          setAccessories(manifest.studioSettings.accessories);
        }
        let nextModelId: string | undefined;
        if (uploadedModel) {
          setUploaded3dModels((prev) => [uploadedModel, ...prev.filter((m) => m.id !== uploadedModel.id)]);
          setActiveUploaded3dId(uploadedModel.id);
          void saveUploadedModelToDb(uploadedModel);
          pinMainAvatar(uploadedModel.id);
          nextModelId = uploadedModel.id;
        }
        if (manifest.avatarSpec) {
          const imported: AI3DAvatarSpec = {
            ...manifest.avatarSpec,
            id: manifest.avatarSpec.id || `ai-3d-${Date.now()}`,
            savedAt: Date.now(),
            ...(nextModelId ? { linkedUploadedModelId: nextModelId } : {}),
          };
          setCustom3dSpecs((prev) => [imported, ...prev.filter((s) => s.id !== imported.id)]);
          setActiveCustom3dId(imported.id);
          pinMainAvatar(imported.id);
          if (user) {
            void saveCloudAvatar(user.uid, imported).catch((err) => {
              console.error("Cloud save failed:", err);
            });
          }
        }
        if (nextModelId) {
          selectRigMode("3d-uploaded");
        } else if (manifest.avatarSpec) {
          selectRigMode("3d-custom");
        } else if (manifest.rigMode) {
          selectRigMode(manifest.rigMode);
        }
        flashSaveNotice(`Imported bundle "${manifest.name}" into main Avatar Body list`);
        return;
      }

      if (lower.endsWith(".json")) {
        const rawJson = await file.text();
        const parsed = JSON.parse(rawJson);
        if (!isValidAiAvatarSpec(parsed)) {
          setUploadError("JSON file is not a valid saved ShellCast AI avatar spec.");
          return;
        }
        const imported: AI3DAvatarSpec = {
          ...parsed,
          id: parsed.id || `ai-3d-${Date.now()}`,
          savedAt: Date.now(),
        };
        setCustom3dSpecs((prev) => [imported, ...prev.filter((s) => s.id !== imported.id)]);
        setActiveCustom3dId(imported.id);
        pinMainAvatar(imported.id);
        if (user) {
          void saveCloudAvatar(user.uid, imported).catch((err) => {
            console.error("Cloud save failed:", err);
          });
        }
        selectRigMode("3d-custom");
        flashSaveNotice(`Imported "${imported.name}" into main Avatar Body list`);
        return;
      }

      if (lower.endsWith(".glb") || lower.endsWith(".gltf")) {
        const buffer = await file.arrayBuffer();
        if (buffer.byteLength === 0) {
          setUploadError("Uploaded 3D file is empty.");
          return;
        }
        const asset: Uploaded3DModelAsset = {
          id: `up-3d-${Date.now()}`,
          name: label,
          format: "glb",
          buffer,
          savedAt: Date.now(),
        };
        setUploaded3dModels((prev) => [asset, ...prev]);
        setActiveUploaded3dId(asset.id);
        void saveUploadedModelToDb(asset);
        pinMainAvatar(asset.id);
        selectRigMode("3d-uploaded");
        flashSaveNotice(`Added "${asset.name}" to main Avatar Body list`);
        return;
      }

      // Sniff binary GLB header or Wavefront OBJ text even when saved as .txt or with BOM/leading whitespace
      const rawBuffer = await file.arrayBuffer();
      const magic = new Uint8Array(rawBuffer.slice(0, 4));
      const isGlbMagic = magic[0] === 0x67 && magic[1] === 0x6c && magic[2] === 0x54 && magic[3] === 0x46;
      if (isGlbMagic) {
        const asset: Uploaded3DModelAsset = {
          id: `up-3d-${Date.now()}`,
          name: label,
          format: "glb",
          buffer: rawBuffer,
          savedAt: Date.now(),
        };
        setUploaded3dModels((prev) => [asset, ...prev]);
        setActiveUploaded3dId(asset.id);
        void saveUploadedModelToDb(asset);
        pinMainAvatar(asset.id);
        selectRigMode("3d-uploaded");
        flashSaveNotice(`Added "${asset.name}" to main Avatar Body list`);
        return;
      }

      const decodedText =
        lower.endsWith(".obj") || lower.endsWith(".txt")
          ? new TextDecoder().decode(rawBuffer).replace(/^\uFEFF/, "")
          : "";
      if (decodedText && /^\s*v\s+[-+]?\d/m.test(decodedText)) {
        const asset: Uploaded3DModelAsset = {
          id: `up-3d-${Date.now()}`,
          name: label.replace(/\.obj$/i, ""),
          format: "obj",
          text: decodedText,
          savedAt: Date.now(),
        };
        setUploaded3dModels((prev) => [asset, ...prev]);
        setActiveUploaded3dId(asset.id);
        void saveUploadedModelToDb(asset);
        pinMainAvatar(asset.id);
        selectRigMode("3d-uploaded");
        flashSaveNotice(`Added "${asset.name}" to main Avatar Body list`);
        return;
      }
      if (lower.endsWith(".obj") || lower.endsWith(".txt")) {
        setUploadError(
          "Text file does not appear to contain valid Wavefront OBJ vertex data (lines starting with 'v ')."
        );
        return;
      }

      if (lower.endsWith(".svg") || file.type === "image/svg+xml") {
        const rawSvg = await file.text();
        if (!/<svg[\s>]/i.test(rawSvg)) {
          setUploadError("SVG file is missing a valid <svg> root element.");
          return;
        }
        setActiveSvg(sanitizeSvg(rawSvg));
        selectRigMode("svg-rig");
        return;
      }

      if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(lower)) {
        setUploadError(
          "Unsupported file format. Upload a .glb, .gltf, .obj, .obj.txt, .svg, or image file."
        );
        return;
      }

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === "string") resolve(reader.result);
          else reject(new Error("Could not read image data."));
        };
        reader.onerror = () => reject(new Error("Failed to read uploaded image file."));
        reader.readAsDataURL(file);
      });

      await new Promise<void>((resolve, reject) => {
        const testImg = new Image();
        testImg.onload = () => resolve();
        testImg.onerror = () => reject(new Error("Image could not be decoded by the browser."));
        testImg.src = dataUrl;
      });

      setImageAvatarConfig((cfg) => ({
        ...cfg,
        src: dataUrl,
        label,
      }));
      selectRigMode("image-rig");
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed. Please try another file.");
    }
  };

  // Live telemetry
  const [telemetry, setTelemetry] = useState({
    fps: 60,
    micDb: -60,
    micLevel: 0,
    frame: INITIAL_FRAME,
  });
  const [trackerStatus, setTrackerStatus] = useState<"ready" | "loading" | "fallback">("loading");
  const [resetSignal, setResetSignal] = useState(0);

  // Recording state
  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  // Refs for hardware & engines
  const webcamVideoRef = useRef<HTMLVideoElement | null>(null);
  const webcamStreamRef = useRef<MediaStream | null>(null);
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cutoutLayoutRef = useRef<StageCutoutLayout | null>(null);
  const [demoActorCanvas, setDemoActorCanvas] = useState<HTMLCanvasElement | null>(null);

  const faceTracker = useMemo(() => new FaceTrackerEngine(), []);
  const audioEngine = useMemo(() => new StudioAudioEngine(), []);

  useEffect(() => {
    return () => {
      webcamStreamRef.current?.getTracks().forEach((t) => t.stop());
      faceTracker.dispose();
      audioEngine.dispose();
    };
  }, [audioEngine, faceTracker]);

  // Start / stop webcam
  const enableWebcam = useCallback(async () => {
    if (webcamStatus === "starting") return;
    setWebcamError(null);
    setWebcamStatus("starting");

    try {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
        throw new Error("Camera API unavailable in this browser context");
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
        audio: false,
      });
      webcamStreamRef.current = stream;
      if (webcamVideoRef.current) {
        webcamVideoRef.current.srcObject = stream;
        await webcamVideoRef.current.play().catch(() => {
          // Allow stream to continue even if autoplay promise rejects briefly
        });
      }
      setSourceMode("webcam");
      setWebcamStatus("active");

      setTrackerStatus("loading");
      const ok = await faceTracker.ensureModel();
      setTrackerStatus(ok ? "ready" : "fallback");
    } catch (err) {
      setWebcamStatus("error");
      setSourceMode("demo");
      setWebcamError(
        err instanceof Error
          ? `Camera unavailable (${err.message}). Staying on Demo Actor.`
          : "Camera permission denied. Staying on Demo Actor."
      );
    }
  }, [faceTracker, webcamStatus]);

  useEffect(() => {
    if (initialCam) {
      void enableWebcam();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const disableWebcam = useCallback(() => {
    webcamStreamRef.current?.getTracks().forEach((t) => t.stop());
    webcamStreamRef.current = null;
    if (webcamVideoRef.current) {
      webcamVideoRef.current.srcObject = null;
    }
    setWebcamStatus("idle");
    setSourceMode("demo");
  }, []);

  const refreshMicDevices = useCallback(async () => {
    const inputs = await audioEngine.listAudioInputs();
    setMicDevices(inputs);
    const currentId = audioEngine.getActiveDeviceId();
    if (currentId && inputs.some((d) => d.deviceId === currentId)) {
      setSelectedMicId(currentId);
    } else if (!selectedMicId && inputs[0]?.deviceId) {
      setSelectedMicId(inputs[0].deviceId);
    }
  }, [audioEngine, selectedMicId]);

  useEffect(() => {
    void refreshMicDevices();
    const md = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    if (!md?.addEventListener) return;
    const onDeviceChange = () => {
      void refreshMicDevices();
    };
    md.addEventListener("devicechange", onDeviceChange);
    return () => md.removeEventListener("devicechange", onDeviceChange);
  }, [refreshMicDevices]);

  // Mic start / stop / device switch
  const startMicWithDevice = useCallback(
    async (deviceId?: string) => {
      setMicError(null);
      setMicStarting(true);
      try {
        await audioEngine.startMic(deviceId);
        audioEngine.setMicMuted(false);
        audioEngine.setMicGain(micGain);
        setMicMuted(false);
        setMicActive(true);
        await refreshMicDevices();
      } catch (err) {
        setMicActive(false);
        setMicError(
          err instanceof Error ? err.message : "Microphone permission denied."
        );
      } finally {
        setMicStarting(false);
      }
    },
    [audioEngine, micGain, refreshMicDevices]
  );

  const toggleMic = useCallback(async () => {
    if (micStarting) return;
    setMicError(null);
    if (micActive) {
      audioEngine.stopMic();
      setMicActive(false);
      setMicMuted(false);
    } else {
      await startMicWithDevice(selectedMicId || undefined);
    }
  }, [audioEngine, micActive, micStarting, selectedMicId, startMicWithDevice]);

  const handleSelectMicDevice = useCallback(
    async (deviceId: string) => {
      setSelectedMicId(deviceId);
      if (micActive) {
        await startMicWithDevice(deviceId);
      }
    },
    [micActive, startMicWithDevice]
  );

  const toggleMicMute = useCallback(() => {
    const next = !micMuted;
    setMicMuted(next);
    audioEngine.setMicMuted(next);
  }, [audioEngine, micMuted]);

  useEffect(() => {
    if (initialMic) {
      void startMicWithDevice();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keyboard shortcuts (1-6 props, QWER/ASDF soundboard, Esc exits OBS clean stage)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "Escape" && obsCleanStage) {
        setObsCleanStage(false);
        return;
      }

      if (e.key === "1") setAccessories((a) => ({ ...a, helmet: !a.helmet, cowboyHat: false }));
      if (e.key === "2") setAccessories((a) => ({ ...a, headset: !a.headset }));
      if (e.key === "3") setAccessories((a) => ({ ...a, shades: !a.shades }));
      if (e.key === "4") setAccessories((a) => ({ ...a, cowboyHat: !a.cowboyHat, helmet: false }));
      if (e.key === "5") setAccessories((a) => ({ ...a, rageMode: !a.rageMode }));
      if (e.key === "6") setAccessories((a) => ({ ...a, sweatDrops: !a.sweatDrops }));

      const upper = e.key.toUpperCase();
      const pad = SOUNDBOARD_PADS.find((p) => p.hotkey === upper);
      if (pad && inspectorTab === "audio") {
        audioEngine.playSound(pad.id);
      }

      // Additive expression macros (default keys 7, 8, 9, 0, - — never conflicts with 1-6 or audio pads)
      const macro = expressionMacros.find(
        (m) => m.hotkey.toUpperCase() === upper && !["1", "2", "3", "4", "5", "6"].includes(m.hotkey)
      );
      if (macro && !(inspectorTab === "audio" && pad)) {
        setDemoMood(macro.mood);
        setAccessories((a) => ({ ...a, ...macro.accessories }));
        if (macro.soundId) audioEngine.playSound(macro.soundId);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [audioEngine, expressionMacros, inspectorTab, obsCleanStage]);

  // Persist optional studio extras locally without altering default operation
  useEffect(() => {
    try {
      window.localStorage.setItem("shellcast_presets_v1", JSON.stringify(scenePresets));
    } catch {
      // ignore quota
    }
  }, [scenePresets]);

  useEffect(() => {
    try {
      window.localStorage.setItem("shellcast_macros_v1", JSON.stringify(expressionMacros));
    } catch {
      // ignore quota
    }
  }, [expressionMacros]);

  useEffect(() => {
    try {
      window.localStorage.setItem("shellcast_custom_props_v1", JSON.stringify(customProps));
    } catch {
      // ignore quota
    }
  }, [customProps]);

  useEffect(() => {
    try {
      window.localStorage.setItem("shellcast_watermark_v1", JSON.stringify(watermarkConfig));
    } catch {
      // ignore quota
    }
  }, [watermarkConfig]);

  // Sync cloud stage presets when signed in
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    void listCloudPresets(user.uid)
      .then((remote) => {
        if (cancelled || remote.length === 0) return;
        setScenePresets((prev) => {
          const map = new Map<string, CloudScenePreset>();
          for (const item of [...prev, ...remote]) {
            const cur = map.get(item.id);
            if (!cur || (item.updatedAt ?? 0) >= (cur.updatedAt ?? 0)) {
              map.set(item.id, item);
            }
          }
          return Array.from(map.values()).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
        });
      })
      .catch((err) => console.error("Could not load cloud presets:", err));
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Load shared avatar link (?share=<id>) on initial mount if present
  useEffect(() => {
    const shareId = urlParams.get("share");
    if (!shareId) return;
    let cancelled = false;
    void getSharedAvatarById(shareId)
      .then((listing) => {
        if (cancelled || !listing) return;
        const imported: AI3DAvatarSpec = {
          ...listing.spec,
          id: `shared_${listing.id}`,
          savedAt: Date.now(),
        };
        setCustom3dSpecs((prev) => [imported, ...prev.filter((s) => s.id !== imported.id)]);
        setActiveCustom3dId(imported.id);
        selectRigMode("3d-custom");
        flashSaveNotice(`Loaded shared avatar "${imported.name}"`);
      })
      .catch((err) => {
        console.error("Could not load shared avatar link:", err);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep screen awake during Virtual Camera sessions when supported
  useEffect(() => {
    if (!obsCleanStage || !vcamWakeLock || !("wakeLock" in navigator)) return;
    let sentinel: { release: () => Promise<void> } | null = null;
    let active = true;
    const req = async () => {
      try {
        const wl = await (navigator as unknown as {
          wakeLock: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
        }).wakeLock.request("screen");
        if (active) sentinel = wl;
        else void wl.release();
      } catch {
        // Ignore if blocked by browser/battery saver
      }
    };
    void req();
    return () => {
      active = false;
      if (sentinel) void sentinel.release().catch(() => undefined);
    };
  }, [obsCleanStage, vcamWakeLock]);

  // Give Virtual Cam stage a predictable window title so OBS Window Capture locks on reliably
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (obsCleanStage && vcamMode) {
      document.title = "ShellCast Virtual Cam";
      return () => {
        document.title = "ShellCast Studio — Live Face-Mapped Stream Avatar Rig";
      };
    }
    document.title = "ShellCast Studio — Live Face-Mapped Stream Avatar Rig";
  }, [obsCleanStage, vcamMode]);

  const pipSupported =
    typeof document !== "undefined" && Boolean(document.pictureInPictureEnabled);

  const handleTogglePip = useCallback(async () => {
    setPipError(null);
    if (document.pictureInPictureElement) {
      try {
        await document.exitPictureInPicture();
      } catch {
        // ignore
      }
      return;
    }
    const canvas = stageCanvasRef.current;
    const video = pipVideoRef.current;
    if (!canvas || !video || !document.pictureInPictureEnabled) {
      setPipError("Picture-in-Picture is not supported in this browser.");
      return;
    }
    try {
      pipStreamRef.current?.getTracks().forEach((t) => t.stop());
      const stream = canvas.captureStream(30);
      pipStreamRef.current = stream;
      video.srcObject = stream;
      await video.play();
      await video.requestPictureInPicture();
      setPipActive(true);
    } catch (err) {
      setPipError(
        err instanceof Error
          ? err.message
          : "Could not start floating PiP video window."
      );
      setPipActive(false);
    }
  }, []);

  useEffect(() => {
    const video = pipVideoRef.current;
    if (!video) return;
    const onLeave = () => {
      setPipActive(false);
      pipStreamRef.current?.getTracks().forEach((t) => t.stop());
      pipStreamRef.current = null;
      video.srcObject = null;
    };
    video.addEventListener("leavepictureinpicture", onLeave);
    return () => {
      video.removeEventListener("leavepictureinpicture", onLeave);
      pipStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const handleSaveScenePreset = (name: string) => {
    const preset: CloudScenePreset = {
      id: `preset_${Date.now()}`,
      name,
      rigMode,
      backgroundMode,
      cutoutMode: cutoutConfig.mode,
      voiceFx,
      activeAvatarId: activeCustom3dId ?? undefined,
      updatedAt: Date.now(),
    };
    setScenePresets((prev) => [preset, ...prev]);
    if (user) {
      setPresetsBusy(true);
      void saveCloudPreset(user.uid, preset)
        .then(() => flashSaveNotice(`Saved preset "${name}" to cloud`))
        .catch(() => flashSaveNotice(`Saved preset "${name}" locally`))
        .finally(() => setPresetsBusy(false));
    } else {
      flashSaveNotice(`Saved preset "${name}" locally`);
    }
  };

  const handleApplyScenePreset = (preset: CloudScenePreset) => {
    setBackgroundMode(preset.backgroundMode);
    setCutoutConfig((c) => ({ ...c, mode: preset.cutoutMode }));
    setVoiceFx(preset.voiceFx);
    if (preset.activeAvatarId && custom3dSpecs.some((s) => s.id === preset.activeAvatarId)) {
      setActiveCustom3dId(preset.activeAvatarId);
    }
    selectRigMode(preset.rigMode);
    flashSaveNotice(`Loaded preset "${preset.name}"`);
  };

  const handleDeleteScenePreset = (id: string) => {
    setScenePresets((prev) => prev.filter((p) => p.id !== id));
    if (user) {
      void deleteCloudPreset(user.uid, id).catch((err) => console.error("Delete preset failed:", err));
    }
  };

  const handleTriggerMacro = (macro: ExpressionMacro) => {
    setDemoMood(macro.mood);
    setAccessories((a) => ({ ...a, ...macro.accessories }));
    if (macro.soundId) audioEngine.playSound(macro.soundId);
  };

  const cornerPositionClass = (corner: OverlayCorner): string => {
    switch (corner) {
      case "top-left":
        return "top-3 left-3";
      case "top-center":
        return "top-3 left-1/2 -translate-x-1/2";
      case "top-right":
        return "top-3 right-3";
      case "bottom-left":
        return "bottom-3 left-3";
      case "bottom-right":
      default:
        return "bottom-3 right-3";
    }
  };

  // Snapshot PNG
  const handleSnapshot = () => {
    const canvas = stageCanvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `shellcast-avatar-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  // Record WebM clip
  const handleToggleRecord = () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    const canvas = stageCanvasRef.current;
    if (!canvas || typeof MediaRecorder === "undefined") return;
    const videoStream = canvas.captureStream(30);
    const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
    const audioTrack = audioEngine.getRecordingAudioTrack();
    if (audioTrack && micActive) {
      tracks.push(audioTrack);
    }
    const stream = new MediaStream(tracks);
    const mime =
      tracks.length > 1 && MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
        ? "video/webm;codecs=vp9,opus"
        : MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
          ? "video/webm;codecs=vp9"
          : "video/webm";
    const recorder = new MediaRecorder(stream, { mimeType: mime });
    recordedChunksRef.current = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(recordedChunksRef.current, { type: "video/webm" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `shellcast-clip-${Date.now()}.webm`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    };
    recorder.start();
    mediaRecorderRef.current = recorder;
    setRecording(true);
  };

  const handleApplyPreset = (preset: SvgRigPreset) => {
    setActiveSvg(preset.svg);
    if (preset.defaultCutoutOffset) {
      setSvgFaceOffset({
        x: preset.defaultCutoutOffset.x ?? 0,
        y: preset.defaultCutoutOffset.y ?? 0,
        scale: preset.defaultCutoutOffset.scale ?? 1.0,
      });
    }
  };

  const deg = (rad: number) => Math.round((rad * 180) / Math.PI);

  const stageOuterBgClass =
    backgroundMode === "chroma-green"
      ? "bg-[#00FF00]"
      : backgroundMode === "chroma-magenta"
        ? "bg-[#FF00FF]"
        : backgroundMode === "transparent"
          ? "checkerboard-bg"
          : "bg-[#07090D]";

  if (!obsCleanStage && activeView !== "studio") {
    return (
      <LandingPage
        initialSection={activeView === "pricing" ? "pricing" : "overview"}
        userDisplayName={profile?.displayName || user?.displayName || null}
        userEmail={user?.email || null}
        authBusy={authBusy}
        onEnterStudio={() => setActiveView("studio")}
        onSignIn={() => void signInWithGoogle()}
        onSignOut={() => void signOutUser()}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0E14] text-[#F1F5F9]">
      {/* Authoritative webcam video element stays permanently mounted so toggling Clean OBS Stage never interrupts tracking */}
      <video
        ref={webcamVideoRef}
        playsInline
        muted
        autoPlay
        className="fixed top-0 left-0 w-px h-px opacity-0 pointer-events-none"
      />
      {/* Hidden Picture-in-Picture virtual camera relay video */}
      <video
        ref={pipVideoRef}
        playsInline
        muted
        autoPlay
        className="fixed top-0 left-0 w-px h-px opacity-0 pointer-events-none"
      />
      {/* Strict 3-Zone Top Bar (Hidden in Clean OBS Stage Mode) */}
      {!obsCleanStage && (
        <header className="h-14 px-6 border-b border-white/8 bg-[#0E121A] flex items-center justify-between gap-8 shrink-0">
          <button
            type="button"
            onClick={() => setActiveView("landing")}
            className="font-display text-lg font-bold tracking-tight text-slate-100 hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
          >
            ShellCast
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
            <button
              type="button"
              onClick={() => setInspectorTab("face")}
              className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 ${
                inspectorTab === "face" ? "text-amber-400" : ""
              }`}
            >
              Face Mapper
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab("layers")}
              className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 ${
                inspectorTab === "layers" ? "text-amber-400" : ""
              }`}
            >
              Layer Studio
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab("audio")}
              className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 ${
                inspectorTab === "audio" ? "text-amber-400" : ""
              }`}
            >
              Soundboard
            </button>
            <button
              type="button"
              onClick={() => setObsModalOpen(true)}
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              OBS Setup
            </button>
            <button
              type="button"
              onClick={() => setGalleryOpen(true)}
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Gallery
            </button>
            <button
              type="button"
              onClick={() => setExtrasOpen(true)}
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Extras
            </button>
            <button
              type="button"
              onClick={() => setActiveView("pricing")}
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Plans
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => void signOutUser()}
                title={`Signed in as ${user.email || profile?.displayName || "Creator"} — click to sign out`}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-[#111620] hover:bg-[#1B212E] border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <User className="w-3.5 h-3.5 text-amber-400" />
                <span className="max-w-[96px] truncate">{profile?.displayName || user.displayName || "Account"}</span>
                <LogOut className="w-3 h-3 text-slate-400" />
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void signInWithGoogle()}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-[#111620] hover:bg-[#1B212E] border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Cloud className="w-3.5 h-3.5 text-amber-400" />
                {authBusy ? "Signing in..." : "Sign In"}
              </button>
            )}
            <button
              type="button"
              onClick={() => setObsCleanStage(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              <MonitorPlay className="w-3.5 h-3.5" />
              Clean OBS Stage
            </button>
          </div>
        </header>
      )}
      {!obsCleanStage && authError && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 px-6 py-2 flex items-center justify-between gap-4 text-xs text-amber-200">
          <span>{authError}</span>
          <button
            type="button"
            onClick={clearAuthError}
            className="text-amber-300 hover:text-white font-medium shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Broadcast Workspace */}
      <main
        className={`flex-1 flex flex-col lg:flex-row ${
          obsCleanStage ? "h-screen overflow-hidden" : "min-h-0"
        }`}
      >
        {/* Left Control Rail: Input Feed, Tracking & Wardrobe */}
        {!obsCleanStage && (
          <aside className="w-full lg:w-[310px] shrink-0 bg-[#111620] border-b lg:border-b-0 lg:border-r border-white/8 p-4 space-y-5 lg:overflow-y-auto studio-scroll">
            {/* Input Source Switch */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-200 tracking-wide">
                  Face & Voice Source
                </h2>
                <span className="text-[11px] font-mono-tabular text-slate-400">
                  {sourceMode === "webcam"
                    ? trackerStatus === "ready"
                      ? "Landmark Lock"
                      : "Manual Crop"
                    : "Demo Actor"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0B0E14] border border-white/8">
                <button
                  type="button"
                  onClick={() => {
                    if (sourceMode === "webcam") disableWebcam();
                    else setSourceMode("demo");
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    sourceMode === "demo"
                      ? "bg-[#1B212E] text-amber-400"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Demo Actor
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (webcamStatus === "active") setSourceMode("webcam");
                    else void enableWebcam();
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    sourceMode === "webcam"
                      ? "bg-[#1B212E] text-emerald-400"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {sourceMode === "webcam" ? (
                    <Camera className="w-3.5 h-3.5" />
                  ) : (
                    <CameraOff className="w-3.5 h-3.5" />
                  )}
                  Live Webcam
                </button>
              </div>

              <SourcePreview
                sourceMode={sourceMode}
                webcamVideoRef={webcamVideoRef}
                demoActorCanvas={demoActorCanvas}
                frame={telemetry.frame}
                mirrorWebcam={cutoutConfig.mirrorSource}
              />

              {webcamError && (
                <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-2">
                  {webcamError}
                </p>
              )}

              {/* Demo Actor Moods or Manual Fallback Calibration */}
              {sourceMode === "demo" ? (
                <div className="grid grid-cols-4 gap-1">
                  {(["chatting", "hyped", "shocked", "squinting"] as DemoMood[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDemoMood(m)}
                      className={`py-1.5 rounded-md text-[11px] font-medium capitalize transition-colors ${
                        demoMood === m
                          ? "bg-amber-500 text-slate-950 font-semibold"
                          : "bg-[#0B0E14] text-slate-300 hover:bg-[#1B212E] border border-white/8"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              ) : (
                trackerStatus !== "ready" && (
                  <div className="space-y-1.5 text-[11px] pt-1">
                    <label className="flex items-center justify-between gap-2 text-slate-400">
                      <span className="w-16">Eye Y</span>
                      <input
                        type="range"
                        min={0.25}
                        max={0.55}
                        step={0.01}
                        value={manualCalibration.eyeY}
                        onChange={(e) =>
                          setManualCalibration((c) => ({ ...c, eyeY: parseFloat(e.target.value) }))
                        }
                        className="studio-slider flex-1"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-slate-400">
                      <span className="w-16">Spread</span>
                      <input
                        type="range"
                        min={0.06}
                        max={0.18}
                        step={0.005}
                        value={manualCalibration.eyeSpread}
                        onChange={(e) =>
                          setManualCalibration((c) => ({
                            ...c,
                            eyeSpread: parseFloat(e.target.value),
                          }))
                        }
                        className="studio-slider flex-1"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-slate-400">
                      <span className="w-16">Mouth Y</span>
                      <input
                        type="range"
                        min={0.55}
                        max={0.82}
                        step={0.01}
                        value={manualCalibration.mouthY}
                        onChange={(e) =>
                          setManualCalibration((c) => ({
                            ...c,
                            mouthY: parseFloat(e.target.value),
                          }))
                        }
                        className="studio-slider flex-1"
                      />
                    </label>
                  </div>
                )
              )}

              {/* Mic Input + Live Meter */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={micStarting}
                    onClick={toggleMic}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
                      micActive
                        ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                        : "bg-[#1B212E] hover:bg-[#252D3D] text-slate-200 border border-white/10"
                    }`}
                  >
                    {micActive ? (
                      <Mic className="w-3.5 h-3.5" />
                    ) : (
                      <MicOff className="w-3.5 h-3.5" />
                    )}
                    {micStarting ? "Requesting..." : micActive ? "Mic Live" : "Enable Mic"}
                  </button>
                  {micActive && (
                    <button
                      type="button"
                      onClick={toggleMicMute}
                      title={micMuted ? "Unmute microphone" : "Mute microphone"}
                      className={`rounded-lg px-2.5 py-2 text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                        micMuted
                          ? "bg-red-500/20 border-red-500/60 text-red-300"
                          : "bg-[#0B0E14] border-white/10 text-slate-300 hover:bg-[#1B212E]"
                      }`}
                    >
                      {micMuted ? "Muted" : "Mute"}
                    </button>
                  )}
                  <div className="flex-1 space-y-1 min-w-0">
                    <div className="h-2 rounded-full bg-[#0B0E14] overflow-hidden border border-white/8">
                      <div
                        className={`h-full transition-[width] duration-75 ${
                          micMuted ? "bg-slate-600" : "bg-amber-500"
                        }`}
                        style={{
                          width: `${Math.min(100, Math.round(telemetry.micLevel * 100))}%`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-400">
                      <span>{micMuted ? "Muted" : "Mic Level"}</span>
                      <span>{telemetry.micDb} dB</span>
                    </div>
                  </div>
                </div>

                {micDevices.length > 0 && (
                  <select
                    aria-label="Microphone Input Device"
                    value={selectedMicId}
                    onChange={(e) => void handleSelectMicDevice(e.target.value)}
                    className="w-full rounded-md bg-[#0B0E14] border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-200 focus:outline-none focus:border-amber-500/70 truncate"
                  >
                    {micDevices.map((d) => (
                      <option key={d.deviceId || d.label} value={d.deviceId}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {micError && (
                <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-2">
                  {micError}
                </p>
              )}

              {/* Unboxed Typographic Telemetry */}
              <div className="flex items-center gap-2 text-[11px] font-mono-tabular text-slate-400 pt-1">
                <span>{telemetry.fps} FPS</span>
                <span aria-hidden="true">·</span>
                <span>Yaw {deg(telemetry.frame.yaw)}°</span>
                <span aria-hidden="true">·</span>
                <span>Pitch {deg(telemetry.frame.pitch)}°</span>
              </div>
            </section>

            {/* Avatar Rig Mode */}
            <section className="pt-4 border-t border-white/8 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-200 tracking-wide">Avatar Body</h2>
                <span className="text-[11px] text-slate-400">Keys 1-6</span>
              </div>

              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0B0E14] border border-white/8 max-h-48 overflow-y-auto studio-scroll">
                {[
                  { id: "3d-warrior", label: "3D Warrior" },
                  { id: "3d-obsidian", label: "Obsidian" },
                  { id: "3d-frose", label: "Frose" },
                  { id: "3d-zenofrost", label: "ZenoFrost" },
                  { id: "3d-bat", label: "3D Bat" },
                  { id: "3d-sculpt", label: "Sculptly" },
                  { id: "3d-knight", label: "3D Knight" },
                  { id: "image-rig", label: "Your Avatar" },
                  { id: "3d-peanut", label: "3D Peanut" },
                  { id: "3d-dog", label: "3D Dog" },
                  { id: "3d-cat", label: "3D Cat" },
                  { id: "3d-saiyan", label: "Vegeta" },
                  { id: "3d-frost", label: "Frost" },
                  { id: "3d-tactical", label: "CoD Warrior" },
                  { id: "3d-driver", label: "Race Driver" },
                  { id: "svg-rig", label: "SVG Rig" },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectRigMode(item.id as RigMode)}
                    className={`px-2 py-1.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap truncate ${
                      rigMode === item.id
                        ? "bg-amber-500 text-slate-950"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
                {custom3dSpecs
                  .filter((spec) => pinnedMainAvatarIds.includes(spec.id))
                  .map((spec) => {
                    const hasLinkedModel =
                      Boolean(spec.linkedUploadedModelId) &&
                      uploaded3dModels.some((m) => m.id === spec.linkedUploadedModelId);
                    const isActive = hasLinkedModel
                      ? rigMode === "3d-uploaded" &&
                        activeUploaded3dId === spec.linkedUploadedModelId
                      : rigMode === "3d-custom" && activeCustom3dId === spec.id;
                    return (
                      <button
                        key={`pin-spec-${spec.id}`}
                        type="button"
                        onClick={() => {
                          setActiveCustom3dId(spec.id);
                          if (hasLinkedModel && spec.linkedUploadedModelId) {
                            setActiveUploaded3dId(spec.linkedUploadedModelId);
                            selectRigMode("3d-uploaded");
                          } else {
                            selectRigMode("3d-custom");
                          }
                        }}
                        title={spec.subtitle || spec.name}
                        className={`px-2 py-1.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap truncate ${
                          isActive
                            ? "bg-amber-500 text-slate-950"
                            : "text-amber-300/90 hover:text-amber-200"
                        }`}
                      >
                        {spec.name}
                      </button>
                    );
                  })}
                {uploaded3dModels
                  .filter(
                    (model) =>
                      pinnedMainAvatarIds.includes(model.id) &&
                      !custom3dSpecs.some(
                        (s) =>
                          s.linkedUploadedModelId === model.id &&
                          pinnedMainAvatarIds.includes(s.id)
                      )
                  )
                  .map((model) => {
                    const isActive =
                      rigMode === "3d-uploaded" && activeUploaded3dId === model.id;
                    return (
                      <button
                        key={`pin-model-${model.id}`}
                        type="button"
                        onClick={() => {
                          setActiveUploaded3dId(model.id);
                          selectRigMode("3d-uploaded");
                        }}
                        title={model.name}
                        className={`px-2 py-1.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap truncate ${
                          isActive
                            ? "bg-amber-500 text-slate-950"
                            : "text-amber-300/90 hover:text-amber-200"
                        }`}
                      >
                        {model.name}
                      </button>
                    );
                  })}
              </div>

              {/* Uploaded 3D Models (.glb / .obj) */}
              {uploaded3dModels.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-300">Saved 3D Uploads</span>
                    <span className="text-[10px] font-mono-tabular text-slate-500">
                      {uploaded3dModels.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {uploaded3dModels.map((model) => {
                      const isPinned = pinnedMainAvatarIds.includes(model.id);
                      return (
                        <div
                          key={model.id}
                          className={`flex items-center rounded-md border overflow-hidden transition-colors ${
                            rigMode === "3d-uploaded" && activeUploaded3dId === model.id
                              ? "bg-amber-500/20 border-amber-500 text-amber-200"
                              : "bg-[#0B0E14] border-white/8 text-slate-300 hover:bg-[#1B212E]"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setActiveUploaded3dId(model.id);
                              selectRigMode("3d-uploaded");
                            }}
                            className="flex-1 px-2 py-1.5 text-[11px] font-semibold text-left truncate"
                          >
                            {model.name} (.{model.format})
                          </button>
                          <button
                            type="button"
                            onClick={() => togglePinMainAvatar(model.id)}
                            title={
                              isPinned
                                ? `Remove ${model.name} from main Avatar Body list`
                                : `Add ${model.name} to main Avatar Body list`
                            }
                            className={`px-1 py-1.5 transition-colors shrink-0 ${
                              isPinned
                                ? "text-amber-400 hover:text-amber-300"
                                : "text-slate-500 hover:text-amber-300"
                            }`}
                          >
                            <Pin className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteUploadedModel(model.id)}
                            title={`Remove ${model.name}`}
                            className="px-1.5 py-1.5 text-slate-500 hover:text-red-300 transition-colors shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Unified Avatar Upload (.zip bundle, .glb, .obj, .svg, .json, image) */}
              <div className="space-y-1.5">
                <label className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B0E14] hover:bg-[#1B212E] border border-white/10 px-2.5 py-2 text-xs font-medium text-slate-200 cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5 text-amber-400" />
                  <span className="truncate">Upload Avatar (.zip, .glb, .obj, .svg, .json)</span>
                  <input
                    type="file"
                    accept="image/*,.zip,.svg,.glb,.gltf,.obj,.txt,.json"
                    onChange={handleUploadAvatarFile}
                    className="hidden"
                  />
                </label>
                {uploadError && (
                  <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1.5 leading-snug">
                    {uploadError}
                  </p>
                )}
              </div>

              {/* Saved AI Avatars Library (persisted inside the app + cloud sync) */}
              {custom3dSpecs.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-amber-300">Saved AI Avatars</span>
                    <button
                      type="button"
                      disabled={cloudSyncBusy || authBusy}
                      onClick={() => void handleSyncLocalToCloud()}
                      className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-400 hover:text-amber-300 transition-colors disabled:opacity-50"
                      title={user ? "Sync saved avatars to your cloud library" : "Sign in with Google to cloud-sync avatars"}
                    >
                      <Cloud className="w-3 h-3 text-amber-400" />
                      {cloudSyncBusy ? "Syncing..." : user ? `Sync (${custom3dSpecs.length})` : "Cloud Sync"}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-1 max-h-40 overflow-y-auto studio-scroll pr-0.5">
                    {custom3dSpecs.map((spec) => {
                      const hasLinkedModel =
                        Boolean(spec.linkedUploadedModelId) &&
                        uploaded3dModels.some((m) => m.id === spec.linkedUploadedModelId);
                      const isActive = hasLinkedModel
                        ? rigMode === "3d-uploaded" &&
                          activeUploaded3dId === spec.linkedUploadedModelId
                        : rigMode === "3d-custom" && activeCustom3dId === spec.id;
                      const isPinned = pinnedMainAvatarIds.includes(spec.id);
                      return (
                        <div
                          key={spec.id}
                          className={`flex items-center rounded-md border overflow-hidden transition-colors ${
                            isActive
                              ? "bg-amber-500/20 border-amber-500 text-amber-200"
                              : "bg-[#0B0E14] border-white/8 text-slate-300 hover:bg-[#1B212E]"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setActiveCustom3dId(spec.id);
                              if (hasLinkedModel && spec.linkedUploadedModelId) {
                                setActiveUploaded3dId(spec.linkedUploadedModelId);
                                selectRigMode("3d-uploaded");
                              } else {
                                selectRigMode("3d-custom");
                              }
                            }}
                            title={spec.subtitle}
                            className="flex-1 flex items-center gap-2 px-2 py-1.5 text-left min-w-0"
                          >
                            <span
                              className="w-3 h-3 rounded-full shrink-0 border border-white/25"
                              style={{ backgroundColor: spec.primaryColor }}
                            />
                            <span className="text-[11px] font-semibold truncate">{spec.name}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => togglePinMainAvatar(spec.id)}
                            title={
                              isPinned
                                ? `Remove ${spec.name} from main Avatar Body list`
                                : `Add ${spec.name} to main Avatar Body list`
                            }
                            className={`px-1.5 py-1.5 transition-colors shrink-0 ${
                              isPinned
                                ? "text-amber-400 hover:text-amber-300"
                                : "text-slate-500 hover:text-amber-300"
                            }`}
                          >
                            <Pin className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSavedAiAvatar(spec.id)}
                            title={`Delete ${spec.name}`}
                            className="px-2 py-1.5 text-slate-500 hover:text-red-300 transition-colors shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* AI WebGL Model Generator (Gemini + Three.js + .glb / .obj Wedges) */}
              {rigMode.startsWith("3d-") && (
                <form
                  onSubmit={handleGenerateAi3dAvatar}
                  className="p-2.5 rounded-lg bg-[#0B0E14] border border-white/8 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400">
                      <Sparkles className="w-3 h-3" />
                      AI WebGL Model Generator
                    </span>
                    <span className="text-[10px] text-slate-500">GLB & Wedge (.obj)</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <label className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#111620] hover:bg-[#1B212E] border border-white/10 px-2 py-1.5 text-[11px] font-medium text-slate-300 cursor-pointer transition-colors truncate">
                      <Upload className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">
                        {aiAttachedModel ? `Attached: ${aiAttachedModel.name}` : "Attach .glb / .obj (Wedge)"}
                      </span>
                      <input
                        type="file"
                        accept=".glb,.gltf,.obj,.txt"
                        onChange={handleAiAttachModelFile}
                        className="hidden"
                      />
                    </label>
                    {aiAttachedModel && (
                      <button
                        type="button"
                        onClick={() => setAiAttachedModel(null)}
                        className="px-2 py-1.5 rounded-md bg-red-500/20 text-red-300 text-[11px] shrink-0"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <input
                    type="text"
                    value={ai3dPrompt}
                    onChange={(e) => setAi3dPrompt(e.target.value)}
                    placeholder="e.g. Cybernetic PBR armor, glowing neon highlights..."
                    className="w-full rounded-md bg-[#111620] border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500/70"
                  />
                  {ai3dLoading && (
                    <div className="space-y-1.5 py-1">
                      <div className="flex items-center justify-between text-[11px] font-mono-tabular text-amber-400">
                        <span>{aiAttachedModel ? "Styling 3D Model..." : "Sculpting 3D Model..."}</span>
                        <span>{ai3dProgress}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#111620] overflow-hidden border border-white/10">
                        <div
                          className="h-full bg-amber-500 transition-all duration-200"
                          style={{ width: `${ai3dProgress}%` }}
                        />
                      </div>
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={ai3dLoading || (!ai3dPrompt.trim() && !aiAttachedModel)}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-950 transition-colors"
                  >
                    {ai3dLoading ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Generating ({ai3dProgress}%)...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3 h-3" />
                        {aiAttachedModel ? "Generate & Style Uploaded Model" : "Generate AI 3D Model"}
                      </>
                    )}
                  </button>
                  {aiSaveNotice && (
                    <p className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300 leading-snug">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      {aiSaveNotice}
                    </p>
                  )}
                  {ai3dError && (
                    <p className="text-[11px] text-amber-300 leading-snug">{ai3dError}</p>
                  )}
                  {custom3dSpecs.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={handleSaveCurrentSpecInApp}
                          className="inline-flex items-center justify-center gap-1 rounded-md bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 px-2 py-1.5 text-[11px] font-semibold text-emerald-200 transition-colors"
                        >
                          <Save className="w-3 h-3 shrink-0" />
                          {user ? "Save + Cloud" : "Save in App"}
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveAiAvatar}
                          className="inline-flex items-center justify-center gap-1 rounded-md bg-[#1B212E] hover:bg-[#252D3D] border border-white/10 px-2 py-1.5 text-[11px] font-semibold text-slate-200 transition-colors"
                        >
                          <Download className="w-3 h-3 text-amber-400 shrink-0" />
                          Export .json
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={bundleBusy}
                        onClick={() => void handleExportBundle()}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-[#1B212E] hover:bg-[#252D3D] border border-amber-500/35 px-2 py-1.5 text-[11px] font-semibold text-amber-200 transition-colors disabled:opacity-50"
                      >
                        <Package className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        {bundleBusy ? "Packaging Bundle..." : "Export Full Bundle (.zip)"}
                      </button>
                    </div>
                  )}
                </form>
              )}

              {rigMode === "image-rig" && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-300">Choose Character Model</span>
                    <span className="text-[10px] text-amber-400 font-mono-tabular">{AVATAR_PRESETS.length} Models</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 max-h-52 overflow-y-auto studio-scroll pr-1">
                    {AVATAR_PRESETS.map((preset) => {
                      const isSelected = imageAvatarConfig.src === preset.src;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setImageAvatarConfig(preset);
                            selectRigMode("image-rig");
                          }}
                          className={`flex items-center gap-2 p-1.5 rounded-lg border text-left transition-all ${
                            isSelected
                              ? "bg-amber-500/15 border-amber-500 text-amber-200 shadow-md"
                              : "bg-[#0B0E14] border-white/8 text-slate-300 hover:bg-[#1B212E]"
                          }`}
                        >
                          <img
                            src={preset.src}
                            alt={preset.label}
                            className="w-7 h-7 rounded object-cover shrink-0 border border-white/10"
                          />
                          <span className="text-[11px] font-semibold truncate">
                            {preset.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Wardrobe / Stream Deck Props */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={!rigMode.startsWith("3d-") || rigMode === "3d-bat" || rigMode === "3d-sculpt" || rigMode === "3d-knight" || rigMode === "3d-warrior" || rigMode === "3d-obsidian" || rigMode === "3d-frose" || rigMode === "3d-zenofrost" || rigMode === "3d-uploaded"}
                  onClick={() =>
                    setAccessories((a) => ({ ...a, helmet: !a.helmet, cowboyHat: false }))
                  }
                  className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium border transition-colors disabled:opacity-40 ${
                    accessories.helmet
                      ? "bg-amber-500/15 border-amber-500/60 text-amber-300"
                      : "bg-[#0B0E14] border-white/8 text-slate-300 hover:bg-[#1B212E]"
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <HardHat className="w-3.5 h-3.5 shrink-0" />
                    Helmet
                  </span>
                  <span className="font-mono-tabular text-[10px] text-slate-500">1</span>
                </button>

                <button
                  type="button"
                  disabled={!rigMode.startsWith("3d-") || rigMode === "3d-bat" || rigMode === "3d-sculpt" || rigMode === "3d-knight" || rigMode === "3d-warrior" || rigMode === "3d-obsidian" || rigMode === "3d-frose" || rigMode === "3d-zenofrost" || rigMode === "3d-uploaded"}
                  onClick={() => setAccessories((a) => ({ ...a, headset: !a.headset }))}
                  className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium border transition-colors disabled:opacity-40 ${
                    accessories.headset
                      ? "bg-amber-500/15 border-amber-500/60 text-amber-300"
                      : "bg-[#0B0E14] border-white/8 text-slate-300 hover:bg-[#1B212E]"
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Headphones className="w-3.5 h-3.5 shrink-0" />
                    Headset
                  </span>
                  <span className="font-mono-tabular text-[10px] text-slate-500">2</span>
                </button>

                <button
                  type="button"
                  disabled={!rigMode.startsWith("3d-") || rigMode === "3d-bat" || rigMode === "3d-sculpt" || rigMode === "3d-knight" || rigMode === "3d-warrior" || rigMode === "3d-obsidian" || rigMode === "3d-frose" || rigMode === "3d-zenofrost" || rigMode === "3d-uploaded"}
                  onClick={() => setAccessories((a) => ({ ...a, shades: !a.shades }))}
                  className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium border transition-colors disabled:opacity-40 ${
                    accessories.shades
                      ? "bg-amber-500/15 border-amber-500/60 text-amber-300"
                      : "bg-[#0B0E14] border-white/8 text-slate-300 hover:bg-[#1B212E]"
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Glasses className="w-3.5 h-3.5 shrink-0" />
                    Shades
                  </span>
                  <span className="font-mono-tabular text-[10px] text-slate-500">3</span>
                </button>

                <button
                  type="button"
                  disabled={!rigMode.startsWith("3d-") || rigMode === "3d-bat" || rigMode === "3d-sculpt" || rigMode === "3d-knight" || rigMode === "3d-warrior" || rigMode === "3d-obsidian" || rigMode === "3d-frose" || rigMode === "3d-zenofrost" || rigMode === "3d-uploaded"}
                  onClick={() =>
                    setAccessories((a) => ({ ...a, cowboyHat: !a.cowboyHat, helmet: false }))
                  }
                  className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium border transition-colors disabled:opacity-40 ${
                    accessories.cowboyHat
                      ? "bg-amber-500/15 border-amber-500/60 text-amber-300"
                      : "bg-[#0B0E14] border-white/8 text-slate-300 hover:bg-[#1B212E]"
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Crown className="w-3.5 h-3.5 shrink-0" />
                    Cowboy
                  </span>
                  <span className="font-mono-tabular text-[10px] text-slate-500">4</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAccessories((a) => ({ ...a, rageMode: !a.rageMode }))}
                  className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium border transition-colors ${
                    accessories.rageMode
                      ? "bg-red-500/20 border-red-500/70 text-red-300"
                      : "bg-[#0B0E14] border-white/8 text-slate-300 hover:bg-[#1B212E]"
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Flame className="w-3.5 h-3.5 shrink-0" />
                    Rage FX
                  </span>
                  <span className="font-mono-tabular text-[10px] text-slate-500">5</span>
                </button>

                <button
                  type="button"
                  disabled={!rigMode.startsWith("3d-") || rigMode === "3d-bat" || rigMode === "3d-sculpt" || rigMode === "3d-knight" || rigMode === "3d-warrior" || rigMode === "3d-obsidian" || rigMode === "3d-frose" || rigMode === "3d-zenofrost" || rigMode === "3d-uploaded"}
                  onClick={() => setAccessories((a) => ({ ...a, sweatDrops: !a.sweatDrops }))}
                  className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium border transition-colors disabled:opacity-40 ${
                    accessories.sweatDrops
                      ? "bg-sky-500/20 border-sky-400/60 text-sky-300"
                      : "bg-[#0B0E14] border-white/8 text-slate-300 hover:bg-[#1B212E]"
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Droplets className="w-3.5 h-3.5 shrink-0" />
                    Sweat
                  </span>
                  <span className="font-mono-tabular text-[10px] text-slate-500">6</span>
                </button>
              </div>
            </section>
          </aside>
        )}

        {/* Center Viewport: Unobstructed Live Broadcast Stage */}
        <section
          className={`flex-1 flex flex-col min-w-0 min-h-0 relative ${
            obsCleanStage ? `fixed inset-0 z-20 ${stageOuterBgClass}` : "bg-[#07090D]"
          }`}
        >
          <div
            className={`flex-1 flex items-center justify-center min-h-0 ${
              obsCleanStage ? "w-full h-full p-0" : "p-0 lg:p-5 min-h-[340px]"
            }`}
          >
            <div
              className={`relative ${
                obsCleanStage
                  ? vcamResolution === "portrait"
                    ? "h-full aspect-[9/16] max-w-full flex items-center justify-center overflow-hidden"
                    : "w-full h-full flex items-center justify-center"
                  : "w-full max-w-4xl aspect-video rounded-xl overflow-hidden border border-white/10 shadow-2xl"
              } ${vcamMirror ? "scale-x-[-1]" : ""}`}
            >
              <StreamStage
                sourceMode={sourceMode}
                rigMode={rigMode}
                backgroundMode={backgroundMode}
                cutoutConfig={cutoutConfig}
                physicsConfig={physicsConfig}
                accessories={accessories}
                demoMood={demoMood}
                manualCalibration={manualCalibration}
                webcamVideoRef={webcamVideoRef}
                faceTracker={faceTracker}
                audioEngine={audioEngine}
                activeSvgString={activeSvg}
                svgFaceOffset={svgFaceOffset}
                imageAvatarConfig={imageAvatarConfig}
                custom3dSpec={activeCustom3dSpec}
                uploaded3dModel={activeUploaded3dModel}
                onTelemetry={setTelemetry}
                onActorPreviewReady={setDemoActorCanvas}
                stageCanvasRef={stageCanvasRef}
                cutoutLayoutRef={cutoutLayoutRef}
                resetSignal={resetSignal}
              />

              <CutoutResizeOverlay
                enabled={editCutouts && !obsCleanStage}
                cutoutConfig={cutoutConfig}
                onChangeCutoutConfig={setCutoutConfig}
                cutoutLayoutRef={cutoutLayoutRef}
                onDone={() => setEditCutouts(false)}
              />

              {/* Optional Custom Prop Overlays (renders nothing unless user uploads a prop) */}
              {customProps
                .filter((prop) => prop.visible)
                .map((prop) => (
                  <img
                    key={prop.id}
                    src={prop.src}
                    alt={prop.name}
                    className={`pointer-events-none select-none absolute z-20 object-contain ${cornerPositionClass(prop.corner)}`}
                    style={{
                      width: `${Math.round(72 * prop.scale)}px`,
                      height: `${Math.round(72 * prop.scale)}px`,
                      opacity: prop.opacity,
                    }}
                  />
                ))}

              {/* Optional Free-Tier Watermark Overlay (disabled by default) */}
              {watermarkConfig.enabled && watermarkConfig.text.trim() && (
                <div
                  className={`pointer-events-none select-none absolute z-20 font-display text-xs font-semibold tracking-wide text-white/95 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${cornerPositionClass(watermarkConfig.corner)}`}
                  style={{ opacity: watermarkConfig.opacity }}
                >
                  {watermarkConfig.text}
                </div>
              )}

              {obsCleanStage && (
                <div
                  className={`fixed top-4 right-4 z-30 flex items-center gap-2 transition-opacity ${
                    vcamMode
                      ? "opacity-0 hover:opacity-100 focus-within:opacity-100"
                      : "opacity-80 hover:opacity-100"
                  }`}
                >
                  <button
                    type="button"
                    onClick={toggleMic}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B0E14]/90 hover:bg-[#131720] border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 transition-colors"
                  >
                    {micActive ? (
                      <Mic className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <MicOff className="w-3.5 h-3.5 text-amber-400" />
                    )}
                    {micActive ? "Mic Live" : "Enable Mic"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (sourceMode === "webcam") disableWebcam();
                      else void enableWebcam();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B0E14]/90 hover:bg-[#131720] border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 transition-colors"
                  >
                    {sourceMode === "webcam" ? (
                      <Camera className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <CameraOff className="w-3.5 h-3.5 text-amber-400" />
                    )}
                    {sourceMode === "webcam" ? "Webcam Live" : "Start Webcam"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setObsCleanStage(false);
                      setVcamMode(false);
                    }}
                    className="rounded-lg bg-[#0B0E14]/90 hover:bg-[#131720] border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 transition-colors"
                  >
                    {vcamMode ? "Exit Virtual Cam (Esc)" : "Exit OBS Stage (Esc)"}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Stage Action Bar (Solid dark bar below canvas, never overlaying WebGL) */}
          {!obsCleanStage && (
            <div className="px-5 py-3 border-t border-white/8 bg-[#0E121A] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-400 mr-1">Key Background</span>
                {(
                  [
                    { id: "studio", label: "Studio" },
                    { id: "chroma-green", label: "Green Key" },
                    { id: "chroma-magenta", label: "Magenta" },
                    { id: "transparent", label: "Alpha" },
                  ] as const
                ).map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => setBackgroundMode(bg.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                      backgroundMode === bg.id
                        ? "bg-amber-500 text-slate-950"
                        : "bg-[#1B212E] text-slate-300 hover:bg-[#252D3D]"
                    }`}
                  >
                    {bg.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditCutouts((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    editCutouts
                      ? "bg-amber-500 text-slate-950"
                      : "bg-[#1B212E] hover:bg-[#252D3D] border border-white/10 text-slate-200"
                  }`}
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  {editCutouts ? "Editing Cutouts" : "Resize Cutouts"}
                </button>
                <button
                  type="button"
                  onClick={() => setResetSignal((n) => n + 1)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B212E] hover:bg-[#252D3D] border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Recenter
                </button>
                <button
                  type="button"
                  onClick={handleSnapshot}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B212E] hover:bg-[#252D3D] border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Snapshot .PNG
                </button>
                <button
                  type="button"
                  onClick={handleToggleRecord}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    recording
                      ? "bg-red-600 hover:bg-red-500 text-white"
                      : "bg-[#1B212E] hover:bg-[#252D3D] border border-white/10 text-slate-200"
                  }`}
                >
                  {recording ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-current" />
                      Stop Recording
                    </>
                  ) : (
                    <>
                      <Video className="w-3.5 h-3.5" />
                      Record Clip
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setVcamModalOpen(true)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    pipActive
                      ? "bg-emerald-600/30 border border-emerald-500/50 text-emerald-200"
                      : "bg-[#1B212E] hover:bg-[#252D3D] border border-amber-500/35 text-amber-200"
                  }`}
                >
                  <Camera className="w-3.5 h-3.5 text-amber-400" />
                  {pipActive ? "Virtual Cam Live" : "Virtual Cam"}
                </button>
                <button
                  type="button"
                  onClick={() => setDesktopModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B212E] hover:bg-[#252D3D] border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
                >
                  <Laptop className="w-3.5 h-3.5 text-amber-400" />
                  Desktop App
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Right Inspector Rail: Face Mapping & Physics / Editable Layers / Soundboard */}
        {!obsCleanStage && (
          <aside className="w-full lg:w-[350px] shrink-0 bg-[#111620] border-t lg:border-t-0 lg:border-l border-white/8 flex flex-col">
            <div className="p-3 border-b border-white/8 grid grid-cols-3 gap-1 bg-[#0E121A]">
              <button
                type="button"
                onClick={() => setInspectorTab("face")}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  inspectorTab === "face"
                    ? "bg-[#1B212E] text-amber-400"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                Face & Rig
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab("layers")}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  inspectorTab === "layers"
                    ? "bg-[#1B212E] text-amber-400"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Layers
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab("audio")}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  inspectorTab === "audio"
                    ? "bg-[#1B212E] text-amber-400"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                Audio FX
              </button>
            </div>

            <div className="flex-1 p-4 lg:overflow-y-auto studio-scroll">
              {inspectorTab === "face" && (
                <div className="space-y-5">
                  {/* Face Cutout Mode */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold text-slate-200">Face Cutout Mode</h3>
                      <div className="flex items-center gap-3">
                        <label
                          title="Keep both eye cutouts synchronized in size and brow-level alignment as your head moves"
                          className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={cutoutConfig.lockEyes}
                            onChange={(e) =>
                              setCutoutConfig((c) => ({ ...c, lockEyes: e.target.checked }))
                            }
                            className="accent-amber-500"
                          />
                          Lock Eyes
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={cutoutConfig.mirrorSource}
                            onChange={(e) =>
                              setCutoutConfig((c) => ({ ...c, mirrorSource: e.target.checked }))
                            }
                            className="accent-amber-500"
                          />
                          Mirror Cam
                        </label>
                      </div>
                    </div>
                    <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#0B0E14] border border-white/8">
                      {(
                        [
                          { id: "native", label: "3D Native" },
                          { id: "eyes-mouth", label: "Eyes+Mouth" },
                          { id: "eyes-only", label: "Eyes Only" },
                          { id: "full-face", label: "Full Face" },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setCutoutConfig((c) => ({ ...c, mode: m.id }))}
                          className={`py-1.5 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap ${
                            cutoutConfig.mode === m.id
                              ? "bg-amber-500 text-slate-950"
                              : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Custom Image Avatar Calibration */}
                  {rigMode === "image-rig" && (
                    <div className="pt-3 border-t border-white/8 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-semibold text-slate-200">
                          Avatar Cutout & Alignment
                        </h3>
                        <input
                          type="color"
                          title="Face Tint Blend Color"
                          value={imageAvatarConfig.tintColor}
                          onChange={(e) =>
                            setImageAvatarConfig((cfg) => ({ ...cfg, tintColor: e.target.value }))
                          }
                          className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={imageAvatarConfig.removeBackdrop}
                            onChange={(e) =>
                              setImageAvatarConfig((cfg) => ({
                                ...cfg,
                                removeBackdrop: e.target.checked,
                              }))
                            }
                            className="accent-amber-500"
                          />
                          Key Backdrop
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={imageAvatarConfig.maskStaticFace}
                            onChange={(e) =>
                              setImageAvatarConfig((cfg) => ({
                                ...cfg,
                                maskStaticFace: e.target.checked,
                              }))
                            }
                            className="accent-amber-500"
                          />
                          Replace Eyes/Mouth
                        </label>
                      </div>

                      {imageAvatarConfig.removeBackdrop && (
                        <label className="flex items-center justify-between gap-3 text-slate-400">
                          <span className="w-24 shrink-0">Key Threshold</span>
                          <input
                            type="range"
                            min={18}
                            max={92}
                            step={1}
                            value={imageAvatarConfig.backdropThreshold}
                            onChange={(e) =>
                              setImageAvatarConfig((cfg) => ({
                                ...cfg,
                                backdropThreshold: parseFloat(e.target.value),
                              }))
                            }
                            className="studio-slider flex-1"
                          />
                          <span className="font-mono-tabular w-11 text-right text-slate-200">
                            {imageAvatarConfig.backdropThreshold}
                          </span>
                        </label>
                      )}

                      <label className="flex items-center justify-between gap-3 text-slate-400">
                        <span className="w-24 shrink-0">Avatar Scale</span>
                        <input
                          type="range"
                          min={0.65}
                          max={1.35}
                          step={0.02}
                          value={imageAvatarConfig.scale}
                          onChange={(e) =>
                            setImageAvatarConfig((cfg) => ({
                              ...cfg,
                              scale: parseFloat(e.target.value),
                            }))
                          }
                          className="studio-slider flex-1"
                        />
                        <span className="font-mono-tabular w-11 text-right text-slate-200">
                          {imageAvatarConfig.scale.toFixed(2)}
                        </span>
                      </label>

                      <label className="flex items-center justify-between gap-3 text-slate-400">
                        <span className="w-24 shrink-0">Slot Eye Y</span>
                        <input
                          type="range"
                          min={-0.15}
                          max={0.3}
                          step={0.005}
                          value={imageAvatarConfig.eyeY}
                          onChange={(e) =>
                            setImageAvatarConfig((cfg) => ({
                              ...cfg,
                              eyeY: parseFloat(e.target.value),
                            }))
                          }
                          className="studio-slider flex-1"
                        />
                        <span className="font-mono-tabular w-11 text-right text-slate-200">
                          {imageAvatarConfig.eyeY.toFixed(2)}
                        </span>
                      </label>

                      <label className="flex items-center justify-between gap-3 text-slate-400">
                        <span className="w-24 shrink-0">Slot Mouth Y</span>
                        <input
                          type="range"
                          min={0.05}
                          max={0.42}
                          step={0.005}
                          value={imageAvatarConfig.mouthY}
                          onChange={(e) =>
                            setImageAvatarConfig((cfg) => ({
                              ...cfg,
                              mouthY: parseFloat(e.target.value),
                            }))
                          }
                          className="studio-slider flex-1"
                        />
                        <span className="font-mono-tabular w-11 text-right text-slate-200">
                          {imageAvatarConfig.mouthY.toFixed(2)}
                        </span>
                      </label>
                    </div>
                  )}

                  {/* Cutout Geometry & Blend */}
                  <div className="pt-3 border-t border-white/8 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold text-slate-200">Eye & Mouth Mapping</h3>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditCutouts((v) => !v)}
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                            editCutouts
                              ? "bg-amber-500 text-slate-950"
                              : "bg-[#0B0E14] text-amber-400 border border-amber-500/30 hover:bg-[#1B212E]"
                          }`}
                        >
                          {editCutouts ? "Done Drag" : "Drag Resize"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCutoutConfig((c) => ({
                              ...c,
                              eyeScale: 1.0,
                              eyeWidth: 1.0,
                              eyeHeight: 1.0,
                              eyeSpacing: 1.0,
                              eyeYOffset: 0.0,
                              mouthScale: 1.0,
                              mouthWidth: 1.0,
                              mouthHeight: 1.0,
                              mouthYOffset: 0.0,
                            }))
                          }
                          className="px-2 py-0.5 rounded bg-[#0B0E14] text-slate-300 border border-white/10 hover:bg-[#1B212E] text-[11px] font-medium transition-colors"
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                    {(
                      [
                        { key: "eyeScale", label: "Eye Size", min: 0.35, max: 2.4, step: 0.02 },
                        { key: "eyeWidth", label: "Eye Width", min: 0.35, max: 2.4, step: 0.02 },
                        { key: "eyeHeight", label: "Eye Height", min: 0.35, max: 2.4, step: 0.02 },
                        { key: "eyeSpacing", label: "Eye Spread", min: 0.45, max: 1.85, step: 0.02 },
                        { key: "eyeYOffset", label: "Eye Pos Y", min: -0.3, max: 0.3, step: 0.01 },
                        { key: "mouthScale", label: "Mouth Size", min: 0.35, max: 2.4, step: 0.02 },
                        { key: "mouthWidth", label: "Mouth Width", min: 0.35, max: 2.4, step: 0.02 },
                        {
                          key: "mouthHeight",
                          label: "Mouth Height",
                          min: 0.35,
                          max: 2.4,
                          step: 0.02,
                        },
                        { key: "mouthYOffset", label: "Mouth Pos Y", min: -0.3, max: 0.3, step: 0.01 },
                        { key: "feather", label: "Edge Feather", min: 0.06, max: 0.44, step: 0.01 },
                        {
                          key: "shellTintBlend",
                          label: "Tone Blend",
                          min: 0,
                          max: 0.55,
                          step: 0.02,
                        },
                        { key: "contrast", label: "Contrast", min: 0.8, max: 1.5, step: 0.02 },
                      ] as const
                    ).map((s) => (
                      <label
                        key={s.key}
                        className="flex items-center justify-between gap-3 text-slate-400"
                      >
                        <span className="w-24 shrink-0">{s.label}</span>
                        <input
                          type="range"
                          min={s.min}
                          max={s.max}
                          step={s.step}
                          value={cutoutConfig[s.key]}
                          onChange={(e) =>
                            setCutoutConfig((c) => ({
                              ...c,
                              [s.key]: parseFloat(e.target.value),
                            }))
                          }
                          className="studio-slider flex-1"
                        />
                        <span className="font-mono-tabular w-11 text-right text-slate-200">
                          {cutoutConfig[s.key].toFixed(2)}
                        </span>
                      </label>
                    ))}
                  </div>

                  {/* Spring Wobble Physics */}
                  <div className="pt-3 border-t border-white/8 space-y-2.5 text-xs">
                    <h3 className="text-xs font-semibold text-slate-200">Spring Wobble Physics</h3>
                    {(
                      [
                        { key: "stiffness", label: "Spring Snappy", min: 40, max: 240, step: 5 },
                        { key: "damping", label: "Damping", min: 4, max: 22, step: 0.5 },
                        { key: "wobbleAmount", label: "Head Wobble", min: 0, max: 1.8, step: 0.05 },
                        { key: "micBounce", label: "Mic Squash", min: 0, max: 2.0, step: 0.05 },
                        { key: "idleFloat", label: "Idle Float", min: 0, max: 1.5, step: 0.05 },
                      ] as const
                    ).map((s) => (
                      <label
                        key={s.key}
                        className="flex items-center justify-between gap-3 text-slate-400"
                      >
                        <span className="w-24 shrink-0">{s.label}</span>
                        <input
                          type="range"
                          min={s.min}
                          max={s.max}
                          step={s.step}
                          value={physicsConfig[s.key]}
                          onChange={(e) =>
                            setPhysicsConfig((p) => ({
                              ...p,
                              [s.key]: parseFloat(e.target.value),
                            }))
                          }
                          className="studio-slider flex-1"
                        />
                        <span className="font-mono-tabular w-11 text-right text-slate-200">
                          {physicsConfig[s.key].toFixed(s.step >= 1 ? 0 : 2)}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {inspectorTab === "layers" && (
                <LayerStudioPanel
                  rigMode={rigMode}
                  onSelectRigMode={setRigMode}
                  activeSvg={activeSvg}
                  onChangeSvg={setActiveSvg}
                  svgFaceOffset={svgFaceOffset}
                  onChangeSvgFaceOffset={setSvgFaceOffset}
                  onApplyPreset={handleApplyPreset}
                />
              )}

              {inspectorTab === "audio" && (
                <div className="space-y-5">
                  {/* Microphone Input Access & Gain */}
                  <div className="space-y-2.5 pb-4 border-b border-white/8">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold text-slate-200">Microphone Input</h3>
                      <div className="flex items-center gap-1.5">
                        {micActive && (
                          <button
                            type="button"
                            onClick={toggleMicMute}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                              micMuted
                                ? "bg-red-500/20 border-red-500/60 text-red-300"
                                : "bg-[#0B0E14] border-white/10 text-slate-300"
                            }`}
                          >
                            {micMuted ? "Muted" : "Mute"}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={micStarting}
                          onClick={toggleMic}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                            micActive
                              ? "bg-emerald-600 text-white"
                              : "bg-amber-500 hover:bg-amber-400 text-slate-950"
                          }`}
                        >
                          {micActive ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
                          {micStarting ? "Requesting..." : micActive ? "Mic Live" : "Allow Mic"}
                        </button>
                      </div>
                    </div>

                    {micDevices.length > 0 && (
                      <select
                        aria-label="Audio FX Microphone Device"
                        value={selectedMicId}
                        onChange={(e) => void handleSelectMicDevice(e.target.value)}
                        className="w-full rounded-md bg-[#0B0E14] border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-200 focus:outline-none focus:border-amber-500/70"
                      >
                        {micDevices.map((d) => (
                          <option key={d.deviceId || d.label} value={d.deviceId}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                    )}

                    <label className="flex items-center justify-between gap-3 text-xs text-slate-400">
                      <span className="w-24 shrink-0">Input Gain</span>
                      <input
                        type="range"
                        min={0.2}
                        max={2.8}
                        step={0.05}
                        value={micGain}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          setMicGain(val);
                          audioEngine.setMicGain(val);
                        }}
                        className="studio-slider flex-1"
                      />
                      <span className="font-mono-tabular w-11 text-right text-slate-200">
                        {micGain.toFixed(2)}x
                      </span>
                    </label>

                    <div className="h-2 rounded-full bg-[#0B0E14] overflow-hidden border border-white/8">
                      <div
                        className={`h-full transition-[width] duration-75 ${
                          micMuted ? "bg-slate-600" : "bg-emerald-500"
                        }`}
                        style={{
                          width: `${Math.min(100, Math.round(telemetry.micLevel * 100))}%`,
                        }}
                      />
                    </div>
                    {micError && (
                      <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1.5">
                        {micError}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-slate-200">Voice FX Monitor</h3>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !micMonitor;
                          setMicMonitor(next);
                          audioEngine.setMonitor(next);
                        }}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                          micMonitor
                            ? "bg-emerald-600 text-white"
                            : "bg-[#0B0E14] text-slate-300 border border-white/10"
                        }`}
                      >
                        {micMonitor ? "Monitor On" : "Monitor Off"}
                      </button>
                    </div>
                    <p className="text-xs text-slate-400">
                      Allow microphone access above and wear headphones before turning on live Voice
                      FX monitoring.
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: "off", label: "Clean Voice" },
                          { id: "radio", label: "Comms Radio" },
                          { id: "peanut", label: "Crispy High" },
                          { id: "bass", label: "Deep Bass" },
                        ] as const
                      ).map((fx) => (
                        <button
                          key={fx.id}
                          type="button"
                          onClick={() => {
                            setVoiceFx(fx.id);
                            audioEngine.setVoiceFx(fx.id);
                          }}
                          className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                            voiceFx === fx.id
                              ? "bg-amber-500 text-slate-950 border-amber-500"
                              : "bg-[#0B0E14] text-slate-300 border-white/8 hover:bg-[#1B212E]"
                          }`}
                        >
                          {fx.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/8 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-slate-200">Stream Soundboard</h3>
                      <span className="text-[11px] font-mono-tabular text-slate-400">
                        Keys Q-R / A-F
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {SOUNDBOARD_PADS.map((pad) => (
                        <button
                          key={pad.id}
                          type="button"
                          onClick={() => audioEngine.playSound(pad.id)}
                          className="flex items-center justify-between rounded-lg bg-[#0B0E14] hover:bg-[#1B212E] active:scale-[0.98] border border-white/10 px-3 py-2.5 text-xs font-semibold text-slate-100 transition-all"
                        >
                          <span className="truncate">{pad.label}</span>
                          <span className="font-mono-tabular text-[11px] text-amber-400 ml-2">
                            {pad.hotkey}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </main>

      <ObsGuideModal
        open={obsModalOpen}
        backgroundMode={backgroundMode}
        onClose={() => setObsModalOpen(false)}
        onEnterObsStage={() => setObsCleanStage(true)}
      />

      <DesktopAppModal
        open={desktopModalOpen}
        onClose={() => setDesktopModalOpen(false)}
      />

      {!isOnline && !obsCleanStage && (
        <div className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-lg">
          <WifiOff className="w-3.5 h-3.5" />
          Offline Mode — local rigs, tracking &amp; recording active
        </div>
      )}

      <VirtualCamModal
        open={vcamModalOpen}
        backgroundMode={backgroundMode}
        onChangeBackground={setBackgroundMode}
        vcamMirror={vcamMirror}
        onChangeVcamMirror={setVcamMirror}
        vcamResolution={vcamResolution}
        onChangeVcamResolution={setVcamResolution}
        vcamWakeLock={vcamWakeLock}
        onChangeVcamWakeLock={setVcamWakeLock}
        pipActive={pipActive}
        pipSupported={pipSupported}
        pipError={pipError}
        onTogglePip={() => void handleTogglePip()}
        onEnterVcamStage={({ autoCam, autoMic }) => {
          setVcamMode(true);
          setObsCleanStage(true);
          if (autoCam && sourceMode !== "webcam") {
            void enableWebcam();
          }
          if (autoMic && !micActive) {
            void startMicWithDevice();
          }
        }}
        onClose={() => setVcamModalOpen(false)}
      />

      <MarketplaceModal
        open={galleryOpen}
        onClose={() => setGalleryOpen(false)}
        userId={user?.uid || null}
        creatorName={profile?.displayName || user?.displayName || "Creator"}
        activeAvatar={activeCustom3dSpec}
        onSignIn={() => void signInWithGoogle()}
        onImportAvatar={(spec) => {
          setCustom3dSpecs((prev) => [spec, ...prev.filter((s) => s.id !== spec.id)]);
          setActiveCustom3dId(spec.id);
          selectRigMode("3d-custom");
          flashSaveNotice(`Loaded "${spec.name}" from gallery`);
          if (user) {
            void saveCloudAvatar(user.uid, spec).catch(() => {
              // ignore non-blocking cloud sync error
            });
          }
        }}
      />

      <StudioExtrasDrawer
        open={extrasOpen}
        onClose={() => setExtrasOpen(false)}
        isSignedIn={Boolean(user)}
        onSignIn={() => void signInWithGoogle()}
        presets={scenePresets}
        presetsBusy={presetsBusy}
        onSavePreset={handleSaveScenePreset}
        onApplyPreset={handleApplyScenePreset}
        onDeletePreset={handleDeleteScenePreset}
        macros={expressionMacros}
        onTriggerMacro={handleTriggerMacro}
        onAddMacro={(macro) => setExpressionMacros((prev) => [...prev, macro])}
        onDeleteMacro={(id) => setExpressionMacros((prev) => prev.filter((m) => m.id !== id))}
        customProps={customProps}
        onAddCustomProp={(prop) => setCustomProps((prev) => [prop, ...prev])}
        onUpdateCustomProp={(id, patch) =>
          setCustomProps((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)))
        }
        onDeleteCustomProp={(id) => setCustomProps((prev) => prev.filter((p) => p.id !== id))}
        watermark={watermarkConfig}
        onChangeWatermark={setWatermarkConfig}
      />
    </div>
  );
}
