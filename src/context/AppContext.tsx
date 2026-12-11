import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { translateServerError, TRANSLATIONS } from '../i18n/translations.ts';
import type { AppView, DistrictCoord, Language, User } from '../types.ts';

interface LocationState {
  lat: number | null;
  lng: number | null;
  label: string;
}

interface ToastMessage {
  id: number;
  text: string;
  type: 'success' | 'error';
}

interface NavigateOptions {
  cropId?: number;
  search?: string;
  district?: string;
  category?: string;
  compareCrop?: string;
  replace?: boolean;
}

interface AppContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: string) => string;
  user: User | null;
  authLoading: boolean;
  adminNeedsSetup: boolean;
  requiresSetupToken: boolean;
  refreshAuthStatus: () => Promise<void>;
  loginWithPayload: (user: User, token: string) => void;
  updateSessionUser: (nextUser: User) => void;
  newInquiryCount: number;
  refreshInquiryCount: () => Promise<void>;
  logout: () => Promise<void>;
  apiFetch: <T>(url: string, options?: RequestInit) => Promise<T>;
  view: AppView;
  selectedCropId: number | null;
  searchPreset: { search: string; district: string; category: string; compareCrop: string };
  navigate: (nextView: AppView, opts?: NavigateOptions) => void;
  location: LocationState;
  setManualLocation: (lat: number, lng: number, label: string) => void;
  clearLocation: () => void;
  requestGpsLocation: () => Promise<boolean>;
  districts: DistrictCoord[];
  notify: (text: string, type?: 'success' | 'error') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function parseRouteFromPath(pathname: string): { view: AppView; cropId: number | null } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/') return { view: 'home', cropId: null };
  if (clean === '/crops') return { view: 'crops', cropId: null };
  const cropMatch = /^\/crops\/(\d+)$/.exec(clean);
  if (cropMatch) return { view: 'crop-detail', cropId: Number(cropMatch[1]) };
  if (clean === '/compare') return { view: 'compare', cropId: null };
  if (clean === '/markets') return { view: 'markets', cropId: null };
  if (clean === '/favourites') return { view: 'favourites', cropId: null };
  if (clean === '/farmer' || clean.startsWith('/farmer/')) return { view: 'farmer-dashboard', cropId: null };
  if (clean === '/admin' || clean.startsWith('/admin/')) return { view: 'admin-dashboard', cropId: null };
  if (clean === '/profile') return { view: 'profile', cropId: null };
  if (clean === '/login') return { view: 'login', cropId: null };
  if (clean === '/register') return { view: 'register', cropId: null };
  if (clean === '/403') return { view: 'forbidden', cropId: null };
  if (clean === '/500') return { view: 'server-error', cropId: null };
  return { view: 'not-found', cropId: null };
}

