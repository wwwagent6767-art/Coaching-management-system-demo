'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  getDocs,
  onSnapshot,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  BOOTSTRAPPED_ADMIN_EMAIL,
  testConnection,
  handleFirestoreError,
  OperationType,
} from '@/lib/firebase';
import {
  UserProfile,
  Student,
  InstituteSettings,
  InAppNotification,
  LoginAttempt,
} from '@/lib/types';
import {
  getOrInitSettings,
  DEFAULT_INSTITUTE_SETTINGS,
  markNotificationRead,
  listStudents,
  getStudentById,
  recordLoginAttemptAndNotifyAdmins,
} from '@/lib/firestore-service';
import { translations, Language } from '@/lib/translations';

interface AppContextType {
  firebaseUser: FirebaseUser | null;
  user: UserProfile | null;
  linkedStudent: Student | null;
  settings: InstituteSettings;
  language: Language;
  t: (typeof translations)['en'];
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  signInWithGoogle: (adminId?: string) => Promise<{ success: boolean; message?: string }>;
  applyAdminId: (adminId: string) => Promise<{ success: boolean; message?: string }>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  notifications: InAppNotification[];
  unreadCount: number;
  markNotificationsRead: (id?: string) => Promise<void>;
  isLoading: boolean;
  notifyMessage: { type: 'success' | 'error' | 'info'; text: string } | null;
  setNotifyMessage: (msg: { type: 'success' | 'error' | 'info'; text: string } | null) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [linkedStudent, setLinkedStudent] = useState<Student | null>(null);
  const [settings, setSettings] = useState<InstituteSettings>({
    ...DEFAULT_INSTITUTE_SETTINGS,
    updatedAt: new Date().toISOString(),
  });
  const [language, setLanguageState] = useState<Language>('en');
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [notifyMessage, setNotifyMessage] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const pendingAdminIdRef = useRef<string>('');
  const isInteractiveSignInRef = useRef<boolean>(false);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const initialNotifsLoadedRef = useRef<boolean>(false);
  const currentUserRef = useRef<UserProfile | null>(null);
  const isSyncingRef = useRef<boolean>(false);

  useEffect(() => {
    currentUserRef.current = user;
  }, [user]);

  const t = translations[language];

  useEffect(() => {
    if (notifyMessage) {
      const timer = setTimeout(() => setNotifyMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [notifyMessage]);

  useEffect(() => {
    testConnection();
    const savedLang = localStorage.getItem('eep_lang') as Language;
    if (savedLang === 'en' || savedLang === 'hi') {
      setLanguageState(savedLang);
    }
  }, []);

  const verifyAdminIdOnServer = async (adminId: string): Promise<boolean> => {
    const trimmed = adminId.trim();
    if (!trimmed) return false;
    try {
      const res = await fetch('/api/auth/verify-admin-id', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminId: trimmed }),
      });
      if (!res.ok) return false;
      const data = await res.json();
      return Boolean(data?.valid);
    } catch {
      return false;
    }
  };

