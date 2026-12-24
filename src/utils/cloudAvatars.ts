import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { AI3DAvatarSpec, BackgroundMode, CutoutMode, RigMode, VoiceFxMode } from '../types/studio';

export interface CloudScenePreset {
  id: string;
  name: string;
  rigMode: RigMode;
  backgroundMode: BackgroundMode;
  cutoutMode: CutoutMode;
  voiceFx: VoiceFxMode;
  activeAvatarId?: string;
  updatedAt?: number;
}

const VALID_HEAD_SHAPES = new Set([
  'peanut',
  'canine',
  'feline',
  'warrior',
  'alien',
  'tactical',
  'racer',
]);
const VALID_TEXTURES = new Set([
  'fur',
  'skin',
  'bio-armor',
  'carbon',
  'tactical',
  'metallic',
  'roasted',
]);
const VALID_EARS = new Set([
  'none',
  'dog-perked',
  'dog-floppy',
  'cat',
  'human',
  'horns',
  'comms',
]);
const VALID_CROWNS = new Set([
  'none',
  'saiyan-spikes',
  'bio-gem',
  'fast-helmet',
  'f1-aero',
  'mohawk',
  'crown',
]);
const VALID_FACE_GEAR = new Set([
  'none',
  'dog-snout',
  'cat-snout',
  'scouter',
  'skull-mask',
  'nvg-up',
  'visor-up',
]);
const VALID_SHOULDERS = new Set([
  'none',
  'fur-collar',
  'bell-collar',
  'saiyan-armor',
  'bio-armor',
  'plate-carrier',
  'racing-hans',
]);

export function sanitizeFirestoreId(raw: string, prefix = 'av'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').slice(0, 120);
  return cleaned.length > 0 ? cleaned : `${prefix}_${Date.now()}`;
}