function buildPathForView(nextView: AppView, cropId?: number | null): string {
  switch (nextView) {
    case 'home':
      return '/';
    case 'crops':
      return '/crops';
    case 'crop-detail':
      return cropId ? `/crops/${cropId}` : '/crops';
    case 'compare':
      return '/compare';
    case 'markets':
      return '/markets';
    case 'favourites':
      return '/favourites';
    case 'farmer-dashboard':
      return '/farmer';
    case 'admin-dashboard':
      return '/admin';
    case 'profile':
      return '/profile';
    case 'login':
      return '/login';
    case 'register':
      return '/register';
    case 'forbidden':
      return '/403';
    case 'server-error':
      return '/500';
    case 'not-found':
      return '/404';
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialRoute = parseRouteFromPath(window.location.pathname);

  const [lang, setLangState] = useState<Language>('en');
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [adminNeedsSetup, setAdminNeedsSetup] = useState(false);
  const [requiresSetupToken, setRequiresSetupToken] = useState(false);

  const [view, setView] = useState<AppView>(initialRoute.view);
  const [selectedCropId, setSelectedCropId] = useState<number | null>(initialRoute.cropId);
  const urlCompareCrop = new URLSearchParams(window.location.search).get('crop') || '';
  const [searchPreset, setSearchPreset] = useState<{
    search: string;
    district: string;
    category: string;
    compareCrop: string;
  }>({
    search: '',
    district: 'ALL',
    category: 'ALL',
    compareCrop: urlCompareCrop,
  });

  const [location, setLocation] = useState<LocationState>({ lat: null, lng: null, label: '' });
  const [districts, setDistricts] = useState<DistrictCoord[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [newInquiryCount, setNewInquiryCount] = useState(0);

  const notify = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, text, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((m) => m.id !== id));
    }, 3500);
  }, []);

  const setLang = useCallback((nextLang: Language) => {
    setLangState(nextLang);
    document.documentElement.lang = nextLang;
  }, []);

  const t = useCallback(
    (key: string) => {
      return TRANSLATIONS[lang][key] || TRANSLATIONS.en[key] || key;
    },
    [lang]
  );

  const apiFetch = useCallback(
    async <T,>(url: string, options: RequestInit = {}): Promise<T> => {
      const headers = new Headers(options.headers || {});
      headers.set('X-Requested-With', 'XMLHttpRequest');
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }

      const res = await fetch(url, {
        ...options,
        headers,
        credentials: 'include',
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = translateServerError(data.code, data.error || `Request failed (${res.status})`, lang);
        throw new Error(msg);
      }
      return data as T;
    },
    [lang, token]
  );

  const refreshAuthStatus = useCallback(async () => {
    try {
      const statusRes = await fetch('/api/auth/status').then((r) => r.json());
      setAdminNeedsSetup(Boolean(statusRes?.adminNeedsSetup));
      setRequiresSetupToken(Boolean(statusRes?.requiresSetupToken));
    } catch {
      // Ignore startup hiccup
    }
  }, []);

  const refreshInquiryCount = useCallback(async () => {
    if (!user || user.role !== 'FARMER') {
      setNewInquiryCount(0);
      return;
    }
    try {
      const res = await apiFetch<{ inquiries: Array<{ status: string }> }>('/api/farmer/inquiries');
      const count = Array.isArray(res?.inquiries)
        ? res.inquiries.filter((item) => item.status === 'New').length
        : 0;
      setNewInquiryCount(count);
    } catch {
      setNewInquiryCount(0);
    }
  }, [apiFetch, user]);

  useEffect(() => {
    if (user?.role === 'FARMER') {
      refreshInquiryCount();
    } else {
      setNewInquiryCount(0);
    }
  }, [refreshInquiryCount, user]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [meRes, distRes, statusRes] = await Promise.all([
          fetch('/api/auth/me', { credentials: 'include' }).then((r) => r.json()),
          fetch('/api/meta/districts').then((r) => r.json()),
          fetch('/api/auth/status').then((r) => r.json()),
        ]);
        if (!mounted) return;
        if (meRes?.user) setUser(meRes.user);
        if (distRes?.districts) setDistricts(distRes.districts);
        if (statusRes) {
          setAdminNeedsSetup(Boolean(statusRes.adminNeedsSetup));
          setRequiresSetupToken(Boolean(statusRes.requiresSetupToken));
        }
      } catch {
        // Ignore startup network hiccup
      } finally {
        if (mounted) setAuthLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseRouteFromPath(window.location.pathname);
      setView(parsed.view);
      setSelectedCropId(parsed.cropId);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback(
    (nextView: AppView, opts?: NavigateOptions) => {
      const nextCropId = opts?.cropId !== undefined ? opts.cropId : selectedCropId;
      if (opts?.cropId !== undefined) setSelectedCropId(opts.cropId);
      if (
        opts?.search !== undefined ||
        opts?.district !== undefined ||
        opts?.category !== undefined ||
        opts?.compareCrop !== undefined
      ) {
        setSearchPreset((prev) => ({
          search: opts.search ?? prev.search,
          district: opts.district ?? prev.district,
          category: opts.category ?? prev.category,
          compareCrop: opts.compareCrop ?? prev.compareCrop,
        }));
      }
      setView(nextView);

      let targetPath = buildPathForView(nextView, nextCropId);
      if (nextView === 'compare' && opts?.compareCrop) {
        targetPath = `/compare?crop=${encodeURIComponent(opts.compareCrop)}`;
      }
      if (window.location.pathname + window.location.search !== targetPath) {
        if (opts?.replace) {
          window.history.replaceState(null, '', targetPath);
        } else {
          window.history.pushState(null, '', targetPath);
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [selectedCropId]
  );

  const loginWithPayload = useCallback((nextUser: User, nextToken: string) => {
    setUser(nextUser);
    setToken(nextToken);
    if (nextUser.role === 'ADMIN') {
      setAdminNeedsSetup(false);
    }
  }, []);

  const updateSessionUser = useCallback((nextUser: User) => {
    setUser(nextUser);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout failure
    }
    setUser(null);
    setToken(null);
    setNewInquiryCount(0);
    navigate('home', { replace: true });
  }, [apiFetch, navigate]);

  const setManualLocation = useCallback((lat: number, lng: number, label: string) => {
    setLocation({ lat, lng, label });
  }, []);

  const clearLocation = useCallback(() => {
    setLocation({ lat: null, lng: null, label: '' });
  }, []);

  const requestGpsLocation = useCallback((): Promise<boolean> => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        notify('Geolocation is not supported in this browser. Pick a district below.', 'error');
        resolve(false);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocation({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            label: `${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)}`,
          });
          notify(lang === 'kn' ? 'ನಿಮ್ಮ ಸ್ಥಳವನ್ನು ಗುರುತಿಸಲಾಗಿದೆ' : 'GPS location detected', 'success');
          resolve(true);
        },
        () => {
          notify(
            lang === 'kn'
              ? 'ಜಿಪಿಎಸ್ ಅನುಮತಿ ಲಭ್ಯವಿಲ್ಲ — ದಯವಿಟ್ಟು ನಗರ/ಜಿಲ್ಲೆ ಆಯ್ಕೆಮಾಡಿ'
              : 'GPS access denied — select a Karnataka city/district instead.',
            'error'
          );
          resolve(false);
        },
        { enableHighAccuracy: false, timeout: 6000 }
      );
    });
  }, [lang, notify]);

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        t,
        user,
        authLoading,
        adminNeedsSetup,
        requiresSetupToken,
        refreshAuthStatus,
        loginWithPayload,
        updateSessionUser,
        newInquiryCount,
        refreshInquiryCount,
        logout,
        apiFetch,
        view,
        selectedCropId,
        searchPreset,
        navigate,
        location,
        setManualLocation,
        clearLocation,
        requestGpsLocation,
        districts,
        notify,
      }}
    >
      {children}
      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              role="status"
              className={`px-4 py-3 rounded-xl shadow-lg border text-sm font-medium transition-all ${
                toast.type === 'error'
                  ? 'bg-[#FFF5F5] border-[#DC2626]/30 text-[#991B1B]'
                  : 'bg-[#E8F5E9] border-[#2E7D32]/30 text-[#1B5E20]'
              }`}
            >
              {toast.text}
            </div>
          ))}
        </div>
      )}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
