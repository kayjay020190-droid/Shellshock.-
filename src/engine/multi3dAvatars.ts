import * as THREE from "three";
import type { AI3DAvatarSpec, AccessoriesState } from "../types/studio";
import { createStudioEnvironment, isMobileOrLowMemDevice, isSoftwareWebGL } from "./webglUtils";
import {
  addRealisticBustAndArmor,
  addRealisticCrown,
  addRealisticHorns,
  addRealisticHumanEars,
  addRealisticScouter,
  buildRealisticHeadGeometry,
  createRealisticPBRTextures,
} from "./realisticSculpt3d";

export interface ProjectedFaceAnchors {
  leftEye: { x: number; y: number; visible: boolean };
  rightEye: { x: number; y: number; visible: boolean };
  mouth: { x: number; y: number; visible: boolean };
  fullFace: { x: number; y: number; visible: boolean };
  scale: number;
  roll: number;
  yaw: number;
  pitch: number;
  faceTintHex?: string;
}

function hexToInt(hex: string, fallback = 0xffffff): number {
  const clean = (hex || "").replace("#", "").trim();
  const parsed = parseInt(clean, 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function seededRand(i: number): number {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

interface ProceduralTextureSet {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

function createCharacterTextures(opts: {
  style: AI3DAvatarSpec["textureStyle"];
  primary: string;
  secondary: string;
  accent: string;
  crownColor?: string;
  faceOverlay?: "dog" | "cat" | "saiyan" | "frost" | "skull" | "racer" | "none";
  maxAnisotropy: number;
}): ProceduralTextureSet {
  const size = 512;
  const cCanvas = document.createElement("canvas");
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext("2d")!;

  const bCanvas = document.createElement("canvas");
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext("2d")!;

  // Base gradient fill
  const baseGrad = cCtx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0, opts.primary);
  baseGrad.addColorStop(0.65, opts.primary);
  baseGrad.addColorStop(1, opts.secondary);
  cCtx.fillStyle = baseGrad;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  // Surface texture grain
  if (opts.style === "fur") {
    for (let i = 0; i < 2400; i++) {
      const x = seededRand(i * 3) * size;
      const y = seededRand(i * 3 + 1) * size;
      const len = 8 + seededRand(i * 3 + 2) * 14;
      const tilt = (x / size - 0.5) * 6;
      cCtx.strokeStyle =
        i % 3 === 0 ? "rgba(255,255,255,0.16)" : i % 3 === 1 ? "rgba(0,0,0,0.14)" : opts.secondary;
      cCtx.globalAlpha = i % 3 === 2 ? 0.14 : 0.28;
      cCtx.lineWidth = 1.6;
      cCtx.beginPath();
      cCtx.moveTo(x, y);
      cCtx.lineTo(x + tilt, y + len);
      cCtx.stroke();

      bCtx.strokeStyle = i % 2 === 0 ? "rgba(215,215,215,0.45)" : "rgba(70,70,70,0.45)";
      bCtx.lineWidth = 1.8;
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(x + tilt, y + len);
      bCtx.stroke();
    }
    cCtx.globalAlpha = 1;
  } else if (opts.style === "carbon") {
    const step = 12;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const checker = ((x / step + y / step) | 0) % 2 === 0;
        cCtx.fillStyle = checker ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.22)";
        cCtx.fillRect(x, y, step, step);
        bCtx.fillStyle = checker ? "#a8a8a8" : "#5a5a5a";
        bCtx.fillRect(x, y, step - 1, step - 1);
      }
    }
  } else if (opts.style === "tactical") {
    // Knitted balaclava fabric micro-weave
    cCtx.strokeStyle = "rgba(255,255,255,0.045)";
    bCtx.strokeStyle = "rgba(180,180,180,0.35)";
    cCtx.lineWidth = 1.2;
    bCtx.lineWidth = 1.5;
    for (let i = 0; i < size; i += 6) {
      cCtx.beginPath();
      cCtx.moveTo(0, i);
      cCtx.lineTo(size, i);
      cCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(0, i);
      bCtx.lineTo(size, i);
      bCtx.stroke();
    }
    for (let i = 0; i < size; i += 8) {
      bCtx.strokeStyle = "rgba(90,90,90,0.35)";
      bCtx.beginPath();
      bCtx.moveTo(i, 0);
      bCtx.lineTo(i, size);
      bCtx.stroke();
    }
  } else if (opts.style === "bio-armor" || opts.style === "metallic") {
    // Brushed satin grain + panel seam lines
    for (let y = 0; y < size; y += 3) {
      cCtx.fillStyle = y % 6 === 0 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.04)";
      cCtx.fillRect(0, y, size, 1.5);
    }
    bCtx.strokeStyle = "#404040";
    bCtx.lineWidth = 3;
    bCtx.strokeRect(size * 0.28, size * 0.22, size * 0.44, size * 0.54);
  } else if (opts.style === "roasted") {
    for (let i = -size; i < size * 2; i += 18) {
      cCtx.strokeStyle = "rgba(92,52,20,0.28)";
      cCtx.lineWidth = 2.4;
      cCtx.beginPath();
      cCtx.moveTo(i, 0);
      cCtx.lineTo(i + size * 0.45, size);
      cCtx.stroke();

      bCtx.strokeStyle = "rgba(215,215,215,0.4)";
      bCtx.lineWidth = 2.6;
      bCtx.beginPath();
      bCtx.moveTo(i, 0);
      bCtx.lineTo(i + size * 0.45, size);
      bCtx.stroke();
    }
  } else {
    // Smooth skin with soft pore & cel-contour shading
    for (let i = 0; i < 400; i++) {
      const px = seededRand(i * 2) * size;
      const py = seededRand(i * 2 + 1) * size;
      cCtx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.04)" : "rgba(120,60,30,0.04)";
      cCtx.beginPath();
      cCtx.arc(px, py, 3 + (i % 5), 0, Math.PI * 2);
      cCtx.fill();
    }
  }

  // Front-centered facial markings (u = 0.5 => x = size * 0.5 because phiStart = Math.PI)
  const cx = size * 0.5;
  if (opts.faceOverlay === "dog") {
    // Cream Shiba/Husky cheeks & muzzle blaze + expressive tan brow dots
    const maskGrad = cCtx.createRadialGradient(cx, size * 0.58, 12, cx, size * 0.58, size * 0.28);
    maskGrad.addColorStop(0, opts.secondary);
    maskGrad.addColorStop(0.65, opts.secondary);
    maskGrad.addColorStop(1, "rgba(255,255,255,0)");
    cCtx.fillStyle = maskGrad;
    cCtx.beginPath();
    cCtx.ellipse(cx, size * 0.62, size * 0.24, size * 0.28, 0, 0, Math.PI * 2);
    cCtx.fill();

    // Forehead blaze
    cCtx.fillStyle = opts.secondary;
    cCtx.globalAlpha = 0.9;
    cCtx.beginPath();
    cCtx.ellipse(cx, size * 0.34, 16, 46, 0, 0, Math.PI * 2);
    cCtx.fill();

    // Brow dots
    cCtx.fillStyle = opts.accent;
    cCtx.beginPath();
    cCtx.ellipse(cx - 46, size * 0.34, 15, 9, -0.2, 0, Math.PI * 2);
    cCtx.ellipse(cx + 46, size * 0.34, 15, 9, 0.2, 0, Math.PI * 2);
    cCtx.fill();
    cCtx.globalAlpha = 1;
  } else if (opts.faceOverlay === "cat") {
    // Cute lighter feline muzzle & forehead tabby stripes
    const cheekGrad = cCtx.createRadialGradient(cx, size * 0.57, 10, cx, size * 0.57, size * 0.21);
    cheekGrad.addColorStop(0, opts.secondary);
    cheekGrad.addColorStop(0.7, opts.secondary);
    cheekGrad.addColorStop(1, "rgba(255,255,255,0)");
    cCtx.fillStyle = cheekGrad;
    cCtx.beginPath();
    cCtx.ellipse(cx, size * 0.58, size * 0.2, size * 0.19, 0, 0, Math.PI * 2);
    cCtx.fill();

    // Forehead tabby / cyber stripes
    cCtx.fillStyle = opts.accent;
    cCtx.globalAlpha = 0.82;
    [-18, 0, 18].forEach((ox, idx) => {
      cCtx.beginPath();
      cCtx.roundRect(cx + ox - 4, size * (idx === 1 ? 0.17 : 0.2), 8, idx === 1 ? 42 : 34, 4);
      cCtx.fill();
    });
    // Cheek stripes
    [-1, 1].forEach((side) => {
      for (let s = 0; s < 2; s++) {
        cCtx.beginPath();
        cCtx.roundRect(cx + side * 85 - 12, size * (0.44 + s * 0.045), 24, 6, 3);
        cCtx.fill();
      }
    });
    cCtx.globalAlpha = 1;
  } else if (opts.faceOverlay === "saiyan") {
    // Widow's peak hairline at forehead + subtle cheekbone contour
    cCtx.fillStyle = opts.crownColor || "#111827";
    cCtx.beginPath();
    cCtx.moveTo(0, 0);
    cCtx.lineTo(size, 0);
    cCtx.lineTo(size, size * 0.28);
    cCtx.quadraticCurveTo(cx + 58, size * 0.19, cx + 22, size * 0.27);
    cCtx.lineTo(cx, size * 0.34); // Iconic M widow's peak
    cCtx.lineTo(cx - 22, size * 0.27);
    cCtx.quadraticCurveTo(cx - 58, size * 0.19, 0, size * 0.28);
    cCtx.closePath();
    cCtx.fill();

    // Sideburns
    [-1, 1].forEach((side) => {
      cCtx.beginPath();
      cCtx.moveTo(cx + side * 95, size * 0.26);
      cCtx.lineTo(cx + side * 120, size * 0.26);
      cCtx.lineTo(cx + side * 102, size * 0.56);
      cCtx.closePath();
      cCtx.fill();
    });
  } else if (opts.faceOverlay === "frost") {
    // Frost DBS indigo-cobalt cheek armor stripes & chin diamond
    cCtx.fillStyle = opts.accent;
    [-1, 1].forEach((side) => {
      cCtx.beginPath();
      cCtx.moveTo(cx + side * 74, size * 0.36);
      cCtx.lineTo(cx + side * 138, size * 0.3);
      cCtx.lineTo(cx + side * 142, size * 0.68);
      cCtx.lineTo(cx + side * 62, size * 0.72);
      cCtx.closePath();
      cCtx.fill();
    });
    // Subtle cheek lines
    cCtx.strokeStyle = "rgba(30,27,75,0.55)";
    cCtx.lineWidth = 4;
    [-1, 1].forEach((side) => {
      cCtx.beginPath();
      cCtx.moveTo(cx + side * 44, size * 0.49);
      cCtx.lineTo(cx + side * 56, size * 0.62);
      cCtx.stroke();
    });
  } else if (opts.faceOverlay === "skull") {
    // Iconic Ghost tactical skull paint on dark balaclava
    cCtx.fillStyle = "#e2e8f0";
    // Nose bridge triangle
    cCtx.beginPath();
    cCtx.moveTo(cx, size * 0.42);
    cCtx.lineTo(cx - 16, size * 0.51);
    cCtx.lineTo(cx + 16, size * 0.51);
    cCtx.closePath();
    cCtx.fill();

    // Cheekbone arches framing eyes and mouth
    cCtx.beginPath();
    cCtx.ellipse(cx - 64, size * 0.52, 28, 16, -0.35, 0, Math.PI * 2);
    cCtx.ellipse(cx + 64, size * 0.52, 28, 16, 0.35, 0, Math.PI * 2);
    cCtx.fill();

    // Mandible / jaw teeth bars around mouth zone
    cCtx.fillStyle = "rgba(226,232,240,0.88)";
    for (let t = -3; t <= 3; t++) {
      cCtx.fillRect(cx + t * 14 - 4, size * 0.56, 8, 22);
      cCtx.fillRect(cx + t * 14 - 4, size * 0.68, 8, 22);
    }
    // Weathered grime overlay
    bCtx.fillStyle = "#d0d0d0";
    bCtx.fillRect(cx - 60, size * 0.54, 120, 80);
  } else if (opts.faceOverlay === "racer") {
    // Racing helmet livery stripes + dark eye-port recess + carbon-fiber flank panels
    // Top center racing stripes
    cCtx.fillStyle = "#ffffff";
    cCtx.fillRect(cx - 24, 0, 14, size * 0.32);
    cCtx.fillRect(cx + 10, 0, 14, size * 0.32);
    cCtx.fillStyle = opts.accent;
    cCtx.fillRect(cx - 8, 0, 16, size * 0.32);

    // Side carbon panels
    cCtx.fillStyle = "rgba(15,23,42,0.72)";
    cCtx.fillRect(0, size * 0.25, size * 0.28, size * 0.55);
    cCtx.fillRect(size * 0.72, size * 0.25, size * 0.28, size * 0.55);

    // Deep matte nomex balaclava eye-port opening on front
    cCtx.fillStyle = "#0b0f17";
    cCtx.beginPath();
    cCtx.roundRect(cx - 92, size * 0.34, 184, size * 0.28, 26);
    cCtx.fill();
    // Visor gasket trim
    cCtx.strokeStyle = "#334155";
    cCtx.lineWidth = 6;
    cCtx.stroke();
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

  return { colorMap, bumpMap };
}

