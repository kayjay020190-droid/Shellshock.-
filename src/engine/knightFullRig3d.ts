import * as THREE from "three";
import type { AccessoriesState } from "../types/studio";
import type { ProjectedFaceAnchors } from "./multi3dAvatars";
import { createStudioEnvironment, isMobileOrLowMemDevice, isSoftwareWebGL } from "./webglUtils";

function seeded(i: number): number {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function createBrushedArmorTextures(maxAnisotropy: number) {
  const size = 512;
  const cCanvas = document.createElement("canvas");
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext("2d")!;

  const bCanvas = document.createElement("canvas");
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext("2d")!;

  const grad = cCtx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, "#464d57");
  grad.addColorStop(0.5, "#323842");
  grad.addColorStop(1, "#1e232b");
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  // Fine brushed steel grain + subtle battle-worn micro scratches
  for (let i = 0; i < 1800; i++) {
    const x = seeded(i * 4) * size;
    const y = seeded(i * 4 + 1) * size;
    const len = 10 + seeded(i * 4 + 2) * 38;
    const ang = (seeded(i * 4 + 3) - 0.5) * 0.6;
    const bright = i % 3 === 0;
    cCtx.strokeStyle = bright ? "rgba(226,232,240,0.08)" : "rgba(10,14,20,0.14)";
    cCtx.lineWidth = i % 7 === 0 ? 1.5 : 0.8;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    cCtx.stroke();

    bCtx.strokeStyle = bright ? "rgba(195,195,195,0.28)" : "rgba(75,75,75,0.3)";
    bCtx.lineWidth = 1.0;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    bCtx.stroke();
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

  return { colorMap, bumpMap };
}

function buildCurvedTube(
  pts: [number, number, number][],
  r0: number,
  r1: number,
  segments = 24,
  radial = 12,
  flatten = 0.55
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
    const r = r0 + (r1 - r0) * t;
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
const _rageTint = new THREE.Color(0xf87171);

/**
 * Forged Paladin / Knight 3D armor bust inspired by image_ce62bad9.png:
 * brushed gunmetal plates, silver beveled trim, glowing amber forehead diamond
 * & T-visor inner core, layered pauldrons grounded on torso + articulated helm.
 */
export class KnightFullRig3D {
  readonly isSoftwareGl: boolean;
  readonly canvas: HTMLCanvasElement;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;

  private rootGroup: THREE.Group;
  private chestGroup: THREE.Group;
  private headGroup: THREE.Group;
  private diamondMat: THREE.MeshPhysicalMaterial;
  private emberMat: THREE.MeshStandardMaterial;
  private visorLight: THREE.PointLight;

  private leftEyeLocal = new THREE.Vector3(-0.19, 0.42, 0.56);
  private rightEyeLocal = new THREE.Vector3(0.19, 0.42, 0.56);
  private mouthLocal = new THREE.Vector3(0.0, 0.08, 0.55);
  private fullFaceLocal = new THREE.Vector3(0.0, 0.28, 0.56);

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
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
    this.camera.position.set(0, 0.18, 5.4);
    this.camera.lookAt(0, -0.04, 0);

    this.envRT = createStudioEnvironment(this.renderer);
    this.scene.environment = this.envRT.texture;

    // Studio overhead cool-white strips + warm amber shoulder rim lights
    this.scene.add(new THREE.HemisphereLight(0xdbeafe, 0x181512, 0.65));

    const key = new THREE.DirectionalLight(0xe2e8f0, 2.2);
    key.position.set(1.6, 4.4, 3.8);
    this.scene.add(key);

    const amberRimL = new THREE.DirectionalLight(0xf59e0b, 2.4);
    amberRimL.position.set(-3.6, 0.8, -1.2);
    this.scene.add(amberRimL);

    const amberRimR = new THREE.DirectionalLight(0xfb923c, 2.1);
    amberRimR.position.set(3.4, 0.4, 0.6);
    this.scene.add(amberRimR);

    const tex = createBrushedArmorTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.disposableTextures.push(tex.colorMap, tex.bumpMap);

    const gunmetalMat = new THREE.MeshPhysicalMaterial({
      color: 0x525a66,
      map: tex.colorMap,
      bumpMap: tex.bumpMap,
      bumpScale: 0.028,
      metalness: 0.82,
      roughness: 0.34,
      clearcoat: 0.25,
      clearcoatRoughness: 0.3,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x171b22,
      bumpMap: tex.bumpMap,
      bumpScale: 0.02,
      metalness: 0.72,
      roughness: 0.48,
    });
    const silverTrimMat = new THREE.MeshPhysicalMaterial({
      color: 0x94a3b8,
      bumpMap: tex.bumpMap,
      bumpScale: 0.015,
      metalness: 0.9,
      roughness: 0.24,
      clearcoat: 0.4,
    });
    this.diamondMat = new THREE.MeshPhysicalMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
    });
    this.emberMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.4,
      roughness: 0.4,
    });

    this.trackRage(gunmetalMat);
    this.trackRage(silverTrimMat);

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    // 1. Grounded Sculpted Chestplate + Flared Gorget + Layered Pauldrons
    this.chestGroup = new THREE.Group();
    this.rootGroup.add(this.chestGroup);

    const torsoShape = new THREE.Shape();
    torsoShape.moveTo(0, -1.52);
    torsoShape.lineTo(-0.56, -1.24);
    torsoShape.bezierCurveTo(-0.88, -0.96, -1.04, -0.58, -1.0, -0.34);
    torsoShape.quadraticCurveTo(-0.52, -0.18, 0, -0.22);
    torsoShape.quadraticCurveTo(0.52, -0.18, 1.0, -0.34);
    torsoShape.bezierCurveTo(1.04, -0.58, 0.88, -0.96, 0.56, -1.24);
    torsoShape.closePath();

    const chestGeo = new THREE.ExtrudeGeometry(torsoShape, {
      depth: 0.56,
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
      const bend = -(x * x) * 0.22 + (y > 0 ? 0.04 : 0);
      cp.setZ(i, z + bend);
    }
    chestGeo.computeVertexNormals();
    const chestMesh = new THREE.Mesh(chestGeo, gunmetalMat);
    chestMesh.position.set(0, -0.78, -0.02);
    this.chestGroup.add(chestMesh);

    // Engraved V-crest breastplate ribs
    [-1, 1].forEach((side) => {
      const rib = new THREE.Mesh(
        buildCurvedTube(
          [
            [0, -1.04, 0.42],
            [side * 0.34, -0.82, 0.41],
            [side * 0.72, -0.56, 0.28],
          ],
          0.036,
          0.024,
          16,
          10,
          0.5
        ),
        silverTrimMat
      );
      this.chestGroup.add(rib);

      const lowerTrim = new THREE.Mesh(
        buildCurvedTube(
          [
            [0, -1.36, 0.3],
            [side * 0.34, -1.16, 0.34],
            [side * 0.68, -0.96, 0.22],
          ],
          0.03,
          0.022,
          16,
          10,
          0.5
        ),
        silverTrimMat
      );
      this.chestGroup.add(lowerTrim);
    });

    // Armored segmented neck gorget
    const gorget = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.64, 0.3, 36), darkSteelMat);
    gorget.position.set(0, -0.14, -0.04);
    this.chestGroup.add(gorget);

    const gorgetRim = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.055, 16, 40), silverTrimMat);
    gorgetRim.rotation.x = Math.PI * 0.46;
    gorgetRim.scale.set(1.12, 0.94, 1);
    gorgetRim.position.set(0, -0.22, -0.02);
    this.chestGroup.add(gorgetRim);

    // Sculpted layered shoulder pauldrons with upturned wing guards
    [-1, 1].forEach((side) => {
      const pauldron = new THREE.Group();
      pauldron.position.set(side * 1.0, -0.44, -0.02);
      pauldron.rotation.z = side * -0.34;
      pauldron.rotation.y = side * -0.12;

      const mainShell = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 36, 22, 0, Math.PI * 2, 0, Math.PI * 0.54),
        gunmetalMat
      );
      mainShell.scale.set(1.16, 0.66, 1.02);
      pauldron.add(mainShell);

      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.61, 0.038, 12, 36), silverTrimMat);
      trim.rotation.x = Math.PI * 0.5;
      trim.scale.set(1.16, 1.02, 1);
      pauldron.add(trim);

      // Upturned inner wing guard near neck (matching image_ce62bad9 silhouette)
      const guard = new THREE.Mesh(
        buildCurvedTube(
          [
            [-side * 0.42, 0.14, 0.34],
            [-side * 0.46, 0.46, 0.0],
            [-side * 0.42, 0.24, -0.36],
          ],
          0.085,
          0.055,
          16,
          10,
          0.42
        ),
        silverTrimMat
      );
      pauldron.add(guard);

      const lowerLame = new THREE.Mesh(
        new THREE.SphereGeometry(0.56, 32, 16, 0, Math.PI * 2, Math.PI * 0.15, Math.PI * 0.38),
        darkSteelMat
      );
      lowerLame.scale.set(1.18, 0.58, 0.98);
      lowerLame.position.set(side * 0.14, -0.18, 0);
      pauldron.add(lowerLame);

      this.chestGroup.add(pauldron);
    });

    // 2. Articulated Head Pivot Group (rotates around neck base)
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.02, -0.02);
    this.rootGroup.add(this.headGroup);

    // Warm dark recessed inner head core + ember visor light
    const innerCore = new THREE.Mesh(new THREE.SphereGeometry(0.46, 28, 22), darkSteelMat);
    innerCore.scale.set(0.92, 1.24, 0.95);
    innerCore.position.set(0, 0.48, 0.0);
    this.headGroup.add(innerCore);

    const glowCore = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.52, 20), this.emberMat);
    glowCore.position.set(0, 0.38, 0.26);
    this.headGroup.add(glowCore);

    this.visorLight = new THREE.PointLight(0xf59e0b, 1.8, 2.2, 2);
    this.visorLight.position.set(0, 0.42, 0.62);
    this.headGroup.add(this.visorLight);

    // Upper cranial helm dome
    const helmDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 40, 26, 0, Math.PI * 2, 0, Math.PI * 0.6),
      gunmetalMat
    );
    helmDome.scale.set(0.94, 1.15, 1.14);
    helmDome.position.set(0, 0.6, -0.04);
    this.headGroup.add(helmDome);

    // Angled brow visor guard (deep V-brow framing glowing forehead diamond)
    [-1, 1].forEach((side) => {
      const browRim = new THREE.Mesh(
        buildCurvedTube(
          [
            [0, 0.56, 0.62],
            [side * 0.28, 0.62, 0.54],
            [side * 0.55, 0.56, 0.26],
            [side * 0.58, 0.48, -0.14],
          ],
          0.048,
          0.036,
          18,
          10,
          0.55
        ),
        silverTrimMat
      );
      this.headGroup.add(browRim);

      // Sculpted armored cheek plate forming T-visor slit
      const cheekShape = new THREE.Shape();
      cheekShape.moveTo(0.06, -0.46);
      cheekShape.lineTo(0.12, 0.16);
      cheekShape.quadraticCurveTo(0.36, 0.2, 0.52, 0.16);
      cheekShape.quadraticCurveTo(0.56, -0.18, 0.34, -0.38);
      cheekShape.closePath();

      const cheekGeo = new THREE.ExtrudeGeometry(cheekShape, {
        depth: 0.22,
        bevelEnabled: true,
        bevelThickness: 0.045,
        bevelSize: 0.032,
        bevelSegments: 4,
      });
      const cheek = new THREE.Mesh(cheekGeo, gunmetalMat);
      if (side < 0) {
        cheek.scale.x = -1;
      }
      cheek.position.set(0, 0.34, 0.3);
      cheek.rotation.y = side * -0.34;
      this.headGroup.add(cheek);

      // Cheekplate silver outer rim
      const cheekTrim = new THREE.Mesh(
        buildCurvedTube(
          [
            [side * 0.08, -0.06, 0.56],
            [side * 0.13, 0.38, 0.56],
            [side * 0.44, 0.44, 0.42],
          ],
          0.028,
          0.026,
          14,
          10,
          0.55
        ),
        silverTrimMat
      );
      this.headGroup.add(cheekTrim);

      // Circular ear hinge medallion + flared neck guard fin
      const earPod = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 24), silverTrimMat);
      earPod.rotation.z = Math.PI * 0.5;
      earPod.position.set(side * 0.58, 0.44, 0.0);
      this.headGroup.add(earPod);

      const earInner = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.095, 20), darkSteelMat);
      earInner.rotation.z = Math.PI * 0.5;
      earInner.position.set(side * 0.59, 0.44, 0.0);
      this.headGroup.add(earInner);
    });

    // Back helmet neck guard shell
    const rearShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.54, 0.62, 0.52, 28, 1, false, Math.PI * 0.45, Math.PI * 1.1),
      gunmetalMat
    );
    rearShell.position.set(0, 0.36, -0.08);
    this.headGroup.add(rearShell);

    // Sculpted sagittal crest fin arching from brow over crown
    const crest = new THREE.Mesh(
      buildCurvedTube(
        [
          [0, 0.94, 0.5],
          [0, 1.32, 0.15],
          [0, 1.24, -0.35],
          [0, 0.84, -0.68],
        ],
        0.13,
        0.09,
        24,
        12,
        0.34
      ),
      silverTrimMat
    );
    this.headGroup.add(crest);

    // Glowing amber forehead diamond emblem
    const diamondGeo = new THREE.OctahedronGeometry(0.13, 0);
    const diamond = new THREE.Mesh(diamondGeo, this.diamondMat);
    diamond.scale.set(0.72, 1.32, 0.45);
    diamond.position.set(0, 0.78, 0.57);
    diamond.rotation.x = -0.18;
    this.headGroup.add(diamond);

    const diamondBezel = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.022, 8, 4), silverTrimMat);
    diamondBezel.scale.set(0.74, 1.3, 1);
    diamondBezel.position.set(0, 0.78, 0.56);
    diamondBezel.rotation.x = -0.18;
    this.headGroup.add(diamondBezel);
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
    const { timeSec, posX, posY, yaw, pitch, roll, squashX, squashY, accessories } = params;

    // Grounded torso + shoulders sway subtly while helm tracks live face pose
    this.rootGroup.position.set(posX * 0.25, posY * 0.18, 0);
    this.rootGroup.rotation.set(pitch * 0.1, yaw * 0.14, roll * 0.12);
    this.rootGroup.scale.set(squashX, squashY, squashX);

    const breathe = Math.sin(timeSec * 2.0);
    this.chestGroup.position.y = breathe * 0.015;

    this.headGroup.rotation.set(
      THREE.MathUtils.clamp(pitch, -0.62, 0.62),
      THREE.MathUtils.clamp(yaw, -1.1, 1.1),
      THREE.MathUtils.clamp(roll, -0.55, 0.55),
      "YXZ"
    );

    // Visor & forehead diamond pulse + Rage FX overdrive
    const pulse = 1.35 + Math.sin(timeSec * 3.5) * 0.2;
    if (accessories.rageMode) {
      this.diamondMat.emissive.setHex(0xef4444);
      this.diamondMat.emissiveIntensity = 2.4 + Math.sin(timeSec * 14) * 0.5;
      this.emberMat.emissive.setHex(0xdc2626);
      this.emberMat.emissiveIntensity = 2.2 + Math.sin(timeSec * 14) * 0.4;
      this.visorLight.color.setHex(0xef4444);
      this.visorLight.intensity = 2.6;
    } else {
      this.diamondMat.emissive.setHex(0xf59e0b);
      this.diamondMat.emissiveIntensity = pulse;
      this.emberMat.emissive.setHex(0xea580c);
      this.emberMat.emissiveIntensity = pulse;
      this.visorLight.color.setHex(0xf59e0b);
      this.visorLight.intensity = 1.8;
    }

    for (const target of this.rageTargets) {
      if (accessories.rageMode) {
        target.mat.color.copy(target.baseColor).lerp(_rageTint, 0.28);
        target.mat.emissive.setHex(0x7f1d1d);
        target.mat.emissiveIntensity = 0.26 + Math.sin(timeSec * 14) * 0.1;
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
      faceTintHex: "#2d241c",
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
