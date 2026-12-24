import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import type { AccessoriesState, Uploaded3DModelAsset } from "../types/studio";
import type { ProjectedFaceAnchors } from "./multi3dAvatars";
import {
  createStudioEnvironment,
  disposeMaterialTextures,
  isMobileOrLowMemDevice,
  isSoftwareWebGL,
} from "./webglUtils";

// Reusable math helpers outside render loop (zero GC)
const _euler = new THREE.Euler(0, 0, 0, "YXZ");
const _mat4 = new THREE.Matrix4();
const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _rageTint = new THREE.Color(0xf87171);

/**
 * Renders an untouched external 3D WebGL model (.glb / .obj) as a live head-tracked avatar
 * using the exact neck-pivot vertex shader from Head Tracking 3D Viewer (uHR + uPiv).
 */
export class ExternalModelRig3D {
  readonly isSoftwareGl: boolean;
  readonly canvas: HTMLCanvasElement;
  readonly assetId: string;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;
  private rootGroup: THREE.Group;
  private modelGroup: THREE.Group | null = null;

  private hrUniform = { value: new THREE.Matrix3() };
  private pivUniform = { value: new THREE.Vector3(0, -0.88, -0.15) };
  private neckRangeUniform = { value: new THREE.Vector2(-0.88, -0.62) };
  private useShoulderMaskUniform = { value: 1.0 };
  private shoulderXUniform = { value: 0.45 };
  private paintEyesUniform = { value: 1.0 };

