import { FilesetResolver, FaceLandmarker } from "@mediapipe/tasks-vision";
import type { DemoMood, FaceTrackingFrame, FaceRegionBox } from "../types/studio";

export interface ManualCalibration {
  eyeY: number;    // 0.25..0.55
  eyeSpread: number; // 0.06..0.18
  mouthY: number;  // 0.55..0.82
  boxScale: number; // 0.7..1.5
}

export const DEFAULT_MANUAL_CALIBRATION: ManualCalibration = {
  eyeY: 0.42,
  eyeSpread: 0.11,
  mouthY: 0.67,
  boxScale: 1.0,
};

const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

export class FaceTrackerEngine {
  private landmarker: FaceLandmarker | null = null;
  private initPromise: Promise<boolean> | null = null;
  private modelReady = false;
  private modelFailed = false;
  private lastVideoTime = -1;

  // Smoothed state to prevent micro-jitter
  private smoothFrame: FaceTrackingFrame = {
    detected: false,
    trackingEngine: "demo",
    yaw: 0,
    pitch: 0,
    roll: 0,
    headX: 0,
    headY: 0,
    mouthOpen: 0,
    leftEye: { cx: 0.39, cy: 0.42, w: 0.14, h: 0.09 },
    rightEye: { cx: 0.61, cy: 0.42, w: 0.14, h: 0.09 },
    mouth: { cx: 0.5, cy: 0.66, w: 0.22, h: 0.13 },
    fullFace: { cx: 0.5, cy: 0.5, w: 0.44, h: 0.55 },
  };

  private originalConsoleError: typeof console.error | null = null;
  private lastDetectMs = 0;

  private installMediaPipeLogFilter() {
    if (this.originalConsoleError) return;
    const orig = console.error;
    this.originalConsoleError = orig;
    console.error = (...args: unknown[]) => {
      const msg = args.map((a) => String(a)).join(" ").trim();
      if (/^(INFO|WARNING):\s*(Created TensorFlow Lite|All log messages before absl|.*XNNPACK)/i.test(msg)) {
        console.info(...args);
        return;
      }
      orig.apply(console, args);
    };
  }

