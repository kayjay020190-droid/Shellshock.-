import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';

export interface CreatorProfile {
  uid: string;
  displayName: string;
  photoUrl?: string;
  plan: 'free';
}

interface AuthContextValue {
  user: User | null;
  profile: CreatorProfile | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function ensureUserProfileDocs(user: User): Promise<CreatorProfile | null> {
  if (!user.uid) return null;
  const profilePath = `users/${user.uid}`;
  const profileRef = doc(db, 'users', user.uid);
  const safeName = (user.displayName || user.email?.split('@')[0] || 'Creator').slice(0, 80);
  const safePhoto = (user.photoURL || '').slice(0, 500);

  let existingSnap;
  try {
    existingSnap = await getDoc(profileRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, profilePath);
  }

  if (!existingSnap.exists()) {
    const newProfile: Record<string, unknown> = {
      uid: user.uid,
      displayName: safeName,
      plan: 'free',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (safePhoto) {
      newProfile.photoUrl = safePhoto;
    }
    try {
      await setDoc(profileRef, newProfile);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, profilePath);
    }
  } else {
    const data = existingSnap.data();
    const updatePayload: Record<string, unknown> = {
      displayName: safeName,
      updatedAt: serverTimestamp(),
    };
    if (safePhoto) {
      updatePayload.photoUrl = safePhoto;
    } else if (typeof data.photoUrl === 'string') {
      updatePayload.photoUrl = data.photoUrl;
    }
    if (data.displayName !== safeName || (safePhoto && data.photoUrl !== safePhoto)) {
      try {
        await setDoc(profileRef, updatePayload, { merge: true });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, profilePath);
      }
    }
  }

  if (user.email) {
    const privatePath = `users/${user.uid}/private/info`;
    const privateRef = doc(db, 'users', user.uid, 'private', 'info');
    try {
      await setDoc(privateRef, {
        uid: user.uid,
        email: user.email.slice(0, 254),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, privatePath);
    }
  }

  return {
    uid: user.uid,
    displayName: safeName,
    photoUrl: safePhoto || undefined,
    plan: 'free',
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<CreatorProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      if (nextUser) {
        try {
          const loaded = await ensureUserProfileDocs(nextUser);
          if (active) setProfile(loaded);
        } catch (err) {
          console.error('Failed to initialize creator profile:', err);
          if (active) {
            setProfile({
              uid: nextUser.uid,
              displayName: (nextUser.displayName || 'Creator').slice(0, 80),
              photoUrl: nextUser.photoURL || undefined,
              plan: 'free',
            });
          }
        }
      } else {
        setProfile(null);
      }
      if (active) setAuthReady(true);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return cred.user;
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Popup was blocked. Allow popups for this site and try again.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError('This preview domain is not authorized in Firebase Auth settings yet.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
      }
      return null;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await firebaseSignOut(auth);
      setProfile(null);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-out failed.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        authBusy,
        authError,
        signInWithGoogle,
        signOutUser,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
