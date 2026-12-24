export type SourceMode = "demo" | "webcam";
export type RigMode =
  | "image-rig"
  | "3d-warrior"
  | "3d-bat"
  | "3d-sculpt"
  | "3d-knight"
  | "3d-obsidian"
  | "3d-frose"
  | "3d-zenofrost"
  | "3d-uploaded"
  | "3d-peanut"
  | "3d-dog"
  | "3d-cat"
  | "3d-saiyan"
  | "3d-frost"
  | "3d-tactical"
  | "3d-driver"
  | "3d-custom"
  | "svg-rig";

export interface Uploaded3DModelAsset {
  id: string;
  name: string;
  format: "glb" | "obj";
  buffer?: ArrayBuffer;
  text?: string;
  savedAt?: number;
}

export type BackgroundMode = "studio" | "chroma-green" | "chroma-magenta" | "transparent";
export type CutoutMode = "native" | "eyes-mouth" | "eyes-only" | "full-face";
export type VoiceFxMode = "off" | "radio" | "peanut" | "bass";
export type DemoMood = "chatting" | "hyped" | "shocked" | "squinting";

export interface AI3DAvatarSpec {
  id: string;
  name: string;
  subtitle: string;
  headShape: "peanut" | "canine" | "feline" | "warrior" | "alien" | "tactical" | "racer";
  textureStyle: "fur" | "skin" | "bio-armor" | "carbon" | "tactical" | "metallic" | "roasted";
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  crownColor: string;
  armorColor: string;
  earStyle: "none" | "dog-perked" | "dog-floppy" | "cat" | "human" | "horns" | "comms";
  crownStyle: "none" | "saiyan-spikes" | "bio-gem" | "fast-helmet" | "f1-aero" | "mohawk" | "crown";
  faceGear: "none" | "dog-snout" | "cat-snout" | "scouter" | "skull-mask" | "nvg-up" | "visor-up";
  shoulderStyle: "none" | "fur-collar" | "bell-collar" | "saiyan-armor" | "bio-armor" | "plate-carrier" | "racing-hans";
  metalness: number;
  roughness: number;
  faceTintHex: string;
  savedAt?: number;
  linkedUploadedModelId?: string;
}

export interface FaceRegionBox {
  /** Normalized 0..1 center X in source frame */
  cx: number;
  /** Normalized 0..1 center Y in source frame */
  cy: number;
  /** Normalized 0..1 width in source frame */
  w: number;
  /** Normalized 0..1 height in source frame */
  h: number;
}

export interface FaceTrackingFrame {
  detected: boolean;
  trackingEngine: "mediapipe" | "manual" | "demo";
  yaw: number;   // radians, left/right turn
  pitch: number; // radians, up/down nod
  roll: number;  // radians, head tilt
  headX: number; // -1..1 normalized center offset
  headY: number; // -1..1 normalized center offset
  mouthOpen: number; // 0..1
  leftEye: FaceRegionBox;
  rightEye: FaceRegionBox;
  mouth: FaceRegionBox;
  fullFace: FaceRegionBox;
}

export interface AccessoriesState {
  helmet: boolean;
  headset: boolean;
  shades: boolean;
  cowboyHat: boolean;
  rageMode: boolean;
  sweatDrops: boolean;
}

export interface CutoutConfig {
  mode: CutoutMode;
  eyeScale: number;      // 0.35..2.50
  eyeWidth: number;      // 0.40..2.20
  eyeHeight: number;     // 0.40..2.20
  eyeSpacing: number;    // 0.45..1.75
  eyeYOffset: number;    // -0.30..0.30
  mouthScale: number;    // 0.35..2.50
  mouthWidth: number;    // 0.40..2.20
  mouthHeight: number;   // 0.40..2.20
  mouthYOffset: number;  // -0.30..0.30
  feather: number;       // 0.05..0.45
  shellTintBlend: number; // 0..0.65 tone blend over skin
  contrast: number;      // 0.8..1.5
  mirrorSource: boolean;
  lockEyes: boolean;
}

export interface CutoutRect {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  visible: boolean;
}

export interface StageCutoutLayout {
  leftEye: CutoutRect;
  rightEye: CutoutRect;
  mouth: CutoutRect;
  fullFace: CutoutRect;
}

export interface ImageAvatarConfig {
  src: string;
  label: string;
  removeBackdrop: boolean;
  backdropThreshold: number; // 15..95
  maskStaticFace: boolean;
  tintColor: string;
  scale: number;             // 0.6..1.4
  leftEyeX: number;          // normalized -0.4..0
  rightEyeX: number;         // normalized 0..0.4
  eyeY: number;              // normalized -0.3..0.3
  mouthY: number;            // normalized -0.1..0.45
}

export interface PhysicsConfig {
  stiffness: number;     // 40..240
  damping: number;       // 4..22
  wobbleAmount: number;  // 0..2.0
  micBounce: number;     // 0..2.0
  idleFloat: number;     // 0..1.5
}

export interface SvgLayerInfo {
  index: number;
  id: string;
  label: string;
  visible: boolean;
  fill: string;
  stroke: string;
}

export interface SvgTextInfo {
  index: number;
  id: string;
  content: string;
}

export interface SvgRigPreset {
  id: string;
  name: string;
  subtitle: string;
  svg: string;
  defaultCutoutOffset?: { x: number; y: number; scale: number };
}