  async ensureModel(): Promise<boolean> {
    if (this.modelReady) return true;
    if (this.modelFailed) return false;
    if (this.initPromise) return this.initPromise;

    this.installMediaPipeLogFilter();
    this.initPromise = (async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks("/mediapipe-wasm");
        // Use CPU XNNPACK delegate directly so MediaPipe never competes with Three.js
        // for WebGL GPU contexts or triggers context loss when camera access is granted.
        this.landmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate: "CPU",
          },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: false,
        });
        this.modelReady = true;
        return true;
      } catch {
        // Fallback smoothly to manual calibration + audio tracking
        this.modelFailed = true;
        return false;
      }
    })();

    return this.initPromise;
  }

  get status(): "ready" | "loading" | "fallback" {
    if (this.modelReady) return "ready";
    if (this.modelFailed) return "fallback";
    return "loading";
  }

  detectWebcam(
    video: HTMLVideoElement,
    nowMs: number,
    manual: ManualCalibration,
    micLevel: number
  ): FaceTrackingFrame {
    if (!this.modelReady || !this.landmarker || video.readyState < 2 || video.videoWidth === 0) {
      return this.manualFrame(manual, micLevel);
    }

    if (video.currentTime === this.lastVideoTime) {
      return this.smoothFrame;
    }
    this.lastVideoTime = video.currentTime;

    try {
      const ts = Math.max(this.lastDetectMs + 1, Math.round(nowMs));
      this.lastDetectMs = ts;
      const result = this.landmarker.detectForVideo(video, ts);
      const landmarks = result.faceLandmarks?.[0];
      if (!landmarks || landmarks.length < 468) {
        this.smoothFrame = {
          ...this.smoothFrame,
          detected: false,
          trackingEngine: "mediapipe",
        };
        return this.smoothFrame;
      }

      // Key MediaPipe landmark indices:
      // Left eye corners: 33 (outer), 133 (inner), 159 (top), 145 (bottom)
      // Right eye corners: 362 (inner), 263 (outer), 386 (top), 374 (bottom)
      // Mouth corners: 61 (left), 291 (right), 13 (upper lip), 14 (lower lip)
      // Nose tip: 1, Forehead: 10, Chin: 152, Left cheek: 234, Right cheek: 454
      const lOuter = landmarks[33];
      const lInner = landmarks[133];
      const lTop = landmarks[159];
      const lBot = landmarks[145];

      const rInner = landmarks[362];
      const rOuter = landmarks[263];
      const rTop = landmarks[386];
      const rBot = landmarks[374];

      const mLeft = landmarks[61];
      const mRight = landmarks[291];
      const mTop = landmarks[13];
      const mBot = landmarks[14];

      const nose = landmarks[1];
      const forehead = landmarks[10];
      const chin = landmarks[152];
      const lCheek = landmarks[234];
      const rCheek = landmarks[454];

      const eyeCenterLX = (lOuter.x + lInner.x) * 0.5;
      const eyeCenterLY = (lTop.y + lBot.y) * 0.5;
      const eyeWidthL = Math.max(0.08, Math.hypot(lInner.x - lOuter.x, lInner.y - lOuter.y) * 1.9);
      const eyeHeightL = Math.max(0.055, eyeWidthL * 0.65);

      const eyeCenterRX = (rOuter.x + rInner.x) * 0.5;
      const eyeCenterRY = (rTop.y + rBot.y) * 0.5;
      const eyeWidthR = Math.max(0.08, Math.hypot(rOuter.x - rInner.x, rOuter.y - rInner.y) * 1.9);
      const eyeHeightR = Math.max(0.055, eyeWidthR * 0.65);

      const mouthCX = (mLeft.x + mRight.x) * 0.5;
      const mouthCY = (mTop.y + mBot.y) * 0.5;
      const mouthSpan = Math.hypot(mRight.x - mLeft.x, mRight.y - mLeft.y);
      const mouthOpenDist = Math.hypot(mBot.x - mTop.x, mBot.y - mTop.y);
      const faceH = Math.max(0.15, Math.hypot(chin.x - forehead.x, chin.y - forehead.y));
      const mouthOpen = Math.min(1, Math.max(0, (mouthOpenDist / faceH) * 5.2));
      const mouthW = Math.max(0.13, mouthSpan * 1.55);
      const mouthH = Math.max(0.08, mouthW * 0.55 + mouthOpen * 0.06);

      const faceW = Math.max(0.15, Math.hypot(rCheek.x - lCheek.x, rCheek.y - lCheek.y));
      const roll = Math.atan2(eyeCenterRY - eyeCenterLY, eyeCenterRX - eyeCenterLX);
      const faceMidX = (lCheek.x + rCheek.x) * 0.5;
      const yaw = Math.max(-0.7, Math.min(0.7, ((nose.x - faceMidX) / faceW) * 2.8));
      const faceMidY = (forehead.y + chin.y) * 0.5 + faceH * 0.1;
      const pitch = Math.max(-0.55, Math.min(0.55, ((nose.y - faceMidY) / faceH) * 2.4));

      const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
      const lerpBox = (a: FaceRegionBox, b: FaceRegionBox, t: number): FaceRegionBox => ({
        cx: lerp(a.cx, b.cx, t),
        cy: lerp(a.cy, b.cy, t),
        w: lerp(a.w, b.w, t),
        h: lerp(a.h, b.h, t),
      });

      const s = 0.45;
      const next: FaceTrackingFrame = {
        detected: true,
        trackingEngine: "mediapipe",
        yaw: lerp(this.smoothFrame.yaw, yaw, s),
        pitch: lerp(this.smoothFrame.pitch, pitch, s),
        roll: lerp(this.smoothFrame.roll, roll, s),
        headX: lerp(this.smoothFrame.headX, (nose.x - 0.5) * 2, s),
        headY: lerp(this.smoothFrame.headY, (nose.y - 0.5) * 2, s),
        mouthOpen: lerp(this.smoothFrame.mouthOpen, mouthOpen, 0.65),
        leftEye: lerpBox(
          this.smoothFrame.leftEye,
          { cx: eyeCenterLX, cy: eyeCenterLY, w: eyeWidthL, h: eyeHeightL },
          0.55
        ),
        rightEye: lerpBox(
          this.smoothFrame.rightEye,
          { cx: eyeCenterRX, cy: eyeCenterRY, w: eyeWidthR, h: eyeHeightR },
          0.55
        ),
        mouth: lerpBox(
          this.smoothFrame.mouth,
          { cx: mouthCX, cy: mouthCY, w: mouthW, h: mouthH },
          0.6
        ),
        fullFace: lerpBox(
          this.smoothFrame.fullFace,
          { cx: nose.x, cy: faceMidY, w: faceW * 1.15, h: faceH * 1.15 },
          0.45
        ),
      };

      this.smoothFrame = next;
      return next;
    } catch {
      return this.manualFrame(manual, micLevel);
    }
  }

  private manualFrame(manual: ManualCalibration, micLevel: number): FaceTrackingFrame {
    const scale = manual.boxScale;
    return {
      detected: true,
      trackingEngine: "manual",
      yaw: 0,
      pitch: 0,
      roll: 0,
      headX: 0,
      headY: 0,
      mouthOpen: Math.min(1, micLevel * 1.4),
      leftEye: {
        cx: 0.5 - manual.eyeSpread,
        cy: manual.eyeY,
        w: 0.14 * scale,
        h: 0.095 * scale,
      },
      rightEye: {
        cx: 0.5 + manual.eyeSpread,
        cy: manual.eyeY,
        w: 0.14 * scale,
        h: 0.095 * scale,
      },
      mouth: {
        cx: 0.5,
        cy: manual.mouthY,
        w: 0.22 * scale,
        h: 0.14 * scale,
      },
      fullFace: {
        cx: 0.5,
        cy: 0.5,
        w: 0.44 * scale,
        h: 0.56 * scale,
      },
    };
  }

  dispose() {
    this.landmarker?.close();
    this.landmarker = null;
    if (this.originalConsoleError) {
      console.error = this.originalConsoleError;
      this.originalConsoleError = null;
    }
  }
}