  const syncUserProfile = useCallback(
    async (fbUser: FirebaseUser, adminIdInput: string = '', recordLoginTry: boolean = false) => {
      const email = (fbUser.email || '').toLowerCase();
      const uid = fbUser.uid;
      const isBootAdmin = email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() && fbUser.emailVerified;
      const cleanAdminId = adminIdInput.trim();
      const attemptedAdminId = cleanAdminId.length > 0;
      const adminIdValid = attemptedAdminId ? await verifyAdminIdOnServer(cleanAdminId) : false;

      isSyncingRef.current = true;
      try {
        // Check if admin marker exists
        let hasAdminDoc = false;
        try {
          const adminSnap = await getDoc(doc(db, 'admins', uid));
          hasAdminDoc = adminSnap.exists();
        } catch {
          hasAdminDoc = false;
        }

        if (isBootAdmin && !hasAdminDoc) {
          try {
            await setDoc(doc(db, 'admins', uid), {
              uid,
              email,
              assignedBy: 'system',
              createdAt: serverTimestamp(),
            });
            hasAdminDoc = true;
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
          }
        }

        const userRef = doc(db, 'users', uid);
        let userSnap = await getDoc(userRef);
        let profile: UserProfile | null = null;
        let adminGrantSucceeded = false;

        // If Admin ID is valid, atomically grant admin marker + user profile admin role
        if (adminIdValid) {
          try {
            const batch = writeBatch(db);
            if (!hasAdminDoc) {
              batch.set(doc(db, 'admins', uid), {
                uid,
                email,
                assignedBy: 'admin_id',
                adminKey: cleanAdminId,
                createdAt: serverTimestamp(),
              });
            }

            if (!userSnap.exists()) {
              batch.set(userRef, {
                uid,
                name: (fbUser.displayName || email.split('@')[0] || 'Administrator').slice(0, 120),
                email,
                role: 'admin',
                studentId: '',
                inviteId: '',
                phone: fbUser.phoneNumber || '',
                photoUrl: fbUser.photoURL || '',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } else if (userSnap.data().role !== 'admin') {
              batch.update(userRef, {
                role: 'admin',
                studentId: '',
                inviteId: '',
                updatedAt: serverTimestamp(),
              });
            }

            await batch.commit();
            hasAdminDoc = true;
            adminGrantSucceeded = true;
            userSnap = await getDoc(userRef);
            profile = userSnap.data() as UserProfile;
          } catch (adminErr) {
            console.error('Admin ID elevation error, falling back to standard profile:', adminErr);
            setNotifyMessage({
              type: 'error',
              text: 'Admin ID verification could not be committed. Continuing with standard account permissions.',
            });
          }
        }

        if (!profile) {
          // Standard login flow ("else, same thing") — also handles reserved Admin emails without Admin ID
          const findInvite = async () => {
            try {
              const invQuery = query(collection(db, 'invites'), where('email', '==', email));
              const invSnap = await getDocs(invQuery);
              if (invSnap.docs.length === 0) return null;

              const ranked = invSnap.docs
                .map((d) => d.data())
                .sort((a, b) => {
                  // Priority 1: explicit admin invite
                  if (a.role === 'admin' && b.role !== 'admin') return -1;
                  if (b.role === 'admin' && a.role !== 'admin') return 1;
                  // Priority 2: explicit Admin reservation (inv-res-*) over admission auto-invite
                  const aRes = String(a.id || '').startsWith('inv-res-') ? 1 : 0;
                  const bRes = String(b.id || '').startsWith('inv-res-') ? 1 : 0;
                  if (aRes !== bRes) return bRes - aRes;
                  // Priority 3: newest createdAt
                  return (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0);
                });
              return ranked[0] || null;
            } catch {
              return null;
            }
          };

          if (!userSnap.exists()) {
            const invite = !isBootAdmin && !hasAdminDoc ? await findInvite() : null;

            if (!isBootAdmin && !hasAdminDoc && invite?.role === 'admin') {
              const batch = writeBatch(db);
              batch.set(doc(db, 'admins', uid), {
                uid,
                email,
                assignedBy: 'admin_invite',
                inviteId: invite.id,
                createdAt: serverTimestamp(),
              });
              batch.set(userRef, {
                uid,
                name: (fbUser.displayName || email.split('@')[0] || 'Administrator').slice(0, 120),
                email,
                role: 'admin',
                studentId: '',
                inviteId: invite.id,
                phone: fbUser.phoneNumber || '',
                photoUrl: fbUser.photoURL || '',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              await batch.commit();
              hasAdminDoc = true;
              userSnap = await getDoc(userRef);
              profile = userSnap.data() as UserProfile;
            } else {
              const assignedRole: UserProfile['role'] =
                isBootAdmin || hasAdminDoc
                  ? 'admin'
                  : invite
                  ? (invite.role as 'student' | 'parent')
                  : 'pending';

              const newProfilePayload = {
                uid,
                name: (fbUser.displayName || email.split('@')[0] || 'User').slice(0, 120),
                email,
                role: assignedRole,
                studentId: invite?.studentId || '',
                inviteId: invite?.id || '',
                phone: fbUser.phoneNumber || '',
                photoUrl: fbUser.photoURL || '',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              };

              await setDoc(userRef, newProfilePayload);
              userSnap = await getDoc(userRef);
              profile = userSnap.data() as UserProfile;
            }
          } else {
            profile = userSnap.data() as UserProfile;

            if ((isBootAdmin || hasAdminDoc) && profile.role !== 'admin') {
              await updateDoc(userRef, {
                role: 'admin',
                updatedAt: serverTimestamp(),
              });
              profile = { ...profile, role: 'admin' };
            } else if (profile.role !== 'admin') {
              // Check if Admin reserved this email (as admin, student, or parent)
              const invite = await findInvite();
              if (invite?.role === 'admin') {
                const batch = writeBatch(db);
                batch.set(doc(db, 'admins', uid), {
                  uid,
                  email,
                  assignedBy: 'admin_invite',
                  inviteId: invite.id,
                  createdAt: serverTimestamp(),
                });
                batch.update(userRef, {
                  role: 'admin',
                  studentId: '',
                  inviteId: invite.id,
                  updatedAt: serverTimestamp(),
                });
                await batch.commit();
                hasAdminDoc = true;
                profile = {
                  ...profile,
                  role: 'admin',
                  studentId: '',
                  inviteId: invite.id,
                };
              } else if (invite && (profile.role !== invite.role || profile.studentId !== (invite.studentId || '') || profile.inviteId !== invite.id)) {
                await updateDoc(userRef, {
                  role: invite.role,
                  studentId: invite.studentId || '',
                  inviteId: invite.id,
                  updatedAt: serverTimestamp(),
                });
                profile = {
                  ...profile,
                  role: invite.role,
                  studentId: invite.studentId || '',
                  inviteId: invite.id,
                };
              }
            }
          }
        }

        // Notify admins on every interactive login try
        if (recordLoginTry && profile) {
          const outcome: LoginAttempt['outcome'] = adminGrantSucceeded
            ? 'admin_via_id'
            : profile.role === 'admin'
            ? 'admin'
            : profile.role === 'student'
            ? 'student'
            : profile.role === 'parent'
            ? 'parent'
            : 'pending';

          await recordLoginAttemptAndNotifyAdmins({
            uid,
            email,
            displayName: profile.name,
            outcome,
            attemptedAdminId,
            adminIdValid: adminGrantSucceeded,
          });

          if (adminGrantSucceeded) {
            setNotifyMessage({
              type: 'success',
              text: 'Admin ID verified! Signed in as Administrator.',
            });
          } else if (attemptedAdminId && !adminIdValid) {
            setNotifyMessage({
              type: 'info',
              text: 'Admin ID did not match — continued with standard account login.',
            });
          }
        }

        currentUserRef.current = profile;
        setUser(profile);

        // Load institute settings
        const loadedSettings = await getOrInitSettings(profile.role === 'admin');
        setSettings(loadedSettings);
        if (
          !localStorage.getItem('eep_lang') &&
          (loadedSettings.defaultLanguage === 'en' || loadedSettings.defaultLanguage === 'hi')
        ) {
          setLanguageState(loadedSettings.defaultLanguage);
        }

        // Load linked student if student or parent
        if (profile.role === 'student' || profile.role === 'parent') {
          let matched = await listStudents(profile.role, email);
          if (matched.length === 0 && profile.studentId) {
            const byId = await getStudentById(profile.studentId);
            if (byId) matched = [byId];
          }
          setLinkedStudent(matched.length > 0 ? matched[0] : null);
        } else {
          setLinkedStudent(null);
        }

        return { adminIdValid: adminGrantSucceeded, profile };
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
        throw err;
      } finally {
        isSyncingRef.current = false;
      }
    },
    []
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setUser(null);
        setLinkedStudent(null);
        setNotifications([]);
        setUnreadCount(0);
        seenNotifIdsRef.current.clear();
        initialNotifsLoadedRef.current = false;
        setIsLoading(false);
        return;
      }

      const adminIdToUse = pendingAdminIdRef.current;
      const shouldRecordLoginTry = isInteractiveSignInRef.current;
      pendingAdminIdRef.current = '';
      isInteractiveSignInRef.current = false;

      setIsLoading(true);
      try {
        await syncUserProfile(fbUser, adminIdToUse, shouldRecordLoginTry);
      } catch (err) {
        console.error('Auth sync error:', err);
      } finally {
        setIsLoading(false);
      }
    });

    return () => unsubscribe();
  }, [syncUserProfile]);

