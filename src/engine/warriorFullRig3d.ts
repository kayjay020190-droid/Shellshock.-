import * as THREE from "three";
import type { AccessoriesState } from "../types/studio";
import type { ProjectedFaceAnchors } from "./multi3dAvatars";
import { createStudioEnvironment, isMobileOrLowMemDevice, isSoftwareWebGL } from "./webglUtils";

function createWarriorTextures(maxAnisotropy: number) {
  // 1. Pleated golden hakama fabric texture + bump
  const pantCanvas = document.createElement("canvas");
  pantCanvas.width = 256;
  pantCanvas.height = 256;
  const pCtx = pantCanvas.getContext("2d")!;
  const pGrad = pCtx.createLinearGradient(0, 0, 0, 256);
  pGrad.addColorStop(0, "#ca8a04");
  pGrad.addColorStop(0.5, "#a16207");
  pGrad.addColorStop(1, "#713f12");
  pCtx.fillStyle = pGrad;
  pCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    pCtx.fillStyle = "rgba(0,0,0,0.22)";
    pCtx.fillRect(0, y, 256, 4);
    pCtx.fillStyle = "rgba(253,224,71,0.16)";
    pCtx.fillRect(0, y + 5, 256, 3);
  }
  const pantMap = new THREE.CanvasTexture(pantCanvas);
  pantMap.colorSpace = THREE.SRGBColorSpace;
  pantMap.wrapS = THREE.RepeatWrapping;
  pantMap.wrapT = THREE.RepeatWrapping;
  pantMap.anisotropy = maxAnisotropy;

  // 2. White ceremonial front tabard with dark geometric runes
  const tabCanvas = document.createElement("canvas");
  tabCanvas.width = 256;
  tabCanvas.height = 512;
  const tCtx = tabCanvas.getContext("2d")!;
  const tGrad = tCtx.createLinearGradient(0, 0, 0, 512);
  tGrad.addColorStop(0, "#e2e8f0");
  tGrad.addColorStop(0.7, "#cbd5e1");
  tGrad.addColorStop(1, "#94a3b8");
  tCtx.fillStyle = tGrad;
  tCtx.fillRect(0, 0, 256, 512);

  // Dark border trim
  tCtx.strokeStyle = "#1e293b";
  tCtx.lineWidth = 14;
  tCtx.strokeRect(12, 12, 232, 488);

  // Three geometric cosmic emblems down the sash
  tCtx.strokeStyle = "#0f172a";
  tCtx.lineWidth = 12;
  tCtx.lineCap = "round";
  tCtx.lineJoin = "round";
  [95, 235, 375].forEach((cy, idx) => {
    tCtx.strokeRect(64, cy - 42, 128, 84);
    tCtx.beginPath();
    if (idx === 0) {
      tCtx.moveTo(128, cy - 42);
      tCtx.lineTo(128, cy + 42);
      tCtx.moveTo(64, cy);
      tCtx.lineTo(192, cy);
    } else if (idx === 1) {
      tCtx.moveTo(86, cy - 24);
      tCtx.lineTo(170, cy - 24);
      tCtx.moveTo(128, cy - 24);
      tCtx.lineTo(88, cy + 28);
      tCtx.moveTo(128, cy - 4);
      tCtx.lineTo(168, cy + 28);
    } else {
      tCtx.moveTo(82, cy - 24);
      tCtx.lineTo(174, cy - 24);
      tCtx.moveTo(82, cy);
      tCtx.lineTo(174, cy);
      tCtx.moveTo(82, cy + 24);
      tCtx.lineTo(174, cy + 24);
      tCtx.moveTo(128, cy - 24);
      tCtx.lineTo(128, cy + 24);
    }
    tCtx.stroke();
  });

  const tabardMap = new THREE.CanvasTexture(tabCanvas);
  tabardMap.colorSpace = THREE.SRGBColorSpace;
  tabardMap.anisotropy = maxAnisotropy;

  return { pantMap, tabardMap };
}

// Reusable math helpers outside render loop (zero GC)
const _projVec = new THREE.Vector3();
const _rageTint = new THREE.Color(0xf87171);

/**
 * Full-body WebGL 3D Frost Cosmic Warrior Avatar matching the spiked armor,
 * violet dome, glowing eyes, gold hakama pants, rune sash, and sweeping tail.
 */
export class FrostWarriorFullRig3D {
  readonly isSoftwareGl: boolean;
  readonly canvas: HTMLCanvasElement;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;

  private rootGroup: THREE.Group;
  private upperBodyGroup: THREE.Group;
  private headGroup: THREE.Group;
  private tailGroup: THREE.Group;
  private leftArmGroup: THREE.Group;
  private rightArmGroup: THREE.Group;