/**
 * Generates a realistic live animated human-face canvas feed for Demo Actor mode
 * so users immediately experience real-time eye/mouth cutouts, blinking, gaze,
 * and mic-reactive talking before enabling a physical webcam.
 */
export class DemoActorRenderer {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private blinkTimer = 0;
  private nextBlink = 2.6;
  private gazeTargetX = 0;
  private gazeTargetY = 0;
  private gazeX = 0;
  private gazeY = 0;
  private gazeTimer = 0;
  private chatterPhase = 0;

  constructor(width = 480, height = 360) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = width;
    this.canvas.height = height;
    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("2D context unavailable");
    this.ctx = ctx;
  }

  render(
    dt: number,
    timeSec: number,
    mood: DemoMood,
    micLevel: number,
    pointerOffset: { x: number; y: number }
  ): FaceTrackingFrame {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const ctx = this.ctx;

    this.blinkTimer += dt;
    let blinkAmt = 0;
    if (this.blinkTimer > this.nextBlink) {
      const elapsed = this.blinkTimer - this.nextBlink;
      if (elapsed < 0.16) {
        blinkAmt = Math.sin((elapsed / 0.16) * Math.PI);
      } else {
        this.blinkTimer = 0;
        this.nextBlink = 1.9 + Math.random() * 2.4;
      }
    }

    this.gazeTimer += dt;
    if (this.gazeTimer > 1.4) {
      this.gazeTimer = 0;
      this.gazeTargetX = (Math.random() - 0.5) * 0.45;
      this.gazeTargetY = (Math.random() - 0.5) * 0.25;
    }
    this.gazeX += (this.gazeTargetX + pointerOffset.x * 0.5 - this.gazeX) * Math.min(1, dt * 6);
    this.gazeY += (this.gazeTargetY + pointerOffset.y * 0.35 - this.gazeY) * Math.min(1, dt * 6);

    // Subtle synthetic speech cadence when mic is quiet
    this.chatterPhase += dt * (mood === "hyped" ? 13 : 8.5);
    const autoTalk =
      mood === "shocked"
        ? 0.85
        : mood === "hyped"
          ? 0.45 + 0.4 * Math.max(0, Math.sin(this.chatterPhase) * Math.cos(this.chatterPhase * 0.37))
          : 0.22 + 0.26 * Math.max(0, Math.sin(this.chatterPhase) * Math.sin(this.chatterPhase * 0.43));
    const mouthOpen = Math.min(1, Math.max(micLevel * 1.35, autoTalk));

    const headBobX = Math.sin(timeSec * 1.4) * 0.04 + pointerOffset.x * 0.18;
    const headBobY = Math.cos(timeSec * 1.9) * 0.03 + pointerOffset.y * 0.14;
    const yaw = pointerOffset.x * 0.35 + Math.sin(timeSec * 0.9) * 0.14;
    const pitch = pointerOffset.y * 0.22 + Math.cos(timeSec * 1.2) * 0.08;
    const roll = Math.sin(timeSec * 1.1) * 0.09 + pointerOffset.x * 0.12;

    // Paint studio skin backdrop
    ctx.clearRect(0, 0, w, h);
    const skinGrad = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, w * 0.6);
    skinGrad.addColorStop(0, "#eec2a4");
    skinGrad.addColorStop(0.65, "#d89f7c");
    skinGrad.addColorStop(1, "#a66c4e");
    ctx.fillStyle = skinGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle facial shading & cheek blush
    ctx.save();
    ctx.translate(w * (0.5 + headBobX * 0.2), h * (0.5 + headBobY * 0.2));

    // Nose bridge highlight so cutout blends organically
    const noseGrad = ctx.createLinearGradient(0, -40, 0, 50);
    noseGrad.addColorStop(0, "rgba(255,235,220,0.35)");
    noseGrad.addColorStop(1, "rgba(170,105,75,0.25)");
    ctx.fillStyle = noseGrad;
    ctx.beginPath();
    ctx.ellipse(0, 5, 22, 46, 0, 0, Math.PI * 2);
    ctx.fill();

    // Draw Left & Right Human-style Expressive Eyes
    const eyeY = -36;
    const eyeSpread = 74;
    const eyeSquint = mood === "squinting" ? 0.48 : mood === "shocked" ? 1.18 : 1.0;
    const openFactor = Math.max(0.06, (1 - blinkAmt) * eyeSquint);

    [-1, 1].forEach((side) => {
      const ex = side * eyeSpread;
      const ey = eyeY;

      // Eye socket shadow
      ctx.fillStyle = "rgba(120, 68, 46, 0.28)";
      ctx.beginPath();
      ctx.ellipse(ex, ey + 2, 42, 26, 0, 0, Math.PI * 2);
      ctx.fill();

      // Eyebrow
      const browLift = mood === "shocked" ? -14 : mood === "hyped" ? -8 : mood === "squinting" ? 6 : 0;
      ctx.strokeStyle = "#3b2316";
      ctx.lineWidth = 8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ex - 28, ey - 28 + browLift);
      ctx.quadraticCurveTo(
        ex,
        ey - 36 + browLift + (mood === "hyped" ? side * 5 : 0),
        ex + 28,
        ey - 25 + browLift
      );
      ctx.stroke();

      // Sclera (white of eye) clipped
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(ex, ey, 33, 21 * openFactor, 0, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(ex - 38, ey - 28, 76, 56);

      // Iris
      const ix = ex + this.gazeX * 16;
      const iy = ey + this.gazeY * 10;
      const irisGrad = ctx.createRadialGradient(ix, iy, 2, ix, iy, 14);
      irisGrad.addColorStop(0, "#1e3a5f");
      irisGrad.addColorStop(0.7, "#3b82f6");
      irisGrad.addColorStop(1, "#0f172a");
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.arc(ix, iy, 13.5, 0, Math.PI * 2);
      ctx.fill();

      // Pupil
      ctx.fillStyle = "#090d16";
      ctx.beginPath();
      ctx.arc(ix, iy, mood === "shocked" ? 5 : 6.8, 0, Math.PI * 2);
      ctx.fill();

      // Studio ring-light catchlight
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.beginPath();
      ctx.arc(ix - 4.5, iy - 4.5, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ix + 3.5, iy + 3.5, 1.5, 0, Math.PI * 2);
      ctx.fill();

      // Top eyelid shadow
      ctx.fillStyle = "rgba(95, 50, 32, 0.25)";
      ctx.fillRect(ex - 36, ey - 26, 72, 10);

      ctx.restore();

      // Eyelid outline
      ctx.strokeStyle = "#4d2b1a";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(ex, ey, 33, 21 * openFactor, 0, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Expressive Mouth
    const mouthY = 66;
    const mouthW = mood === "shocked" ? 42 : 58;
    const mouthH = 9 + mouthOpen * 32;

    // Lip shadow
    ctx.fillStyle = "rgba(130, 62, 48, 0.25)";
    ctx.beginPath();
    ctx.ellipse(0, mouthY + 3, mouthW + 10, mouthH + 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Inner mouth cavity
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, mouthY, mouthW, mouthH, 0, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = "#320b12";
    ctx.fillRect(-mouthW - 4, mouthY - mouthH - 4, mouthW * 2 + 8, mouthH * 2 + 8);

    // Tongue
    ctx.fillStyle = "#d95b6e";
    ctx.beginPath();
    ctx.ellipse(0, mouthY + mouthH * 0.62, mouthW * 0.66, mouthH * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    // Upper teeth
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.roundRect(-mouthW * 0.72, mouthY - mouthH - 2, mouthW * 1.44, Math.min(14, mouthH * 0.65 + 4), 4);
    ctx.fill();

    // Lower teeth when wide open
    if (mouthOpen > 0.35) {
      ctx.fillStyle = "#e2e8f0";
      ctx.beginPath();
      ctx.roundRect(-mouthW * 0.6, mouthY + mouthH - 9, mouthW * 1.2, 10, 3);
      ctx.fill();
    }
    ctx.restore();

    // Lips border
    ctx.strokeStyle = "#a34a41";
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.ellipse(0, mouthY, mouthW, mouthH, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();

    const cxOffset = headBobX * 0.1;
    const cyOffset = headBobY * 0.1;

    return {
      detected: true,
      trackingEngine: "demo",
      yaw,
      pitch,
      roll,
      headX: headBobX,
      headY: headBobY,
      mouthOpen,
      leftEye: { cx: 0.5 - 74 / w + cxOffset, cy: 0.5 - 36 / h + cyOffset, w: 0.19, h: 0.14 },
      rightEye: { cx: 0.5 + 74 / w + cxOffset, cy: 0.5 - 36 / h + cyOffset, w: 0.19, h: 0.14 },
      mouth: { cx: 0.5 + cxOffset, cy: 0.5 + 66 / h + cyOffset, w: 0.29, h: 0.22 },
      fullFace: { cx: 0.5 + cxOffset, cy: 0.5 + cyOffset, w: 0.58, h: 0.68 },
    };
  }
}
