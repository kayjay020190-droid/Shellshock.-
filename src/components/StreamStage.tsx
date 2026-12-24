import { useEffect, useRef } from "react";
import type {
  AI3DAvatarSpec,
  AccessoriesState,
  BackgroundMode,
  CutoutConfig,
  DemoMood,
  FaceRegionBox,
  FaceTrackingFrame,
  ImageAvatarConfig,
  PhysicsConfig,
  RigMode,
  SourceMode,
  StageCutoutLayout,
} from "../types/studio";
import { PeanutRig3D } from "../engine/peanutRig3d";
import {
  DogRig3D,
  CatRig3D,
  SaiyanRig3D,
  FrostRig3D,
  TacticalRig3D,
  DriverRig3D,
  Custom3DAvatarRig,
} from "../engine/multi3dAvatars";
import { ExternalModelRig3D } from "../engine/externalModelRig3d";
import { FrostWarriorFullRig3D } from "../engine/warriorFullRig3d";
import { KnightFullRig3D } from "../engine/knightFullRig3d";
import { ObsidianFullRig3D } from "../engine/obsidianFullRig3d";
import { isMobileOrLowMemDevice } from "../engine/webglUtils";
import { DemoActorRenderer, FaceTrackerEngine, type ManualCalibration } from "../engine/faceTracker";
import type { StudioAudioEngine } from "../engine/audioEngine";
import { buildProcessedAvatarCanvas } from "../utils/imageAvatarProcessor";

interface StreamStageProps {
  sourceMode: SourceMode;
  rigMode: RigMode;
  backgroundMode: BackgroundMode;
  cutoutConfig: CutoutConfig;
  physicsConfig: PhysicsConfig;
  accessories: AccessoriesState;
  demoMood: DemoMood;
  manualCalibration: ManualCalibration;
  webcamVideoRef: React.RefObject<HTMLVideoElement | null>;
  faceTracker: FaceTrackerEngine;
  audioEngine: StudioAudioEngine;
  activeSvgString: string;
  svgFaceOffset: { x: number; y: number; scale: number };
  imageAvatarConfig: ImageAvatarConfig;
  custom3dSpec?: AI3DAvatarSpec | null;
  uploaded3dModel?: import("../types/studio").Uploaded3DModelAsset | null;
  onTelemetry: (data: {
    fps: number;
    micDb: number;
    micLevel: number;
    frame: FaceTrackingFrame;
  }) => void;
  onActorPreviewReady?: (canvas: HTMLCanvasElement) => void;
  stageCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  cutoutLayoutRef?: React.MutableRefObject<StageCutoutLayout | null>;
  resetSignal: number;
}

const STAGE_W = 1280;
const STAGE_H = 720;