  private leftEyeLocal = new THREE.Vector3(-0.11, 0.04, 0.34);
  private rightEyeLocal = new THREE.Vector3(0.11, 0.04, 0.34);
  private mouthLocal = new THREE.Vector3(0.0, -0.11, 0.35);
  private fullFaceLocal = new THREE.Vector3(0.0, -0.02, 0.34);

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
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
    this.camera.position.set(0, 0.32, 6.2);
    this.camera.lookAt(0, 0.12, 0);

    this.envRT = createStudioEnvironment(this.renderer);
    this.scene.environment = this.envRT.texture;

    // Balanced studio 3-point + hemisphere rig
    this.scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e1b4b, 0.85));

    const key = new THREE.DirectionalLight(0xfff7ed, 2.25);
    key.position.set(2.8, 4.2, 4.5);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 1.45);
    rim.position.set(-3.4, 2.4, -2.8);
    this.scene.add(rim);

    const fill = new THREE.DirectionalLight(0xa78bfa, 0.85);
    fill.position.set(-2.5, -1.2, 3.0);
    this.scene.add(fill);

    const textures = createWarriorTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.disposableTextures.push(textures.pantMap, textures.tabardMap);

    // PBR Materials
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.44,
      metalness: 0.12,
    });
    const darkSkinMat = new THREE.MeshStandardMaterial({
      color: 0x0369a1,
      roughness: 0.52,
      metalness: 0.14,
    });
    const domeMat = new THREE.MeshPhysicalMaterial({
      color: 0x311068,
      roughness: 0.14,
      metalness: 0.32,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      emissive: 0x1e1b4b,
      emissiveIntensity: 0.35,
    });
    const whiteArmorMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      roughness: 0.28,
      metalness: 0.28,
      clearcoat: 0.45,
    });
    const darkArmorMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.42,
      metalness: 0.55,
    });
    const purpleCoatMat = new THREE.MeshStandardMaterial({
      color: 0x2e1065,
      roughness: 0.72,
      metalness: 0.12,
      side: THREE.DoubleSide,
    });
    const goldPantMat = new THREE.MeshStandardMaterial({
      map: textures.pantMap,
      roughness: 0.78,
      metalness: 0.06,
    });
    const tabardMat = new THREE.MeshStandardMaterial({
      map: textures.tabardMap,
      roughness: 0.7,
      metalness: 0.05,
    });
    const cyanGemMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x0891b2,
      emissiveIntensity: 0.75,
      roughness: 0.15,
      metalness: 0.4,
    });
    const eyeGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf97316,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });

    this.trackRage(skinMat);
    this.trackRage(darkSkinMat);
    this.trackRage(whiteArmorMat);

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    // Upper body pivot (subtle sway/breathe)
    this.upperBodyGroup = new THREE.Group();
    this.upperBodyGroup.position.set(0, 0.15, 0);
    this.rootGroup.add(this.upperBodyGroup);

    // 1. Torso & Armor Chestplate
    const torsoCore = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.28, 0.74, 24), darkSkinMat);
    torsoCore.position.set(0, 0.45, 0);
    torsoCore.scale.set(1.12, 1, 0.76);
    this.upperBodyGroup.add(torsoCore);

    // Sculpted abs
    for (let row = 0; row < 3; row++) {
      [-0.09, 0.09].forEach((ax) => {
        const ab = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), skinMat);
        ab.scale.set(1.05, 0.72, 0.65);
        ab.position.set(ax, 0.26 + row * 0.11, 0.21);
        this.upperBodyGroup.add(ab);
      });
    }

    // White pectoral armor plates + dark collar + cyan core gem
    [-1, 1].forEach((side) => {
      const pec = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 14), whiteArmorMat);
      pec.scale.set(1.05, 0.78, 0.62);
      pec.position.set(side * 0.2, 0.66, 0.14);
      pec.rotation.y = side * -0.18;
      this.upperBodyGroup.add(pec);
    });

    const chestGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 1), cyanGemMat);
    chestGem.scale.set(1.2, 0.75, 0.55);
    chestGem.position.set(0, 0.64, 0.28);
    this.upperBodyGroup.add(chestGem);

    const neckCollar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.075, 12, 24), darkArmorMat);
    neckCollar.rotation.x = Math.PI * 0.45;
    neckCollar.position.set(0, 0.88, 0.02);
    this.upperBodyGroup.add(neckCollar);

    // 2. Spiked Pauldrons & Muscular Arms
    const buildArm = (side: -1 | 1) => {
      const armGroup = new THREE.Group();
      armGroup.position.set(side * 0.48, 0.76, 0);

      // White flared shoulder pauldron with 2 upward spikes
      const pauldron = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.65),
        whiteArmorMat
      );
      pauldron.scale.set(1.25, 0.75, 1.0);
      pauldron.rotation.z = side * -0.35;
      armGroup.add(pauldron);

      [
        { x: side * 0.06, y: 0.22, z: 0.04, rz: side * -0.35, h: 0.34 },
        { x: side * 0.2, y: 0.14, z: -0.04, rz: side * -0.78, h: 0.28 },
      ].forEach((sp) => {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, sp.h, 10), whiteArmorMat);
        spike.position.set(sp.x, sp.y, sp.z);
        spike.rotation.z = sp.rz;
        armGroup.add(spike);
      });

      // Upper arm (bicep)
      const bicep = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.26, 8, 14), skinMat);
      bicep.position.set(side * 0.08, -0.2, 0);
      bicep.rotation.z = side * 0.16;
      armGroup.add(bicep);

      // White forearm gauntlet with outward dorsal spike
      const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.095, 0.36, 16), whiteArmorMat);
      bracer.position.set(side * 0.13, -0.5, 0.04);
      bracer.rotation.z = side * 0.08;
      bracer.rotation.x = -0.15;
      armGroup.add(bracer);

      const bracerSpike = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.32, 10), whiteArmorMat);
      bracerSpike.position.set(side * 0.23, -0.38, -0.02);
      bracerSpike.rotation.z = side * -0.45;
      armGroup.add(bracerSpike);

      // Dark blue cuff & fist
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 14), purpleCoatMat);
      cuff.position.set(side * 0.14, -0.68, 0.07);
      armGroup.add(cuff);

      const fist = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), darkSkinMat);
      fist.scale.set(0.95, 1.1, 0.95);
      fist.position.set(side * 0.14, -0.78, 0.08);
      armGroup.add(fist);

      return armGroup;
    };

    this.leftArmGroup = buildArm(-1);
    this.rightArmGroup = buildArm(1);
    this.upperBodyGroup.add(this.leftArmGroup);
    this.upperBodyGroup.add(this.rightArmGroup);

    // 3. Head Group (Neck-Pivoted for Live Face/Head Tracking)
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.96, 0.02);
    this.upperBodyGroup.add(this.headGroup);

    // Neck cylinder
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.22, 16), darkSkinMat);
    neck.position.set(0, 0.04, 0);
    this.headGroup.add(neck);

    // Sculpted head base + brow
    const headBase = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 20), skinMat);
    headBase.scale.set(0.92, 1.14, 0.96);
    headBase.position.set(0, 0.34, 0.02);
    this.headGroup.add(headBase);

    // Glossy violet-indigo cranial dome (Frost/Frieza style)
    const bioDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.315, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.56),
      domeMat
    );
    bioDome.scale.set(0.84, 1.05, 0.94);
    bioDome.position.set(0, 0.44, -0.01);
    bioDome.rotation.x = -0.15;
    this.headGroup.add(bioDome);

    // Sharp pointed bat/cosmic warrior ears
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.56, 12), skinMat);
      ear.scale.set(0.85, 1, 0.58);
      ear.position.set(side * 0.27, 0.68, -0.04);
      ear.rotation.z = side * -0.22;
      ear.rotation.x = -0.12;
      this.headGroup.add(ear);

      const earInner = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.42, 10), domeMat);
      earInner.scale.set(0.75, 1, 0.4);
      earInner.position.set(side * 0.26, 0.67, 0.01);
      earInner.rotation.z = side * -0.22;
      earInner.rotation.x = -0.12;
      this.headGroup.add(earInner);

      // Brow ridge
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.14), skinMat);
      brow.position.set(side * 0.11, 0.41, 0.3);
      brow.rotation.z = side * -0.26;
      this.headGroup.add(brow);

      // Glowing amber-red eye
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), eyeGlowMat);
      eye.scale.set(1.35, 0.72, 0.55);
      eye.position.set(side * 0.11, 0.35, 0.32);
      eye.rotation.z = side * -0.2;
      this.headGroup.add(eye);
    });

    // Chin/jaw taper + subtle grimace strip
    const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.32, 16), skinMat);
    jaw.rotation.x = Math.PI;
    jaw.scale.set(0.88, 1, 0.88);
    jaw.position.set(0, 0.15, 0.08);
    this.headGroup.add(jaw);

    // Local anchors relative to headGroup
    this.leftEyeLocal.set(-0.11, 0.35, 0.35);
    this.rightEyeLocal.set(0.11, 0.35, 0.35);
    this.mouthLocal.set(0, 0.18, 0.35);
    this.fullFaceLocal.set(0, 0.28, 0.35);

    // 4. Waist, Belt, Purple Coat Panels, Golden Hakama & White Rune Tabard
    const waistBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.14, 24), darkArmorMat);
    waistBelt.scale.set(1.12, 1, 0.82);
    waistBelt.position.set(0, 0.18, 0);
    this.rootGroup.add(waistBelt);

    // White front rune tabard
    const tabardGeo = new THREE.PlaneGeometry(0.3, 0.96, 4, 8);
    const tPos = tabardGeo.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      const py = tPos.getY(i);
      const t = (0.48 - py) / 0.96; // 0 top -> 1 bottom
      tPos.setZ(i, 0.28 + Math.sin(t * Math.PI * 0.5) * 0.08);
    }
    tabardGeo.computeVertexNormals();
    const tabard = new THREE.Mesh(tabardGeo, tabardMat);
    tabard.position.set(0, -0.3, 0);
    this.rootGroup.add(tabard);

    // Purple flared coat panels (left, right, back)
    const coatBack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.58, 0.96, 20, 1, true, Math.PI * 0.65, Math.PI * 1.7),
      purpleCoatMat
    );
    coatBack.position.set(0, -0.32, -0.02);
    this.rootGroup.add(coatBack);

    // Gold pleated hakama legs + purple boots
    [-1, 1].forEach((side) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.88, 18), goldPantMat);
      leg.position.set(side * 0.2, -0.42, 0);
      leg.rotation.z = side * 0.08;
      this.rootGroup.add(leg);

      const shinGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.44, 14), whiteArmorMat);
      shinGuard.position.set(side * 0.24, -1.02, 0.02);
      this.rootGroup.add(shinGuard);

      const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.16, 8, 12), purpleCoatMat);
      boot.rotation.x = Math.PI * 0.42;
      boot.position.set(side * 0.24, -1.28, 0.08);
      this.rootGroup.add(boot);
    });

    // 5. Sweeping Cyan-Blue Tail
    this.tailGroup = new THREE.Group();
    this.tailGroup.position.set(0, 0.06, -0.22);
    this.rootGroup.add(this.tailGroup);

    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-0.22, -0.25, -0.48),
      new THREE.Vector3(-0.56, -0.52, -0.35),
      new THREE.Vector3(-0.62, -0.34, 0.14),
      new THREE.Vector3(-0.46, -0.08, 0.34),
    ]);
    const tailGeo = new THREE.TubeGeometry(tailCurve, 28, 0.105, 12, false);
    const tailMesh = new THREE.Mesh(tailGeo, skinMat);
    this.tailGroup.add(tailMesh);

    const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), darkSkinMat);
    tailTip.position.set(-0.46, -0.08, 0.34);
    this.tailGroup.add(tailTip);

    // Frame full body cleanly in viewport
    this.rootGroup.position.y = 0.05;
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

    // Grounded subtle stance sway + spring squash
    this.rootGroup.position.set(posX * 0.25, 0.08 + posY * 0.18, 0);
    this.rootGroup.rotation.set(pitch * 0.1, yaw * 0.15, roll * 0.12);
    this.rootGroup.scale.set(squashX, squashY, squashX);

    // Live neck-tracked head pose
    this.headGroup.rotation.set(
      THREE.MathUtils.clamp(pitch, -0.6, 0.6),
      THREE.MathUtils.clamp(yaw, -1.1, 1.1),
      THREE.MathUtils.clamp(roll, -0.55, 0.55),
      "YXZ"
    );

    // Subtle idle breathing & tail sway
    const breathe = Math.sin(timeSec * 2.1);
    this.upperBodyGroup.position.y = 0.15 + breathe * 0.015;
    this.leftArmGroup.rotation.z = -0.04 + breathe * 0.025;
    this.rightArmGroup.rotation.z = 0.04 - breathe * 0.025;
    this.tailGroup.rotation.y = Math.sin(timeSec * 1.9) * 0.22;
    this.tailGroup.rotation.x = Math.cos(timeSec * 1.4) * 0.08;

    // Rage FX tint
    for (const target of this.rageTargets) {
      if (accessories.rageMode) {
        target.mat.color.copy(target.baseColor).lerp(_rageTint, 0.35);
        target.mat.emissive.setHex(0x991b1b);
        target.mat.emissiveIntensity = 0.32 + Math.sin(timeSec * 14) * 0.12;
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
      faceTintHex: "#0284c7",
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
