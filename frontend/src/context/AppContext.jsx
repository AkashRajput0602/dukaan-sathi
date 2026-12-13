import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, setToken, whenSignedOut } from '../services/api.js';
import { configureFormat } from '../services/format.js';
import { applyPageLanguage, setLanguage } from '../i18n/translate.js';
import { useHoverSpeech } from '../hooks/useHoverSpeech.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);
const read = (k, d = null) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage unavailable */ } };
setToken(read('ds.token'));

export function AppProvider({ children }) {
  const [business, setBusinessState] = useState(undefined); // undefined = loading, null = signed out
  const [guestLanguage, setGuestLanguage] = useState(read('ds.lang', 'en'));
  const [speakReplies, setSpeakRepliesState] = useState(read('ds.speak', '1') === '1');
  const [config, setConfig] = useState(null);
  const [serverDown, setServerDown] = useState(false);
  const [version, setVersion] = useState(0);
  const [toast, setToast] = useState(null);
  const [hoverSpeech, setHoverSpeechState] = useState(read('ds.hover', '0') === '1');
  const language = business?.language ?? guestLanguage;
  setLanguage(language); // t() is read while rendering
  useHoverSpeech(hoverSpeech, language);

  const setBusiness = useCallback((b) => { configureFormat(b); setBusinessState(b); if (b) write('ds.lang', b.language); }, []);
  const signedOut = useCallback(() => { setToken(null); write('ds.token', null); try { sessionStorage.clear(); } catch { /* ignore */ } setBusinessState(null); }, []);
  const signIn = useCallback((r) => { setToken(r.token); write('ds.token', r.token); setBusiness(r.business); }, [setBusiness]);

  const loadMe = useCallback(() => {
    if (!read('ds.token')) return setBusinessState(null);
    return api.me().then((r) => { setBusiness(r.business); setServerDown(false); }).catch((e) => { if (e.status === 401) signedOut(); else setServerDown(true); });
  }, [setBusiness, signedOut]);
  useEffect(() => { whenSignedOut(signedOut); loadMe(); }, [loadMe, signedOut]);

  const loadConfig = useCallback(() => api.config().then((c) => { setConfig(c); setServerDown(false); }).catch(() => setServerDown(true)), []);
  useEffect(() => { loadConfig(); const t = setInterval(loadConfig, 30000); return () => clearInterval(t); }, [loadConfig]);
  useEffect(() => { if (serverDown) { const t = setInterval(() => { loadConfig(); if (business === undefined) loadMe(); }, 3000); return () => clearInterval(t); } return undefined; }, [serverDown, loadConfig, loadMe, business]);

  // The phone app writes to the same database, so watch for its changes and reload when something moved.
  const marker = useRef(null), businessId = business?._id;
  useEffect(() => {
    if (!businessId) return undefined;
    marker.current = null;
    const look = () => { if (!document.hidden) api.changes().then(({ marker: m }) => { if (m !== marker.current) { setVersion((v) => v + 1); api.me().then((r) => setBusiness(r.business)).catch(() => {}); } marker.current = m; }).catch(() => {}); };
    look();
    const t = setInterval(look, 2500);
    document.addEventListener('visibilitychange', look);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', look); };
  }, [businessId, setBusiness]);

  // Offline dictionary for interface text. Names and notes typed by the owner carry data-no-translate.
  useEffect(() => {
    const root = document.getElementById('root');
    document.documentElement.lang = language;
    let scheduled = false;
    const apply = () => { scheduled = false; applyPageLanguage(root, language); };
    apply();
    const o = new MutationObserver(() => { if (!scheduled) { scheduled = true; queueMicrotask(apply); } });
    o.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'title', 'aria-label'] });
    return () => o.disconnect();
  }, [language]);

  const showToast = useCallback((message, tone = 'ok') => setToast({ message, tone, id: Date.now() }), []);
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(null), 4000); return () => clearTimeout(t); }, [toast]);

  const value = useMemo(() => ({
    business, setBusiness, signIn, signOut: () => api.logout().catch(() => {}).finally(signedOut), language, setGuestLanguage: (l) => { setGuestLanguage(l); write('ds.lang', l); },
    saveBusiness: async (patch) => { const r = await api.updateBusiness(patch); setBusiness(r.business); return r.business; },
    speakReplies, setSpeakReplies: (v) => { setSpeakRepliesState(v); write('ds.speak', v ? '1' : '0'); },
    hoverSpeech, setHoverSpeech: (v) => { setHoverSpeechState(v); write('ds.hover', v ? '1' : '0'); },
    config, serverDown, version, refresh: () => setVersion((v) => v + 1), reloadConfig: loadConfig, toast, showToast,
  }), [business, setBusiness, signIn, signedOut, language, speakReplies, hoverSpeech, config, serverDown, version, toast, showToast, loadConfig]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Loads data and reloads it when records change. Old data stays visible while new data arrives. */
export function useLoad(fn, deps = []) {
  const { version } = useApp();
  const [s, set] = useState({ data: null, error: '', loading: true });
  useEffect(() => {
    let live = true;
    set((x) => ({ ...x, loading: true }));
    fn().then((data) => live && set({ data, error: '', loading: false })).catch((e) => live && set((x) => ({ ...x, error: e.message, loading: false })));
    return () => { live = false; };
  }, [version, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
  return s;
}
