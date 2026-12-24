import type { ImageAvatarConfig } from "../types/studio";

export const AVATAR_PRESETS: ImageAvatarConfig[] = [
  {
    src: "/assets/aistudio/Screenshot_20261216_173716_d0bfea42.jpg",
    label: "Cosmic Warrior",
    removeBackdrop: true,
    backdropThreshold: 58,
    maskStaticFace: true,
    tintColor: "#0ea5e9",
    scale: 1.0,
    leftEyeX: -0.13,
    rightEyeX: 0.15,
    eyeY: 0.122,
    mouthY: 0.275,
  },
  {
    src: "/assets/zenofrost-cutout.png",
    label: "ZenoFrost (Cutout)",
    removeBackdrop: false,
    backdropThreshold: 58,
    maskStaticFace: true,
    tintColor: "#7c3aed",
    scale: 1.0,
    leftEyeX: -0.08,
    rightEyeX: 0.085,
    eyeY: -0.291,
    mouthY: -0.15,
  },
];
