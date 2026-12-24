import * as THREE from "three";
import type { AccessoriesState } from "../types/studio";
import type { ProjectedFaceAnchors } from "./multi3dAvatars";
import { createStudioEnvironment, isMobileOrLowMemDevice, isSoftwareWebGL } from "./webglUtils";

function seeded(i: number): number {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function createObsidianArmorTextures(maxAnisotropy: number) {
  const size = 512;
  const cCanvas = document.createElement("canvas");
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext("2d")!;

  const bCanvas = document.createElement("canvas");
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext("2d")!;

  const rCanvas = document.createElement("canvas");
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext("2d")!;

  // Volcanic obsidian glass gradient
  const grad = cCtx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, "#1c2230");
  grad.addColorStop(0.5, "#10141d");
  grad.addColorStop(1, "#07090d");
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = "#484848";
  rCtx.fillRect(0, 0, size, size);

  // Conchoidal obsidian fracture bands & specular crystalline facets
  for (let i = 0; i < 480; i++) {
    const x = seeded(i * 5) * size;
    const y = seeded(i * 5 + 1) * size;
    const len = 18 + seeded(i * 5 + 2) * 56;
    const ang = (seeded(i * 5 + 3) - 0.5) * 1.4;
    const bright = i % 3 === 0;
    cCtx.strokeStyle = bright ? "rgba(148,163,184,0.09)" : "rgba(3,5,8,0.34)";
    cCtx.lineWidth = i % 6 === 0 ? 2.2 : 1.0;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.quadraticCurveTo(
      x + Math.cos(ang + 0.3) * len * 0.5,
      y + Math.sin(ang + 0.3) * len * 0.5,
      x + Math.cos(ang) * len,
      y + Math.sin(ang) * len
    );
    cCtx.stroke();

    bCtx.strokeStyle = bright ? "rgba(215,215,215,0.28)" : "rgba(45,45,45,0.35)";
    bCtx.lineWidth = 1.4;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    bCtx.stroke();

    rCtx.strokeStyle = bright ? "rgba(35,35,35,0.45)" : "rgba(110,110,110,0.3)";
    rCtx.lineWidth = 2.0;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    rCtx.stroke();
  }

  const colorMap = new THREE.CanvasTexture(cCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  return { colorMap, bumpMap, roughnessMap };
}

function buildCurvedTube(
  pts: [number, number, number][],
  r0: number,
  r1: number,
  segments = 24,
  radial = 12,
  flatten = 0.58,
  ridgeAmp = 0.0,
  ridgeFreq = 0
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const frames = curve.computeFrenetFrames(segments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const v = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pt = curve.getPointAt(t);
    const ridge = ridgeAmp > 0 ? 1 + Math.sin(t * Math.PI * 2 * ridgeFreq) * ridgeAmp * (1 - t * 0.35) : 1;
    const r = (r0 + (r1 - r0) * t) * ridge;
    const n = frames.normals[i];
    const b = frames.binormals[i];
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      v.copy(pt).addScaledVector(n, Math.cos(a) * r).addScaledVector(b, Math.sin(a) * r * flatten);
      positions.push(v.x, v.y, v.z);
      uvs.push(j / radial, t);
    }
  }

  const row = radial + 1;
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * row + j;
      const c = (i + 1) * row + j;
      const d = (i + 1) * row + (j + 1);
      const e = i * row + (j + 1);
      indices.push(a, c, e);
      indices.push(c, d, e);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

const _projVec = new THREE.Vector3();
const _rageTint = new THREE.Color(0xef4444);

/**
 * Obsidian Sentinel 3D Avatar Rig:
 * Heavy volcanic obsidian glass & dark-iron bust whose body/shoulders remain
 * completely still while ONLY the horned obsidian head pivots cleanly on its
 * neck joint with live camera face tracking.
 */
export class ObsidianFullRig3D {
  readonly isSoftwareGl: boolean;
  readonly canvas: HTMLCanvasElement;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;

  private rootGroup: THREE.Group;
  private bodyGroup: THREE.Group;
  private neckGroup: THREE.Group;
  private headGroup: THREE.Group;

  private gemMat: THREE.MeshPhysicalMaterial;
  private eyeGlowMat: THREE.MeshStandardMaterial;
  private headLight: THREE.PointLight;

  private leftEyeLocal = new THREE.Vector3(-0.2, 0.45, 0.56);
  private rightEyeLocal = new THREE.Vector3(0.2, 0.45, 0.56);
  private mouthLocal = new THREE.Vector3(0.0, 0.14, 0.56);
  private fullFaceLocal = new THREE.Vector3(0.0, 0.34, 0.56);

  private width = 1280;
  private height = 720;
  private disposableTextures: THREE.Texture[] = [];
  private rageTargets: {
    mat: THREE.MeshStandardMaterial;
    baseColor: THREE.Color;
    baseEmissive: THREE.Color;
    baseEmissiveIntensity: number;
  }[] = [];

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
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;
    this.renderer.shadowMap.enabled = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
    this.camera.position.set(0, 0.2, 5.55);
    this.camera.lookAt(0, 0.0, 0);

    this.envRT = createStudioEnvironment(this.renderer);
    this.scene.environment = this.envRT.texture;

    // Crisp rim & key highlights so dark volcanic obsidian silhouette pops sharply
    this.scene.add(new THREE.HemisphereLight(0xcbd5e1, 0x090b10, 0.72));

    const key = new THREE.DirectionalLight(0xf8fafc, 2.35);
    key.position.set(2.0, 4.2, 4.0);
    this.scene.add(key);

    const coolRim = new THREE.DirectionalLight(0x60a5fa, 2.1);
    coolRim.position.set(-3.6, 1.4, -1.6);
    this.scene.add(coolRim);

    const magmaRim = new THREE.DirectionalLight(0xf59e0b, 2.2);
    magmaRim.position.set(3.5, 0.5, -0.8);
    this.scene.add(magmaRim);

    const tex = createObsidianArmorTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.disposableTextures.push(tex.colorMap, tex.bumpMap, tex.roughnessMap);

    const obsidianMat = new THREE.MeshPhysicalMaterial({
      color: 0x1d2330,
      map: tex.colorMap,
      bumpMap: tex.bumpMap,
      bumpScale: 0.032,
      roughnessMap: tex.roughnessMap,
      roughness: 0.24,
      metalness: 0.45,
      clearcoat: 0.92,
      clearcoatRoughness: 0.14,
    });

    const matteSlateMat = new THREE.MeshStandardMaterial({
      color: 0x0d1017,
      bumpMap: tex.bumpMap,
      bumpScale: 0.02,
      roughness: 0.65,
      metalness: 0.28,
    });

    const darkChromeTrimMat = new THREE.MeshPhysicalMaterial({
      color: 0x64748b,
      roughness: 0.22,
      metalness: 0.88,
      clearcoat: 0.65,
    });

    this.gemMat = new THREE.MeshPhysicalMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 1.45,
      roughness: 0.08,
      metalness: 0.12,
      clearcoat: 1.0,
    });

    this.eyeGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    });

    this.trackRage(obsidianMat);
    this.trackRage(darkChromeTrimMat);

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    // 1. Stationary Grounded Obsidian Body & Pauldrons (stays STILL)
    this.bodyGroup = new THREE.Group();
    this.rootGroup.add(this.bodyGroup);

    const torsoShape = new THREE.Shape();
    torsoShape.moveTo(0, -1.56);
    torsoShape.lineTo(-0.58, -1.26);
    torsoShape.bezierCurveTo(-0.92, -0.96, -1.08, -0.56, -1.02, -0.32);
    torsoShape.quadraticCurveTo(-0.5, -0.16, 0, -0.2);
    torsoShape.quadraticCurveTo(0.5, -0.16, 1.02, -0.32);
    torsoShape.bezierCurveTo(1.08, -0.56, 0.92, -0.96, 0.58, -1.26);
    torsoShape.closePath();

    const chestGeo = new THREE.ExtrudeGeometry(torsoShape, {
      depth: 0.58,
      bevelEnabled: true,
      bevelThickness: 0.18,
      bevelSize: 0.1,
      bevelSegments: 5,
      curveSegments: 24,
    });
    chestGeo.center();
    const cp = chestGeo.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const x = cp.getX(i);
      const y = cp.getY(i);
      const z = cp.getZ(i);
      cp.setZ(i, z - (x * x) * 0.22 + (y > 0 ? 0.04 : 0));
    }
    chestGeo.computeVertexNormals();
    const chestMesh = new THREE.Mesh(chestGeo, obsidianMat);
    chestMesh.position.set(0, -0.8, -0.02);
    this.bodyGroup.add(chestMesh);

    // Glowing obsidian chest core crystal + silver-slate bezel
    const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), this.gemMat);
    coreGem.scale.set(0.75, 1.35, 0.45);
    coreGem.position.set(0, -0.78, 0.46);
    this.bodyGroup.add(coreGem);

    const coreBezel = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.026, 8, 4), darkChromeTrimMat);
    coreBezel.scale.set(0.78, 1.32, 1);
    coreBezel.position.set(0, -0.78, 0.44);
    this.bodyGroup.add(coreBezel);

    // Ribbed obsidian chest trim & layered shoulder pauldrons
    [-1, 1].forEach((side) => {
      const rib = new THREE.Mesh(
        buildCurvedTube(
          [
            [0, -1.04, 0.43],
            [side * 0.36, -0.82, 0.42],
            [side * 0.74, -0.56, 0.28],
          ],
          0.036,
          0.024,
          16,
          10,
          0.5
        ),
        darkChromeTrimMat
      );
      this.bodyGroup.add(rib);

      const pauldron = new THREE.Group();
      pauldron.position.set(side * 1.02, -0.44, -0.02);
      pauldron.rotation.z = side * -0.34;
      pauldron.rotation.y = side * -0.12;

      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(0.64, 36, 22, 0, Math.PI * 2, 0, Math.PI * 0.54),
        obsidianMat
      );
      shell.scale.set(1.18, 0.68, 1.04);
      pauldron.add(shell);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.63, 0.036, 12, 36), darkChromeTrimMat);
      rim.rotation.x = Math.PI * 0.5;
      rim.scale.set(1.18, 1.04, 1);
      pauldron.add(rim);

      // Swept obsidian shoulder blade fin
      const blade = new THREE.Mesh(
        buildCurvedTube(
          [
            [-side * 0.36, 0.14, 0.28],
            [-side * 0.46, 0.5, 0.0],
            [-side * 0.38, 0.26, -0.32],
          ],
          0.09,
          0.045,
          16,
          10,
          0.38
        ),
        obsidianMat
      );
      pauldron.add(blade);

      const lowerLame = new THREE.Mesh(
        new THREE.SphereGeometry(0.57, 32, 16, 0, Math.PI * 2, Math.PI * 0.15, Math.PI * 0.38),
        matteSlateMat
      );
      lowerLame.scale.set(1.18, 0.58, 0.98);
      lowerLame.position.set(side * 0.14, -0.19, 0);
      pauldron.add(lowerLame);

      this.bodyGroup.add(pauldron);
    });

    // Stationary armored obsidian gorget collar stays anchored on bodyGroup
    const gorgetRim = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.06, 16, 40), darkChromeTrimMat);
    gorgetRim.rotation.x = Math.PI * 0.46;
    gorgetRim.scale.set(1.12, 0.94, 1);
    gorgetRim.position.set(0, -0.24, -0.02);
    this.bodyGroup.add(gorgetRim);

    // 2. Articulated Neck Group (pivots at the base of the neck inside the stationary collar)
    this.neckGroup = new THREE.Group();
    this.neckGroup.position.set(0, -0.24, -0.03);
    this.rootGroup.add(this.neckGroup);

    // Segmented neck column moves naturally with the neck pivot
    const neckCol = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.56, 0.38, 32), matteSlateMat);
    neckCol.position.set(0, 0.12, 0);
    this.neckGroup.add(neckCol);

    // 3. Articulated Head Group (child of neckGroup, exact same world rest position 0, 0.02, -0.02)
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.26, 0.01);
    this.neckGroup.add(this.headGroup);

    // Dark recessed inner core + subtle eye glow light
    const innerCore = new THREE.Mesh(new THREE.SphereGeometry(0.47, 28, 22), matteSlateMat);
    innerCore.scale.set(0.92, 1.24, 0.95);
    innerCore.position.set(0, 0.48, 0.0);
    this.headGroup.add(innerCore);

    this.headLight = new THREE.PointLight(0xf59e0b, 1.6, 2.2, 2);
    this.headLight.position.set(0, 0.46, 0.65);
    this.headGroup.add(this.headLight);

    // Sculpted obsidian cranium dome
    const helmDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 42, 28, 0, Math.PI * 2, 0, Math.PI * 0.6),
      obsidianMat
    );
    helmDome.scale.set(0.94, 1.15, 1.14);
    helmDome.position.set(0, 0.62, -0.04);
    this.headGroup.add(helmDome);

    // Sculpted mandible / armored obsidian chin plate
    const jawShape = new THREE.Shape();
    jawShape.moveTo(0, -0.34);
    jawShape.lineTo(-0.34, -0.18);
    jawShape.lineTo(-0.46, 0.16);
    jawShape.lineTo(-0.18, 0.24);
    jawShape.lineTo(0.18, 0.24);
    jawShape.lineTo(0.46, 0.16);
    jawShape.lineTo(0.34, -0.18);
    jawShape.closePath();

    const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.04,
      bevelSegments: 4,
    });
    jawGeo.center();
    const jawMesh = new THREE.Mesh(jawGeo, obsidianMat);
    jawMesh.position.set(0, 0.22, 0.36);
    this.headGroup.add(jawMesh);

    // Angled brow visor plates, cheek armor, glowing slit eyes, and swept obsidian horns
    [-1, 1].forEach((side) => {
      const browRim = new THREE.Mesh(
        buildCurvedTube(
          [
            [0, 0.56, 0.63],
            [side * 0.28, 0.64, 0.54],
            [side * 0.56, 0.56, 0.24],
            [side * 0.58, 0.48, -0.16],
          ],
          0.052,
          0.036,
          18,
          10,
          0.55
        ),
        obsidianMat
      );
      this.headGroup.add(browRim);

      // Glowing obsidian slit eyes beneath brow
      const eyeSlit = new THREE.Mesh(new THREE.SphereGeometry(0.082, 16, 12), this.eyeGlowMat);
      eyeSlit.scale.set(1.55, 0.34, 0.45);
      eyeSlit.position.set(side * 0.21, 0.48, 0.52);
      eyeSlit.rotation.z = side * -0.22;
      eyeSlit.rotation.y = side * 0.24;
      this.headGroup.add(eyeSlit);

      const cheekRim = new THREE.Mesh(
        buildCurvedTube(
          [
            [side * 0.09, 0.02, 0.56],
            [side * 0.2, 0.34, 0.55],
            [side * 0.48, 0.42, 0.38],
          ],
          0.032,
          0.026,
          14,
          10,
          0.55
        ),
        darkChromeTrimMat
      );
      this.headGroup.add(cheekRim);

      // Swept ridged obsidian horns
      const hornGeo = buildCurvedTube(
        [
          [side * 0.42, 0.82, 0.14],
          [side * 0.78, 1.06, -0.02],
          [side * 1.02, 1.38, -0.28],
          [side * 0.88, 1.68, -0.44],
        ],
        0.13,
        0.018,
        24,
        12,
        0.85,
        0.11,
        8
      );
      this.headGroup.add(new THREE.Mesh(hornGeo, obsidianMat));

      const earPod = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 20), darkChromeTrimMat);
      earPod.rotation.z = Math.PI * 0.5;
      earPod.position.set(side * 0.58, 0.44, 0.0);
      this.headGroup.add(earPod);
    });

    // Rear helm neck skirt + central obsidian crown ridge
    const rearShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.54, 0.62, 0.5, 28, 1, false, Math.PI * 0.45, Math.PI * 1.1),
      obsidianMat
    );
    rearShell.position.set(0, 0.36, -0.08);
    this.headGroup.add(rearShell);

    const crest = new THREE.Mesh(
      buildCurvedTube(
        [
          [0, 0.96, 0.5],
          [0, 1.34, 0.14],
          [0, 1.24, -0.36],
          [0, 0.84, -0.68],
        ],
        0.12,
        0.08,
        22,
        12,
        0.34
      ),
      obsidianMat
    );
    this.headGroup.add(crest);

    // Forehead obsidian ember diamond
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), this.gemMat);
    diamond.scale.set(0.72, 1.32, 0.45);
    diamond.position.set(0, 0.78, 0.58);
    diamond.rotation.x = -0.18;
    this.headGroup.add(diamond);
  }

  private trackRage(mat: THREE.MeshStandardMaterial) {
    this.rageTargets.push({
      mat,
      baseColor: mat.color.clone(),
      baseEmissive: mat.emissive.clone(),
      baseEmissiveIntensity: mat.emissiveIntensity,
    });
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
    const { timeSec, yaw, pitch, roll, accessories } = params;

    // Body, chest, shoulders, and collar stay completely STILL
    this.rootGroup.position.set(0, 0, 0);
    this.rootGroup.rotation.set(0, 0, 0);
    this.rootGroup.scale.set(1, 1, 1);
    this.bodyGroup.position.set(0, 0, 0);
    this.bodyGroup.rotation.set(0, 0, 0);

    const clampedPitch = THREE.MathUtils.clamp(pitch, -0.62, 0.62);
    const clampedYaw = THREE.MathUtils.clamp(yaw, -1.1, 1.1);
    const clampedRoll = THREE.MathUtils.clamp(roll, -0.55, 0.55);

    this.neckGroup.rotation.set(0, 0, 0);
    this.headGroup.rotation.set(clampedPitch, clampedYaw, clampedRoll, "YXZ");

    const pulse = 1.45 + Math.sin(timeSec * 3.2) * 0.22;
    if (accessories.rageMode) {
      this.gemMat.emissive.setHex(0xef4444);
      this.gemMat.emissiveIntensity = 2.6 + Math.sin(timeSec * 14) * 0.5;
      this.eyeGlowMat.emissive.setHex(0xdc2626);
      this.eyeGlowMat.emissiveIntensity = 2.8 + Math.sin(timeSec * 14) * 0.5;
      this.headLight.color.setHex(0xef4444);
      this.headLight.intensity = 2.6;
    } else {
      this.gemMat.emissive.setHex(0xd97706);
      this.gemMat.emissiveIntensity = pulse;
      this.eyeGlowMat.emissive.setHex(0xf59e0b);
      this.eyeGlowMat.emissiveIntensity = 2.0 + Math.sin(timeSec * 3.2) * 0.25;
      this.headLight.color.setHex(0xf59e0b);
      this.headLight.intensity = 1.6;
    }

    for (const target of this.rageTargets) {
      if (accessories.rageMode) {
        target.mat.color.copy(target.baseColor).lerp(_rageTint, 0.22);
        target.mat.emissive.setHex(0x7f1d1d);
        target.mat.emissiveIntensity = 0.24 + Math.sin(timeSec * 14) * 0.08;
      } else {
        target.mat.color.copy(target.baseColor);
        target.mat.emissive.copy(target.baseEmissive);
        target.mat.emissiveIntensity = target.baseEmissiveIntensity;
      }
    }

    this.rootGroup.updateMatrixWorld(true);
    this.renderer.render(this.scene, this.camera);

    const project = (localPt: THREE.Vector3) => {
      _projVec.copy(localPt).applyMatrix4(this.headGroup.matrixWorld);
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

    return {
      leftEye,
      rightEye,
      mouth,
      fullFace,
      scale: Math.max(0.32, eyeSpan / 118),
      roll,
      yaw,
      pitch,
      faceTintHex: "#1c2230",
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
