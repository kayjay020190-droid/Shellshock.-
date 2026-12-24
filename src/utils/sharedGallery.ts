import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { AI3DAvatarSpec } from '../types/studio';
import { sanitizeFirestoreId } from './cloudAvatars';

export type GalleryPriceLabel = 'Free' | 'Pro' | '$5' | '$9' | '$15' | '$25';

export interface SharedAvatarListing {
  id: string;
  ownerId: string;
  creatorName: string;
  isPublic: boolean;
  description: string;
  priceLabel: GalleryPriceLabel;
  downloads: number;
  updatedAt: number;
  spec: AI3DAvatarSpec;
}

const VALID_PRICES = new Set<GalleryPriceLabel>(['Free', 'Pro', '$5', '$9', '$15', '$25']);

function normalizeHex(input: string | undefined, fallback: string): string {
  const value = (input || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(value)) return value.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(value)) {
    return `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}`.toLowerCase();
  }
  return fallback;
}

function clampUnit(val: number | undefined, fallback: number): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return fallback;
  return Math.max(0, Math.min(1, Number(val.toFixed(3))));
}

function toMillis(value: unknown): number {
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function docToListing(id: string, data: Record<string, unknown>): SharedAvatarListing {
  const spec: AI3DAvatarSpec = {
    id: String(data.id || id),
    name: String(data.name || 'Shared Avatar'),
    subtitle: String(data.subtitle || ''),
    headShape: (data.headShape as AI3DAvatarSpec['headShape']) || 'warrior',
    textureStyle: (data.textureStyle as AI3DAvatarSpec['textureStyle']) || 'metallic',
    primaryColor: normalizeHex(data.primaryColor as string, '#475569'),
    secondaryColor: normalizeHex(data.secondaryColor as string, '#1e293b'),
    accentColor: normalizeHex(data.accentColor as string, '#f59e0b'),
    crownColor: normalizeHex(data.crownColor as string, '#94a3b8'),
    armorColor: normalizeHex(data.armorColor as string, '#0f172a'),
    earStyle: (data.earStyle as AI3DAvatarSpec['earStyle']) || 'none',
    crownStyle: (data.crownStyle as AI3DAvatarSpec['crownStyle']) || 'none',
    faceGear: (data.faceGear as AI3DAvatarSpec['faceGear']) || 'none',
    shoulderStyle: (data.shoulderStyle as AI3DAvatarSpec['shoulderStyle']) || 'none',
    metalness: clampUnit(data.metalness as number, 0.5),
    roughness: clampUnit(data.roughness as number, 0.4),
    faceTintHex: normalizeHex(data.faceTintHex as string, '#e2e8f0'),
    savedAt: toMillis(data.updatedAt ?? data.createdAt),
  };

  const rawPrice = String(data.priceLabel || 'Free') as GalleryPriceLabel;
  return {
    id: String(data.id || id),
    ownerId: String(data.ownerId || ''),
    creatorName: String(data.creatorName || 'Creator'),
    isPublic: Boolean(data.isPublic),
    description: String(data.description || ''),
    priceLabel: VALID_PRICES.has(rawPrice) ? rawPrice : 'Free',
    downloads: typeof data.downloads === 'number' ? data.downloads : 0,
    updatedAt: toMillis(data.updatedAt ?? data.createdAt),
    spec,
  };
}

export async function listSharedAvatars(): Promise<SharedAvatarListing[]> {
  const colPath = 'sharedAvatars';
  try {
    const q = query(
      collection(db, 'sharedAvatars'),
      where('isPublic', '==', true),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => docToListing(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function getSharedAvatarById(shareId: string): Promise<SharedAvatarListing | null> {
  const safeId = sanitizeFirestoreId(shareId, 'share');
  const docPath = `sharedAvatars/${safeId}`;
  try {
    const snap = await getDoc(doc(db, 'sharedAvatars', safeId));
    if (!snap.exists()) return null;
    return docToListing(snap.id, snap.data() as Record<string, unknown>);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, docPath);
  }
}

export async function publishSharedAvatar(
  uid: string,
  creatorName: string,
  spec: AI3DAvatarSpec,
  description: string,
  priceLabel: GalleryPriceLabel
): Promise<SharedAvatarListing> {
  const safeId = sanitizeFirestoreId(`${spec.id}_${uid.slice(0, 6)}`, 'share');
  const docPath = `sharedAvatars/${safeId}`;
  const docRef = doc(db, 'sharedAvatars', safeId);

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, docPath);
  }

  const cleanPrice: GalleryPriceLabel = VALID_PRICES.has(priceLabel) ? priceLabel : 'Free';
  const payload = {
    id: safeId,
    ownerId: uid,
    creatorName: (creatorName || 'Creator').trim().slice(0, 80) || 'Creator',
    isPublic: true,
    name: (spec.name || 'Custom Avatar').trim().slice(0, 80) || 'Custom Avatar',
    subtitle: (spec.subtitle || '').trim().slice(0, 160),
    description: description.trim().slice(0, 400),
    priceLabel: cleanPrice,
    headShape: spec.headShape,
    textureStyle: spec.textureStyle,
    primaryColor: normalizeHex(spec.primaryColor, '#475569'),
    secondaryColor: normalizeHex(spec.secondaryColor, '#1e293b'),
    accentColor: normalizeHex(spec.accentColor, '#f59e0b'),
    crownColor: normalizeHex(spec.crownColor, '#94a3b8'),
    armorColor: normalizeHex(spec.armorColor, '#0f172a'),
    earStyle: spec.earStyle,
    crownStyle: spec.crownStyle,
    faceGear: spec.faceGear,
    shoulderStyle: spec.shoulderStyle,
    metalness: clampUnit(spec.metalness, 0.5),
    roughness: clampUnit(spec.roughness, 0.4),
    faceTintHex: normalizeHex(spec.faceTintHex, '#e2e8f0'),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        name: payload.name,
        subtitle: payload.subtitle,
        description: payload.description,
        priceLabel: payload.priceLabel,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ...payload,
        downloads: 0,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(
      err,
      existingSnap.exists() ? OperationType.UPDATE : OperationType.CREATE,
      docPath
    );
  }

  return docToListing(safeId, {
    ...payload,
    downloads: existingSnap.exists() ? Number(existingSnap.data().downloads ?? 0) : 0,
    updatedAt: Date.now(),
  });
}

export async function recordSharedAvatarImport(shareId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(shareId, 'share');
  const docPath = `sharedAvatars/${safeId}`;
  try {
    await updateDoc(doc(db, 'sharedAvatars', safeId), {
      downloads: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function deleteSharedAvatar(shareId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(shareId, 'share');
  const docPath = `sharedAvatars/${safeId}`;
  try {
    await deleteDoc(doc(db, 'sharedAvatars', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}

export function buildShareLink(shareId: string): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?share=${encodeURIComponent(shareId)}`;
}