function buildSculptedHeadGeometry(
  shape: AI3DAvatarSpec["headShape"]
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 46;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 bottom -> 1 top
    let y = (t - 0.48) * 2.55;
    let r = Math.sin(t * Math.PI);

    if (shape === "peanut") {
      y = (t - 0.5) * 3.1;
      const waistPinch = 1 - 0.24 * Math.exp(-Math.pow((t - 0.52) / 0.18, 2));
      const lowerBulb = 1 + 0.08 * Math.exp(-Math.pow((t - 0.28) / 0.22, 2));
      const upperBulb = 1 + 0.05 * Math.exp(-Math.pow((t - 0.74) / 0.22, 2));
      r = r * 0.96 * waistPinch * lowerBulb * upperBulb;
    } else if (shape === "canine") {
      // Wider cheeks, tapered lower jaw, rounded cranium
      const cheekFlare = 1 + 0.16 * Math.exp(-Math.pow((t - 0.42) / 0.2, 2));
      const jawTaper = t < 0.35 ? 0.78 + t * 0.65 : 1.0;
      r = r * 1.12 * cheekFlare * jawTaper;
    } else if (shape === "feline") {
      // Cute wide cheekbones + delicate chin
      const cheek = 1 + 0.18 * Math.exp(-Math.pow((t - 0.45) / 0.18, 2));
      const chin = t < 0.3 ? 0.72 + t * 0.9 : 1.0;
      r = r * 1.1 * cheek * chin;
    } else if (shape === "warrior" || shape === "alien") {
      // Sharp athletic jawline + sculpted cranial dome
      const jaw = t < 0.36 ? 0.76 + (t / 0.36) * 0.26 : 1.05;
      const brow = 1 + 0.07 * Math.exp(-Math.pow((t - 0.65) / 0.22, 2));
      r = r * 1.04 * jaw * brow;
      y = (t - 0.46) * 2.65;
    } else if (shape === "racer" || shape === "tactical") {
      // Aerodynamic helmeted silhouette with strong chin bar
      const chinBar = t < 0.32 ? 0.88 + (t / 0.32) * 0.16 : 1.08;
      r = r * 1.12 * chinBar;
      y = (t - 0.48) * 2.6;
    }

    pts.push(new THREE.Vector2(Math.max(0.002, r), y));
  }

  // Start phi at Math.PI so u = 0.5 lands directly on +Z front face!
  const geom = new THREE.LatheGeometry(pts, 48, Math.PI, Math.PI * 2);
  const pos = geom.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    let vy = pos.getY(i);
    let vz = pos.getZ(i);

    // Flatten front face plane slightly so live eye/mouth cutouts sit smoothly without edge curl
    if (vz > 0) {
      vz *= shape === "peanut" ? 0.92 : 0.89;
    } else {
      // Elongate back cranium slightly for realistic 3D head proportion
      vz *= 1.06;
    }

    // Subtle brow ridge prominence & jaw sharpening
    if (shape === "warrior" || shape === "alien") {
      if (vz > 0.25 && vy > 0.32 && vy < 0.58) {
        vz += 0.05; // Brow ridge
      }
      if (vy < -0.25 && vz > 0) {
        vx *= 0.88; // Sharp anime chin
      }
    } else if (shape === "racer") {
      // Sculpted aerodynamic chin spoiler & rear aero tail
      if (vy < -0.2 && vz > 0.35) {
        vz += 0.12;
      }
      if (vy > 0.2 && vz < -0.3) {
        vz -= 0.12;
      }
    } else if (shape === "canine" || shape === "feline") {
      // Slight side cheek fluff width
      if (vy > -0.25 && vy < 0.25) {
        vx *= 1.06;
      }
    }

    pos.setXYZ(i, vx, vy, vz);
  }

  geom.computeVertexNormals();
  geom.computeTangents();
  return geom;
}

