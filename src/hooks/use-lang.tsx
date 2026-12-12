"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { translate, type Lang, type Params } from "@/lib/i18n";

const KEY = "shift-lang";

type LangValue = { lang: Lang; setLang: (lang: Lang) => void };

/* The choice lives in this browser's localStorage, so the store is read with useSyncExternalStore: the server and the
   first client render see English, and the saved language arrives right after hydration. */
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const read = (): Lang => { try { return localStorage.getItem(KEY) === "zh-CN" ? "zh-CN" : "en"; } catch { return "en"; } };
const setLang = (next: Lang) => {
  try { localStorage.setItem(KEY, next); } catch { /* private mode: kept for this visit only */ }
  listeners.forEach(listener => listener());
};

const LangContext = createContext<LangValue>({ lang: "en", setLang: () => {} });

/** English by default; the choice is kept in this browser and moves with <html lang>. */
export function LangProvider({ children }: { children: React.ReactNode }) {
  const lang = useSyncExternalStore(subscribe, read, () => "en" as Lang);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const value = useMemo(() => ({ lang, setLang }), [lang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

/** The language and its setter, for the picker. */
export function useLang() {
  return useContext(LangContext);
}

/** The translation function of this render, for the copy of a component. */
export function useTranslate() {
  const { lang } = useLang();
  return useCallback((text: string, params?: Params) => translate(text, lang, params), [lang]);
}
