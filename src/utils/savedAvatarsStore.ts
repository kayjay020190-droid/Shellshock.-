import type { AI3DAvatarSpec, Uploaded3DModelAsset } from "../types/studio";

const AI_AVATARS_STORAGE_KEY = "shellcast_saved_ai_avatars_v1";
const PINNED_MAIN_STORAGE_KEY = "shellcast_pinned_main_avatars_v1";
const DB_NAME = "shellcast_studio_db";
const DB_VERSION = 1;
const MODELS_STORE = "uploaded_3d_models";

export function loadPinnedMainAvatarIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(PINNED_MAIN_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string" && id.length > 0) : [];
  } catch {
    return [];
  }
}

export function persistPinnedMainAvatarIds(ids: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PINNED_MAIN_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function isValidAiAvatarSpec(value: unknown): value is AI3DAvatarSpec {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    v.id.length > 0 &&
    typeof v.name === "string" &&
    v.name.length > 0 &&
    typeof v.primaryColor === "string" &&
    typeof v.headShape === "string"
  );
}

export function loadSavedAiAvatars(): AI3DAvatarSpec[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(AI_AVATARS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidAiAvatarSpec);
  } catch {
    return [];
  }
}

export function persistSavedAiAvatars(specs: AI3DAvatarSpec[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AI_AVATARS_STORAGE_KEY, JSON.stringify(specs));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function openModelsDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(MODELS_STORE)) {
          db.createObjectStore(MODELS_STORE, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadSavedUploadedModels(): Promise<Uploaded3DModelAsset[]> {
  const db = await openModelsDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(MODELS_STORE, "readonly");
      const store = tx.objectStore(MODELS_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as Uploaded3DModelAsset[]) : [];
        rows.sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0));
        resolve(rows.filter((m) => m && typeof m.id === "string" && typeof m.name === "string"));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function saveUploadedModelToDb(model: Uploaded3DModelAsset): Promise<void> {
  const db = await openModelsDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(MODELS_STORE, "readwrite");
      const store = tx.objectStore(MODELS_STORE);
      store.put({
        ...model,
        savedAt: model.savedAt ?? Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteUploadedModelFromDb(id: string): Promise<void> {
  const db = await openModelsDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(MODELS_STORE, "readwrite");
      tx.objectStore(MODELS_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