const _projVec = new THREE.Vector3();

export class Base3DRig {
  readonly isSoftwareGl: boolean;
  readonly canvas: HTMLCanvasElement;
  protected renderer: THREE.WebGLRenderer;
  protected scene: THREE.Scene;
  protected camera: THREE.PerspectiveCamera;
  protected envRT: THREE.WebGLRenderTarget;
  protected rootGroup: THREE.Group;
  protected bodyGroup: THREE.Group;
  protected headPivotGroup: THREE.Group;
  protected headOffsetGroup: THREE.Group;
  protected articulatedNeck = false;
  protected width = 1280;
  protected height = 720;

  // Shared anchors & styling
  protected leftEyeLocal = new THREE.Vector3(-0.34, 0.32, 0.92);
  protected rightEyeLocal = new THREE.Vector3(0.34, 0.32, 0.92);
  protected mouthLocal = new THREE.Vector3(0.0, -0.22, 0.96);
  protected fullFaceLocal = new THREE.Vector3(0.0, 0.08, 0.92);
  protected faceTintHex = "#d4a373";

  // Shared wardrobe & FX groups
  protected helmetGroup: THREE.Group;
  protected headsetGroup: THREE.Group;
  protected shadesGroup: THREE.Group;
  protected cowboyGroup: THREE.Group;
  protected sweatGroup: THREE.Group;
  protected sweatMeshes: THREE.Mesh[] = [];
  protected steamGroup: THREE.Group;
  protected steamPuffs: { mesh: THREE.Mesh; speed: number; offset: number }[] = [];

  // Materials tracked for Rage FX pulse
  protected rageTargets: {
    mat: THREE.MeshStandardMaterial;
    baseColor: THREE.Color;
    baseEmissive: THREE.Color;
    baseEmissiveIntensity: number;
  }[] = [];
  protected disposableTextures: THREE.Texture[] = [];

