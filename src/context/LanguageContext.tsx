import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  type AppLang,
  type LangMeta,
  type TranslationSchema,
  LANG_CONFIG,
  LANG_OPTIONS,
  extractLangFromPathname,
  getTranslation,
  localizePath as localizePathHelper,
  normalizeLang,
  persistLanguagePreference,
} from "@/lib/i18n";

interface LanguageContextValue {
  lang: AppLang;
  langConfig: LangMeta;
  strippedPath: string;
  t: TranslationSchema;
  languages: LangMeta[];
  localizePath: (to: string, targetLang?: AppLang) => string;
  setLanguage: (nextLang: AppLang) => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();

  const { lang, strippedPath } = useMemo(
    () => extractLangFromPathname(location.pathname),
    [location.pathname]
  );

  const localizePath = useCallback(
    (to: string, targetLang?: AppLang) => localizePathHelper(to, targetLang ?? lang),
    [lang]
  );

  const setLanguage = useCallback(
    (rawNext: AppLang) => {
      const nextLang = normalizeLang(rawNext);
      persistLanguagePreference(nextLang);
      const currentFull = `${location.pathname}${location.search}${location.hash}`;
      const nextUrl = localizePathHelper(currentFull, nextLang);
      if (nextUrl !== currentFull) {
        navigate(nextUrl);
      }
    },
    [location.pathname, location.search, location.hash, navigate]
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      langConfig: LANG_CONFIG[lang],
      strippedPath,
      t: getTranslation(lang),
      languages: LANG_OPTIONS,
      localizePath,
      setLanguage,
    }),
    [lang, strippedPath, localizePath, setLanguage]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      lang: "it",
      langConfig: LANG_CONFIG.it,
      strippedPath: "/",
      t: getTranslation("it"),
      languages: LANG_OPTIONS,
      localizePath: (to: string, targetLang: AppLang = "it") => localizePathHelper(to, targetLang),
      setLanguage: (nextLang: AppLang) => persistLanguagePreference(normalizeLang(nextLang)),
    };
  }
  return ctx;
}