export function StreamStage({
  sourceMode,
  rigMode,
  backgroundMode,
  cutoutConfig,
  physicsConfig,
  accessories,
  demoMood,
  manualCalibration,
  webcamVideoRef,
  faceTracker,
  audioEngine,
  activeSvgString,
  svgFaceOffset,
  imageAvatarConfig,
  custom3dSpec,
  uploaded3dModel,
  onTelemetry,
  onActorPreviewReady,
  stageCanvasRef,
  cutoutLayoutRef,
  resetSignal,
}: StreamStageProps) {
  const peanutRigRef = useRef<PeanutRig3D | null>(null);
  const dogRigRef = useRef<DogRig3D | null>(null);
  const catRigRef = useRef<CatRig3D | null>(null);
  const saiyanRigRef = useRef<SaiyanRig3D | null>(null);
  const frostRigRef = useRef<FrostRig3D | null>(null);
  const tacticalRigRef = useRef<TacticalRig3D | null>(null);
  const driverRigRef = useRef<DriverRig3D | null>(null);
  const custom3dRigRef = useRef<Custom3DAvatarRig | null>(null);
  const batRigRef = useRef<ExternalModelRig3D | null>(null);
  const sculptRigRef = useRef<ExternalModelRig3D | null>(null);
  const knightRigRef = useRef<KnightFullRig3D | null>(null);
  const warriorRigRef = useRef<FrostWarriorFullRig3D | null>(null);
  const obsidianRigRef = useRef<ObsidianFullRig3D | null>(null);
  const froseRigRef = useRef<ExternalModelRig3D | null>(null);
  const zenofrostRigRef = useRef<ExternalModelRig3D | null>(null);
  const uploaded3dRigRef = useRef<ExternalModelRig3D | null>(null);
  const demoActorRef = useRef<DemoActorRenderer | null>(null);
  const svgImageRef = useRef<HTMLImageElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const processedImageRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });

  // Latest props ref so the render loop never restarts on slider drags
  const propsRef = useRef({
    sourceMode,
    rigMode,
    backgroundMode,
    cutoutConfig,
    physicsConfig,
    accessories,
    demoMood,
    manualCalibration,
    webcamVideoRef,
    activeSvgString,
    svgFaceOffset,
    imageAvatarConfig,
    custom3dSpec,
    uploaded3dModel,
    onTelemetry,
  });
  propsRef.current = {
    sourceMode,
    rigMode,
    backgroundMode,
    cutoutConfig,
    physicsConfig,
    accessories,
    demoMood,
    manualCalibration,
    webcamVideoRef,
    activeSvgString,
    svgFaceOffset,
    imageAvatarConfig,
    custom3dSpec,
    uploaded3dModel,
    onTelemetry,
  };

  // Spring physics state
  const springRef = useRef({
    posX: 0,
    posY: 0,
    velX: 0,
    velY: 0,
    yaw: 0,
    velYaw: 0,
    pitch: 0,
    velPitch: 0,
    roll: 0,
    velRoll: 0,
    squash: 0,
    velSquash: 0,
  });

  useEffect(() => {
    springRef.current = {
      posX: 0,
      posY: 0,
      velX: 0,
      velY: 0,
      yaw: 0,
      velYaw: 0,
      pitch: 0,
      velPitch: 0,
      roll: 0,
      velRoll: 0,
      squash: 0,
      velSquash: 0,
    };
  }, [resetSignal]);

  // Rasterize active sanitized SVG into an HTMLImageElement whenever SVG edits change
  useEffect(() => {
    if (!activeSvgString) {
      svgImageRef.current = null;
      return;
    }
    const blob = new Blob([activeSvgString], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      svgImageRef.current = img;
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }, [activeSvgString]);

  // Load and process custom portrait image avatar
  useEffect(() => {
    let cancelled = false;
    const processIfReady = (img: HTMLImageElement) => {
      if (cancelled) return;
      try {
        processedImageRef.current = buildProcessedAvatarCanvas(img, {
          removeBackdrop: imageAvatarConfig.removeBackdrop,
          backdropThreshold: imageAvatarConfig.backdropThreshold,
          maskStaticFace: imageAvatarConfig.maskStaticFace,
          leftEyeX: imageAvatarConfig.leftEyeX,
          rightEyeX: imageAvatarConfig.rightEyeX,
          eyeY: imageAvatarConfig.eyeY,
          mouthY: imageAvatarConfig.mouthY,
        });
      } catch {
        // Fallback to raw image copy if pixel processing fails
        const fallback = document.createElement("canvas");
        fallback.width = img.naturalWidth || 512;
        fallback.height = img.naturalHeight || 512;
        fallback.getContext("2d")?.drawImage(img, 0, 0);
        processedImageRef.current = fallback;
      }
    };

    if (loadedImageRef.current && loadedImageRef.current.dataset.src === imageAvatarConfig.src) {
      processIfReady(loadedImageRef.current);
      return;
    }

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.dataset.src = imageAvatarConfig.src;
    img.onload = () => {
      if (cancelled) return;
      loadedImageRef.current = img;
      processIfReady(img);
    };
    img.src = imageAvatarConfig.src;

    return () => {
      cancelled = true;
    };
  }, [
    imageAvatarConfig.src,
    imageAvatarConfig.removeBackdrop,
    imageAvatarConfig.backdropThreshold,
    imageAvatarConfig.maskStaticFace,
    imageAvatarConfig.leftEyeX,
    imageAvatarConfig.rightEyeX,
    imageAvatarConfig.eyeY,
    imageAvatarConfig.mouthY,
  ]);

  useEffect(() => {


    const demoActor = new DemoActorRenderer(480, 360);
    demoActorRef.current = demoActor;
    onActorPreviewReady?.(demoActor.canvas);

    // Offscreen feathered cutout helper canvas
    const patchCanvas = document.createElement("canvas");
    patchCanvas.width = 256;
    patchCanvas.height = 256;
    const patchCtx = patchCanvas.getContext("2d")!;

    let rafId = 0;
    let lastTime = performance.now();
    let fpsCounter = 0;
    let fpsLast = performance.now();
    let currentFps = 60;
    let lastTelemetrySent = 0;

    const drawFeatheredPatch = (
      targetCtx: CanvasRenderingContext2D,
      source: HTMLVideoElement | HTMLCanvasElement,
      srcW: number,
      srcH: number,
      box: FaceRegionBox,
      destX: number,
      destY: number,
      destW: number,
      destH: number,
      rotation: number,
      feather: number,
      tintBlend: number,
      contrast: number,
      mirror: boolean,
      isRage: boolean,
      tintHex = "#b87838",
      sourceRoll = 0
    ) => {
      if (
        srcW === 0 ||
        srcH === 0 ||
        !Number.isFinite(destX) ||
        !Number.isFinite(destY) ||
        !Number.isFinite(destW) ||
        !Number.isFinite(destH) ||
        destW <= 1 ||
        destH <= 1
      ) {
        return;
      }

      const pw = Math.max(64, Math.min(256, Math.round(destW * 1.4)));
      const ph = Math.max(64, Math.min(256, Math.round(destH * 1.4)));
      if (patchCanvas.width !== pw || patchCanvas.height !== ph) {
        patchCanvas.width = pw;
        patchCanvas.height = ph;
      }

      patchCtx.clearRect(0, 0, pw, ph);
      patchCtx.save();

      // Crop centered source box with optional inter-ocular roll leveling so eyes stay locked to brow
      const cxPx = Math.max(4, Math.min(srcW - 4, box.cx * srcW));
      const cyPx = Math.max(4, Math.min(srcH - 4, box.cy * srcH));
      const sw = Math.max(8, box.w * srcW);
      const sh = Math.max(8, box.h * srcH);

      if (contrast !== 1) {
        patchCtx.filter = `contrast(${contrast.toFixed(2)}) saturate(${isRage ? "1.35" : "1.05"})`;
      }

      patchCtx.save();
      patchCtx.translate(pw * 0.5, ph * 0.5);
      if (mirror) {
        patchCtx.scale(-1, 1);
      }
      patchCtx.scale(pw / sw, ph / sh);
      if (Math.abs(sourceRoll) > 0.002) {
        patchCtx.rotate(-sourceRoll);
      }
      patchCtx.translate(-cxPx, -cyPx);
      patchCtx.drawImage(source, 0, 0, srcW, srcH);
      patchCtx.restore();
      patchCtx.filter = "none";

      // Skin-tone tint blend so real eyes/mouth integrate into the avatar surface
      if (tintBlend > 0.01 || isRage) {
        patchCtx.globalCompositeOperation = "source-atop";
        if (isRage) {
          patchCtx.fillStyle = `rgba(220, 45, 30, ${Math.min(0.45, tintBlend + 0.16)})`;
        } else {
          patchCtx.globalAlpha = tintBlend;
          patchCtx.fillStyle = tintHex;
        }
        patchCtx.fillRect(0, 0, pw, ph);
        patchCtx.globalAlpha = 1;
      }

      // Soft feathered elliptical mask
      patchCtx.globalCompositeOperation = "destination-in";
      const rad = Math.max(pw, ph) * 0.5;
      patchCtx.save();
      patchCtx.translate(pw * 0.5, ph * 0.5);
      patchCtx.scale(pw / (rad * 2), ph / (rad * 2));
      const innerStop = Math.max(0.05, 1 - feather * 1.9);
      const maskGrad = patchCtx.createRadialGradient(0, 0, rad * innerStop, 0, 0, rad);
      maskGrad.addColorStop(0, "rgba(0,0,0,1)");
      maskGrad.addColorStop(0.68, "rgba(0,0,0,0.85)");
      maskGrad.addColorStop(1, "rgba(0,0,0,0)");
      patchCtx.fillStyle = maskGrad;
      patchCtx.beginPath();
      patchCtx.arc(0, 0, rad, 0, Math.PI * 2);
      patchCtx.fill();
      patchCtx.restore();
      patchCtx.restore();

      targetCtx.save();
      targetCtx.translate(destX, destY);
      targetCtx.rotate(rotation);
      targetCtx.drawImage(patchCanvas, -destW * 0.5, -destH * 0.5, destW, destH);
      targetCtx.restore();
    };

    const lowMemMobile = isMobileOrLowMemDevice();
    const rigW = lowMemMobile ? 640 : STAGE_W;
    const rigH = lowMemMobile ? 360 : STAGE_H;
    const rigScaleX = STAGE_W / rigW;
    const rigScaleY = STAGE_H / rigH;

    const tick = (now: number) => {
      if (document.hidden) {
        lastTime = now;
        rafId = requestAnimationFrame(tick);
        return;
      }
      try {
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        const timeSec = now / 1000;

        const p = propsRef.current;
        const { level: micLevel, db: micDb } = audioEngine.sampleLevel();

        // 1. Obtain live face tracking frame from either webcam or Demo Actor
        let sourceEl: HTMLVideoElement | HTMLCanvasElement = demoActor.canvas;
        let srcW = demoActor.canvas.width;
        let srcH = demoActor.canvas.height;
        let frame: FaceTrackingFrame;

        const videoEl = p.webcamVideoRef.current;
        if (
          p.sourceMode === "webcam" &&
          videoEl &&
          videoEl.readyState >= 2 &&
          videoEl.videoWidth > 0 &&
          videoEl.videoHeight > 0
        ) {
          sourceEl = videoEl;
          srcW = videoEl.videoWidth;
          srcH = videoEl.videoHeight;
          frame = faceTracker.detectWebcam(videoEl, now, p.manualCalibration, micLevel);
        } else {
          frame = demoActor.render(dt, timeSec, p.demoMood, micLevel, pointerRef.current);
        }

        // 2. Step damped spring physics for avatar wobble
        const sp = springRef.current;
        const k = p.physicsConfig.stiffness;
        const d = p.physicsConfig.damping;
        const wobble = p.physicsConfig.wobbleAmount;
        const floatAmt = p.physicsConfig.idleFloat;

        const rageShakeX = p.accessories.rageMode ? Math.sin(timeSec * 46) * 0.045 : 0;
        const rageShakeY = p.accessories.rageMode ? Math.cos(timeSec * 54) * 0.04 : 0;

        const safeHeadX = Number.isFinite(frame.headX) ? frame.headX : 0;
        const safeHeadY = Number.isFinite(frame.headY) ? frame.headY : 0;
        const safeYaw = Number.isFinite(frame.yaw) ? frame.yaw : 0;
        const safePitch = Number.isFinite(frame.pitch) ? frame.pitch : 0;
        const safeRoll = Number.isFinite(frame.roll) ? frame.roll : 0;

        const isWebcamFeed = p.sourceMode === "webcam";
        const mirrorCam = isWebcamFeed && p.cutoutConfig.mirrorSource;
        const dirX = isWebcamFeed ? (mirrorCam ? -1 : 1) : 1;

        const targetX =
          dirX * safeHeadX * 0.52 * wobble +
          Math.sin(timeSec * 1.3) * 0.045 * floatAmt +
          rageShakeX;
        const targetY =
          -safeHeadY * 0.4 * wobble +
          Math.cos(timeSec * 1.9) * 0.05 * floatAmt +
          micLevel * 0.14 * p.physicsConfig.micBounce +
          rageShakeY;
        const targetYaw =
          dirX * safeYaw * 0.9 * wobble + Math.sin(timeSec * 0.8) * 0.05 * floatAmt;
        const targetPitch = safePitch * 0.8 * wobble;
        const targetRoll =
          dirX * safeRoll * 0.95 * wobble + Math.sin(timeSec * 1.1) * 0.035 * floatAmt;
        const targetSquash = Math.min(0.22, micLevel * 0.16 * p.physicsConfig.micBounce);

        const stepSpring = (val: number, vel: number, target: number) => {
          const safeVal = Number.isFinite(val) ? val : 0;
          const safeVel = Number.isFinite(vel) ? vel : 0;
          const force = (target - safeVal) * k - safeVel * d;
          const nextVel = safeVel + force * dt;
          const nextVal = safeVal + nextVel * dt;
          return [
            Number.isFinite(nextVal) ? nextVal : 0,
            Number.isFinite(nextVel) ? nextVel : 0,
          ] as const;
        };

        [sp.posX, sp.velX] = stepSpring(sp.posX, sp.velX, targetX);
        [sp.posY, sp.velY] = stepSpring(sp.posY, sp.velY, targetY);
        [sp.yaw, sp.velYaw] = stepSpring(sp.yaw, sp.velYaw, targetYaw);
        [sp.pitch, sp.velPitch] = stepSpring(sp.pitch, sp.velPitch, targetPitch);
        [sp.roll, sp.velRoll] = stepSpring(sp.roll, sp.velRoll, targetRoll);
        [sp.squash, sp.velSquash] = stepSpring(sp.squash, sp.velSquash, targetSquash);

        const squashX = 1 + sp.squash * 0.65;
        const squashY = 1 - sp.squash * 0.45;

      // 3. Render onto unified Stage Canvas
      const stageCanvas = stageCanvasRef.current;
      if (stageCanvas) {
        if (stageCanvas.width !== STAGE_W || stageCanvas.height !== STAGE_H) {
          stageCanvas.width = STAGE_W;
          stageCanvas.height = STAGE_H;
        }
        const ctx = stageCanvas.getContext("2d")!;
        ctx.clearRect(0, 0, STAGE_W, STAGE_H);

        // Background
        if (p.backgroundMode === "chroma-green") {
          ctx.fillStyle = "#00FF00";
          ctx.fillRect(0, 0, STAGE_W, STAGE_H);
        } else if (p.backgroundMode === "chroma-magenta") {
          ctx.fillStyle = "#FF00FF";
          ctx.fillRect(0, 0, STAGE_W, STAGE_H);
        } else if (p.backgroundMode === "studio") {
          const bgGrad = ctx.createRadialGradient(
            STAGE_W * 0.5,
            STAGE_H * 0.46,
            40,
            STAGE_W * 0.5,
            STAGE_H * 0.5,
            STAGE_W * 0.62
          );
          bgGrad.addColorStop(0, "#1c2333");
          bgGrad.addColorStop(0.6, "#0e121a");
          bgGrad.addColorStop(1, "#07090d");
          ctx.fillStyle = bgGrad;
          ctx.fillRect(0, 0, STAGE_W, STAGE_H);

          // Subtle grounded studio shadow beneath avatar
          ctx.fillStyle = "rgba(0,0,0,0.42)";
          ctx.beginPath();
          ctx.ellipse(
            STAGE_W * 0.5 + sp.posX * 150,
            STAGE_H * 0.84,
            155 * squashX,
            28,
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }

        const mirror = p.sourceMode === "webcam" && p.cutoutConfig.mirrorSource;
        const sourceRoll =
          p.sourceMode === "webcam" && p.cutoutConfig.lockEyes && Number.isFinite(frame.roll)
            ? frame.roll
            : 0;
        const rawLeftBox = mirror ? frame.rightEye : frame.leftEye;
        const rawRightBox = mirror ? frame.leftEye : frame.rightEye;
        const lockedEyeW = (rawLeftBox.w + rawRightBox.w) * 0.5;
        const lockedEyeH = (rawLeftBox.h + rawRightBox.h) * 0.5;
        const synchronizedLeftBox = p.cutoutConfig.lockEyes
          ? { ...rawLeftBox, w: lockedEyeW, h: lockedEyeH }
          : rawLeftBox;
        const synchronizedRightBox = p.cutoutConfig.lockEyes
          ? { ...rawRightBox, w: lockedEyeW, h: lockedEyeH }
          : rawRightBox;

        const disposeRigAndContext = (rig: { canvas?: HTMLCanvasElement; dispose?: () => void } | null) => {
          if (!rig) return;
          try {
            const gl = rig.canvas?.getContext("webgl2") || rig.canvas?.getContext("webgl");
            rig.dispose?.();
            gl?.getExtension("WEBGL_lose_context")?.loseContext();
          } catch {
            // ignore disposal errors
          }
        };

        const releaseInactive3DRigs = (keepKey: string) => {
          const entries: Array<[string, React.MutableRefObject<{ canvas?: HTMLCanvasElement; dispose?: () => void } | null>]> = [
            ["3d-peanut", peanutRigRef],
            ["3d-dog", dogRigRef],
            ["3d-cat", catRigRef],
            ["3d-saiyan", saiyanRigRef],
            ["3d-frost", frostRigRef],
            ["3d-tactical", tacticalRigRef],
            ["3d-driver", driverRigRef],
            ["3d-custom", custom3dRigRef],
            ["3d-bat", batRigRef],
            ["3d-sculpt", sculptRigRef],
            ["3d-knight", knightRigRef],
            ["3d-warrior", warriorRigRef],
            ["3d-obsidian", obsidianRigRef],
            ["3d-frose", froseRigRef],
            ["3d-zenofrost", zenofrostRigRef],
            ["3d-uploaded", uploaded3dRigRef],
          ];
          for (const [key, ref] of entries) {
            if (key !== keepKey && ref.current) {
              disposeRigAndContext(ref.current);
              ref.current = null;
            }
          }
        };

        if (p.rigMode.startsWith("3d-")) {
          releaseInactive3DRigs(p.rigMode);
          let active3dRig: any = null;
          let rigFailed = false;
          if (p.rigMode === "3d-peanut") {
            if (!peanutRigRef.current) {
              try { peanutRigRef.current = new PeanutRig3D(rigW, rigH); } catch { rigFailed = true; }
            }
            active3dRig = peanutRigRef.current;
          } else if (p.rigMode === "3d-dog") {
            if (!dogRigRef.current) {
              try { dogRigRef.current = new DogRig3D(rigW, rigH); } catch { rigFailed = true; }
            }
            active3dRig = dogRigRef.current;
          } else if (p.rigMode === "3d-cat") {
            if (!catRigRef.current) {
              try { catRigRef.current = new CatRig3D(rigW, rigH); } catch { rigFailed = true; }
            }
            active3dRig = catRigRef.current;
          } else if (p.rigMode === "3d-saiyan") {
            if (!saiyanRigRef.current) {
              try { saiyanRigRef.current = new SaiyanRig3D(rigW, rigH); } catch { rigFailed = true; }
            }
            active3dRig = saiyanRigRef.current;
          } else if (p.rigMode === "3d-frost") {
            if (!frostRigRef.current) {
              try { frostRigRef.current = new FrostRig3D(rigW, rigH); } catch { rigFailed = true; }
            }
            active3dRig = frostRigRef.current;
          } else if (p.rigMode === "3d-tactical") {
            if (!tacticalRigRef.current) {
              try { tacticalRigRef.current = new TacticalRig3D(rigW, rigH); } catch { rigFailed = true; }
            }
            active3dRig = tacticalRigRef.current;
          } else if (p.rigMode === "3d-driver") {
            if (!driverRigRef.current) {
              try { driverRigRef.current = new DriverRig3D(rigW, rigH); } catch { rigFailed = true; }
            }
            active3dRig = driverRigRef.current;
          } else if (p.rigMode === "3d-bat") {
            if (!batRigRef.current) {
              try {
                batRigRef.current = new ExternalModelRig3D(
                  { id: "3d-bat", url: "/assets/bat-avatar.glb" },
                  rigW,
                  rigH
                );
              } catch {
                rigFailed = true;
              }
            }
            active3dRig = batRigRef.current;
          } else if (p.rigMode === "3d-sculpt") {
            if (!sculptRigRef.current) {
              try {
                sculptRigRef.current = new ExternalModelRig3D(
                  { id: "3d-sculpt", url: "/assets/sculpt-avatar.glb" },
                  rigW,
                  rigH
                );
              } catch {
                rigFailed = true;
              }
            }
            active3dRig = sculptRigRef.current;
          } else if (p.rigMode === "3d-knight") {
            if (!knightRigRef.current) {
              try {
                knightRigRef.current = new KnightFullRig3D(rigW, rigH);
              } catch {
                rigFailed = true;
              }
            }
            active3dRig = knightRigRef.current;
          } else if (p.rigMode === "3d-warrior") {
            if (!warriorRigRef.current) {
              try {
                warriorRigRef.current = new FrostWarriorFullRig3D(rigW, rigH);
              } catch {
                rigFailed = true;
              }
            }
            active3dRig = warriorRigRef.current;
          } else if (p.rigMode === "3d-obsidian") {
            if (!obsidianRigRef.current) {
              try {
                obsidianRigRef.current = new ObsidianFullRig3D(rigW, rigH);
              } catch {
                rigFailed = true;
              }
            }
            active3dRig = obsidianRigRef.current;
          } else if (p.rigMode === "3d-frose" || p.rigMode === "3d-zenofrost") {
            const isZen = p.rigMode === "3d-zenofrost";
            const ref = isZen ? zenofrostRigRef : froseRigRef;
            if (!ref.current) {
              try {
                ref.current = new ExternalModelRig3D(
                  { id: p.rigMode, url: isZen ? "/assets/zenofrost-avatar.glb" : "/assets/frose-avatar.glb" },
                  rigW,
                  rigH
                );
              } catch {
                rigFailed = true;
              }
            }
            active3dRig = ref.current;
          } else if (p.rigMode === "3d-uploaded" && p.uploaded3dModel) {
            if (
              !uploaded3dRigRef.current ||
              uploaded3dRigRef.current.assetId !== p.uploaded3dModel.id
            ) {
              disposeRigAndContext(uploaded3dRigRef.current);
              uploaded3dRigRef.current = null;
              try {
                uploaded3dRigRef.current = new ExternalModelRig3D(
                  { id: p.uploaded3dModel.id, uploaded: p.uploaded3dModel },
                  rigW,
                  rigH
                );
              } catch {
                rigFailed = true;
              }
            }
            active3dRig = uploaded3dRigRef.current;
          } else if (p.rigMode === "3d-custom" && p.custom3dSpec) {
            if (!custom3dRigRef.current || custom3dRigRef.current.specId !== p.custom3dSpec.id) {
              disposeRigAndContext(custom3dRigRef.current);
              custom3dRigRef.current = null;
              try {
                custom3dRigRef.current = new Custom3DAvatarRig(p.custom3dSpec, rigW, rigH);
              } catch {
                rigFailed = true;
              }
            }
            active3dRig = custom3dRigRef.current;
          }

          let rig = active3dRig && !rigFailed ? active3dRig : frostRigRef.current;
          if (!rig) {
            try {
              frostRigRef.current = new FrostRig3D(rigW, rigH);
              rig = frostRigRef.current;
            } catch {
              rig = null;
            }
          }

          let anchors: ReturnType<FrostRig3D["renderFrame"]> | null = null;
          if (!rig) {
            ctx.fillStyle = "#0e121a";
            ctx.fillRect(0, 0, STAGE_W, STAGE_H);
            ctx.fillStyle = "#94a3b8";
            ctx.font = "600 18px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("WebGL unavailable on this device right now — try reloading or switching avatar.", STAGE_W * 0.5, STAGE_H * 0.5);
          } else {
            try {
              const rawAnchors = rig.renderFrame({
                timeSec,
                posX: sp.posX,
                posY: sp.posY,
                yaw: sp.yaw,
                pitch: sp.pitch,
                roll: -sp.roll,
                squashX,
                squashY,
                accessories: p.accessories,
                cutoutMode: p.cutoutConfig.mode,
              });
              anchors =
                rigScaleX === 1 && rigScaleY === 1
                  ? rawAnchors
                  : {
                      ...rawAnchors,
                      leftEye: { ...rawAnchors.leftEye, x: rawAnchors.leftEye.x * rigScaleX, y: rawAnchors.leftEye.y * rigScaleY },
                      rightEye: { ...rawAnchors.rightEye, x: rawAnchors.rightEye.x * rigScaleX, y: rawAnchors.rightEye.y * rigScaleY },
                      mouth: { ...rawAnchors.mouth, x: rawAnchors.mouth.x * rigScaleX, y: rawAnchors.mouth.y * rigScaleY },
                      fullFace: { ...rawAnchors.fullFace, x: rawAnchors.fullFace.x * rigScaleX, y: rawAnchors.fullFace.y * rigScaleY },
                      scale: rawAnchors.scale * rigScaleX,
                    };
              ctx.drawImage(rig.canvas, 0, 0, STAGE_W, STAGE_H);
            } catch {
              anchors = null;
            }
          }

          if (rig && anchors) {

            if (rig instanceof ExternalModelRig3D && rig.status.error) {
              ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
              ctx.fillRect(STAGE_W * 0.2, STAGE_H * 0.42, STAGE_W * 0.6, STAGE_H * 0.16);
              ctx.fillStyle = "#fca5a5";
              ctx.font = "600 16px sans-serif";
              ctx.textAlign = "center";
              ctx.fillText(rig.status.error, STAGE_W * 0.5, STAGE_H * 0.51);
            }

            if (p.cutoutConfig.mode === "native") {
              if (cutoutLayoutRef) {
                cutoutLayoutRef.current = {
                  leftEye: { x: 0, y: 0, w: 0, h: 0, rotation: 0, visible: false },
                  rightEye: { x: 0, y: 0, w: 0, h: 0, rotation: 0, visible: false },
                  mouth: { x: 0, y: 0, w: 0, h: 0, rotation: 0, visible: false },
                  fullFace: { x: 0, y: 0, w: 0, h: 0, rotation: 0, visible: false },
                };
              }
            } else if (anchors.fullFace.visible) {
            const c = p.cutoutConfig;
            const s = anchors.scale;
            const eyeShiftY = c.eyeYOffset * 180 * s;
            const mouthShiftY = c.mouthYOffset * 180 * s;

            // Center midpoint between eyes for spacing adjustment
            const midX = (anchors.leftEye.x + anchors.rightEye.x) * 0.5;
            const midY = (anchors.leftEye.y + anchors.rightEye.y) * 0.5;
            const dxL = (anchors.leftEye.x - midX) * c.eyeSpacing;
            const dyL = (anchors.leftEye.y - midY) * c.eyeSpacing;
            const dxR = (anchors.rightEye.x - midX) * c.eyeSpacing;
            const dyR = (anchors.rightEye.y - midY) * c.eyeSpacing;

            const leftBox = synchronizedLeftBox;
            const rightBox = synchronizedRightBox;
            const screenRoll = sp.roll;

            const fullW = 165 * s * c.eyeScale * c.eyeWidth;
            const fullH = 215 * s * c.eyeScale * c.eyeHeight;
            const eyeW = 66 * s * c.eyeScale * c.eyeWidth;
            const eyeH = 44 * s * c.eyeScale * c.eyeHeight;
            const mouthW = 92 * s * c.mouthScale * c.mouthWidth;
            const mouthH = (56 + frame.mouthOpen * 26) * s * c.mouthScale * c.mouthHeight;

            if (cutoutLayoutRef) {
              cutoutLayoutRef.current = {
                leftEye: {
                  x: midX + dxL,
                  y: midY + dyL + eyeShiftY,
                  w: eyeW,
                  h: eyeH,
                  rotation: screenRoll,
                  visible: c.mode !== "full-face",
                },
                rightEye: {
                  x: midX + dxR,
                  y: midY + dyR + eyeShiftY,
                  w: eyeW,
                  h: eyeH,
                  rotation: screenRoll,
                  visible: c.mode !== "full-face",
                },
                mouth: {
                  x: anchors.mouth.x,
                  y: anchors.mouth.y + mouthShiftY,
                  w: mouthW,
                  h: mouthH,
                  rotation: screenRoll,
                  visible: c.mode === "eyes-mouth",
                },
                fullFace: {
                  x: anchors.fullFace.x,
                  y: anchors.fullFace.y + eyeShiftY * 0.4,
                  w: fullW,
                  h: fullH,
                  rotation: screenRoll,
                  visible: c.mode === "full-face",
                },
              };
            }

            const faceTint = ("faceTintHex" in anchors && anchors.faceTintHex) ? anchors.faceTintHex : "#b87838";

            if (c.mode === "full-face") {
              drawFeatheredPatch(
                ctx,
                sourceEl,
                srcW,
                srcH,
                frame.fullFace,
                anchors.fullFace.x,
                anchors.fullFace.y + eyeShiftY * 0.4,
                fullW,
                fullH,
                screenRoll,
                c.feather,
                c.shellTintBlend,
                c.contrast,
                mirror,
                p.accessories.rageMode,
                faceTint,
                sourceRoll
              );
            } else {
              // Eyes
              drawFeatheredPatch(
                ctx,
                sourceEl,
                srcW,
                srcH,
                leftBox,
                midX + dxL,
                midY + dyL + eyeShiftY,
                eyeW,
                eyeH,
                screenRoll,
                c.feather,
                c.shellTintBlend,
                c.contrast,
                mirror,
                p.accessories.rageMode,
                faceTint,
                sourceRoll
              );
              drawFeatheredPatch(
                ctx,
                sourceEl,
                srcW,
                srcH,
                rightBox,
                midX + dxR,
                midY + dyR + eyeShiftY,
                eyeW,
                eyeH,
                screenRoll,
                c.feather,
                c.shellTintBlend,
                c.contrast,
                mirror,
                p.accessories.rageMode,
                faceTint,
                sourceRoll
              );

              // Mouth
              if (c.mode === "eyes-mouth") {
                drawFeatheredPatch(
                  ctx,
                  sourceEl,
                  srcW,
                  srcH,
                  frame.mouth,
                  anchors.mouth.x,
                  anchors.mouth.y + mouthShiftY,
                  mouthW,
                  mouthH,
                  screenRoll,
                  c.feather,
                  c.shellTintBlend,
                  c.contrast,
                  mirror,
                  p.accessories.rageMode,
                  faceTint,
                  sourceRoll
                );
              }
            }
          }
          }
        } else if (p.rigMode === "image-rig") {
          releaseInactive3DRigs("");
          const imgCanvas = processedImageRef.current;
          const imgCfg = p.imageAvatarConfig;
          const cx = STAGE_W * 0.5 + sp.posX * 220;
          const cy = STAGE_H * 0.53 - sp.posY * 185;

          if (imgCanvas) {
            const targetH = 540 * imgCfg.scale;
            const aspect = imgCanvas.width / Math.max(1, imgCanvas.height);
            const targetW = targetH * aspect;

            // Subtle 2.5D head turn perspective compression
            const yawScaleX = 1 - Math.min(0.18, Math.abs(sp.yaw) * 0.15);

            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(sp.roll);
            ctx.scale(squashX * yawScaleX, squashY);

            if (p.accessories.rageMode) {
              ctx.filter = "hue-rotate(-140deg) saturate(1.5) contrast(1.12)";
            }

            ctx.drawImage(imgCanvas, -targetW * 0.5, -targetH * 0.5, targetW, targetH);
            ctx.filter = "none";

            // Composite live webcam/demo eyes & mouth directly onto avatar face coordinates
            const c = p.cutoutConfig;
            const s = targetH / 540;
            const yawShiftX = sp.yaw * 24 * s;
            const pitchShiftY = sp.pitch * 20 * s;

            const leftEyePosX = imgCfg.leftEyeX * targetW * c.eyeSpacing + yawShiftX;
            const rightEyePosX = imgCfg.rightEyeX * targetW * c.eyeSpacing + yawShiftX;
            const eyePosY = imgCfg.eyeY * targetH + c.eyeYOffset * 140 * s + pitchShiftY;
            const mouthPosX = yawShiftX;
            const mouthPosY = imgCfg.mouthY * targetH + c.mouthYOffset * 140 * s + pitchShiftY;

            const leftBox = synchronizedLeftBox;
            const rightBox = synchronizedRightBox;

            const fullW = targetW * 0.52 * c.eyeScale * c.eyeWidth;
            const fullH = targetH * 0.36 * c.eyeScale * c.eyeHeight;
            const fullLocalY = (imgCfg.eyeY + imgCfg.mouthY) * 0.5 * targetH + c.eyeYOffset * 140 * s + pitchShiftY;
            const eyeW = targetW * 0.23 * c.eyeScale * c.eyeWidth;
            const eyeH = targetH * 0.088 * c.eyeScale * c.eyeHeight;
            const mouthW = targetW * 0.31 * c.mouthScale * c.mouthWidth;
            const mouthH = (targetH * 0.11 + frame.mouthOpen * 26 * s) * c.mouthScale * c.mouthHeight;

            if (cutoutLayoutRef) {
              const cosR = Math.cos(sp.roll);
              const sinR = Math.sin(sp.roll);
              const scaleXTot = squashX * yawScaleX;
              const toStage = (lx: number, ly: number) => {
                const sx = lx * scaleXTot;
                const sy = ly * squashY;
                return {
                  x: cx + sx * cosR - sy * sinR,
                  y: cy + sx * sinR + sy * cosR,
                };
              };
              const le = toStage(leftEyePosX, eyePosY);
              const re = toStage(rightEyePosX, eyePosY);
              const mo = toStage(mouthPosX, mouthPosY);
              const ff = toStage(yawShiftX, fullLocalY);
              cutoutLayoutRef.current = {
                leftEye: { x: le.x, y: le.y, w: eyeW * scaleXTot, h: eyeH * squashY, rotation: sp.roll, visible: c.mode === "eyes-mouth" || c.mode === "eyes-only" },
                rightEye: { x: re.x, y: re.y, w: eyeW * scaleXTot, h: eyeH * squashY, rotation: sp.roll, visible: c.mode === "eyes-mouth" || c.mode === "eyes-only" },
                mouth: { x: mo.x, y: mo.y, w: mouthW * scaleXTot, h: mouthH * squashY, rotation: sp.roll, visible: c.mode === "eyes-mouth" },
                fullFace: { x: ff.x, y: ff.y, w: fullW * scaleXTot, h: fullH * squashY, rotation: sp.roll, visible: c.mode === "full-face" },
              };
            }

            if (c.mode === "native") {
              // No webcam overlay
            } else if (c.mode === "full-face") {
              drawFeatheredPatch(
                ctx,
                sourceEl,
                srcW,
                srcH,
                frame.fullFace,
                yawShiftX,
                fullLocalY,
                fullW,
                fullH,
                0,
                c.feather,
                c.shellTintBlend,
                c.contrast,
                mirror,
                p.accessories.rageMode,
                imgCfg.tintColor,
                sourceRoll
              );
            } else {
              drawFeatheredPatch(
                ctx,
                sourceEl,
                srcW,
                srcH,
                leftBox,
                leftEyePosX,
                eyePosY,
                eyeW,
                eyeH,
                0,
                c.feather,
                c.shellTintBlend,
                c.contrast,
                mirror,
                p.accessories.rageMode,
                imgCfg.tintColor,
                sourceRoll
              );
              drawFeatheredPatch(
                ctx,
                sourceEl,
                srcW,
                srcH,
                rightBox,
                rightEyePosX,
                eyePosY,
                eyeW,
                eyeH,
                0,
                c.feather,
                c.shellTintBlend,
                c.contrast,
                mirror,
                p.accessories.rageMode,
                imgCfg.tintColor,
                sourceRoll
              );
              if (c.mode === "eyes-mouth") {
                drawFeatheredPatch(
                  ctx,
                  sourceEl,
                  srcW,
                  srcH,
                  frame.mouth,
                  mouthPosX,
                  mouthPosY,
                  mouthW,
                  mouthH,
                  0,
                  c.feather,
                  c.shellTintBlend,
                  c.contrast,
                  mirror,
                  p.accessories.rageMode,
                  imgCfg.tintColor,
                  sourceRoll
                );
              }
            }

            ctx.restore();
          }
        } else {
          // Layered SVG Rig Mode with spring physics & live face cutouts
          releaseInactive3DRigs("");
          const cx = STAGE_W * 0.5 + sp.posX * 220;
          const cy = STAGE_H * 0.5 - sp.posY * 185;
          const rigSize = 480 * p.svgFaceOffset.scale;

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(sp.roll);
          ctx.scale(squashX, squashY);

          if (p.accessories.rageMode) {
            ctx.filter = "hue-rotate(-22deg) saturate(1.45)";
          }

          if (svgImageRef.current) {
            ctx.drawImage(
              svgImageRef.current,
              -rigSize * 0.5,
              -rigSize * 0.5,
              rigSize,
              rigSize
            );
          }
          ctx.filter = "none";

          // Face cutouts aligned over SVG body
          const c = p.cutoutConfig;
          const s = rigSize / 480;
          const yawShiftX = sp.yaw * 22 * s;
          const pitchShiftY = sp.pitch * 18 * s;
          const faceCenterX = p.svgFaceOffset.x * rigSize + yawShiftX;
          const faceCenterY = p.svgFaceOffset.y * rigSize + pitchShiftY;
          const eyeSpreadPx = 56 * c.eyeSpacing * s;
          const eyePosY = faceCenterY - 38 * s + c.eyeYOffset * 140 * s;
          const mouthPosY = faceCenterY + 52 * s + c.mouthYOffset * 140 * s;

          const leftBox = synchronizedLeftBox;
          const rightBox = synchronizedRightBox;

          const fullW = 155 * s * c.eyeScale * c.eyeWidth;
          const fullH = 195 * s * c.eyeScale * c.eyeHeight;
          const fullLocalY = faceCenterY + c.eyeYOffset * 140 * s;
          const eyeW = 64 * s * c.eyeScale * c.eyeWidth;
          const eyeH = 44 * s * c.eyeScale * c.eyeHeight;
          const mouthW = 92 * s * c.mouthScale * c.mouthWidth;
          const mouthH = (54 + frame.mouthOpen * 24) * s * c.mouthScale * c.mouthHeight;

          if (cutoutLayoutRef) {
            const cosR = Math.cos(sp.roll);
            const sinR = Math.sin(sp.roll);
            const toStage = (lx: number, ly: number) => {
              const sx = lx * squashX;
              const sy = ly * squashY;
              return {
                x: cx + sx * cosR - sy * sinR,
                y: cy + sx * sinR + sy * cosR,
              };
            };
            const le = toStage(faceCenterX - eyeSpreadPx, eyePosY);
            const re = toStage(faceCenterX + eyeSpreadPx, eyePosY);
            const mo = toStage(faceCenterX, mouthPosY);
            const ff = toStage(faceCenterX, fullLocalY);
            cutoutLayoutRef.current = {
              leftEye: { x: le.x, y: le.y, w: eyeW * squashX, h: eyeH * squashY, rotation: sp.roll, visible: c.mode === "eyes-mouth" || c.mode === "eyes-only" },
              rightEye: { x: re.x, y: re.y, w: eyeW * squashX, h: eyeH * squashY, rotation: sp.roll, visible: c.mode === "eyes-mouth" || c.mode === "eyes-only" },
              mouth: { x: mo.x, y: mo.y, w: mouthW * squashX, h: mouthH * squashY, rotation: sp.roll, visible: c.mode === "eyes-mouth" },
              fullFace: { x: ff.x, y: ff.y, w: fullW * squashX, h: fullH * squashY, rotation: sp.roll, visible: c.mode === "full-face" },
            };
          }

          if (c.mode === "native") {
            // No webcam overlay
          } else if (c.mode === "full-face") {
            drawFeatheredPatch(
              ctx,
              sourceEl,
              srcW,
              srcH,
              frame.fullFace,
              faceCenterX,
              fullLocalY,
              fullW,
              fullH,
              0,
              c.feather,
              c.shellTintBlend,
              c.contrast,
              mirror,
              p.accessories.rageMode,
              "#b87838",
              sourceRoll
            );
          } else {
            drawFeatheredPatch(
              ctx,
              sourceEl,
              srcW,
              srcH,
              leftBox,
              faceCenterX - eyeSpreadPx,
              eyePosY,
              eyeW,
              eyeH,
              0,
              c.feather,
              c.shellTintBlend,
              c.contrast,
              mirror,
              p.accessories.rageMode,
              "#b87838",
              sourceRoll
            );
            drawFeatheredPatch(
              ctx,
              sourceEl,
              srcW,
              srcH,
              rightBox,
              faceCenterX + eyeSpreadPx,
              eyePosY,
              eyeW,
              eyeH,
              0,
              c.feather,
              c.shellTintBlend,
              c.contrast,
              mirror,
              p.accessories.rageMode,
              "#b87838",
              sourceRoll
            );
            if (c.mode === "eyes-mouth") {
              drawFeatheredPatch(
                ctx,
                sourceEl,
                srcW,
                srcH,
                frame.mouth,
                faceCenterX,
                mouthPosY,
                mouthW,
                mouthH,
                0,
                c.feather,
                c.shellTintBlend,
                c.contrast,
                mirror,
                p.accessories.rageMode,
                "#b87838",
                sourceRoll
              );
            }
          }

          ctx.restore();
        }
      }

        // 4. Update FPS & Telemetry at ~12Hz so React UI stays crisp without 60Hz re-renders
        fpsCounter++;
        if (now - fpsLast >= 500) {
          currentFps = Math.round((fpsCounter * 1000) / (now - fpsLast));
          fpsCounter = 0;
          fpsLast = now;
        }
        if (now - lastTelemetrySent >= 90) {
          lastTelemetrySent = now;
          p.onTelemetry({
            fps: currentFps,
            micDb,
            micLevel,
            frame,
          });
        }
      } catch {
        // Keep render loop alive if any transient frame fails
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      const allRefs = [
        peanutRigRef,
        dogRigRef,
        catRigRef,
        saiyanRigRef,
        frostRigRef,
        tacticalRigRef,
        driverRigRef,
        custom3dRigRef,
        batRigRef,
        sculptRigRef,
        knightRigRef,
        warriorRigRef,
        obsidianRigRef,
        froseRigRef,
        zenofrostRigRef,
        uploaded3dRigRef,
      ];
      for (const ref of allRefs) {
        if (ref.current) {
          try {
            const gl = ref.current.canvas?.getContext("webgl2") || ref.current.canvas?.getContext("webgl");
            ref.current.dispose?.();
            gl?.getExtension("WEBGL_lose_context")?.loseContext();
          } catch {
            // ignore disposal errors
          }
          ref.current = null;
        }
      }
    };
  }, [audioEngine, faceTracker, onActorPreviewReady, stageCanvasRef]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    pointerRef.current = { x: nx, y: ny };
  };

  const handlePointerLeave = () => {
    pointerRef.current = { x: 0, y: 0 };
  };

  return (
    <canvas
      ref={stageCanvasRef}
      width={STAGE_W}
      height={STAGE_H}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`w-full h-full object-contain block ${
        backgroundMode === "transparent" ? "checkerboard-bg" : ""
      }`}
    />
  );
}