  constructor(
    width = 1280,
    height = 720,
    opts?: {
      headwearY?: number;
      shadesY?: number;
      shadesZ?: number;
      headsetScale?: number;
      articulatedNeck?: boolean;
      neckPivotY?: number;
      neckPivotZ?: number;
    }
  ) {
    this.width = width;
    this.height = height;
    this.isSoftwareGl = isSoftwareWebGL();
    const lowMem = isMobileOrLowMemDevice();

    this.canvas = document.createElement("canvas");
    this.canvas.width = width;
    this.canvas.height = height;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: !this.isSoftwareGl && !lowMem,
      preserveDrawingBuffer: false,
      powerPreference: "default",
    });
    this.renderer.setSize(width, height, false);
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
    this.camera.position.set(0, 0.15, 6.4);

    this.envRT = createStudioEnvironment(this.renderer);
    this.scene.environment = this.envRT.texture;

    // Balanced 3-point + hemisphere studio rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x2b1d14, 0.7);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.25);
    keyLight.position.set(2.9, 3.8, 4.4);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xf59e0b, 1.4);
    rimLight.position.set(-3.4, 2.2, -2.6);
    this.scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.8);
    fillLight.position.set(-2.6, -1.4, 3.2);
    this.scene.add(fillLight);

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    this.articulatedNeck = Boolean(opts?.articulatedNeck);
    this.bodyGroup = new THREE.Group();
    this.rootGroup.add(this.bodyGroup);

    const pivotY = opts?.neckPivotY ?? -0.84;
    const pivotZ = opts?.neckPivotZ ?? -0.04;
    this.headPivotGroup = new THREE.Group();
    this.headPivotGroup.position.set(0, pivotY, pivotZ);
    this.rootGroup.add(this.headPivotGroup);

    this.headOffsetGroup = new THREE.Group();
    this.headOffsetGroup.position.set(0, -pivotY, -pivotZ);
    this.headPivotGroup.add(this.headOffsetGroup);

    const accessoryParent = this.articulatedNeck ? this.headOffsetGroup : this.rootGroup;

    const hwY = opts?.headwearY ?? 0.0;
    const shY = opts?.shadesY ?? 0.0;
    const shZ = opts?.shadesZ ?? 0.0;
    const hsScale = opts?.headsetScale ?? 1.08;

    this.helmetGroup = this.buildTacticalHelmet(hwY);
    this.helmetGroup.visible = false;
    accessoryParent.add(this.helmetGroup);

    this.headsetGroup = this.buildGamingHeadset(hsScale);
    this.headsetGroup.visible = false;
    accessoryParent.add(this.headsetGroup);

    this.shadesGroup = this.buildPitShades(shY, shZ);
    this.shadesGroup.visible = false;
    accessoryParent.add(this.shadesGroup);

    this.cowboyGroup = this.buildCowboyHat(hwY);
    this.cowboyGroup.visible = false;
    accessoryParent.add(this.cowboyGroup);

    this.sweatGroup = this.buildSweatDrops();
    this.sweatGroup.visible = false;
    accessoryParent.add(this.sweatGroup);

    this.steamGroup = this.buildSteamPuffs();
    this.steamGroup.visible = false;
    accessoryParent.add(this.steamGroup);
  }

  protected trackRageMaterial(mat: THREE.MeshStandardMaterial) {
    this.rageTargets.push({
      mat,
      baseColor: mat.color.clone(),
      baseEmissive: mat.emissive.clone(),
      baseEmissiveIntensity: mat.emissiveIntensity,
    });
  }

  private buildTacticalHelmet(offsetY: number): THREE.Group {
    const g = new THREE.Group();
    g.position.y = offsetY;
    const helmetMat = new THREE.MeshStandardMaterial({
      color: 0x3b4432,
      roughness: 0.62,
      metalness: 0.18,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x1e221b,
      roughness: 0.38,
      metalness: 0.62,
    });

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1.16, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.56),
      helmetMat
    );
    dome.scale.set(1.04, 0.9, 1.08);
    dome.position.set(0, 0.68, -0.04);
    g.add(dome);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.05, 10, 36), trimMat);
    rim.rotation.x = Math.PI * 0.5;
    rim.scale.set(1.04, 1.08, 1);
    rim.position.set(0, 0.68, -0.04);
    g.add(rim);

    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.16), trimMat);
    mount.position.set(0, 1.05, 1.08);
    mount.rotation.x = -0.25;
    g.add(mount);

    return g;
  }

  private buildGamingHeadset(scaleFactor: number): THREE.Group {
    const g = new THREE.Group();
    g.scale.setScalar(scaleFactor);
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.42,
      metalness: 0.38,
    });
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.85,
      metalness: 0.05,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x78350f,
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.72,
    });

    const band = new THREE.Mesh(
      new THREE.TorusGeometry(1.12, 0.058, 12, 36, Math.PI * 1.04),
      bandMat
    );
    band.position.set(0, 0.44, -0.02);
    band.rotation.z = -0.06;
    g.add(band);

    [-1, 1].forEach((side) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 24), bandMat);
      cup.rotation.z = Math.PI * 0.5;
      cup.position.set(side * 1.08, 0.34, 0.02);
      g.add(cup);

      const cushion = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.09, 10, 24), padMat);
      cushion.rotation.y = Math.PI * 0.5;
      cushion.position.set(side * 0.99, 0.34, 0.02);
      g.add(cushion);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.022, 8, 24), accentMat);
      ring.rotation.y = Math.PI * 0.5;
      ring.position.set(side * 1.18, 0.34, 0.02);
      g.add(ring);
    });

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.08, 0.22, 0.08),
      new THREE.Vector3(-1.02, -0.08, 0.52),
      new THREE.Vector3(-0.54, -0.22, 0.92),
    ]);
    const boom = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.026, 8, false), padMat);
    g.add(boom);

    const micTip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), padMat);
    micTip.position.set(-0.52, -0.22, 0.93);
    g.add(micTip);

    return g;
  }

  private buildPitShades(offsetY: number, offsetZ: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(0, offsetY, offsetZ);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.22,
      metalness: 0.85,
    });
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x92400e,
      emissiveIntensity: 0.3,
      roughness: 0.1,
      metalness: 0.9,
      transparent: true,
      opacity: 0.82,
    });

    const shield = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.34, 0.06), lensMat);
    shield.position.set(0, 0.32, 1.04);
    g.add(shield);

    const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.06, 0.09), frameMat);
    topBar.position.set(0, 0.5, 1.03);
    g.add(topBar);

    [-1, 1].forEach((side) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.08), frameMat);
      arm.position.set(side * 0.78, 0.45, 0.5);
      g.add(arm);
    });
    return g;
  }

  private buildCowboyHat(offsetY: number): THREE.Group {
    const g = new THREE.Group();
    g.position.y = offsetY;
    const feltMat = new THREE.MeshStandardMaterial({
      color: 0x6b3e26,
      roughness: 0.88,
      metalness: 0.02,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0x1c1917,
      roughness: 0.42,
      metalness: 0.25,
    });

    const brimGeo = new THREE.CylinderGeometry(1.62, 1.65, 0.07, 36);
    const pos = brimGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const curl = Math.pow(Math.abs(x) / 1.65, 2) * 0.36 - Math.pow(Math.abs(z) / 1.65, 2) * 0.08;
      pos.setY(i, y + curl);
    }
    brimGeo.computeVertexNormals();
    const brim = new THREE.Mesh(brimGeo, feltMat);
    brim.position.set(0, 1.15, -0.02);
    g.add(brim);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.92, 0.74, 28), feltMat);
    crown.position.set(0, 1.5, -0.02);
    g.add(crown);

    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.91, 0.93, 0.12, 28), bandMat);
    hatBand.position.set(0, 1.22, -0.02);
    g.add(hatBand);
    return g;
  }

  private buildSweatDrops(): THREE.Group {
    const g = new THREE.Group();
    const dropMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 0.28,
      roughness: 0.14,
      metalness: 0.1,
      transparent: true,
      opacity: 0.92,
    });
    const dropGeo = new THREE.ConeGeometry(0.085, 0.24, 12);
    [
      { x: 0.95, y: 0.82, z: 0.52 },
      { x: 1.12, y: 0.48, z: 0.4 },
      { x: -0.98, y: 0.72, z: 0.45 },
    ].forEach((p, idx) => {
      const m = new THREE.Mesh(dropGeo, dropMat);
      m.position.set(p.x, p.y, p.z);
      m.rotation.z = idx === 2 ? 0.35 : -0.35;
      this.sweatMeshes.push(m);
      g.add(m);
    });
    return g;
  }

  private buildSteamPuffs(): THREE.Group {
    const g = new THREE.Group();
    const puffMat = new THREE.MeshStandardMaterial({
      color: 0xfef2f2,
      emissive: 0xef4444,
      emissiveIntensity: 0.4,
      roughness: 0.9,
      transparent: true,
      opacity: 0.58,
    });
    const puffGeo = new THREE.SphereGeometry(0.15, 12, 10);
    for (let i = 0; i < 8; i++) {
      const mesh = new THREE.Mesh(puffGeo, puffMat.clone());
      mesh.position.set((i % 2 === 0 ? -1 : 1) * (0.45 + (i % 3) * 0.22), 1.2, 0.1);
      this.steamPuffs.push({ mesh, speed: 0.8 + (i % 4) * 0.3, offset: i * 0.45 });
      g.add(mesh);
    }
    return g;
  }

  protected onAnimate(_timeSec: number, _accessories: AccessoriesState) {
    // Subclasses can animate hair/aura/lights
  }

  renderFrame(params: {
    timeSec: number;
    posX: number;
    posY: number;
    yaw: number;
    pitch: number;
    roll: number;
    squashX: number;
    squashY: number;
    accessories: AccessoriesState;
  }): ProjectedFaceAnchors {
    const { timeSec, posX, posY, yaw, pitch, roll, squashX, squashY, accessories } = params;

    if (this.articulatedNeck) {
      // Keep body/shoulders completely STILL while ONLY the head pivots cleanly on its neck joint
      this.rootGroup.position.set(0, -0.08, 0);
      this.rootGroup.rotation.set(0, 0, 0);
      this.rootGroup.scale.set(1, 1, 1);
      this.headPivotGroup.rotation.set(
        THREE.MathUtils.clamp(pitch, -0.62, 0.62),
        THREE.MathUtils.clamp(yaw, -1.1, 1.1),
        THREE.MathUtils.clamp(roll, -0.55, 0.55),
        "YXZ"
      );
    } else {
      this.rootGroup.position.set(posX, posY - 0.08, 0);
      this.rootGroup.rotation.set(pitch, yaw, roll);
      this.rootGroup.scale.set(squashX, squashY, squashX);
    }

    this.helmetGroup.visible = accessories.helmet;
    this.headsetGroup.visible = accessories.headset;
    this.shadesGroup.visible = accessories.shades;
    this.cowboyGroup.visible = accessories.cowboyHat;
    this.sweatGroup.visible = accessories.sweatDrops;
    this.steamGroup.visible = accessories.rageMode;

    // Rage mode tinting
    for (const target of this.rageTargets) {
      if (accessories.rageMode) {
        target.mat.color.copy(target.baseColor).lerp(new THREE.Color(0xf87171), 0.42);
        target.mat.emissive.setHex(0x991b1b);
        target.mat.emissiveIntensity = 0.38 + Math.sin(timeSec * 14) * 0.12;
      } else {
        target.mat.color.copy(target.baseColor);
        target.mat.emissive.copy(target.baseEmissive);
        target.mat.emissiveIntensity = target.baseEmissiveIntensity;
      }
    }

    if (accessories.sweatDrops) {
      this.sweatMeshes.forEach((m, idx) => {
        const cycle = (timeSec * 1.8 + idx * 0.35) % 1;
        m.position.y = (idx === 1 ? 0.48 : 0.78) - cycle * 0.28;
      });
    }

    if (accessories.rageMode) {
      this.steamPuffs.forEach((p, idx) => {
        const cycle = (timeSec * p.speed + p.offset) % 1;
        p.mesh.position.y = 1.25 + cycle * 1.1;
        p.mesh.position.x = (idx % 2 === 0 ? -1 : 1) * (0.48 + cycle * 0.42);
        p.mesh.scale.setScalar(0.6 + cycle * 1.2);
        (p.mesh.material as THREE.MeshStandardMaterial).opacity = (1 - cycle) * 0.6;
      });
    }

    this.onAnimate(timeSec, accessories);

    this.rootGroup.updateMatrixWorld(true);
    this.renderer.render(this.scene, this.camera);

    const anchorMatrix = this.articulatedNeck
      ? this.headOffsetGroup.matrixWorld
      : this.rootGroup.matrixWorld;

    const project = (localPt: THREE.Vector3) => {
      _projVec.copy(localPt).applyMatrix4(anchorMatrix);
      _projVec.project(this.camera);
      return {
        x: (_projVec.x * 0.5 + 0.5) * this.width,
        y: (-_projVec.y * 0.5 + 0.5) * this.height,
        visible: _projVec.z < 1 && Math.abs(yaw) < 1.15,
      };
    };

    const leftEye = project(this.leftEyeLocal);
    const rightEye = project(this.rightEyeLocal);
    const mouth = project(this.mouthLocal);
    const fullFace = project(this.fullFaceLocal);

    const eyeSpan = Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y);
    const scale = Math.max(0.4, eyeSpan / 118);

    return {
      leftEye,
      rightEye,
      mouth,
      fullFace,
      scale,
      roll,
      yaw,
      pitch,
      faceTintHex: this.faceTintHex,
    };
  }

  dispose() {
    this.envRT.dispose();
    this.disposableTextures.forEach((t) => t.dispose());
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    this.renderer.dispose();
  }
}

// ============================================================================
// Modular Sculpted Feature Builders (Shared across Signature + AI 3D Rigs)
// ============================================================================

function addDogEars(
  group: THREE.Group,
  furMat: THREE.Material,
  innerColor: number,
  floppy = false
) {
  const outerShape = new THREE.Shape();
  outerShape.moveTo(-0.34, 0);
  outerShape.quadraticCurveTo(-0.28, 0.72, -0.02, 1.02);
  outerShape.quadraticCurveTo(0.28, 0.68, 0.34, 0);
  outerShape.closePath();

  const outerGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 3,
  });
  outerGeo.center();
  if (outerGeo.index && outerGeo.attributes.uv) {
    outerGeo.computeTangents();
  }

  const innerMat = new THREE.MeshStandardMaterial({
    color: innerColor,
    roughness: 0.85,
    metalness: 0.02,
  });
  const innerGeo = new THREE.ConeGeometry(0.19, 0.68, 12);

  const earPivots: THREE.Group[] = [];
  [-1, 1].forEach((side) => {
    const earPivot = new THREE.Group();
    earPivot.position.set(side * 0.76, 1.06, -0.05);
    earPivot.rotation.z = side * (floppy ? -1.15 : -0.34);
    earPivot.rotation.y = side * 0.28;
    earPivot.rotation.x = floppy ? 0.25 : 0.12;

    const earMesh = new THREE.Mesh(outerGeo, furMat);
    earMesh.position.y = 0.35;
    earPivot.add(earMesh);

    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    innerMesh.scale.set(1, 1, 0.32);
    innerMesh.position.set(0, 0.3, 0.07);
    earPivot.add(innerMesh);

    group.add(earPivot);
    earPivots.push(earPivot);
  });
  return earPivots;
}