  // Real-time role & student-link listener so pending users enter automatically once allowed by Admin
  useEffect(() => {
    if (!firebaseUser) return;
    const unsub = onSnapshot(
      doc(db, 'users', firebaseUser.uid),
      async (snap) => {
        if (!snap.exists() || isSyncingRef.current) return;
        const latest = snap.data() as UserProfile;
        const prev = currentUserRef.current;
        if (!prev) return;

        const roleChanged = latest.role !== prev.role;
        const studentChanged = (latest.studentId || '') !== (prev.studentId || '');
        if (roleChanged || studentChanged) {
          try {
            await syncUserProfile(firebaseUser, '', false);
            if (roleChanged && latest.role !== 'pending') {
              setNotifyMessage({
                type: 'success',
                text: `Portal access granted! Signed in as ${latest.role.toUpperCase()}.`,
              });
            }
          } catch (err) {
            console.warn('Realtime profile refresh warning:', err);
          }
        }
      },
      () => {
        // Ignore transient permission errors during initial account setup
      }
    );
    return () => unsub();
  }, [firebaseUser, syncUserProfile]);

  // Real-time notifications listener when authenticated with an active role
  useEffect(() => {
    if (!firebaseUser || !user || user.role === 'pending') {
      setNotifications([]);
      setUnreadCount(0);
      seenNotifIdsRef.current.clear();
      initialNotifsLoadedRef.current = false;
      return;
    }

    const email = (user.email || '').toLowerCase();
    const unsubs: Array<() => void> = [];

    if (user.role === 'admin') {
      const unsub = onSnapshot(
        collection(db, 'notifications'),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as InAppNotification);
          list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

          if (!initialNotifsLoadedRef.current) {
            list.forEach((n) => seenNotifIdsRef.current.add(n.id));
            initialNotifsLoadedRef.current = true;
          } else {
            const newlyArrived = list.find(
              (n) => !seenNotifIdsRef.current.has(n.id) && !n.read
            );
            list.forEach((n) => seenNotifIdsRef.current.add(n.id));
            if (newlyArrived) {
              setNotifyMessage({
                type: 'info',
                text: `${newlyArrived.title}: ${newlyArrived.message}`,
              });
            }
          }

          setNotifications(list);
          setUnreadCount(list.filter((n) => !n.read).length);
        },
        (err) => {
          handleFirestoreError(err, OperationType.GET, 'notifications');
        }
      );
      unsubs.push(unsub);
    } else {
      const roleGroup = user.role === 'student' ? 'students' : 'parents';
      let globalNotifs: InAppNotification[] = [];
      let directNotifs: InAppNotification[] = [];

      const mergeAndSet = () => {
        const map = new Map<string, InAppNotification>();
        globalNotifs.forEach((n) => map.set(n.id, n));
        directNotifs.forEach((n) => map.set(n.id, n));
        const merged = Array.from(map.values());
        merged.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        setNotifications(merged);
        setUnreadCount(merged.filter((n) => !n.read).length);
      };

      const u1 = onSnapshot(
        query(collection(db, 'notifications'), where('recipientRole', 'in', ['all', roleGroup])),
        (snap) => {
          globalNotifs = snap.docs.map((d) => d.data() as InAppNotification);
          mergeAndSet();
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'notifications')
      );

      const u2 = onSnapshot(
        query(collection(db, 'notifications'), where('recipientEmail', '==', email)),
        (snap) => {
          directNotifs = snap.docs.map((d) => d.data() as InAppNotification);
          mergeAndSet();
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'notifications')
      );

      unsubs.push(u1, u2);
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [firebaseUser, user]);

