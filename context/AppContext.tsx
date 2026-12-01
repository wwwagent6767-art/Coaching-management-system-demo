'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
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
} from '@/lib/types';
import {
  getOrInitSettings,
  DEFAULT_INSTITUTE_SETTINGS,
  markNotificationRead,
  listStudents,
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
  signInWithGoogle: () => Promise<{ success: boolean; message?: string }>;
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
  const [notifyMessage, setNotifyMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const t = translations[language];

  useEffect(() => {
    if (notifyMessage) {
      const timer = setTimeout(() => setNotifyMessage(null), 4000);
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

  const syncUserProfile = useCallback(async (fbUser: FirebaseUser) => {
    const email = (fbUser.email || '').toLowerCase();
    const uid = fbUser.uid;
    const isBootAdmin = email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() && fbUser.emailVerified;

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
      let profile: UserProfile;

      // Look up any pending email invite
      const findInvite = async () => {
        try {
          const invQuery = query(collection(db, 'invites'), where('email', '==', email));
          const invSnap = await getDocs(invQuery);
          return invSnap.docs.length > 0 ? invSnap.docs[0].data() : null;
        } catch {
          return null;
        }
      };

      if (!userSnap.exists()) {
        const invite = !isBootAdmin && !hasAdminDoc ? await findInvite() : null;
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
      } else {
        profile = userSnap.data() as UserProfile;

        // Upgrade bootstrapped admin if needed
        if ((isBootAdmin || hasAdminDoc) && profile.role !== 'admin') {
          await updateDoc(userRef, {
            role: 'admin',
            updatedAt: serverTimestamp(),
          });
          profile = { ...profile, role: 'admin' };
        } else if (profile.role === 'pending') {
          // Check if Admin created an invite since last login
          const invite = await findInvite();
          if (invite) {
            await updateDoc(userRef, {
              role: invite.role,
              studentId: invite.studentId,
              inviteId: invite.id,
              updatedAt: serverTimestamp(),
            });
            profile = {
              ...profile,
              role: invite.role,
              studentId: invite.studentId,
              inviteId: invite.id,
            };
          }
        }
      }

      setUser(profile);

      // Load institute settings
      const loadedSettings = await getOrInitSettings(profile.role === 'admin');
      setSettings(loadedSettings);
      if (!localStorage.getItem('eep_lang') && (loadedSettings.defaultLanguage === 'en' || loadedSettings.defaultLanguage === 'hi')) {
        setLanguageState(loadedSettings.defaultLanguage);
      }

      // Load linked student if student or parent
      if (profile.role === 'student' || profile.role === 'parent') {
        const matched = await listStudents(profile.role, email);
        setLinkedStudent(matched.length > 0 ? matched[0] : null);
      } else {
        setLinkedStudent(null);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setUser(null);
        setLinkedStudent(null);
        setNotifications([]);
        setUnreadCount(0);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        await syncUserProfile(fbUser);
      } catch (err) {
        console.error('Auth sync error:', err);
      } finally {
        setIsLoading(false);
      }
    });

    return () => unsubscribe();
  }, [syncUserProfile]);

  // Real-time notifications listener when authenticated with an active role
  useEffect(() => {
    if (!firebaseUser || !user || user.role === 'pending') {
      setNotifications([]);
      setUnreadCount(0);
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

  const signInWithGoogle = async (): Promise<{ success: boolean; message?: string }> => {
    try {
      setIsLoading(true);
      await signInWithPopup(auth, googleProvider);
      setActiveTab('dashboard');
      return { success: true };
    } catch (err: any) {
      const msg = err?.message || 'Google Sign-In failed or was cancelled';
      setIsLoading(false);
      return { success: false, message: msg };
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
        await syncUserProfile(firebaseUser);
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
