import JSZip from 'jszip';
import type {
  AI3DAvatarSpec,
  AccessoriesState,
  BackgroundMode,
  CutoutConfig,
  PhysicsConfig,
  RigMode,
  Uploaded3DModelAsset,
  VoiceFxMode,
} from '../types/studio';
import { isValidAiAvatarSpec } from './savedAvatarsStore';

export interface ShellCastBundleManifest {
  format: 'shellcast-avatar-bundle';
  version: 1;
  exportedAt: string;
  name: string;
  rigMode: RigMode;
  avatarSpec?: AI3DAvatarSpec;
  uploadedModelFile?: {
    filename: string;
    format: 'glb' | 'obj';
    originalName: string;
  };
  studioSettings: {
    backgroundMode: BackgroundMode;
    voiceFx: VoiceFxMode;
    cutout: CutoutConfig;
    physics: PhysicsConfig;
    accessories: AccessoriesState;
  };
}

export interface ExportBundleInput {
  name: string;
  rigMode: RigMode;
  avatarSpec?: AI3DAvatarSpec | null;
  uploadedModel?: Uploaded3DModelAsset | null;
  backgroundMode: BackgroundMode;
  voiceFx: VoiceFxMode;
  cutout: CutoutConfig;
  physics: PhysicsConfig;
  accessories: AccessoriesState;
  previewDataUrl?: string | null;
}

export interface ImportedBundleResult {
  manifest: ShellCastBundleManifest;
  uploadedModel?: Uploaded3DModelAsset;
}

function slugify(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'shellcast-avatar';
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const base64 = dataUrl.slice(commaIdx + 1);
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export async function exportAvatarBundleZip(input: ExportBundleInput): Promise<string> {
  const zip = new JSZip();
  const slug = slugify(input.name);
  const manifest: ShellCastBundleManifest = {
    format: 'shellcast-avatar-bundle',
    version: 1,
    exportedAt: new Date().toISOString(),
    name: input.name,
    rigMode: input.rigMode,
    avatarSpec: input.avatarSpec ?? undefined,
    studioSettings: {
      backgroundMode: input.backgroundMode,
      voiceFx: input.voiceFx,
      cutout: input.cutout,
      physics: input.physics,
      accessories: input.accessories,
    },
  };

  if (input.uploadedModel) {
    const ext = input.uploadedModel.format === 'obj' ? 'obj' : 'glb';
    const filename = `model.${ext}`;
    if (input.uploadedModel.buffer && ext === 'glb') {
      zip.file(filename, input.uploadedModel.buffer);
      manifest.uploadedModelFile = {
        filename,
        format: 'glb',
        originalName: input.uploadedModel.name,
      };
    } else if (input.uploadedModel.text && ext === 'obj') {
      zip.file(filename, input.uploadedModel.text);
      manifest.uploadedModelFile = {
        filename,
        format: 'obj',
        originalName: input.uploadedModel.name,
      };
    }
  }

  if (input.avatarSpec) {
    zip.file('avatar-spec.json', JSON.stringify(input.avatarSpec, null, 2));
  }

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));

  zip.file(
    'obs-scene-config.json',
    JSON.stringify(
      {
        app: 'ShellCast Studio',
        bundleName: input.name,
        recommendedUrlParams: '?obs=1&mic=1',
        backgroundMode: input.backgroundMode,
        canvasResolution: '1280x720',
        chromaHint:
          input.backgroundMode === 'chroma-green'
            ? 'Add a Chroma Key filter (#00D14F) in OBS Studio.'
            : input.backgroundMode === 'chroma-magenta'
              ? 'Add a Chroma Key filter (#D900D9) in OBS Studio.'
              : 'Enable alpha transparency or crop directly in OBS Browser Source.',
      },
      null,
      2
    )
  );

  zip.file(
    'README.txt',
    [
      `ShellCast Studio Avatar Bundle — ${input.name}`,
      '================================================',
      '',
      'Contents:',
      '- manifest.json         Full rig, physics, cutout, and accessory configuration',
      input.avatarSpec ? '- avatar-spec.json      Standalone AI WebGL avatar spec' : null,
      manifest.uploadedModelFile
        ? `- ${manifest.uploadedModelFile.filename.padEnd(22)} Attached 3D model (${manifest.uploadedModelFile.originalName})`
        : null,
      '- obs-scene-config.json Recommended OBS Browser Source parameters',
      input.previewDataUrl ? '- preview.png           Stage snapshot captured at export time' : null,
      '',
      'How to import:',
      'Open ShellCast Studio, click Upload Avatar, and select this .zip bundle.',
      'Your avatar, 3D model, cutout calibration, spring physics, and props restore instantly.',
    ]
      .filter(Boolean)
      .join('\n')
  );

  if (input.previewDataUrl) {
    const pngBytes = dataUrlToUint8Array(input.previewDataUrl);
    if (pngBytes) {
      zip.file('preview.png', pngBytes);
    }
  }

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const filename = `${slug}-shellcast-bundle.zip`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return filename;
}