  private width = 1280;
  private height = 720;
  private loaded = false;
  private contextLost = false;
  private loadError: string | null = null;
  private presetKind: "bat" | "sculpt" | "frose" | "zenofrost" | "custom";
  private isSculptlyAppearance = false;
  private useBatMotion = false;
  private customFaceTintHex = "#38bdf8";

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };
  private onContextRestored = () => {
    this.contextLost = false;
  };

  private leftEyeLocal = new THREE.Vector3(-0.18, 0.16, 0.72);
  private rightEyeLocal = new THREE.Vector3(0.18, 0.16, 0.72);
  private mouthLocal = new THREE.Vector3(0.0, -0.14, 0.72);
  private fullFaceLocal = new THREE.Vector3(0.0, 0.04, 0.72);

  private rageTargets: {
    mat: THREE.MeshStandardMaterial;
    baseColor: THREE.Color;
    baseEmissive: THREE.Color;
    baseEmissiveIntensity: number;
  }[] = [];

  constructor(
    asset: { id: string; url?: string; uploaded?: Uploaded3DModelAsset },
    width = 1280,
    height = 720
  ) {
    this.assetId = asset.id;
    this.width = width;
    this.height = height;
    this.isSoftwareGl = isSoftwareWebGL();
    const lowMem = isMobileOrLowMemDevice();
    this.presetKind =
      asset.id === "3d-sculpt"
        ? "sculpt"
        : asset.id === "3d-bat"
          ? "bat"
          : asset.id === "3d-frose" || asset.id === "3d-zenofrost"
            ? "frose"
            : "custom";
    this.isSculptlyAppearance = this.presetKind === "sculpt";
    this.useBatMotion = this.presetKind === "bat";

    if (this.presetKind === "sculpt") {
      this.pivUniform.value.set(0, 0.03, -0.02);
      this.neckRangeUniform.value.set(-0.04, 0.14);
      this.useShoulderMaskUniform.value = 0.0;
      this.customFaceTintHex = "#7cc8ff";
    } else if (this.presetKind === "frose") {
      this.pivUniform.value.set(0, 0.02, -0.05);
      this.neckRangeUniform.value.set(-0.20, 0.12);
      this.useShoulderMaskUniform.value = 0.0;
      this.customFaceTintHex = "#7c8fd6";
    }

    this.canvas = document.createElement("canvas");
    this.canvas.width = width;
    this.canvas.height = height;
    this.canvas.addEventListener("webglcontextlost", this.onContextLost, false);
    this.canvas.addEventListener("webglcontextrestored", this.onContextRestored, false);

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
    const isSculpt = this.presetKind === "sculpt";
    this.renderer.toneMappingExposure = isSculpt ? 1.0 : 1.05;
    this.renderer.shadowMap.enabled = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, width / height, 0.01, 100);
    this.camera.position.set(0, 0.12, 3.6);

    this.envRT = createStudioEnvironment(this.renderer);
    this.scene.environment = this.envRT.texture;
    if ("environmentIntensity" in this.scene) {
      (this.scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = isSculpt
        ? 0.55
        : 1.0;
    }

    // Lighting matching Head Tracking 3D Viewer (balanced for glossy purple armor + sky-blue skin)
    this.scene.add(
      new THREE.HemisphereLight(0xeef6ff, isSculpt ? 0x162447 : 0x555566, isSculpt ? 0.78 : 1.1)
    );

    const key = new THREE.DirectionalLight(0xffffff, isSculpt ? 1.45 : 1.6);
    key.position.set(3, 4, 5);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x88aaff, isSculpt ? 1.05 : 1.2);
    rim.position.set(-4, 2, -4);
    this.scene.add(rim);

    const fill = new THREE.DirectionalLight(0xc8e4ff, isSculpt ? 0.42 : 0.6);
    fill.position.set(-3, -1, 3);
    this.scene.add(fill);

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    if (asset.url) {
      void this.loadFromUrl(asset.url);
    } else if (asset.uploaded) {
      void this.loadFromUploaded(asset.uploaded);
    }
  }

  get status(): { loaded: boolean; error: string | null } {
    return { loaded: this.loaded, error: this.loadError };
  }

  private patchHeadShader(
    mat: THREE.Material,
    meshToRig?: THREE.Matrix4,
    rigToMesh?: THREE.Matrix4
  ) {
    const useRigSpace =
      (this.presetKind === "custom" || this.presetKind === "frose") && meshToRig && rigToMesh;
    const paintSculptPattern = this.isSculptlyAppearance;
    const meshToRigVal = meshToRig ? meshToRig.clone() : new THREE.Matrix4();
    const rigToMeshVal = rigToMesh ? rigToMesh.clone() : new THREE.Matrix4();
    const meshToRigNormalVal = new THREE.Matrix3().setFromMatrix4(meshToRigVal);
    const rigToMeshNormalVal = new THREE.Matrix3().setFromMatrix4(rigToMeshVal);

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uHR = this.hrUniform;
      shader.uniforms.uPiv = this.pivUniform;
      shader.uniforms.uNeckRange = this.neckRangeUniform;
      shader.uniforms.uUseShoulderMask = this.useShoulderMaskUniform;
      shader.uniforms.uShoulderX = this.shoulderXUniform;
      shader.uniforms.uPaintEyes = this.paintEyesUniform;

      if (useRigSpace) {
        shader.uniforms.uMeshToRig = { value: meshToRigVal };
        shader.uniforms.uRigToMesh = { value: rigToMeshVal };
        shader.uniforms.uMeshToRigNormal = { value: meshToRigNormalVal };
        shader.uniforms.uRigToMeshNormal = { value: rigToMeshNormalVal };
        shader.vertexShader = shader.vertexShader
          .replace(
            "#include <common>",
            "#include <common>\nuniform mat3 uHR;\nuniform vec3 uPiv;\nuniform vec2 uNeckRange;\nuniform float uUseShoulderMask;\nuniform float uShoulderX;\nuniform mat4 uMeshToRig;\nuniform mat4 uRigToMesh;\nuniform mat3 uMeshToRigNormal;\nuniform mat3 uRigToMeshNormal;"
          )
          .replace(
            "#include <beginnormal_vertex>",
            `#include <beginnormal_vertex>
            vec3 rigPosN=(uMeshToRig*vec4(position,1.0)).xyz;
            float yW=smoothstep(uNeckRange.x,uNeckRange.y,rigPosN.y);
            float shM=uUseShoulderMask>0.5?smoothstep(uShoulderX*0.72,uShoulderX,abs(rigPosN.x))*(1.0-smoothstep(uNeckRange.y,uNeckRange.y+0.16,rigPosN.y)):0.0;
            float hw=yW*(1.0-shM);
            vec3 rigNorm=normalize(uMeshToRigNormal*objectNormal);
            vec3 rotNorm=normalize(uRigToMeshNormal*(uHR*rigNorm));
            objectNormal=normalize(mix(objectNormal,rotNorm,hw));`
          )
          .replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
            vec3 rigPos=(uMeshToRig*vec4(transformed,1.0)).xyz;
            vec3 rotatedRig=uPiv+uHR*(rigPos-uPiv);
            transformed=mix(transformed,(uRigToMesh*vec4(rotatedRig,1.0)).xyz,hw);`
          );
      } else {
        shader.vertexShader = shader.vertexShader
          .replace(
            "#include <common>",
            `#include <common>
            uniform mat3 uHR;
            uniform vec3 uPiv;
            uniform vec2 uNeckRange;
            uniform float uUseShoulderMask;
            ${paintSculptPattern ? "varying vec3 vSculptRestPos;\nvarying vec3 vSculptRestNorm;" : ""}`
          )
          .replace(
            "#include <beginnormal_vertex>",
            `#include <beginnormal_vertex>
            ${paintSculptPattern ? "vSculptRestNorm = objectNormal;" : ""}
            float yW=smoothstep(uNeckRange.x,uNeckRange.y,position.y);
            float chW=uUseShoulderMask>0.5?smoothstep(0.25,0.45,position.z)*smoothstep(-0.86,-0.72,position.y):0.0;
            float shM=uUseShoulderMask>0.5?smoothstep(0.38,0.52,abs(position.x))*(1.0-smoothstep(-0.46,-0.36,position.y)):0.0;
            float hw=max(yW,chW)*(1.0-shM);
            objectNormal=normalize(mix(objectNormal,uHR*objectNormal,hw));`
          )
          .replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
            ${paintSculptPattern ? "vSculptRestPos = position;" : ""}
            transformed=mix(transformed,uPiv+uHR*(transformed-uPiv),hw);`
          );
      }

      if (paintSculptPattern) {
        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <common>",
            `#include <common>
            uniform float uPaintEyes;
            varying vec3 vSculptRestPos;
            varying vec3 vSculptRestNorm;
            float sculptArmorMask;
            vec3 sculptLin(vec3 c) {
              return pow(max(c, vec3(0.0)), vec3(2.2));
            }`
          )
          .replace(
            "#include <color_fragment>",
            `#include <color_fragment>
            {
              vec3 sp = vSculptRestPos;
              vec3 sn = normalize(vSculptRestNorm);
              float ax = abs(sp.x);

              // Reference anime Frost/Frieza-race palette (in sRGB, converted to linear)
              vec3 iceSkinMid = sculptLin(vec3(0.28, 0.66, 0.98));
              vec3 iceSkinLit = sculptLin(vec3(0.46, 0.80, 1.00));
              vec3 iceSkinDeep = sculptLin(vec3(0.11, 0.39, 0.86));

              vec3 purpleMid = sculptLin(vec3(0.19, 0.06, 0.60));
              vec3 purpleLit = sculptLin(vec3(0.32, 0.12, 0.82));
              vec3 purpleDeep = sculptLin(vec3(0.08, 0.02, 0.32));
              vec3 domeCyan = sculptLin(vec3(0.10, 0.60, 1.00));
              vec3 inkLine = sculptLin(vec3(0.025, 0.045, 0.10));

              float skinCrevice = smoothstep(-0.25, 0.55, sn.y * 0.65 + sn.z * 0.45);
              vec3 skinCol = mix(iceSkinDeep, mix(iceSkinMid, iceSkinLit, smoothstep(0.38, 0.92, skinCrevice)), skinCrevice);

              float armorCrevice = smoothstep(-0.25, 0.65, sn.y * 0.6 + sn.z * 0.45);
              vec3 purpleCol = mix(purpleDeep, mix(purpleMid, purpleLit, smoothstep(0.4, 0.92, armorCrevice)), armorCrevice);

              // 1) Cranial Dome (sweeps slightly over temples and curves smoothly above ears)
              float domeArch = 0.04 * sin(clamp(ax / 0.28, 0.0, 1.0) * 3.14159265);
              float domeLine = 0.525 + domeArch - 0.14 * max(0.0, -sp.z);
              domeLine = max(domeLine, 0.475);
              float headMask = smoothstep(0.05, 0.14, sp.y);
              float domeRaw = smoothstep(domeLine - 0.010, domeLine + 0.010, sp.y) *
                (1.0 - smoothstep(0.36, 0.43, ax) * step(sp.y, 0.58)) *
                headMask;
              float domeEdgeLine = exp(-pow((sp.y - domeLine) / 0.010, 2.0)) *
                headMask * smoothstep(0.05, 0.25, sp.z) * (1.0 - smoothstep(0.34, 0.41, ax));

              // Electric sky-blue sheen streak on right lobe of purple dome
              float stripeCenter = 0.125 - 0.025 * (sp.y - 0.65);
              float stripeMask = smoothstep(0.062, 0.050, abs(sp.x - stripeCenter)) *
                domeRaw * smoothstep(-0.08, 0.10, sp.z);
              vec3 domeFinalColor = mix(purpleCol, domeCyan, stripeMask);

              // 2) Rounded Deltoid Shoulder Caps (deep glossy violet-purple)
              float deltoidEdgeX = sp.y > -0.16 ? 0.38 : 0.45 + smoothstep(-0.16, -0.47, sp.y) * 0.04;
              float shoulderCapMask = smoothstep(deltoidEdgeX - 0.012, deltoidEdgeX + 0.012, ax) *
                smoothstep(-0.50, -0.455, sp.y) *
                smoothstep(0.04, -0.02, sp.y);
              float shoulderEdgeLine = exp(-pow((ax - deltoidEdgeX) / 0.011, 2.0)) *
                smoothstep(-0.49, -0.44, sp.y) * smoothstep(0.02, -0.05, sp.y) * smoothstep(0.0, 0.22, sp.z);

              // 3) Outer Bicep / Upper Arm Armor Pads (glossy purple outer shell, ice-blue inner & cuff rim)
              float outerArmMask = smoothstep(0.68, 0.72, ax) *
                smoothstep(-0.855, -0.825, sp.y) *
                smoothstep(-0.43, -0.48, sp.y);

              // 4) Center Abdominal / Sternum Bio-Plate (glossy violet-purple shield below pecs)
              float abCenterDX = ax / 0.255;
              float abCenterDY = (sp.y + 0.685) / 0.24;
              float abEllipse = abCenterDX * abCenterDX + abCenterDY * abCenterDY;
              float chestPlateMask = smoothstep(1.06, 0.94, abEllipse) *
                smoothstep(0.06, 0.16, sp.z) *
                smoothstep(-0.435, -0.465, sp.y);
              float chestPlateEdge = exp(-pow((abEllipse - 1.0) / 0.075, 2.0)) *
                smoothstep(0.08, 0.18, sp.z) * smoothstep(-0.435, -0.465, sp.y);

              // Subtle pectoral under-crease & cleavage ink line
              float pecBottomY = -0.455 + 0.18 * (ax - 0.18) * (ax - 0.18);
              float pecCreaseLine = exp(-pow((sp.y - pecBottomY) / 0.011, 2.0)) *
                smoothstep(0.02, 0.07, ax) * smoothstep(0.45, 0.37, ax) * smoothstep(0.18, 0.28, sp.z);
              float pecSplitLine = exp(-pow(ax / 0.012, 2.0)) *
                smoothstep(-0.45, -0.38, sp.y) * smoothstep(-0.14, -0.22, sp.y) * smoothstep(0.22, 0.32, sp.z);

              float torsoArmorMask = clamp(max(shoulderCapMask, max(outerArmMask, chestPlateMask)), 0.0, 1.0);
              sculptArmorMask = clamp(max(domeRaw, torsoArmorMask), 0.0, 1.0);

              vec3 baseCol = mix(skinCol, purpleCol, torsoArmorMask);
              baseCol = mix(baseCol, domeFinalColor, domeRaw);

              // Dark cel-ink seam accents along armor borders & pecs
              float seamInk = clamp(max(max(domeEdgeLine, shoulderEdgeLine), max(chestPlateEdge, max(pecCreaseLine, pecSplitLine))), 0.0, 1.0);
              baseCol = mix(baseCol, inkLine, seamInk * 0.85);

              // 5) Sharp Anime Eyes & Brow/Mouth accents lowered onto the lower chin/jaw area as requested (only in 3D Native / Preview mode)
              if (uPaintEyes > 0.5 && sp.z > 0.22 && sp.y > 0.08 && sp.y < 0.34 && ax < 0.28) {
                float innerX = 0.036;
                float outerX = 0.202;
                float eyeLen = outerX - innerX;
                float t = clamp((ax - innerX) / eyeLen, 0.0, 1.0);
                float tRaw = (ax - innerX) / eyeLen;

                // Sharp slanted anime upper lid positioned down on the lower face/chin
                float upperY = 0.191 + 0.044 * t + 0.008 * sin(t * 3.14159265);
                // Smooth curved lower lid meeting upper lid cleanly at both razor-sharp corners
                float lowerY = 0.187 + 0.012 * t + 0.034 * t * t - 0.024 * sin(t * 3.14159265);
                // Subtle wing flick extending past the outer eye corner
                float wingT = clamp((tRaw - 1.0) / 0.16, 0.0, 1.0);
                float upperWingY = 0.235 + 0.010 * wingT;
                float lashCenterY = tRaw <= 1.0 ? upperY : upperWingY;

                float edgeAA = 0.0022;
                float inEyeBox = smoothstep(-0.02, 0.02, tRaw) * smoothstep(1.01, 0.96, tRaw);
                float scleraMask = inEyeBox *
                  smoothstep(upperY + edgeAA, upperY - edgeAA, sp.y) *
                  smoothstep(lowerY - edgeAA, lowerY + edgeAA, sp.y);

                // Bold thick upper black eyeliner sweeping into a sharp outer wing
                float upperThick = mix(0.0062, 0.0142, smoothstep(0.0, 0.35, t)) *
                  (tRaw <= 1.0 ? 1.0 : mix(1.0, 0.12, wingT));
                float upperInX = smoothstep(-0.04, 0.01, tRaw) * smoothstep(1.18, 1.08, tRaw);
                float upperLashMask = upperInX *
                  smoothstep(lashCenterY + upperThick + edgeAA, lashCenterY + upperThick - edgeAA, sp.y) *
                  smoothstep(lashCenterY - 0.0042 - edgeAA, lashCenterY - 0.0042 + edgeAA, sp.y);

                // Clean thin lower eyelid outline & subtle inner corner crease
                float lowerInX = smoothstep(0.02, 0.10, tRaw) * smoothstep(1.02, 0.94, tRaw);
                float lowerLashMask = lowerInX *
                  smoothstep(0.0060 + edgeAA, 0.0038, abs(sp.y - (lowerY - 0.0020)));

                // Fierce crimson-red iris tucked naturally under the upper lash line
                float eyeSign = sp.x >= 0.0 ? 1.0 : -1.0;
                float irisCX = 0.118;
                float irisCY = 0.201;
                vec2 irisP = vec2((ax - irisCX) / 0.027, (sp.y - irisCY) / 0.024);
                float irisR = length(irisP);
                float irisMask = smoothstep(1.04, 0.88, irisR);
                float irisRim = smoothstep(1.04, 0.88, irisR) * smoothstep(0.68, 0.86, irisR);
                float pupilMask = smoothstep(0.42, 0.28, irisR);

                // Symmetric key-light catchlight on upper-left of BOTH irises
                vec2 sparkleP = vec2(sp.x - (eyeSign * irisCX - 0.008), sp.y - (irisCY + 0.007));
                float sparkleMask = smoothstep(0.0060, 0.0028, length(sparkleP));

                // Rich scarlet-to-crimson anime iris gradient
                float irisGlow = smoothstep(0.85, 0.15, (sp.y - (irisCY - 0.020)) / 0.040);
                vec3 irisCol = mix(sculptLin(vec3(0.58, 0.02, 0.07)), sculptLin(vec3(0.97, 0.10, 0.16)), 1.0 - irisGlow * 0.55);
                irisCol = mix(irisCol, sculptLin(vec3(1.0, 0.30, 0.26)), smoothstep(0.35, 0.85, 1.0 - (sp.y - (irisCY - 0.020)) / 0.040) * smoothstep(0.9, 0.35, irisR));
                irisCol = mix(irisCol, inkLine, clamp(max(irisRim * 0.85, pupilMask), 0.0, 1.0));
                irisCol = mix(irisCol, vec3(1.0), sparkleMask);

                // Subtle cool top shadow across the white sclera right beneath the thick upper lash
                float scleraTopShade = smoothstep(upperY - 0.012, upperY, sp.y);
                vec3 scleraCol = mix(sculptLin(vec3(0.97, 0.99, 1.0)), sculptLin(vec3(0.72, 0.83, 0.96)), scleraTopShade * 0.75);
                vec3 eyePatch = mix(scleraCol, irisCol, irisMask);

                // Composite: white sclera + iris inside opening, then crisp upper wing + lower lash lines on top
                baseCol = mix(baseCol, eyePatch, scleraMask);
                baseCol = mix(baseCol, inkLine, clamp(max(upperLashMask, lowerLashMask), 0.0, 1.0));

                // Subtle sharp brow-valley shadow tick at nose bridge, nose tip shadow, and frown mouth line
                float bridgeLine = exp(-pow((ax - 0.032 - (sp.y - 0.177) * 0.15) / 0.0042, 2.0)) *
                  smoothstep(0.157, 0.171, sp.y) * smoothstep(0.201, 0.187, sp.y) * smoothstep(0.27, 0.32, sp.z);
                float mouthFrownY = 0.123 - 0.48 * ax * ax;
                float mouthLine = exp(-pow((sp.y - mouthFrownY) / 0.0038, 2.0)) *
                  smoothstep(0.040, 0.020, ax) * smoothstep(0.26, 0.31, sp.z);
                float noseShadow = exp(-pow((sp.y - 0.157) / 0.0052, 2.0)) *
                  smoothstep(0.018, 0.005, ax) * smoothstep(0.27, 0.32, sp.z);
                baseCol = mix(baseCol, inkLine, clamp(mouthLine * 0.78 + noseShadow * 0.42 + bridgeLine * 0.22, 0.0, 1.0));
              }

              diffuseColor.rgb = baseCol * diffuse;
            }`
          )
          .replace(
            "#include <roughnessmap_fragment>",
            `#include <roughnessmap_fragment>
            roughnessFactor = mix(0.54, 0.15, sculptArmorMask);`
          );
      }
    };
    mat.needsUpdate = true;

    if (mat instanceof THREE.MeshStandardMaterial) {
      this.rageTargets.push({
        mat,
        baseColor: mat.color.clone(),
        baseEmissive: mat.emissive.clone(),
        baseEmissiveIntensity: mat.emissiveIntensity,
      });
    }
  }

  private attachModel(model: THREE.Group, isRawObj = false) {
    // Center & normalize uploaded model before shader patching so rig-space coordinates are exact
    _box.setFromObject(model);
    _box.getSize(_size);
    _box.getCenter(_center);

    const maxDim = Math.max(_size.x, _size.y, _size.z, 0.001);
    if (
      this.presetKind === "custom" ||
      this.presetKind === "frose" ||
      (isRawObj && (maxDim > 4 || maxDim < 0.5))
    ) {
      const normScale = 2.0 / maxDim;
      model.scale.multiplyScalar(normScale);
      _box.setFromObject(model);
      _box.getSize(_size);
      _box.getCenter(_center);
    }

    model.position.sub(_center);
    this.rootGroup.add(model);
    this.modelGroup = model;

    // Recompute normalized rig-space bounds with rootGroup at identity
    this.rootGroup.position.set(0, 0, 0);
    this.rootGroup.rotation.set(0, 0, 0);
    this.rootGroup.scale.set(1, 1, 1);
    this.rootGroup.updateMatrixWorld(true);

    if (this.presetKind === "custom") {
      _box.setFromObject(model);
      _box.getSize(_size);
      const minY = _box.min.y;
      const height = Math.max(_size.y, 0.001);
      const aspect = height / Math.max(_size.x, 0.001);

      if (aspect >= 1.85) {
        // Full standing figure: keep legs/torso/arms still, pivot ONLY the head
        this.neckRangeUniform.value.set(minY + height * 0.72, minY + height * 0.82);
        this.pivUniform.value.set(0, minY + height * 0.76, -0.02);
        this.useShoulderMaskUniform.value = 1.0;
        this.shoulderXUniform.value = _size.x * 0.24;
      } else if (aspect >= 1.15) {
        // Character bust (chest + shoulders + neck + head): keep body/pauldrons still, pivot neck and head
        this.neckRangeUniform.value.set(minY + height * 0.36, minY + height * 0.56);
        this.pivUniform.value.set(0, minY + height * 0.44, -0.03);
        this.useShoulderMaskUniform.value = 1.0;
        this.shoulderXUniform.value = _size.x * 0.25;
      } else {
        // Head / mask / helmet bust: anchor collar base still & pivot head cleanly
        this.neckRangeUniform.value.set(minY + height * 0.04, minY + height * 0.22);
        this.pivUniform.value.set(0, minY + height * 0.14, -0.02);
        this.useShoulderMaskUniform.value = 0.0;
      }
    }

    const useRigNorm = this.presetKind === "custom" || this.presetKind === "frose";
    model.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.frustumCulled = false;
        if (isRawObj && obj.geometry) {
          obj.geometry.computeVertexNormals();
        }
        const isStaticBodyPart = /^(HighCollar|TorsoShoulders|ChestGem)$/i.test(obj.name);
        const meshToRig = useRigNorm ? obj.matrixWorld.clone() : undefined;
        const rigToMesh = meshToRig ? meshToRig.clone().invert() : undefined;
        const colorAttr = obj.geometry?.attributes?.color;
        if (this.presetKind === "sculpt" && colorAttr && !obj.userData.__srgbConverted) {
          const tmpColor = new THREE.Color();
          for (let i = 0; i < colorAttr.count; i++) {
            tmpColor.setRGB(
              colorAttr.getX(i),
              colorAttr.getY(i),
              colorAttr.getZ(i),
              THREE.SRGBColorSpace
            );
            colorAttr.setXYZ(i, tmpColor.r, tmpColor.g, tmpColor.b);
          }
          colorAttr.needsUpdate = true;
          obj.userData.__srgbConverted = true;
        }
        const hasVertexColors = Boolean(colorAttr);
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const clonedMats: THREE.Material[] = [];
        mats.forEach((m) => {
          if (!m) return;
          let mat: THREE.Material;
          if (this.isSculptlyAppearance) {
            mat = new THREE.MeshPhysicalMaterial({
              color: 0xffffff,
              vertexColors: false,
              roughness: 0.42,
              metalness: 0.06,
              clearcoat: 0.45,
              clearcoatRoughness: 0.22,
            });
            m.dispose();
          } else {
            mat = useRigNorm ? m.clone() : m;
            if (hasVertexColors && "vertexColors" in mat) {
              (mat as THREE.MeshStandardMaterial).vertexColors = true;
              mat.needsUpdate = true;
            }
            if (mat instanceof THREE.MeshStandardMaterial && mat.map) {
              mat.map.colorSpace = THREE.SRGBColorSpace;
              mat.map.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
              mat.map.needsUpdate = true;
            } else if ("map" in mat && mat.map instanceof THREE.Texture) {
              mat.map.colorSpace = THREE.SRGBColorSpace;
              mat.map.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
              mat.map.needsUpdate = true;
            }
          }
          if (!isStaticBodyPart) {
            this.patchHeadShader(mat, meshToRig, rigToMesh);
          } else if (mat instanceof THREE.MeshStandardMaterial) {
            this.rageTargets.push({
              mat,
              baseColor: mat.color.clone(),
              baseEmissive: mat.emissive.clone(),
              baseEmissiveIntensity: mat.emissiveIntensity,
            });
          }
          clonedMats.push(mat);
        });
        if ((useRigNorm || this.isSculptlyAppearance) && clonedMats.length > 0) {
          obj.material = Array.isArray(obj.material) ? clonedMats : clonedMats[0];
        }
      }
    });

    const d =
      Math.max(_size.x, _size.y, _size.z) /
      (2 * Math.tan((this.camera.fov * Math.PI) / 360)) *
      1.5;
    this.camera.position.set(0, d * 0.05, d * 1.15);
    this.camera.lookAt(0, 0, 0);

    // Anchor coordinates on front face in case user enables webcam face cutouts
    if (this.isSculptlyAppearance) {
      this.leftEyeLocal.set(-0.118, 0.201, 0.325);
      this.rightEyeLocal.set(0.118, 0.201, 0.325);
      this.mouthLocal.set(0, 0.123, 0.345);
      this.fullFaceLocal.set(0, 0.180, 0.350);
    } else if (this.presetKind === "frose") {
      this.leftEyeLocal.set(-0.153, 0.566, 0.34);
      this.rightEyeLocal.set(0.153, 0.566, 0.34);
      this.mouthLocal.set(0, 0.295, 0.34);
      this.fullFaceLocal.set(0, 0.44, 0.34);
    } else if (this.presetKind === "custom") {
      const zFront = _size.z * 0.46;
      const headCenterY =
        _box.min.y +
        _size.y * (_size.y / Math.max(_size.x, 0.001) >= 1.85 ? 0.87 : 0.72);
      this.leftEyeLocal.set(-_size.x * 0.12, headCenterY + _size.y * 0.05, zFront);
      this.rightEyeLocal.set(_size.x * 0.12, headCenterY + _size.y * 0.05, zFront);
      this.mouthLocal.set(0, headCenterY - _size.y * 0.08, zFront);
      this.fullFaceLocal.set(0, headCenterY, zFront);
    } else {
      const zFront = _size.z * 0.48;
      this.leftEyeLocal.set(-_size.x * 0.13, _size.y * 0.07, zFront);
      this.rightEyeLocal.set(_size.x * 0.13, _size.y * 0.07, zFront);
      this.mouthLocal.set(0, -_size.y * 0.1, zFront);
      this.fullFaceLocal.set(0, 0, zFront);
    }

    this.loaded = true;
    this.loadError = null;
  }

  private async loadFromUrl(url: string) {
    try {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(url);
      this.attachModel(gltf.scene, false);
    } catch (err) {
      this.loadError = err instanceof Error ? err.message : "Failed to load 3D avatar model.";
    }
  }

  private async loadFromUploaded(uploaded: Uploaded3DModelAsset) {
    try {
      if (uploaded.format === "glb" && uploaded.buffer) {
        const loader = new GLTFLoader();
        try {
          const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
            loader.parse(uploaded.buffer!, "", resolve, reject);
          });
          this.attachModel(gltf.scene, false);
          return;
        } catch {
          // fall through to fallback
        }
      } else if (uploaded.format === "obj" && uploaded.text) {
        const loader = new OBJLoader();
        try {
          const obj = loader.parse(uploaded.text);
          const isSculptly = /Exported by Sculptly/i.test(uploaded.text);
          let hasMeshes = false;
          obj.traverse((child) => {
            if (child instanceof THREE.Mesh) {
              hasMeshes = true;
              let useVertexColors = false;
              if (child.geometry) {
                child.geometry.computeBoundingBox();
                const bb = child.geometry.boundingBox;
                if (bb) {
                  const dy = bb.max.y - bb.min.y;
                  const dz = bb.max.z - bb.min.z;
                  if (isSculptly || (dz > dy * 1.35 && bb.min.z >= -1e-3)) {
                    child.geometry.rotateX(-Math.PI * 0.5);
                  }
                }
                child.geometry.computeVertexNormals();
                child.geometry.computeBoundingBox();

                if (child.geometry.attributes.color) {
                  useVertexColors = true;
                } else if (isSculptly && child.geometry.attributes.position && child.geometry.boundingBox) {
                  const pos = child.geometry.attributes.position;
                  const norm = child.geometry.attributes.normal;
                  const minY = child.geometry.boundingBox.min.y;
                  const height = Math.max(child.geometry.boundingBox.max.y - minY, 0.001);
                  const colors = new Float32Array(pos.count * 3);
                  const tmpColor = new THREE.Color();
                  for (let i = 0; i < pos.count; i++) {
                    const y = pos.getY(i);
                    const t = THREE.MathUtils.clamp((y - minY) / height, 0, 1);
                    const blend = THREE.MathUtils.smoothstep(t, 0.4, 0.5);
                    const shade = norm
                      ? THREE.MathUtils.clamp(0.92 + norm.getY(i) * 0.08 + Math.max(0, norm.getZ(i)) * 0.05, 0.88, 1.09)
                      : 1.0;
                    const r = THREE.MathUtils.clamp(THREE.MathUtils.lerp(0.177, 0.759, blend) * shade, 0, 1);
                    const g = THREE.MathUtils.clamp(THREE.MathUtils.lerp(0.213, 0.715, blend) * shade, 0, 1);
                    const b = THREE.MathUtils.clamp(THREE.MathUtils.lerp(0.266, 0.671, blend) * shade, 0, 1);
                    tmpColor.setRGB(r, g, b, THREE.SRGBColorSpace);
                    colors[i * 3] = tmpColor.r;
                    colors[i * 3 + 1] = tmpColor.g;
                    colors[i * 3 + 2] = tmpColor.b;
                  }
                  child.geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
                  useVertexColors = true;
                }
              }
              child.material = new THREE.MeshPhysicalMaterial({
                color: useVertexColors ? 0xffffff : 0xd8cfc4,
                vertexColors: useVertexColors,
                roughness: 0.48,
                metalness: 0.08,
                clearcoat: 0.18,
                clearcoatRoughness: 0.4,
              });
            }
          });
          if (hasMeshes) {
            this.isSculptlyAppearance = isSculptly;
            this.pivUniform.value.set(0, 0.03, -0.02);
            this.neckRangeUniform.value.set(-0.04, 0.14);
            this.useShoulderMaskUniform.value = 0.0;
            this.customFaceTintHex = isSculptly ? "#7cc8ff" : "#d8cfc4";
            this.attachModel(obj, true);
            return;
          }
        } catch {
          // fall through to fallback
        }
      }

      // Fallback clean 3D character head/bust so viewer never fails
      const fallbackGroup = new THREE.Group();
      const headMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.5, 24, 20),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45, metalness: 0.1 })
      );
      headMesh.position.set(0, 0.2, 0);
      fallbackGroup.add(headMesh);

      const torsoMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.25, 0.7, 18),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.2 })
      );
      torsoMesh.position.set(0, -0.4, 0);
      fallbackGroup.add(torsoMesh);

      this.attachModel(fallbackGroup, true);
    } catch {
      const fallbackGroup = new THREE.Group();
      const headMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.5, 24, 20),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45 })
      );
      fallbackGroup.add(headMesh);
      this.attachModel(fallbackGroup, true);
    }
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
    cutoutMode?: string;
  }): ProjectedFaceAnchors {
    const { timeSec, posX, posY, yaw, pitch, roll, squashX, squashY, accessories, cutoutMode } = params;
    this.paintEyesUniform.value = !cutoutMode || cutoutMode === "native" ? 1.0 : 0.0;

    if (!this.useBatMotion && (this.presetKind === "custom" || this.presetKind === "frose")) {
      // Keep uploaded / sculpted body completely STILL while head shader uHR pivots ONLY the head
      this.rootGroup.position.set(0, 0, 0);
      this.rootGroup.rotation.set(0, 0, 0);
      this.rootGroup.scale.set(1, 1, 1);
    } else {
      // Subtle torso sway + squash while keeping shoulders grounded and driving neck/head shader rotation
      this.rootGroup.position.set(posX * 0.28, posY * 0.22, 0);
      this.rootGroup.rotation.set(pitch * 0.14, yaw * 0.16, roll * 0.18);
      this.rootGroup.scale.set(squashX, squashY, squashX);
    }

    // Drive head-tracking vertex shader uHR in YXZ order (matching Head Tracking 3D Viewer)
    const clampedYaw = THREE.MathUtils.clamp(yaw, -1.15, 1.15);
    const clampedPitch = THREE.MathUtils.clamp(pitch, -0.68, 0.68);
    const clampedRoll = THREE.MathUtils.clamp(roll, -0.6, 0.6);
    _euler.set(clampedPitch, clampedYaw, clampedRoll, "YXZ");
    _mat4.makeRotationFromEuler(_euler);
    this.hrUniform.value.setFromMatrix4(_mat4);

    // Optional Rage FX tint only if toggled
    for (const target of this.rageTargets) {
      if (accessories.rageMode) {
        target.mat.color.copy(target.baseColor).lerp(_rageTint, 0.35);
        target.mat.emissive.setHex(0x991b1b);
        target.mat.emissiveIntensity = 0.28 + Math.sin(timeSec * 14) * 0.1;
      } else {
        target.mat.color.copy(target.baseColor);
        target.mat.emissive.copy(target.baseEmissive);
        target.mat.emissiveIntensity = target.baseEmissiveIntensity;
      }
    }

    this.rootGroup.updateMatrixWorld(true);
    if (!this.contextLost) {
      this.renderer.render(this.scene, this.camera);
    }

    const project = (localPt: THREE.Vector3) => {
      // Transform anchor by head rotation around PIV just like the vertex shader
      _projVec.copy(localPt).sub(this.pivUniform.value).applyMatrix3(this.hrUniform.value).add(this.pivUniform.value);
      _projVec.applyMatrix4(this.rootGroup.matrixWorld);
      _projVec.project(this.camera);
      return {
        x: (_projVec.x * 0.5 + 0.5) * this.width,
        y: (-_projVec.y * 0.5 + 0.5) * this.height,
        visible: this.loaded && _projVec.z < 1 && Math.abs(yaw) < 1.15,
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
      scale: Math.max(0.35, eyeSpan / 118),
      roll,
      yaw,
      pitch,
      faceTintHex: this.customFaceTintHex,
    };
  }

  dispose() {
    this.canvas.removeEventListener("webglcontextlost", this.onContextLost, false);
    this.canvas.removeEventListener("webglcontextrestored", this.onContextRestored, false);
    this.envRT.dispose();
    if (this.modelGroup) {
      this.modelGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (!m) return;
            disposeMaterialTextures(m);
            m.dispose();
          });
        }
      });
    }
    this.renderer.dispose();
  }
}
