import * as THREE from "three";
import type { AccessoriesState } from "../types/studio";
import { createStudioEnvironment, isMobileOrLowMemDevice, isSoftwareWebGL } from "./webglUtils";

export interface ProjectedFaceAnchors {
  leftEye: { x: number; y: number; visible: boolean };
  rightEye: { x: number; y: number; visible: boolean };
  mouth: { x: number; y: number; visible: boolean };
  fullFace: { x: number; y: number; visible: boolean };
  scale: number;
  roll: number;
  yaw: number;
  pitch: number;
}

function createPeanutTextures(): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d")!;

  // Base warm roasted shell tone
  const baseGrad = cCtx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0, "#c89356");
  baseGrad.addColorStop(0.45, "#d8a466");
  baseGrad.addColorStop(0.55, "#b77e43");
  baseGrad.addColorStop(1, "#a66d34");
  cCtx.fillStyle = baseGrad;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  // Criss-cross peanut shell lattice veins + roasted speckles
  cCtx.lineWidth = 2.4;
  bCtx.lineWidth = 2.6;
  for (let i = -size; i < size * 2; i += 18) {
    cCtx.strokeStyle = "rgba(92, 52, 20, 0.28)";
    cCtx.beginPath();
    cCtx.moveTo(i, 0);
    cCtx.lineTo(i + size * 0.45, size);
    cCtx.stroke();

    cCtx.strokeStyle = "rgba(242, 204, 152, 0.22)";
    cCtx.beginPath();
    cCtx.moveTo(i + 2, 0);
    cCtx.lineTo(i - size * 0.45, size);
    cCtx.stroke();

    bCtx.strokeStyle = "rgba(215, 215, 215, 0.35)";
    bCtx.beginPath();
    bCtx.moveTo(i, 0);
    bCtx.lineTo(i + size * 0.45, size);
    bCtx.stroke();

    bCtx.strokeStyle = "rgba(65, 65, 65, 0.35)";
    bCtx.beginPath();
    bCtx.moveTo(i, 0);
    bCtx.lineTo(i - size * 0.45, size);
    bCtx.stroke();
  }

  // Vertical fibrous ridges
  for (let x = 0; x < size; x += 24) {
    cCtx.strokeStyle = "rgba(110, 65, 25, 0.18)";
    cCtx.lineWidth = 3;
    cCtx.beginPath();
    cCtx.moveTo(x, 0);
    for (let y = 0; y <= size; y += 32) {
      cCtx.lineTo(x + Math.sin(y * 0.05 + x) * 4, y);
    }
    cCtx.stroke();
  }

  // Subtle roasted char mottling
  for (let i = 0; i < 420; i++) {
    const rx = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const ry = (Math.sin(i * 78.233) * 19341.123) % 1;
    const px = Math.abs(rx) * size;
    const py = Math.abs(ry) * size;
    const r = 3 + (i % 9);
    cCtx.fillStyle = i % 3 === 0 ? "rgba(74, 38, 12, 0.14)" : "rgba(235, 195, 140, 0.12)";
    cCtx.beginPath();
    cCtx.arc(px, py, r, 0, Math.PI * 2);
    cCtx.fill();

    bCtx.fillStyle = i % 2 === 0 ? "rgba(180,180,180,0.22)" : "rgba(95,95,95,0.22)";
    bCtx.beginPath();
    bCtx.arc(px, py, r * 0.8, 0, Math.PI * 2);
    bCtx.fill();
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { colorMap, bumpMap };
}

function buildPeanutShellGeometry(): THREE.BufferGeometry {
  // Classic double-lobed roasted peanut profile
  const pts: THREE.Vector2[] = [];
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 bottom -> 1 top
    const y = (t - 0.5) * 3.1;
    // Double lobe envelope with slight pinch in the waist and slightly wider lower belly
    const baseSin = Math.sin(t * Math.PI);
    const waistPinch = 1 - 0.24 * Math.exp(-Math.pow((t - 0.52) / 0.18, 2));
    const lowerBulb = 1 + 0.08 * Math.exp(-Math.pow((t - 0.28) / 0.22, 2));
    const upperBulb = 1 + 0.05 * Math.exp(-Math.pow((t - 0.74) / 0.22, 2));
    const r = Math.max(0.001, baseSin * 0.96 * waistPinch * lowerBulb * upperBulb);
    pts.push(new THREE.Vector2(r, y));
  }

  const geom = new THREE.LatheGeometry(pts, 48);
  // Subtle organic asymmetry and longitudinal shell ridges
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const angle = Math.atan2(vz, vx);
    const ridge = 1 + 0.028 * Math.sin(angle * 10 + vy * 1.4) + 0.015 * Math.cos(vy * 5.2);
    // Slightly flatten front face (+Z) so eye & mouth cutouts sit cleanly without excessive wrap
    const frontFlatten = vz > 0 ? 0.92 : 1.0;
    // Gentle organic S-curve along Y
    const curveX = Math.sin(vy * 0.85) * 0.04;
    pos.setXYZ(i, vx * ridge + curveX, vy, vz * ridge * frontFlatten);
  }
  geom.computeVertexNormals();
  geom.computeTangents();
  return geom;
}

