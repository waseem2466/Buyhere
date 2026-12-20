import React, { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { User } from '../types';
import { authService } from '../services/authService';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, pass: string) => Promise<User>;
  loginWithGoogle: () => Promise<User>;
  loginAsDemoUser: () => Promise<User>;
  register: (name: string, email: string, pass: string) => Promise<User>;
  logout: () => Promise<void> | void;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Firebase, rather than a browser-stored profile, is the source of session identity.
  useEffect(() => {
    let active = true;
    let generation = 0;
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      const current = ++generation;
      if (!firebaseUser) {
        if (active) { setUser(null); setLoading(false); }
        return;
      }
      const email = firebaseUser.email || '';
      const privilegedEmail = ['admin@wrsmile.com', 'waseemkhan2466@gmail.com'].includes(email.toLowerCase());
      let name = firebaseUser.displayName || 'User';
      let role: User['role'] = privilegedEmail && firebaseUser.emailVerified ? 'admin' : 'customer';
      try {
        const profile = await getDoc(doc(db, 'users', firebaseUser.uid));
        if (profile.exists()) {
          const data = profile.data();
          if (typeof data.name === 'string' && data.name.trim()) name = data.name;
          // Backend rules remain authoritative for every privileged operation.
          if (!privilegedEmail && data.role === 'admin') role = 'admin';
        }
      } catch {
        // A signed-in customer can still use the store if profile data is unavailable.
      }
      if (active && current === generation) {
        setUser({ uid: firebaseUser.uid, name, email, role });
        setLoading(false);
      }
    }, () => { if (active) { setUser(null); setLoading(false); } });
    return () => { active = false; generation++; unsubscribe(); };
  }, []);

  const login = async (email: string, pass: string): Promise<User> => {
    setLoading(true);
    try {
      const loggedUser = await authService.login(email, pass);
      setUser(loggedUser);
      try { localStorage.setItem('wr_user', JSON.stringify(loggedUser)); } catch { /* session remains active */ }
      return loggedUser;
    } finally {
      setLoading(false);
    }
  };

  const loginWithGoogle = async (): Promise<User> => {
    setLoading(true);
    try {
      const loggedUser = await authService.loginWithGoogle();
      setUser(loggedUser);
      localStorage.setItem('wr_user', JSON.stringify(loggedUser));
      return loggedUser;
    } finally {
      setLoading(false);
    }
  };

  const loginAsDemoUser = async (): Promise<User> => {
    setLoading(true);
    try {
      const loggedUser = await authService.loginAsDemoUser();
      setUser(loggedUser);
      localStorage.setItem('wr_user', JSON.stringify(loggedUser));
      return loggedUser;
    } finally {
      setLoading(false);
    }
  };

  const register = async (name: string, email: string, pass: string): Promise<User> => {
    setLoading(true);
    try {
      const loggedUser = await authService.register(name, email, pass);
      setUser(loggedUser);
      localStorage.setItem('wr_user', JSON.stringify(loggedUser));
      return loggedUser;
    } finally {
      setLoading(false);
    }
  };

  const logout = async (): Promise<void> => {
    try {
      await authService.logout();
    } catch (e) {
      console.warn("Firebase Auth logout failed/skipped");
    }
    setUser(null);
    try { localStorage.removeItem('wr_user'); } catch { /* storage may be unavailable */ }
  };

  const isAdmin = Boolean(user && auth.currentUser?.uid === user.uid && user.role === 'admin');

  return (
    <AuthContext.Provider value={{
      user,
      loading,
      login,
      loginWithGoogle,
      loginAsDemoUser,
      register,
      logout,
      isAdmin
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