  // Real-time settings listener
  useEffect(() => {
    if (!firebaseUser || !user) return;
    const unsub = onSnapshot(
      doc(db, 'settings', 'institute'),
      (snap) => {
        if (snap.exists()) {
          setSettings(snap.data() as InstituteSettings);
        }
      },
      () => {
        // Ignore transient read before init
      }
    );
    return () => unsub();
  }, [firebaseUser, user]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('eep_lang', lang);
  };

  const toggleLanguage = () => {
    setLanguage(language === 'en' ? 'hi' : 'en');
  };

  const signInWithGoogle = async (
    adminId: string = ''
  ): Promise<{ success: boolean; message?: string }> => {
    try {
      const prevUid = auth.currentUser?.uid || null;
      setIsLoading(true);
      pendingAdminIdRef.current = adminId.trim();
      isInteractiveSignInRef.current = true;
      const cred = await signInWithPopup(auth, googleProvider);
      setActiveTab('dashboard');

      // If signing in with the already-active UID, onAuthStateChanged won't re-fire
      if (prevUid && cred.user?.uid === prevUid) {
        const adminIdToUse = pendingAdminIdRef.current;
        const shouldRecordLoginTry = isInteractiveSignInRef.current;
        pendingAdminIdRef.current = '';
        isInteractiveSignInRef.current = false;
        await syncUserProfile(cred.user, adminIdToUse, shouldRecordLoginTry);
        setIsLoading(false);
      }
      return { success: true };
    } catch (err: any) {
      pendingAdminIdRef.current = '';
      isInteractiveSignInRef.current = false;
      const msg = err?.message || 'Google Sign-In failed or was cancelled';
      setIsLoading(false);
      return { success: false, message: msg };
    }
  };