function addCatEars(group: THREE.Group, furMat: THREE.Material, accentHex: string) {
  const outerShape = new THREE.Shape();
  outerShape.moveTo(-0.36, 0);
  outerShape.quadraticCurveTo(-0.22, 0.64, 0, 0.96);
  outerShape.quadraticCurveTo(0.22, 0.64, 0.36, 0);
  outerShape.closePath();

  const earGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  earGeo.center();
  if (earGeo.index && earGeo.attributes.uv) {
    earGeo.computeTangents();
  }

  const innerMat = new THREE.MeshStandardMaterial({
    color: 0xf9a8d4,
    roughness: 0.85,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: hexToInt(accentHex, 0xfbbf24),
    metalness: 0.9,
    roughness: 0.16,
  });

  const pivots: THREE.Group[] = [];
  [-1, 1].forEach((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.72, 1.0, 0.02);
    pivot.rotation.z = side * -0.4;
    pivot.rotation.y = side * 0.22;

    const ear = new THREE.Mesh(earGeo, furMat);
    ear.position.y = 0.36;
    pivot.add(ear);

    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.62, 12), innerMat);
    inner.scale.set(1, 1, 0.35);
    inner.position.set(0, 0.3, 0.075);
    pivot.add(inner);

    // Double cyber/gold ear rings on left ear
    if (side === -1) {
      [0.24, 0.38].forEach((ry) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 8, 20), ringMat);
        ring.position.set(-0.24, ry, 0.06);
        ring.rotation.y = Math.PI * 0.4;
        pivot.add(ring);
      });
    }

    group.add(pivot);
    pivots.push(pivot);
  });
  return { pivots, ringMat };
}

function addDogSnout(group: THREE.Group, muzzleColor: number) {
  const snoutGroup = new THREE.Group();
  snoutGroup.position.set(0, -0.14, 0.88);

  const muzzleMat = new THREE.MeshStandardMaterial({
    color: muzzleColor,
    roughness: 0.78,
    metalness: 0.02,
  });
  // Sculpted tapered bridge & jowl cushions (sits cleanly below eye plane)
  const bridge = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 18), muzzleMat);
  bridge.scale.set(1.18, 0.74, 1.15);
  snoutGroup.add(bridge);

  const noseMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.14,
    metalness: 0.1,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  });
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 16), noseMat);
  nose.scale.set(1.25, 0.82, 0.92);
  nose.position.set(0, 0.12, 0.31);
  snoutGroup.add(nose);

  group.add(snoutGroup);
}

function addCatSnout(group: THREE.Group, noseColor: number) {
  const noseMat = new THREE.MeshPhysicalMaterial({
    color: noseColor,
    roughness: 0.2,
    clearcoat: 0.75,
  });
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.12, 16), noseMat);
  nose.rotation.x = Math.PI * 0.5;
  nose.rotation.z = Math.PI;
  nose.position.set(0, 0.02, 0.96);
  group.add(nose);

  // Curved whiskers
  const whiskerMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.4,
  });
  [-1, 1].forEach((side) => {
    [-0.08, 0.0, 0.08].forEach((dy, idx) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.26, -0.05 + dy, 0.92),
        new THREE.Vector3(side * 0.68, -0.03 + dy * 1.4, 0.86),
        new THREE.Vector3(side * 1.06, -0.08 + dy * 1.8 - idx * 0.02, 0.65),
      ]);
      const whisker = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.014, 6, false), whiskerMat);
      group.add(whisker);
    });
  });
}

function addSaiyanHair(group: THREE.Group, hairColor: number, isGolden = false): THREE.MeshStandardMaterial {
  const hairMat = new THREE.MeshStandardMaterial({
    color: isGolden ? 0xfacc15 : hairColor,
    emissive: isGolden ? 0xca8a04 : 0x090d16,
    emissiveIntensity: isGolden ? 0.55 : 0.08,
    roughness: 0.28,
    metalness: 0.35,
  });

  const spikes: { x: number; y: number; z: number; rx: number; rz: number; h: number; r: number }[] = [
    // Tall central flame crown
    { x: 0, y: 1.52, z: -0.05, rx: -0.15, rz: 0, h: 1.45, r: 0.36 },
    { x: -0.34, y: 1.44, z: -0.06, rx: -0.18, rz: 0.24, h: 1.32, r: 0.34 },
    { x: 0.34, y: 1.44, z: -0.06, rx: -0.18, rz: -0.24, h: 1.32, r: 0.34 },
    // Mid-layer outer flares
    { x: -0.68, y: 1.24, z: -0.1, rx: -0.24, rz: 0.52, h: 1.18, r: 0.31 },
    { x: 0.68, y: 1.24, z: -0.1, rx: -0.24, rz: -0.52, h: 1.18, r: 0.31 },
    { x: -0.92, y: 0.92, z: -0.14, rx: -0.2, rz: 0.82, h: 0.96, r: 0.26 },
    { x: 0.92, y: 0.92, z: -0.14, rx: -0.2, rz: -0.82, h: 0.96, r: 0.26 },
    // Back volume spikes
    { x: 0, y: 1.3, z: -0.45, rx: -0.52, rz: 0, h: 1.35, r: 0.38 },
    { x: -0.42, y: 1.15, z: -0.48, rx: -0.55, rz: 0.32, h: 1.22, r: 0.34 },
    { x: 0.42, y: 1.15, z: -0.48, rx: -0.55, rz: -0.32, h: 1.22, r: 0.34 },
    // Swept forehead flame locks framing widow's peak
    { x: -0.24, y: 1.15, z: 0.42, rx: -0.38, rz: 0.22, h: 0.88, r: 0.24 },
    { x: 0.24, y: 1.15, z: 0.42, rx: -0.38, rz: -0.22, h: 0.88, r: 0.24 },
    { x: -0.52, y: 0.95, z: 0.34, rx: -0.32, rz: 0.45, h: 0.82, r: 0.22 },
    { x: 0.52, y: 0.95, z: 0.34, rx: -0.32, rz: -0.45, h: 0.82, r: 0.22 },
  ];

  spikes.forEach((s) => {
    const geo = new THREE.ConeGeometry(s.r, s.h, 7);
    // Slightly bend spike backward along Z for organic flame silhouette
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const py = p.getY(i);
      const frac = Math.max(0, (py + s.h * 0.5) / s.h);
      p.setZ(i, p.getZ(i) - frac * frac * 0.24);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, hairMat);
    mesh.position.set(s.x, s.y, s.z);
    mesh.rotation.set(s.rx, 0, s.rz);
    group.add(mesh);
  });

  return hairMat;
}

function addScouter(group: THREE.Group, isSoftwareGl: boolean, lensHex = "#22c55e") {
  const scouter = new THREE.Group();
  const housingMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.3,
    metalness: 0.72,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.4,
    metalness: 0.65,
  });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: hexToInt(lensHex, 0x22c55e),
    emissive: hexToInt(lensHex, 0x16a34a),
    emissiveIntensity: 0.45,
    roughness: 0.08,
    metalness: 0.1,
    transmission: isSoftwareGl ? 0 : 0.72,
    transparent: true,
    opacity: isSoftwareGl ? 0.42 : 0.85,
    clearcoat: 1.0,
    depthWrite: false,
  });

  // Ear module on right side of face (viewer's right = +X)
  const earPod = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.38, 0.34), housingMat);
  earPod.position.set(1.02, 0.24, 0.22);
  scouter.add(earPod);

  const button = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 12), darkMat);
  button.rotation.z = Math.PI * 0.5;
  button.position.set(1.12, 0.28, 0.22);
  scouter.add(button);

  // Side temple arm forward to lens
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.78), housingMat);
  arm.position.set(0.92, 0.28, 0.62);
  arm.rotation.y = 0.22;
  scouter.add(arm);

  // Translucent beveled scouter visor over right eye
  const lensShape = new THREE.Shape();
  lensShape.moveTo(-0.34, -0.18);
  lensShape.lineTo(0.32, -0.18);
  lensShape.lineTo(0.38, 0.14);
  lensShape.lineTo(-0.26, 0.18);
  lensShape.closePath();

  const lensGeo = new THREE.ExtrudeGeometry(lensShape, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  lensGeo.center();
  const lens = new THREE.Mesh(lensGeo, lensMat);
  lens.position.set(0.38, 0.25, 1.06);
  lens.rotation.y = 0.16;
  lens.renderOrder = 2;
  scouter.add(lens);

  group.add(scouter);
  return { scouter, lensMat };
}