export async function importAvatarBundleZip(file: File): Promise<ImportedBundleResult> {
  const zip = await JSZip.loadAsync(file);
  const manifestFile = zip.file('manifest.json');
  const specOnlyFile = zip.file('avatar-spec.json');

  let manifest: ShellCastBundleManifest | null = null;
  if (manifestFile) {
    const raw = await manifestFile.async('string');
    const parsed = JSON.parse(raw) as Partial<ShellCastBundleManifest>;
    if (parsed && parsed.studioSettings && typeof parsed.rigMode === 'string') {
      manifest = {
        format: 'shellcast-avatar-bundle',
        version: 1,
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
        name: typeof parsed.name === 'string' && parsed.name ? parsed.name : file.name.replace(/\.zip$/i, ''),
        rigMode: parsed.rigMode as RigMode,
        avatarSpec: isValidAiAvatarSpec(parsed.avatarSpec) ? parsed.avatarSpec : undefined,
        uploadedModelFile: parsed.uploadedModelFile,
        studioSettings: parsed.studioSettings,
      };
    }
  } else if (specOnlyFile) {
    const raw = await specOnlyFile.async('string');
    const parsed = JSON.parse(raw);
    if (isValidAiAvatarSpec(parsed)) {
      manifest = {
        format: 'shellcast-avatar-bundle',
        version: 1,
        exportedAt: new Date().toISOString(),
        name: parsed.name,
        rigMode: '3d-custom',
        avatarSpec: parsed,
        studioSettings: {
          backgroundMode: 'studio',
          voiceFx: 'off',
          cutout: {
            mode: 'native',
            eyeScale: 1,
            eyeWidth: 1,
            eyeHeight: 1,
            eyeSpacing: 1,
            eyeYOffset: 0,
            mouthScale: 1,
            mouthWidth: 1,
            mouthHeight: 1,
            mouthYOffset: 0,
            feather: 0.22,
            shellTintBlend: 0.14,
            contrast: 1.05,
            mirrorSource: true,
            lockEyes: true,
          },
          physics: {
            stiffness: 130,
            damping: 12,
            wobbleAmount: 1,
            micBounce: 1,
            idleFloat: 0.65,
          },
          accessories: {
            helmet: false,
            headset: false,
            shades: false,
            cowboyHat: false,
            rageMode: false,
            sweatDrops: false,
          },
        },
      };
    }
  }

  if (!manifest) {
    throw new Error('This archive does not contain a valid ShellCast manifest.json or avatar-spec.json.');
  }

  let uploadedModel: Uploaded3DModelAsset | undefined;
  if (manifest.uploadedModelFile?.filename) {
    const modelEntry = zip.file(manifest.uploadedModelFile.filename);
    if (modelEntry) {
      const id = `bundle_model_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      if (manifest.uploadedModelFile.format === 'obj') {
        const text = await modelEntry.async('string');
        uploadedModel = {
          id,
          name: manifest.uploadedModelFile.originalName || manifest.uploadedModelFile.filename,
          format: 'obj',
          text,
          savedAt: Date.now(),
        };
      } else {
        const buffer = await modelEntry.async('arraybuffer');
        uploadedModel = {
          id,
          name: manifest.uploadedModelFile.originalName || manifest.uploadedModelFile.filename,
          format: 'glb',
          buffer,
          savedAt: Date.now(),
        };
      }
    }
  }

  return { manifest, uploadedModel };
}
