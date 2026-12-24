import { useEffect, useRef, useState } from 'react';
import {
  CatRig3D,
  Custom3DAvatarRig,
  DogRig3D,
  DriverRig3D,
  FrostRig3D,
  SaiyanRig3D,
  TacticalRig3D,
} from '../engine/multi3dAvatars';
import { FrostWarriorFullRig3D } from '../engine/warriorFullRig3d';
import { ObsidianFullRig3D } from '../engine/obsidianFullRig3d';
import { ExternalModelRig3D } from '../engine/externalModelRig3d';
import type { AI3DAvatarSpec, AccessoriesState } from '../types/studio';

export type PresetAvatarId =
  | 'warrior'
  | 'obsidian'
  | 'sculpt'
  | 'saiyan'
  | 'dog'
  | 'cat'
  | 'frost'
  | 'tactical'
  | 'driver';

type AnyRig =
  | FrostWarriorFullRig3D
  | ObsidianFullRig3D
  | ExternalModelRig3D
  | Custom3DAvatarRig
  | DogRig3D
  | CatRig3D
  | SaiyanRig3D
  | FrostRig3D
  | TacticalRig3D
  | DriverRig3D;

const NO_ACCESSORIES: AccessoriesState = {
  helmet: false,
  headset: false,
  shades: false,
  cowboyHat: false,
  rageMode: false,
  sweatDrops: false,
};

interface LiveAvatarPreviewProps {
  spec?: AI3DAvatarSpec | null;
  preset?: PresetAvatarId;
  mode?: 'live' | 'snapshot';
  width?: number;
  height?: number;
  className?: string;
  accessories?: Partial<AccessoriesState>;
  interactive?: boolean;
  yawOffset?: number;
  bgGradient?: string;
}

let snapshotQueue: Promise<void> = Promise.resolve();

function enqueueSnapshot<T>(task: () => T): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    snapshotQueue = snapshotQueue
      .catch(() => {})
      .then(async () => {
        await new Promise<void>((r) => window.requestAnimationFrame(() => r()));
        try {
          resolve(task());
        } catch (err) {
          reject(err);
        }
      });
  });
}

function createRig(
  spec: AI3DAvatarSpec | null | undefined,
  preset: PresetAvatarId | undefined,
  width: number,
  height: number
): AnyRig {
  if (spec) {
    return new Custom3DAvatarRig(spec, width, height);
  }
  switch (preset) {
    case 'saiyan':
      return new SaiyanRig3D(width, height);
    case 'dog':
      return new DogRig3D(width, height);
    case 'cat':
      return new CatRig3D(width, height);
    case 'frost':
      return new FrostRig3D(width, height);
    case 'tactical':
      return new TacticalRig3D(width, height);
    case 'driver':
      return new DriverRig3D(width, height);
    case 'obsidian':
      return new ObsidianFullRig3D(width, height);
    case 'sculpt':
      return new ExternalModelRig3D(
        { id: '3d-sculpt', url: '/assets/sculpt-avatar.glb' },
        width,
        height
      );
    case 'warrior':
    default:
      return new FrostWarriorFullRig3D(width, height);
  }
}