function addFrostHornsAndGem(group: THREE.Group, primaryHex: string, gemHex: string): THREE.MeshPhysicalMaterial {
  const gemMat = new THREE.MeshPhysicalMaterial({
    color: hexToInt(gemHex, 0x312e81),
    emissive: hexToInt(gemHex, 0x1e1b4b),
    emissiveIntensity: 0.3,
    roughness: 0.06,
    metalness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const ridgeMat = new THREE.MeshStandardMaterial({
    color: hexToInt(primaryHex, 0xf1f5f9),
    roughness: 0.28,
    metalness: 0.22,
  });
  const hornMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.25,
    metalness: 0.65,
  });

  // Crown bio-gem dome
  const gem = new THREE.Mesh(new THREE.SphereGeometry(0.56, 32, 24), gemMat);
  gem.scale.set(1.05, 0.62, 1.15);
  gem.position.set(0, 0.92, 0.18);
  group.add(gem);

  // Beveled cranial collar around bio-gem
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.08, 12, 32), ridgeMat);
  collar.rotation.x = Math.PI * 0.42;
  collar.position.set(0, 0.9, 0.18);
  group.add(collar);

  // Sweeping curved horns
  [-1, 1].forEach((side) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.72, 0.68, 0.1),
      new THREE.Vector3(side * 1.25, 0.92, -0.08),
      new THREE.Vector3(side * 1.56, 1.25, -0.34),
      new THREE.Vector3(side * 1.44, 1.58, -0.52),
    ]);
    const hornGeo = new THREE.TubeGeometry(curve, 24, 0.14, 14, false);
    // Taper horn radius toward tip
    const pos = hornGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const tipDist = Math.max(0, (vy - 0.68) / 0.9);
      const scale = 1 - tipDist * 0.52;
      const pt = curve.getPointAt(Math.min(1, tipDist));
      pos.setXYZ(
        i,
        pt.x + (vx - pt.x) * scale,
        pt.y + (vy - pt.y) * scale,
        pt.z + (vz - pt.z) * scale
      );
    }
    hornGeo.computeVertexNormals();
    const horn = new THREE.Mesh(hornGeo, hornMat);
    group.add(horn);

    // Metallic ear port
    const earRing = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.055, 12, 24), hornMat);
    earRing.rotation.y = Math.PI * 0.5;
    earRing.position.set(side * 0.95, 0.15, 0.04);
    group.add(earRing);
  });
  return gemMat;
}

function addTacticalHelmetAndNvgs(group: THREE.Group, helmetHex: string, accentHex: string): { lensMat: THREE.MeshPhysicalMaterial } {
  const helmetMat = new THREE.MeshStandardMaterial({
    color: hexToInt(helmetHex, 0x3f4938),
    roughness: 0.62,
    metalness: 0.22,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.34,
    metalness: 0.78,
  });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: hexToInt(accentHex, 0x22d3ee),
    emissive: hexToInt(accentHex, 0x0891b2),
    emissiveIntensity: 0.9,
    roughness: 0.08,
    clearcoat: 1.0,
  });

  // FAST ballistic shell
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(1.16, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.56),
    helmetMat
  );
  shell.scale.set(1.04, 0.95, 1.12);
  shell.position.set(0, 0.38, -0.02);
  group.add(shell);

  // Side ARC rails & Comtac ear-pro
  [-1, 1].forEach((side) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.62), metalMat);
    rail.position.set(side * 1.12, 0.56, 0.05);
    group.add(rail);

    const earCup = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 20), metalMat);
    earCup.rotation.z = Math.PI * 0.5;
    earCup.position.set(side * 1.06, 0.14, 0.04);
    group.add(earCup);
  });

  // NVG Shroud + Quad-Tube GPNVG-18 mounted high on brow so eyes are 100% clear
  const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.16), metalMat);
  shroud.position.set(0, 0.76, 1.15);
  shroud.rotation.x = -0.25;
  group.add(shroud);

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.1, 0.14), metalMat);
  bridge.position.set(0, 0.88, 1.26);
  group.add(bridge);

  [-0.42, -0.16, 0.16, 0.42].forEach((ox) => {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.38, 16), metalMat);
    tube.rotation.x = Math.PI * 0.42;
    tube.position.set(ox, 0.86, 1.32);
    group.add(tube);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.08, 16), lensMat);
    lens.position.set(ox, 0.9, 1.5);
    lens.rotation.x = -0.22;
    group.add(lens);
  });
  return { lensMat };
}

function addRacingAeroHelmetVisor(group: THREE.Group, primaryHex: string, accentHex: string, isSoftwareGl: boolean): THREE.MeshPhysicalMaterial {
  const aeroMat = new THREE.MeshPhysicalMaterial({
    color: hexToInt(primaryHex, 0xdc2626),
    roughness: 0.18,
    metalness: 0.4,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.38,
    metalness: 0.55,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: hexToInt(accentHex, 0xf59e0b),
    emissive: 0x78350f,
    emissiveIntensity: 0.35,
    roughness: 0.06,
    metalness: 0.85,
    clearcoat: 1.0,
    transmission: isSoftwareGl ? 0 : 0.45,
    transparent: true,
    opacity: 0.9,
  });

  // Top roof NACA air scoop
  const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.65), aeroMat);
  scoop.position.set(0, 1.24, 0.05);
  group.add(scoop);

  // Rear aerodynamic stabilizer winglet
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.12, 0.34), carbonMat);
  wing.position.set(0, 0.98, -1.04);
  wing.rotation.x = 0.28;
  group.add(wing);

  // Chin bar lower aero chin lip
  const chinLip = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.075, 10, 24, Math.PI * 0.68), carbonMat);
  chinLip.rotation.x = Math.PI * 0.5;
  chinLip.rotation.z = -Math.PI * 0.84;
  chinLip.position.set(0, -0.58, 0.28);
  group.add(chinLip);

  // Raised Iridescent Racing Visor hinged cleanly ABOVE eye-port so webcam eyes shine through
  const visorGeo = new THREE.CylinderGeometry(1.06, 1.08, 0.42, 32, 1, true, -Math.PI * 0.36, Math.PI * 0.72);
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0, 0.72, 0.08);
  visor.rotation.x = -0.52;
  group.add(visor);

  // Anodized pivot bolts on sides
  [-1, 1].forEach((side) => {
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 16), carbonMat);
    bolt.rotation.z = Math.PI * 0.5;
    bolt.position.set(side * 1.04, 0.38, 0.12);
    group.add(bolt);
  });
  return visorMat;
}

function addShoulderRig(
  group: THREE.Group,
  style: AI3DAvatarSpec["shoulderStyle"],
  armorColor: string,
  accentColor: string
) {
  if (style === "none") return;

  const mainMat = new THREE.MeshStandardMaterial({
    color: hexToInt(armorColor, 0xf8fafc),
    roughness: 0.35,
    metalness: 0.45,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: hexToInt(accentColor, 0xf59e0b),
    roughness: 0.28,
    metalness: 0.72,
  });
  const underMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.78,
    metalness: 0.08,
  });

  if (style === "fur-collar") {
    const ruff = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.24, 14, 28), mainMat);
    ruff.rotation.x = Math.PI * 0.5;
    ruff.position.set(0, -1.16, 0.04);
    group.add(ruff);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.09, 12, 28), accentMat);
    collar.rotation.x = Math.PI * 0.5;
    collar.position.set(0, -1.04, 0.08);
    group.add(collar);

    const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 18), accentMat);
    tag.rotation.x = Math.PI * 0.45;
    tag.position.set(0, -1.14, 0.78);
    group.add(tag);
  } else if (style === "bell-collar") {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.08, 12, 28), underMat);
    strap.rotation.x = Math.PI * 0.5;
    strap.position.set(0, -1.08, 0.05);
    group.add(strap);

    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 16), accentMat);
    bell.position.set(0, -1.16, 0.72);
    group.add(bell);
  } else if (style === "saiyan-armor") {
    // Royal blue undersuit neck & chest
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.85, 0.45, 24), underMat);
    neck.position.set(0, -1.15, 0);
    group.add(neck);

    // Sculpted white chest plate
    const chest = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.48, 0.92), mainMat);
    chest.position.set(0, -1.42, 0.04);
    group.add(chest);

    // Iconic ribbed golden shoulder pauldrons & straps
    [-1, 1].forEach((side) => {
      const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.22, 0.98), accentMat);
      pauldron.position.set(side * 1.02, -1.18, 0.02);
      pauldron.rotation.z = side * -0.24;
      group.add(pauldron);

      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.98), accentMat);
      strap.position.set(side * 0.48, -1.24, 0.04);
      group.add(strap);
    });
  } else if (style === "bio-armor") {
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.78, 0.42, 24), underMat);
    neck.position.set(0, -1.16, 0);
    group.add(neck);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.16, 12, 28), mainMat);
    collar.rotation.x = Math.PI * 0.46;
    collar.position.set(0, -1.24, 0.02);
    group.add(collar);

    const chestGem = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 16), accentMat);
    chestGem.scale.set(1.2, 0.85, 0.65);
    chestGem.position.set(0, -1.36, 0.76);
    group.add(chestGem);
  } else if (style === "plate-carrier") {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.14, 12, 24), underMat);
    collar.rotation.x = Math.PI * 0.5;
    collar.position.set(0, -1.1, 0.04);
    group.add(collar);

    const vest = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.56, 0.96), mainMat);
    vest.position.set(0, -1.42, 0.02);
    group.add(vest);

    // Radio PTT + shoulder straps
    [-1, 1].forEach((side) => {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.44, 0.86), accentMat);
      strap.position.set(side * 0.62, -1.2, 0.04);
      group.add(strap);
    });
  } else if (style === "racing-hans") {
    const suit = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.52, 0.96), mainMat);
    suit.position.set(0, -1.42, 0);
    group.add(suit);

    // Carbon-fiber HANS yoke
    const hans = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.13, 12, 28), underMat);
    hans.rotation.x = Math.PI * 0.48;
    hans.position.set(0, -1.18, 0.08);
    group.add(hans);

    [-1, 1].forEach((side) => {
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.38, 0.86), accentMat);
      belt.position.set(side * 0.48, -1.32, 0.08);
      group.add(belt);
    });
  }
}