// Reusable math objects outside render loop
const _anchorLeftEye = new THREE.Vector3(-0.34, 0.58, 0.86);
const _anchorRightEye = new THREE.Vector3(0.34, 0.58, 0.86);
const _anchorMouth = new THREE.Vector3(0.0, 0.04, 0.77);
const _anchorFace = new THREE.Vector3(0.0, 0.34, 0.82);
const _projVec = new THREE.Vector3();

export class PeanutRig3D {
  readonly isSoftwareGl: boolean;
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;

  private peanutGroup: THREE.Group;
  private shellMesh: THREE.Mesh;
  private shellMat: THREE.MeshStandardMaterial;
  private colorTex: THREE.CanvasTexture;
  private bumpTex: THREE.CanvasTexture;

  private helmetGroup: THREE.Group;
  private headsetGroup: THREE.Group;
  private shadesGroup: THREE.Group;
  private cowboyGroup: THREE.Group;
  private sweatGroup: THREE.Group;
  private sweatMeshes: THREE.Mesh[] = [];
  private steamGroup: THREE.Group;
  private steamPuffs: { mesh: THREE.Mesh; speed: number; offset: number }[] = [];

  private width = 1280;
  private height = 720;

  constructor(width = 1280, height = 720) {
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
    this.renderer.setPixelRatio(1); // Match compositor canvas 1:1
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
    this.camera.position.set(0, 0.15, 6.4);

    // Mandatory studio environment reflection
    this.envRT = createStudioEnvironment(this.renderer);
    this.scene.environment = this.envRT.texture;

    // Three-point studio lighting
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x3b2314, 0.65);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    keyLight.position.set(2.8, 3.6, 4.2);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xf59e0b, 1.35);
    rimLight.position.set(-3.2, 2.0, -2.5);
    this.scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.7);
    fillLight.position.set(-2.5, -1.5, 3.0);
    this.scene.add(fillLight);

    // Build Peanut Group
    this.peanutGroup = new THREE.Group();
    this.scene.add(this.peanutGroup);

    const { colorMap, bumpMap } = createPeanutTextures();
    colorMap.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.colorTex = colorMap;
    this.bumpTex = bumpMap;

    const shellGeo = buildPeanutShellGeometry();
    this.shellMat = new THREE.MeshStandardMaterial({
      map: colorMap,
      bumpMap,
      bumpScale: 0.045,
      roughness: 0.78,
      metalness: 0.04,
    });
    this.shellMesh = new THREE.Mesh(shellGeo, this.shellMat);
    this.peanutGroup.add(this.shellMesh);

    // Subtle stem/crown cap at top of shell for detail
    const stemGeo = new THREE.ConeGeometry(0.16, 0.22, 12);
    const stemMat = new THREE.MeshStandardMaterial({
      color: 0x7c4a21,
      roughness: 0.9,
      metalness: 0.02,
    });
    const stemMesh = new THREE.Mesh(stemGeo, stemMat);
    stemMesh.position.set(0.03, 1.54, -0.02);
    stemMesh.rotation.z = -0.18;
    this.peanutGroup.add(stemMesh);

    // 1) Tactical Helmet
    this.helmetGroup = this.buildTacticalHelmet();
    this.helmetGroup.visible = false;
    this.peanutGroup.add(this.helmetGroup);

    // 2) Gaming Headset
    this.headsetGroup = this.buildGamingHeadset();
    this.headsetGroup.visible = true;
    this.peanutGroup.add(this.headsetGroup);

    // 3) Pilot Shades
    this.shadesGroup = this.buildPitShades();
    this.shadesGroup.visible = false;
    this.peanutGroup.add(this.shadesGroup);

    // 4) Cowboy Hat
    this.cowboyGroup = this.buildCowboyHat();
    this.cowboyGroup.visible = false;
    this.peanutGroup.add(this.cowboyGroup);

    // 5) Sweat Drops
    this.sweatGroup = this.buildSweatDrops();
    this.sweatGroup.visible = false;
    this.peanutGroup.add(this.sweatGroup);

    // 6) Rage Steam Puffs
    this.steamGroup = this.buildSteamPuffs();
    this.steamGroup.visible = false;
    this.peanutGroup.add(this.steamGroup);
  }





  private buildTacticalHelmet(): THREE.Group {
    const g = new THREE.Group();
    const helmetMat = new THREE.MeshStandardMaterial({
      color: 0x3b4432,
      roughness: 0.62,
      metalness: 0.18,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x1e221b,
      roughness: 0.4,
      metalness: 0.6,
    });

    const domeGeo = new THREE.SphereGeometry(0.95, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.56);
    const dome = new THREE.Mesh(domeGeo, helmetMat);
    dome.scale.set(1.02, 0.92, 1.06);
    dome.position.set(0, 0.98, -0.02);
    g.add(dome);

    // Helmet rim visor band
    const rimGeo = new THREE.TorusGeometry(0.94, 0.045, 10, 36);
    const rim = new THREE.Mesh(rimGeo, trimMat);
    rim.rotation.x = Math.PI * 0.5;
    rim.scale.set(1.02, 1.06, 1);
    rim.position.set(0, 0.98, -0.02);
    g.add(rim);

    // NVG mount shroud on front
    const mountGeo = new THREE.BoxGeometry(0.24, 0.2, 0.14);
    const mount = new THREE.Mesh(mountGeo, trimMat);
    mount.position.set(0, 1.32, 0.88);
    mount.rotation.x = -0.25;
    g.add(mount);

    // Side tactical rails
    [-1, 1].forEach((side) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.48), trimMat);
      rail.position.set(side * 0.92, 1.1, 0.08);
      g.add(rail);
    });

    return g;
  }

  private buildGamingHeadset(): THREE.Group {
    const g = new THREE.Group();
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.35,
    });
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.85,
      metalness: 0.05,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x78350f,
      emissiveIntensity: 0.4,
      roughness: 0.3,
      metalness: 0.7,
    });

    const bandGeo = new THREE.TorusGeometry(1.04, 0.055, 12, 36, Math.PI * 1.04);
    const band = new THREE.Mesh(bandGeo, bandMat);
    band.position.set(0, 0.74, -0.02);
    band.rotation.z = -0.06;
    g.add(band);

    [-1, 1].forEach((side) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 24), bandMat);
      cup.rotation.z = Math.PI * 0.5;
      cup.position.set(side * 0.98, 0.64, 0.02);
      g.add(cup);

      const cushion = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.09, 10, 24), padMat);
      cushion.rotation.y = Math.PI * 0.5;
      cushion.position.set(side * 0.89, 0.64, 0.02);
      g.add(cushion);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.022, 8, 24), accentMat);
      ring.rotation.y = Math.PI * 0.5;
      ring.position.set(side * 1.08, 0.64, 0.02);
      g.add(ring);
    });

    // Boom mic curving toward mouth
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.98, 0.52, 0.08),
      new THREE.Vector3(-0.95, 0.18, 0.48),
      new THREE.Vector3(-0.56, 0.0, 0.82),
    ]);
    const boomGeo = new THREE.TubeGeometry(curve, 16, 0.026, 8, false);
    const boom = new THREE.Mesh(boomGeo, padMat);
    g.add(boom);

    const micTip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), padMat);
    micTip.position.set(-0.54, 0.0, 0.83);
    g.add(micTip);

    return g;
  }

  private buildPitShades(): THREE.Group {
    const g = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.25,
      metalness: 0.8,
    });
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x92400e,
      emissiveIntensity: 0.25,
      roughness: 0.12,
      metalness: 0.88,
      transparent: true,
      opacity: 0.84,
    });

    const shieldGeo = new THREE.BoxGeometry(1.42, 0.34, 0.06);
    const shield = new THREE.Mesh(shieldGeo, lensMat);
    shield.position.set(0, 0.62, 0.94);
    g.add(shield);

    const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.09), frameMat);
    topBar.position.set(0, 0.8, 0.93);
    g.add(topBar);

    [-1, 1].forEach((side) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.05), frameMat);
      arm.position.set(side * 0.75, 0.75, 0.42);
      g.add(arm);
    });

    return g;
  }

  private buildCowboyHat(): THREE.Group {
    const g = new THREE.Group();
    const feltMat = new THREE.MeshStandardMaterial({
      color: 0x6b3e26,
      roughness: 0.88,
      metalness: 0.02,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0x1c1917,
      roughness: 0.45,
      metalness: 0.25,
    });

    // Curled brim
    const brimGeo = new THREE.CylinderGeometry(1.45, 1.48, 0.07, 36);
    const pos = brimGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const curl = Math.pow(Math.abs(x) / 1.48, 2) * 0.34 - Math.pow(Math.abs(z) / 1.48, 2) * 0.08;
      pos.setY(i, y + curl);
    }
    brimGeo.computeVertexNormals();
    const brim = new THREE.Mesh(brimGeo, feltMat);
    brim.position.set(0, 1.38, -0.02);
    g.add(brim);

    // Crown
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.84, 0.72, 28), feltMat);
    crown.position.set(0, 1.72, -0.02);
    g.add(crown);

    // Hatband
    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.83, 0.85, 0.11, 28), bandMat);
    hatBand.position.set(0, 1.45, -0.02);
    g.add(hatBand);

    return g;
  }

  private buildSweatDrops(): THREE.Group {
    const g = new THREE.Group();
    const dropMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 0.25,
      roughness: 0.15,
      metalness: 0.1,
      transparent: true,
      opacity: 0.9,
    });
    const dropGeo = new THREE.ConeGeometry(0.08, 0.22, 12);
    [
      { x: 0.85, y: 1.05, z: 0.45 },
      { x: 1.02, y: 0.72, z: 0.32 },
      { x: -0.92, y: 0.95, z: 0.38 },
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
      emissiveIntensity: 0.35,
      roughness: 0.9,
      transparent: true,
      opacity: 0.55,
    });
    const puffGeo = new THREE.SphereGeometry(0.14, 12, 10);
    for (let i = 0; i < 8; i++) {
      const mesh = new THREE.Mesh(puffGeo, puffMat.clone());
      mesh.position.set((i % 2 === 0 ? -1 : 1) * (0.4 + (i % 3) * 0.22), 1.4, 0.1);
      this.steamPuffs.push({ mesh, speed: 0.8 + (i % 4) * 0.3, offset: i * 0.45 });
      g.add(mesh);
    }
    return g;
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

    this.peanutGroup.position.set(posX, posY - 0.1, 0);
    this.peanutGroup.rotation.set(pitch, yaw, roll);
    this.peanutGroup.scale.set(squashX, squashY, squashX);

    // Toggle accessories
    this.helmetGroup.visible = accessories.helmet;
    this.headsetGroup.visible = accessories.headset;
    this.shadesGroup.visible = accessories.shades;
    this.cowboyGroup.visible = accessories.cowboyHat;
    this.sweatGroup.visible = accessories.sweatDrops;
    this.steamGroup.visible = accessories.rageMode;

    // Rage mode shell tint
    if (accessories.rageMode) {
      this.shellMat.color.setHex(0xfca5a5);
      this.shellMat.emissive.setHex(0x991b1b);
      this.shellMat.emissiveIntensity = 0.42 + Math.sin(timeSec * 14) * 0.12;
    } else {
      this.shellMat.color.setHex(0xffffff);
      this.shellMat.emissive.setHex(0x000000);
      this.shellMat.emissiveIntensity = 0;
    }

    // Animate sweat drops
    if (accessories.sweatDrops) {
      this.sweatMeshes.forEach((m, idx) => {
        const cycle = (timeSec * 1.8 + idx * 0.35) % 1;
        m.position.y = (idx === 1 ? 0.72 : 1.0) - cycle * 0.28;
      });
    }

    // Animate rage steam
    if (accessories.rageMode) {
      this.steamPuffs.forEach((p, idx) => {
        const cycle = (timeSec * p.speed + p.offset) % 1;
        p.mesh.position.y = 1.45 + cycle * 1.1;
        p.mesh.position.x = (idx % 2 === 0 ? -1 : 1) * (0.45 + cycle * 0.4);
        const s = 0.6 + cycle * 1.2;
        p.mesh.scale.setScalar(s);
        (p.mesh.material as THREE.MeshStandardMaterial).opacity = (1 - cycle) * 0.6;
      });
    }

    this.peanutGroup.updateMatrixWorld(true);
    this.renderer.render(this.scene, this.camera);

    const project = (localPt: THREE.Vector3) => {
      _projVec.copy(localPt).applyMatrix4(this.peanutGroup.matrixWorld);
      _projVec.project(this.camera);
      return {
        x: (_projVec.x * 0.5 + 0.5) * this.width,
        y: (-_projVec.y * 0.5 + 0.5) * this.height,
        visible: _projVec.z < 1 && Math.abs(yaw) < 1.15,
      };
    };

    const leftEye = project(_anchorLeftEye);
    const rightEye = project(_anchorRightEye);
    const mouth = project(_anchorMouth);
    const fullFace = project(_anchorFace);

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
    };
  }

  dispose() {
    this.colorTex.dispose();
    this.bumpTex.dispose();
    this.envRT.dispose();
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