export function LiveAvatarPreview({
  spec,
  preset = 'warrior',
  mode = 'snapshot',
  width = 480,
  height = 320,
  className = '',
  accessories,
  interactive = false,
  yawOffset = 0.22,
  bgGradient,
}: LiveAvatarPreviewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const specKey = spec
    ? [
        spec.id,
        spec.headShape,
        spec.textureStyle,
        spec.primaryColor,
        spec.secondaryColor,
        spec.accentColor,
        spec.crownColor,
        spec.armorColor,
        spec.earStyle,
        spec.crownStyle,
        spec.faceGear,
        spec.shoulderStyle,
        spec.metalness,
        spec.roughness,
      ].join('|')
    : `preset:${preset}`;

  const mergedAcc: AccessoriesState = {
    ...NO_ACCESSORIES,
    ...accessories,
  };
  const accKey = `${mergedAcc.helmet}-${mergedAcc.headset}-${mergedAcc.shades}-${mergedAcc.cowboyHat}-${mergedAcc.rageMode}-${mergedAcc.sweatDrops}`;

  useEffect(() => {
    setFailed(false);
    setSnapshotUrl(null);

    let rig: AnyRig | null = null;
    let rafId = 0;
    let cancelled = false;

    const releaseRig = (target: AnyRig | null) => {
      if (!target) return;
      try {
        const gl =
          target.canvas.getContext('webgl2') || target.canvas.getContext('webgl');
        target.dispose();
        gl?.getExtension('WEBGL_lose_context')?.loseContext();
      } catch {
        // ignore if unsupported or already lost
      }
    };

    if (mode === 'snapshot') {
      void enqueueSnapshot(() => {
        if (cancelled) return;
        let snapRig: AnyRig | null = null;
        try {
          snapRig = createRig(spec, preset, width, height);
          snapRig.renderFrame({
            timeSec: 0.4,
            posX: 0,
            posY: 0,
            yaw: yawOffset,
            pitch: -0.04,
            roll: 0.02,
            squashX: 1,
            squashY: 1,
            accessories: mergedAcc,
          });
          if (!cancelled) {
            setSnapshotUrl(snapRig.canvas.toDataURL('image/png'));
          }
        } catch {
          if (!cancelled) setFailed(true);
        } finally {
          releaseRig(snapRig);
        }
      });
      return () => {
        cancelled = true;
      };
    }

    try {
      rig = createRig(spec, preset, width, height);
    } catch {
      setFailed(true);
      return;
    }

    const host = containerRef.current;
    if (!host) {
      releaseRig(rig);
      return;
    }

    const canvas = rig.canvas;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (!cancelled) setFailed(true);
    };
    canvas.addEventListener('webglcontextlost', onContextLost, false);
    canvas.className = 'w-full h-full object-contain block';
    host.innerHTML = '';
    host.appendChild(canvas);

    const startTime = performance.now();
    const tick = (now: number) => {
      if (!rig || cancelled) return;
      if (document.hidden) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      const t = (now - startTime) * 0.001;
      const targetYaw = interactive
        ? pointerRef.current.x * 0.55 + Math.sin(t * 0.8) * 0.14
        : yawOffset + Math.sin(t * 0.9) * 0.24;
      const targetPitch = interactive
        ? pointerRef.current.y * 0.25 + Math.sin(t * 1.1) * 0.04
        : Math.sin(t * 1.2) * 0.05;

      try {
        rig.renderFrame({
          timeSec: t,
          posX: 0,
          posY: Math.sin(t * 1.8) * 0.06,
          yaw: targetYaw,
          pitch: targetPitch,
          roll: Math.sin(t * 0.7) * 0.04,
          squashX: 1,
          squashY: 1,
          accessories: mergedAcc,
        });
      } catch {
        setFailed(true);
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      canvas.removeEventListener('webglcontextlost', onContextLost, false);
      releaseRig(rig);
      rig = null;
      if (host) host.innerHTML = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specKey, preset, mode, width, height, interactive, yawOffset, accKey]);

  const fallbackBg =
    bgGradient ||
    (spec
      ? `radial-gradient(circle at 50% 35%, ${spec.accentColor}33, ${spec.secondaryColor} 70%, #0b0e14)`
      : 'radial-gradient(circle at 50% 35%, rgba(245,158,11,0.22), #121722 70%, #0b0e14)');

  if (failed) {
    const primary = spec?.primaryColor || '#475569';
    const accent = spec?.accentColor || '#f59e0b';
    return (
      <div
        className={`flex items-center justify-center ${className}`}
        style={{ background: fallbackBg }}
      >
        <svg viewBox="0 0 120 120" className="w-2/3 h-2/3" aria-hidden="true">
          <ellipse cx="60" cy="48" rx="26" ry="30" fill={primary} stroke={accent} strokeWidth="2.5" />
          <path d="M22 108c4-24 22-34 38-34s34 10 38 34" fill={primary} opacity="0.85" />
          <circle cx="50" cy="45" r="3.5" fill={accent} />
          <circle cx="70" cy="45" r="3.5" fill={accent} />
        </svg>
      </div>
    );
  }

  if (mode === 'snapshot') {
    return (
      <div
        className={`flex items-center justify-center overflow-hidden ${className}`}
        style={{ background: fallbackBg }}
      >
        {snapshotUrl ? (
          <img
            src={snapshotUrl}
            alt={spec?.name || `${preset} 3D avatar`}
            className="w-full h-full object-contain block"
          />
        ) : (
          <div className="w-8 h-8 rounded-full border-2 border-amber-500/30 border-t-amber-400 animate-spin" />
        )}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onMouseMove={(e) => {
        if (!interactive) return;
        const rect = e.currentTarget.getBoundingClientRect();
        pointerRef.current.x = ((e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 2;
        pointerRef.current.y = ((e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 1.6;
      }}
      onMouseLeave={() => {
        pointerRef.current.x = 0;
        pointerRef.current.y = 0;
      }}
      className={`overflow-hidden ${className}`}
      style={{ background: fallbackBg }}
    />
  );
}