// ============================================================================
// 6 Redesigned Signature 3D Avatars
// ============================================================================

export class DogRig3D extends Base3DRig {
  constructor(width = 1280, height = 720) {
    super(width, height, { headwearY: 0.14, shadesY: 0.04, headsetScale: 1.12 });
    this.leftEyeLocal.set(-0.34, 0.34, 0.92);
    this.rightEyeLocal.set(0.34, 0.34, 0.92);
    this.mouthLocal.set(0, -0.32, 1.06);
    this.fullFaceLocal.set(0, 0.05, 0.92);
    this.faceTintHex = "#d99b52";

    const tex = createCharacterTextures({
      style: "fur",
      primary: "#d97706",
      secondary: "#fef3c7",
      accent: "#f59e0b",
      faceOverlay: "dog",
      maxAnisotropy: this.renderer.capabilities.getMaxAnisotropy(),
    });
    this.disposableTextures.push(tex.colorMap, tex.bumpMap);

    const furMat = new THREE.MeshStandardMaterial({
      map: tex.colorMap,
      bumpMap: tex.bumpMap,
      bumpScale: 0.032,
      roughness: 0.82,
      metalness: 0.02,
    });
    this.trackRageMaterial(furMat);

    const head = new THREE.Mesh(buildSculptedHeadGeometry("canine"), furMat);
    this.rootGroup.add(head);

    addDogEars(this.rootGroup, furMat, 0xfda4af, false);
    addDogSnout(this.rootGroup, 0xfef3c7);
    addShoulderRig(this.rootGroup, "fur-collar", "#fef3c7", "#38bdf8");
  }
}

export class CatRig3D extends Base3DRig {
  constructor(width = 1280, height = 720) {
    super(width, height, { headwearY: 0.14, shadesY: 0.0, headsetScale: 1.1 });
    this.leftEyeLocal.set(-0.35, 0.28, 0.91);
    this.rightEyeLocal.set(0.35, 0.28, 0.91);
    this.mouthLocal.set(0, -0.22, 0.96);
    this.fullFaceLocal.set(0, 0.05, 0.9);
    this.faceTintHex = "#e2c4df";

    const tex = createCharacterTextures({
      style: "fur",
      primary: "#9d4edd",
      secondary: "#fce7f3",
      accent: "#ec4899",
      faceOverlay: "cat",
      maxAnisotropy: this.renderer.capabilities.getMaxAnisotropy(),
    });
    this.disposableTextures.push(tex.colorMap, tex.bumpMap);

    const furMat = new THREE.MeshStandardMaterial({
      map: tex.colorMap,
      bumpMap: tex.bumpMap,
      bumpScale: 0.025,
      roughness: 0.72,
      metalness: 0.08,
    });
    this.trackRageMaterial(furMat);

    const head = new THREE.Mesh(buildSculptedHeadGeometry("feline"), furMat);
    this.rootGroup.add(head);

    addCatEars(this.rootGroup, furMat, "#fbbf24");
    addCatSnout(this.rootGroup, 0xf472b6);
    addShoulderRig(this.rootGroup, "bell-collar", "#1e293b", "#fbbf24");
  }
}

export class SaiyanRig3D extends Base3DRig {
  private hairMat: THREE.MeshStandardMaterial;

  constructor(width = 1280, height = 720) {
    super(width, height, { headwearY: 0.52, shadesY: -0.06, headsetScale: 1.06 });
    this.leftEyeLocal.set(-0.33, 0.24, 0.9);
    this.rightEyeLocal.set(0.33, 0.24, 0.9);
    this.mouthLocal.set(0, -0.28, 0.92);
    this.fullFaceLocal.set(0, 0.02, 0.9);
    this.faceTintHex = "#e7b589";

    const tex = createCharacterTextures({
      style: "skin",
      primary: "#f3c194",
      secondary: "#dca173",
      accent: "#111827",
      crownColor: "#111827",
      faceOverlay: "saiyan",
      maxAnisotropy: this.renderer.capabilities.getMaxAnisotropy(),
    });
    this.disposableTextures.push(tex.colorMap, tex.bumpMap);

    const skinMat = new THREE.MeshStandardMaterial({
      map: tex.colorMap,
      bumpMap: tex.bumpMap,
      bumpScale: 0.014,
      roughness: 0.62,
      metalness: 0.02,
    });
    this.trackRageMaterial(skinMat);

    const head = new THREE.Mesh(buildSculptedHeadGeometry("warrior"), skinMat);
    this.rootGroup.add(head);

    // Sculpted Saiyan ears
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), skinMat);
      ear.scale.set(0.45, 1.15, 0.72);
      ear.position.set(side * 0.98, 0.14, 0.0);
      this.rootGroup.add(ear);
    });

    this.hairMat = addSaiyanHair(this.rootGroup, 0x0f172a, false);
    addScouter(this.rootGroup, this.isSoftwareGl, "#22c55e");
    addShoulderRig(this.rootGroup, "saiyan-armor", "#f8fafc", "#f59e0b");
  }

  protected override onAnimate(timeSec: number, accessories: AccessoriesState) {
    // Super Saiyan gold transformation during Rage FX!
    if (accessories.rageMode) {
      this.hairMat.color.setHex(0xfacc15);
      this.hairMat.emissive.setHex(0xca8a04);
      this.hairMat.emissiveIntensity = 0.55 + Math.sin(timeSec * 16) * 0.2;
    } else {
      this.hairMat.color.setHex(0x0f172a);
      this.hairMat.emissive.setHex(0x090d16);
      this.hairMat.emissiveIntensity = 0.08;
    }
  }
}

export class FrostRig3D extends Base3DRig {
  constructor(width = 1280, height = 720) {
    super(width, height, { headwearY: 0.24, shadesY: -0.06, headsetScale: 1.08 });
    this.leftEyeLocal.set(-0.33, 0.22, 0.9);
    this.rightEyeLocal.set(0.33, 0.22, 0.9);
    this.mouthLocal.set(0, -0.28, 0.92);
    this.fullFaceLocal.set(0, 0.02, 0.9);
    this.faceTintHex = "#d9d8eb";

    const tex = createCharacterTextures({
      style: "bio-armor",
      primary: "#ececf8",
      secondary: "#d1d5db",
      accent: "#312e81",
      faceOverlay: "frost",
      maxAnisotropy: this.renderer.capabilities.getMaxAnisotropy(),
    });
    this.disposableTextures.push(tex.colorMap, tex.bumpMap);

    const bioMat = new THREE.MeshStandardMaterial({
      map: tex.colorMap,
      bumpMap: tex.bumpMap,
      bumpScale: 0.018,
      roughness: 0.34,
      metalness: 0.16,
    });
    this.trackRageMaterial(bioMat);

    const head = new THREE.Mesh(buildSculptedHeadGeometry("alien"), bioMat);
    this.rootGroup.add(head);

    addFrostHornsAndGem(this.rootGroup, "#ececf8", "#312e81");
    addShoulderRig(this.rootGroup, "bio-armor", "#f1f5f9", "#4338ca");
  }
}

