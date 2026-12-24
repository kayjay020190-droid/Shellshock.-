import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

let cachedIsSoftwareGl: boolean | null = null;

/**
 * Probes WebGL2 at most once per page load and caches the result so creating
 * or switching 3D rigs never churns throwaway WebGL contexts (critical on mobile).
 */
export function isSoftwareWebGL(): boolean {
  if (cachedIsSoftwareGl !== null) return cachedIsSoftwareGl;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (!gl) {
      cachedIsSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    cachedIsSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    cachedIsSoftwareGl = true;
  }
  return cachedIsSoftwareGl;
}

/**
 * Detects phones/tablets or low-memory devices so we can reduce VRAM pressure
 * (disable MSAA, use smaller offscreen WebGL backing buffer, powerPreference default).
 */
export function isMobileOrLowMemDevice(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isMobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const lowMem = typeof mem === "number" && mem <= 4;
  return isMobileUa || lowMem;
}

/**
 * Generates the studio PMREM environment map and immediately disposes both
 * the temporary RoomEnvironment scene and the PMREMGenerator to prevent GPU leaks.
 */
export function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  try {
    return pmrem.fromScene(roomEnv, 0.04);
  } finally {
    roomEnv.dispose();
    pmrem.dispose();
  }
}

const TEXTURE_SLOTS = [
  "map",
  "normalMap",
  "roughnessMap",
  "metalnessMap",
  "bumpMap",
  "emissiveMap",
  "aoMap",
  "alphaMap",
] as const;

export function disposeMaterialTextures(mat: THREE.Material | null | undefined): void {
  if (!mat) return;
  const rec = mat as unknown as Record<string, unknown>;
  for (const key of TEXTURE_SLOTS) {
    const tex = rec[key];
    if (tex && tex instanceof THREE.Texture) {
      tex.dispose();
    }
  }
}

export function disposeThreeRenderer(
  renderer: THREE.WebGLRenderer | null | undefined,
  canvas?: HTMLCanvasElement | null
): void {
  try {
    const gl = renderer?.getContext?.() ?? (canvas?.getContext("webgl2") || canvas?.getContext("webgl"));
    renderer?.dispose();
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    // ignore context-already-lost errors
  }
}