  const applyAdminId = async (
    adminId: string
  ): Promise<{ success: boolean; message?: string }> => {
    if (!firebaseUser) {
      return { success: false, message: 'Please sign in first.' };
    }
    try {
      setIsLoading(true);
      const res = await syncUserProfile(firebaseUser, adminId.trim(), true);
      if (res?.adminIdValid) {
        setActiveTab('dashboard');
        return { success: true };
      }
      return {
        success: false,
        message: 'Admin ID did not match — standard access remains active.',
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Verification failed' };
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
      setUser(null);
      setLinkedStudent(null);
      setActiveTab('dashboard');
      setNotifyMessage({ type: 'info', text: 'Signed out successfully' });
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  const refreshProfile = async () => {
    if (firebaseUser) {
      setIsLoading(true);
      try {
        await syncUserProfile(firebaseUser, '', false);
      } finally {
        setIsLoading(false);
      }
    }
  };

  const refreshSettings = async () => {
    if (user) {
      const s = await getOrInitSettings(user.role === 'admin');
      setSettings(s);
    }
  };

  const markNotificationsRead = async (id?: string) => {
    if (id) {
      await markNotificationRead(id);
    } else {
      const unread = notifications.filter((n) => !n.read);
      await Promise.all(unread.map((n) => markNotificationRead(n.id)));
    }
  };

  return (
    <AppContext.Provider
      value={{
        firebaseUser,
        user,
        linkedStudent,
        settings,
        language,
        t,
        setLanguage,
        toggleLanguage,
        signInWithGoogle,
        applyAdminId,
        logout,
        refreshProfile,
        refreshSettings,
        activeTab,
        setActiveTab,
        notifications,
        unreadCount,
        markNotificationsRead,
        isLoading,
        notifyMessage,
        setNotifyMessage,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