function normalizeHex(input: string | undefined, fallback: string): string {
  const value = (input || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(value)) return value.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(value)) {
    const r = value[1];
    const g = value[2];
    const b = value[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

function clampUnit(val: number | undefined, fallback: number): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return fallback;
  return Math.max(0, Math.min(1, Number(val.toFixed(3))));
}

function pickEnum<T extends string>(val: string | undefined, allowed: Set<string>, fallback: T): T {
  return (val && allowed.has(val) ? val : fallback) as T;
}

function toMillis(value: unknown): number {
  if (value && typeof value === 'object' && 'toMillis' in value && typeof (value as { toMillis: () => number }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export async function listCloudAvatars(uid: string): Promise<AI3DAvatarSpec[]> {
  if (!uid) return [];
  const colPath = `users/${uid}/avatars`;
  try {
    const q = query(
      collection(db, 'users', uid, 'avatars'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const items: AI3DAvatarSpec[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        name: String(data.name || 'Custom Avatar'),
        subtitle: String(data.subtitle || ''),
        headShape: pickEnum(data.headShape, VALID_HEAD_SHAPES, 'warrior'),
        textureStyle: pickEnum(data.textureStyle, VALID_TEXTURES, 'metallic'),
        primaryColor: normalizeHex(data.primaryColor, '#475569'),
        secondaryColor: normalizeHex(data.secondaryColor, '#1e293b'),
        accentColor: normalizeHex(data.accentColor, '#f59e0b'),
        crownColor: normalizeHex(data.crownColor, '#94a3b8'),
        armorColor: normalizeHex(data.armorColor, '#0f172a'),
        earStyle: pickEnum(data.earStyle, VALID_EARS, 'none'),
        crownStyle: pickEnum(data.crownStyle, VALID_CROWNS, 'none'),
        faceGear: pickEnum(data.faceGear, VALID_FACE_GEAR, 'none'),
        shoulderStyle: pickEnum(data.shoulderStyle, VALID_SHOULDERS, 'none'),
        metalness: clampUnit(data.metalness, 0.5),
        roughness: clampUnit(data.roughness, 0.4),
        faceTintHex: normalizeHex(data.faceTintHex, '#e2e8f0'),
        linkedUploadedModelId:
          typeof data.linkedUploadedModelId === 'string' && data.linkedUploadedModelId
            ? data.linkedUploadedModelId
            : undefined,
        savedAt: toMillis(data.updatedAt ?? data.createdAt),
      };
    });
    items.sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0));
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function saveCloudAvatar(uid: string, spec: AI3DAvatarSpec): Promise<AI3DAvatarSpec> {
  const safeId = sanitizeFirestoreId(spec.id, 'av');
  const docPath = `users/${uid}/avatars/${safeId}`;
  const docRef = doc(db, 'users', uid, 'avatars', safeId);

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, docPath);
  }

  const normalized: AI3DAvatarSpec = {
    ...spec,
    id: safeId,
    name: (spec.name || 'Custom Avatar').trim().slice(0, 80) || 'Custom Avatar',
    subtitle: (spec.subtitle || '').trim().slice(0, 160),
    headShape: pickEnum(spec.headShape, VALID_HEAD_SHAPES, 'warrior'),
    textureStyle: pickEnum(spec.textureStyle, VALID_TEXTURES, 'metallic'),
    primaryColor: normalizeHex(spec.primaryColor, '#475569'),
    secondaryColor: normalizeHex(spec.secondaryColor, '#1e293b'),
    accentColor: normalizeHex(spec.accentColor, '#f59e0b'),
    crownColor: normalizeHex(spec.crownColor, '#94a3b8'),
    armorColor: normalizeHex(spec.armorColor, '#0f172a'),
    earStyle: pickEnum(spec.earStyle, VALID_EARS, 'none'),
    crownStyle: pickEnum(spec.crownStyle, VALID_CROWNS, 'none'),
    faceGear: pickEnum(spec.faceGear, VALID_FACE_GEAR, 'none'),
    shoulderStyle: pickEnum(spec.shoulderStyle, VALID_SHOULDERS, 'none'),
    metalness: clampUnit(spec.metalness, 0.5),
    roughness: clampUnit(spec.roughness, 0.4),
    faceTintHex: normalizeHex(spec.faceTintHex, '#e2e8f0'),
    savedAt: Date.now(),
  };

  const payload: Record<string, unknown> = {
    id: normalized.id,
    ownerId: uid,
    name: normalized.name,
    subtitle: normalized.subtitle,
    headShape: normalized.headShape,
    textureStyle: normalized.textureStyle,
    primaryColor: normalized.primaryColor,
    secondaryColor: normalized.secondaryColor,
    accentColor: normalized.accentColor,
    crownColor: normalized.crownColor,
    armorColor: normalized.armorColor,
    earStyle: normalized.earStyle,
    crownStyle: normalized.crownStyle,
    faceGear: normalized.faceGear,
    shoulderStyle: normalized.shoulderStyle,
    metalness: normalized.metalness,
    roughness: normalized.roughness,
    faceTintHex: normalized.faceTintHex,
    updatedAt: serverTimestamp(),
  };

  if (spec.linkedUploadedModelId) {
    payload.linkedUploadedModelId = sanitizeFirestoreId(spec.linkedUploadedModelId, 'model');
  }

  try {
    if (existingSnap.exists()) {
      await setDoc(docRef, { ...payload, createdAt: existingSnap.data().createdAt });
    } else {
      await setDoc(docRef, { ...payload, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, existingSnap.exists() ? OperationType.UPDATE : OperationType.CREATE, docPath);
  }

  return normalized;
}

export async function deleteCloudAvatar(uid: string, avatarId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(avatarId, 'av');
  const docPath = `users/${uid}/avatars/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'avatars', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}

export async function listCloudPresets(uid: string): Promise<CloudScenePreset[]> {
  if (!uid) return [];
  const colPath = `users/${uid}/presets`;
  try {
    const q = query(
      collection(db, 'users', uid, 'presets'),
      where('ownerId', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          name: String(data.name || 'Stage Preset'),
          rigMode: String(data.rigMode || '3d-warrior') as RigMode,
          backgroundMode: (data.backgroundMode || 'studio') as BackgroundMode,
          cutoutMode: (data.cutoutMode || 'native') as CutoutMode,
          voiceFx: (data.voiceFx || 'off') as VoiceFxMode,
          activeAvatarId:
            typeof data.activeAvatarId === 'string' && data.activeAvatarId
              ? data.activeAvatarId
              : undefined,
          updatedAt: toMillis(data.updatedAt ?? data.createdAt),
        };
      })
      .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function saveCloudPreset(
  uid: string,
  preset: Omit<CloudScenePreset, 'updatedAt'>
): Promise<CloudScenePreset> {
  const safeId = sanitizeFirestoreId(preset.id, 'preset');
  const docPath = `users/${uid}/presets/${safeId}`;
  const docRef = doc(db, 'users', uid, 'presets', safeId);

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, docPath);
  }

  const payload: Record<string, unknown> = {
    id: safeId,
    ownerId: uid,
    name: (preset.name || 'Stage Preset').trim().slice(0, 80) || 'Stage Preset',
    rigMode: String(preset.rigMode).slice(0, 40),
    backgroundMode: preset.backgroundMode,
    cutoutMode: preset.cutoutMode,
    voiceFx: preset.voiceFx,
    updatedAt: serverTimestamp(),
  };

  if (preset.activeAvatarId) {
    payload.activeAvatarId = sanitizeFirestoreId(preset.activeAvatarId, 'av');
  }

  try {
    if (existingSnap.exists()) {
      await setDoc(docRef, { ...payload, createdAt: existingSnap.data().createdAt });
    } else {
      await setDoc(docRef, { ...payload, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, existingSnap.exists() ? OperationType.UPDATE : OperationType.CREATE, docPath);
  }

  return { ...preset, id: safeId, updatedAt: Date.now() };
}

export async function deleteCloudPreset(uid: string, presetId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(presetId, 'preset');
  const docPath = `users/${uid}/presets/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'presets', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}