export class TacticalRig3D extends Base3DRig {
  constructor(width = 1280, height = 720) {
    super(width, height, { headwearY: 0.28, shadesY: -0.05, shadesZ: 0.04, headsetScale: 1.12 });
    this.leftEyeLocal.set(-0.33, 0.24, 0.9);
    this.rightEyeLocal.set(0.33, 0.24, 0.9);
    this.mouthLocal.set(0, -0.26, 0.93);
    this.fullFaceLocal.set(0, 0.03, 0.9);
    this.faceTintHex = "#334155";

    const tex = createCharacterTextures({
      style: "tactical",
      primary: "#1e293b",
      secondary: "#0f172a",
      accent: "#e2e8f0",
      faceOverlay: "skull",
      maxAnisotropy: this.renderer.capabilities.getMaxAnisotropy(),
    });
    this.disposableTextures.push(tex.colorMap, tex.bumpMap);

    const balaclavaMat = new THREE.MeshStandardMaterial({
      map: tex.colorMap,
      bumpMap: tex.bumpMap,
      bumpScale: 0.035,
      roughness: 0.84,
      metalness: 0.04,
    });
    this.trackRageMaterial(balaclavaMat);

    const head = new THREE.Mesh(buildSculptedHeadGeometry("tactical"), balaclavaMat);
    this.rootGroup.add(head);

    addTacticalHelmetAndNvgs(this.rootGroup, "#3f4938", "#22d3ee");
    addShoulderRig(this.rootGroup, "plate-carrier", "#334155", "#4d5d44");
  }
}

export class DriverRig3D extends Base3DRig {
  constructor(width = 1280, height = 720) {
    super(width, height, { headwearY: 0.28, shadesY: -0.05, shadesZ: 0.05, headsetScale: 1.12 });
    this.leftEyeLocal.set(-0.31, 0.22, 0.9);
    this.rightEyeLocal.set(0.31, 0.22, 0.9);
    this.mouthLocal.set(0, -0.25, 0.92);
    this.fullFaceLocal.set(0, 0.04, 0.9);
    this.faceTintHex = "#1e293b";

    const tex = createCharacterTextures({
      style: "carbon",
      primary: "#dc2626",
      secondary: "#991b1b",
      accent: "#f59e0b",
      faceOverlay: "racer",
      maxAnisotropy: this.renderer.capabilities.getMaxAnisotropy(),
    });
    this.disposableTextures.push(tex.colorMap, tex.bumpMap);

    const helmetMat = new THREE.MeshPhysicalMaterial({
      map: tex.colorMap,
      bumpMap: tex.bumpMap,
      bumpScale: 0.022,
      roughness: 0.24,
      metalness: 0.38,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    this.trackRageMaterial(helmetMat);

    const head = new THREE.Mesh(buildSculptedHeadGeometry("racer"), helmetMat);
    this.rootGroup.add(head);

    addRacingAeroHelmetVisor(this.rootGroup, "#dc2626", "#f59e0b", this.isSoftwareGl);
    addShoulderRig(this.rootGroup, "racing-hans", "#dc2626", "#f8fafc");
  }
}

// ============================================================================
// AI-Designed Procedural 3D Avatar Rig (Built live from Gemini JSON Blueprint)
// ============================================================================

export class Custom3DAvatarRig extends Base3DRig {
  readonly specId: string;

  constructor(spec: AI3DAvatarSpec, width = 1280, height = 720) {
    super(width, height, {
      headwearY: spec.crownStyle === "saiyan-spikes" ? 0.52 : 0.22,
      shadesY: -0.02,
      headsetScale: 1.1,
      articulatedNeck: true,
      neckPivotY: -0.84,
      neckPivotZ: -0.04,
    });
    this.specId = spec.id;
    this.faceTintHex = spec.faceTintHex || spec.primaryColor;

    if (spec.faceGear === "dog-snout") {
      this.leftEyeLocal.set(-0.34, 0.34, 0.92);
      this.rightEyeLocal.set(0.34, 0.34, 0.92);
      this.mouthLocal.set(0, -0.32, 1.06);
    } else if (spec.faceGear === "cat-snout") {
      this.leftEyeLocal.set(-0.35, 0.28, 0.91);
      this.rightEyeLocal.set(0.35, 0.28, 0.91);
      this.mouthLocal.set(0, -0.22, 0.96);
    } else {
      this.leftEyeLocal.set(-0.33, 0.24, 0.91);
      this.rightEyeLocal.set(0.33, 0.24, 0.91);
      this.mouthLocal.set(0, -0.26, 0.93);
    }

    const faceOverlay =
      spec.faceGear === "dog-snout"
        ? "dog"
        : spec.faceGear === "cat-snout"
          ? "cat"
          : spec.faceGear === "skull-mask"
            ? "skull"
            : spec.faceGear === "visor-up"
              ? "racer"
              : spec.crownStyle === "saiyan-spikes"
                ? "saiyan"
                : spec.crownStyle === "bio-gem"
                  ? "frost"
                  : "none";

    const tex = createRealisticPBRTextures({
      style: spec.textureStyle,
      primary: spec.primaryColor,
      secondary: spec.secondaryColor,
      accent: spec.accentColor,
      crownColor: spec.crownColor,
      faceOverlay,
      maxAnisotropy: this.renderer.capabilities.getMaxAnisotropy(),
    });
    this.disposableTextures.push(tex.colorMap, tex.bumpMap, tex.roughnessMap);

    const isReflective =
      spec.textureStyle === "bio-armor" ||
      spec.textureStyle === "metallic" ||
      spec.textureStyle === "carbon";
    const isSoftFabric = spec.textureStyle === "fur" || spec.textureStyle === "tactical";

    const bodyMat = new THREE.MeshPhysicalMaterial({
      map: tex.colorMap,
      bumpMap: tex.bumpMap,
      bumpScale: spec.textureStyle === "fur" ? 0.042 : spec.textureStyle === "tactical" ? 0.036 : 0.022,
      roughnessMap: tex.roughnessMap,
      roughness: Math.max(0.18, Math.min(0.95, spec.roughness)),
      metalness: Math.max(0.0, Math.min(0.9, spec.metalness)),
      clearcoat: isReflective ? 0.65 : spec.textureStyle === "skin" ? 0.14 : 0.04,
      clearcoatRoughness: isReflective ? 0.18 : 0.48,
      sheen: isSoftFabric ? 0.55 : 0.0,
      sheenRoughness: 0.65,
    });
    this.trackRageMaterial(bodyMat);

    // Head + facial gear attached inside articulated headOffsetGroup (pivots around neck)
    const head = new THREE.Mesh(buildRealisticHeadGeometry(spec.headShape), bodyMat);
    this.headOffsetGroup.add(head);

    // Sculpted ears / ridged curved horns (zero raw cones)
    if (spec.earStyle === "dog-perked") addDogEars(this.headOffsetGroup, bodyMat, 0xe8a0ac, false);
    else if (spec.earStyle === "dog-floppy") addDogEars(this.headOffsetGroup, bodyMat, 0xe8a0ac, true);
    else if (spec.earStyle === "cat") addCatEars(this.headOffsetGroup, bodyMat, spec.accentColor);
    else if (spec.earStyle === "human") addRealisticHumanEars(this.headOffsetGroup, bodyMat);
    else if (spec.earStyle === "horns") addRealisticHorns(this.headOffsetGroup, spec.crownColor);

    // Sculpted hair locks, ornate beveled crown, curved ballistic helmet, or aero shell
    addRealisticCrown(
      this.headOffsetGroup,
      spec.crownStyle,
      spec.primaryColor,
      spec.crownColor,
      spec.accentColor,
      this.isSoftwareGl
    );

    // Face Gear
    if (spec.faceGear === "dog-snout") addDogSnout(this.headOffsetGroup, hexToInt(spec.secondaryColor, 0xf3e8d2));
    else if (spec.faceGear === "cat-snout") addCatSnout(this.headOffsetGroup, hexToInt(spec.accentColor, 0xd98a9b));
    else if (spec.faceGear === "scouter") addRealisticScouter(this.headOffsetGroup, this.isSoftwareGl, spec.accentColor);

    // Anatomical neck, trapezius & contoured bust armor grounded on stationary bodyGroup
    addRealisticBustAndArmor(
      this.bodyGroup,
      spec.shoulderStyle,
      bodyMat,
      spec.armorColor,
      spec.accentColor
    );
  }
}
