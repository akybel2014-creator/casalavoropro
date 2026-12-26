import { useEffect } from "react";
import { useLanguage } from "@/context/LanguageContext";
import { LANG_CONFIG, SUPPORTED_LANGS, localizePath } from "@/lib/i18n";

const SITE_ORIGIN = "https://casalavoropro.com";
const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/og-image.svg`;

function upsertMeta(selector, attrName, attrValue, content) {
  if (typeof document === "undefined") return;
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertCanonical(href) {
  if (typeof document === "undefined") return;
  let link = document.head.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    document.head.appendChild(link);
  }
  link.setAttribute("href", href);
}

function upsertHreflangLinks(strippedPath) {
  if (typeof document === "undefined") return;

  const existing = document.head.querySelectorAll('link[rel="alternate"][hreflang]');
  existing.forEach((node) => node.remove());

  for (const code of SUPPORTED_LANGS) {
    const meta = LANG_CONFIG[code];
    const altPath = localizePath(strippedPath, code);
    const link = document.createElement("link");
    link.setAttribute("rel", "alternate");
    link.setAttribute("hreflang", meta.hreflang);
    link.setAttribute("href", `${SITE_ORIGIN}${altPath}`);
    document.head.appendChild(link);
  }

  const defaultLink = document.createElement("link");
  defaultLink.setAttribute("rel", "alternate");
  defaultLink.setAttribute("hreflang", "x-default");
  defaultLink.setAttribute("href", `${SITE_ORIGIN}${localizePath(strippedPath, "it")}`);
  document.head.appendChild(defaultLink);
}

export default function SeoManager() {
  const { lang, langConfig, strippedPath, t } = useLanguage();

  useEffect(() => {
    const cleanPath = strippedPath === "/" ? "/" : strippedPath.replace(/\/+$/, "");
    const localizedPath = localizePath(cleanPath, lang);
    const canonicalUrl = `${SITE_ORIGIN}${localizedPath}`;
    const isPrivateArea =
      cleanPath.startsWith("/dashboard") ||
      cleanPath.startsWith("/area-privato") ||
      cleanPath.startsWith("/admin") ||
      cleanPath.startsWith("/payment") ||
      cleanPath.startsWith("/nuova-richiesta") ||
      cleanPath.startsWith("/r/") ||
      cleanPath === "/login" ||
      cleanPath === "/cambia-password" ||
      cleanPath === "/imposta-password" ||
      cleanPath === "/reset-password" ||
      cleanPath.startsWith("/recensione");

    const routes = t.seo.routes;
    const fallbackEntry = routes["/"];
    let routeEntry = routes[cleanPath];
    if (!routeEntry) {
      if (cleanPath.startsWith("/negozio/")) {
        routeEntry = routes["/negozio"] || routes["/marketplace"];
      } else if (cleanPath.startsWith("/blog/")) {
        routeEntry = routes["/blog"];
      } else if (cleanPath.startsWith("/aziende/")) {
        routeEntry = routes["/aziende"];
      } else if (cleanPath.startsWith("/noleggio/")) {
        routeEntry = routes["/noleggio"];
      } else if (cleanPath.startsWith("/marketplace/")) {
        routeEntry = routes["/marketplace"];
      } else if (cleanPath.startsWith("/ristrutturazioni/")) {
        routeEntry = routes["/ristrutturazioni"];
      }
    }
    routeEntry = routeEntry || fallbackEntry;

    if (document.documentElement.getAttribute("lang") !== lang) {
      document.documentElement.setAttribute("lang", lang);
    }

    document.title = routeEntry.title;
    upsertCanonical(canonicalUrl);
    upsertHreflangLinks(cleanPath);

    upsertMeta('meta[name="description"]', "name", "description", routeEntry.description);
    upsertMeta(
      'meta[name="robots"]',
      "name",
      "robots",
      isPrivateArea ? "noindex, nofollow" : "index, follow"
    );
    upsertMeta('meta[property="og:type"]', "property", "og:type", "website");
    upsertMeta('meta[property="og:site_name"]', "property", "og:site_name", "CasaLavoroPRO");
    upsertMeta('meta[property="og:locale"]', "property", "og:locale", langConfig.ogLocale);
    upsertMeta('meta[property="og:url"]', "property", "og:url", canonicalUrl);
    upsertMeta('meta[property="og:title"]', "property", "og:title", routeEntry.title);
    upsertMeta('meta[property="og:description"]', "property", "og:description", routeEntry.description);
    upsertMeta('meta[property="og:image"]', "property", "og:image", DEFAULT_OG_IMAGE);
    upsertMeta('meta[name="twitter:card"]', "name", "twitter:card", "summary_large_image");
    upsertMeta('meta[name="twitter:title"]', "name", "twitter:title", routeEntry.title);
    upsertMeta('meta[name="twitter:description"]', "name", "twitter:description", routeEntry.description);
    upsertMeta('meta[name="twitter:image"]', "name", "twitter:image", DEFAULT_OG_IMAGE);
  }, [lang, langConfig.ogLocale, strippedPath, t]);

  return null;
}
