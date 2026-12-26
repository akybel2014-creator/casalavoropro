import {
  type AppLang,
  extractLangFromPathname,
  getTranslation,
  LANG_CONFIG,
  localizePath,
  SUPPORTED_LANGS,
} from "../src/lib/i18n.ts";
import { matchIndexNowKeyFile } from "../server/indexnow.ts";

const SITE_ORIGIN = "https://casalavoropro.com";
const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/og-image.svg`;
const SITE_LOGO_OG_IMAGE = `${SITE_ORIGIN}/pwa-512x512.png`;

const REVIEW_INVITE_OG_BY_LANG: Record<AppLang, { title: string; description: string }> = {
  it: {
    title: "Lascia una valutazione su CasaLavoroPRO",
    description: "Valutazione rapida senza registrazione su CasaLavoroPRO. Bastano pochi secondi.",
  },
  es: {
    title: "Deja una valoración en CasaLavoroPRO",
    description: "Valoración rápida sin registro en CasaLavoroPRO. Solo tarda unos segundos.",
  },
  en: {
    title: "Leave a rating on CasaLavoroPRO",
    description: "Quick rating on CasaLavoroPRO with no sign-up required. Takes just a few seconds.",
  },
  pt: {
    title: "Deixe uma avaliação no CasaLavoroPRO",
    description: "Avaliação rápida sem registo no CasaLavoroPRO. Demora apenas alguns segundos.",
  },
  fr: {
    title: "Laissez un avis sur CasaLavoroPRO",
    description: "Évaluation rapide sans inscription sur CasaLavoroPRO. Quelques secondes suffisent.",
  },
  de: {
    title: "Bewertung auf CasaLavoroPRO abgeben",
    description: "Schnelle Bewertung ohne Registrierung auf CasaLavoroPRO. Dauert nur wenige Sekunden.",
  },
};

const STATIC_SKIP_PREFIXES = ["/api/", "/media/", "/.well-known/", "/assets/", "/icons/"];
const STATIC_SKIP_EXACT = new Set([
  "/sitemap.xml",
  "/robots.txt",
  "/llms.txt",
  "/googleb26d6fda145af511.html",
  "/sw.js",
  "/manifest.webmanifest",
  "/favicon.svg",
  "/favicon.ico",
  "/og-image.svg",
  "/apple-touch-icon.png",
  "/pwa-192x192.png",
  "/pwa-512x512.png",
]);
const STATIC_EXT_RE =
  /\.(json|xml|txt|js|mjs|cjs|ts|css|map|svg|png|jpe?g|webp|gif|ico|woff2?|ttf|eot|webmanifest|pdf|mp4|webm|avif)$/i;

interface SchemaLocaleMeta {
  inLanguage: string;
  metaLanguage: string;
  availableLanguage: string[];
  areaServed:
    | { "@type": "Country"; name: string }
    | Array<{ "@type": "Country"; name: string }>;
  orgDescription: string;
}

const SCHEMA_BY_LANG: Record<AppLang, SchemaLocaleMeta> = {
  it: {
    inLanguage: "it-IT",
    metaLanguage: "Italian",
    availableLanguage: ["Italian", "Spanish", "English", "Portuguese", "French", "German"],
    areaServed: { "@type": "Country", name: "Italy" },
    orgDescription:
      "CasaLavoroPRO è la piattaforma italiana gratuita che mette in contatto diretto privati, artigiani, professionisti della casa, consulenti energetici e imprese edili in tutta Italia, senza vendita di lead né crediti a pagamento.",
  },
  es: {
    inLanguage: "es-ES",
    metaLanguage: "Spanish",
    availableLanguage: ["Spanish", "Italian", "English", "Portuguese", "French", "German"],
    areaServed: { "@type": "Country", name: "Spain" },
    orgDescription:
      "CasaLavoroPRO es la plataforma gratuita que conecta directamente a particulares, profesionales del hogar, consultores energéticos y empresas de reformas en España, sin venta de leads ni créditos.",
  },
  en: {
    inLanguage: "en",
    metaLanguage: "English",
    availableLanguage: ["English", "Italian", "Spanish", "Portuguese", "French", "German"],
    areaServed: [
      { "@type": "Country", name: "United Kingdom" },
      { "@type": "Country", name: "United States" },
      { "@type": "Country", name: "Italy" },
      { "@type": "Country", name: "Spain" },
      { "@type": "Country", name: "Portugal" },
      { "@type": "Country", name: "France" },
      { "@type": "Country", name: "Germany" },
    ],
    orgDescription:
      "CasaLavoroPRO is the free platform connecting homeowners directly with tradespeople, home professionals, energy consultants and construction companies with zero quote fees or paid credits.",
  },
  pt: {
    inLanguage: "pt-PT",
    metaLanguage: "Portuguese",
    availableLanguage: ["Portuguese", "Italian", "Spanish", "English", "French", "German"],
    areaServed: { "@type": "Country", name: "Portugal" },
    orgDescription:
      "CasaLavoroPRO é a plataforma gratuita que liga diretamente particulares, profissionais da casa, consultores energéticos e empresas de construção em Portugal, sem custos por orçamento nem créditos.",
  },
  fr: {
    inLanguage: "fr-FR",
    metaLanguage: "French",
    availableLanguage: ["French", "Italian", "Spanish", "English", "Portuguese", "German"],
    areaServed: { "@type": "Country", name: "France" },
    orgDescription:
      "CasaLavoroPRO est la plateforme gratuite qui met directement en relation particuliers, artisans, professionnels du bâtiment et conseillers énergétiques en France, sans frais de devis ni crédits.",
  },
  de: {
    inLanguage: "de-DE",
    metaLanguage: "German",
    availableLanguage: ["German", "Italian", "Spanish", "English", "Portuguese", "French"],
    areaServed: { "@type": "Country", name: "Germany" },
    orgDescription:
      "CasaLavoroPRO ist die kostenlose Plattform, die Privatpersonen direkt mit Handwerkern, Bauunternehmen und Energieberatern in Deutschland verbindet – ohne Angebotsgebühren und ohne Credits.",
  },
};

export interface EdgeSeoContext {
  lang: AppLang;
  strippedPath: string;
  canonicalUrl: string;
  ogLocale: string;
  robots: "index, follow" | "noindex, nofollow";
  metaLanguage: string;
  title: string;
  description: string;
  ogSiteName: string;
  ogImage: string;
  isReviewInviteRoute: boolean;
  hreflangLinks: Array<{ hreflang: string; href: string }>;
  jsonLdString: string;
}

export function shouldBypassEdgeSeo(pathname: string, method = "GET"): boolean {
  const upperMethod = method.toUpperCase();
  if (upperMethod !== "GET" && upperMethod !== "HEAD") {
    return true;
  }
  const clean = String(pathname || "/").split("?")[0];
  if (STATIC_SKIP_EXACT.has(clean)) {
    return true;
  }
  for (const prefix of STATIC_SKIP_PREFIXES) {
    if (clean.startsWith(prefix)) {
      return true;
    }
  }
  if (STATIC_EXT_RE.test(clean)) {
    return true;
  }
  return false;
}

function isPrivateRoute(cleanPath: string): boolean {
  return (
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
    cleanPath.startsWith("/recensione")
  );
}

function resolveRouteSeoMeta(lang: AppLang, cleanPath: string): { title: string; description: string } {
  const t = getTranslation(lang);
  const routes = t.seo.routes;
  if (routes[cleanPath]) {
    return routes[cleanPath];
  }
  if (cleanPath.startsWith("/negozio/")) {
    return routes["/negozio"] || routes["/marketplace"] || routes["/"];
  }
  if (cleanPath.startsWith("/blog/") && routes["/blog"]) {
    return routes["/blog"];
  }
  if (cleanPath.startsWith("/aziende/") && routes["/aziende"]) {
    return routes["/aziende"];
  }
  if (cleanPath.startsWith("/noleggio/") && routes["/noleggio"]) {
    return routes["/noleggio"];
  }
  if (cleanPath.startsWith("/marketplace/") && routes["/marketplace"]) {
    return routes["/marketplace"];
  }
  if (cleanPath.startsWith("/ristrutturazioni/") && routes["/ristrutturazioni"]) {
    return routes["/ristrutturazioni"];
  }
  return routes["/"];
}

function escapeAttr(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function buildEdgeSeoContext(pathname: string): EdgeSeoContext {
  const { lang, strippedPath } = extractLangFromPathname(pathname);
  const cleanPath = strippedPath === "/" ? "/" : strippedPath.replace(/\/+$/, "") || "/";
  const localizedPath = localizePath(cleanPath, lang);
  const canonicalUrl = `${SITE_ORIGIN}${localizedPath}`;
  const langCfg = LANG_CONFIG[lang];
  const schemaCfg = SCHEMA_BY_LANG[lang];
  const isReviewInviteRoute = cleanPath === "/recensione" || cleanPath.startsWith("/recensione/");
  const routeMeta = isReviewInviteRoute
    ? REVIEW_INVITE_OG_BY_LANG[lang]
    : resolveRouteSeoMeta(lang, cleanPath);

  const hreflangLinks = SUPPORTED_LANGS.map((code) => ({
    hreflang: LANG_CONFIG[code].hreflang,
    href: `${SITE_ORIGIN}${localizePath(cleanPath, code)}`,
  }));
  hreflangLinks.push({
    hreflang: "x-default",
    href: `${SITE_ORIGIN}${localizePath(cleanPath, "it")}`,
  });

  const websiteHomeUrl = `${SITE_ORIGIN}${localizePath("/", lang)}`;
  const searchTargetTemplate = `${SITE_ORIGIN}${localizePath("/aziende", lang)}?q={search_term_string}`;

  const isCollectionPage =
    cleanPath === "/marketplace" ||
    cleanPath === "/noleggio" ||
    cleanPath === "/aziende" ||
    cleanPath === "/categorie" ||
    cleanPath === "/blog";
  const isShopPage = cleanPath.startsWith("/negozio/");
  const pageNode: Record<string, unknown> = {
    "@type": isShopPage ? "Store" : isCollectionPage ? "CollectionPage" : "WebPage",
    "@id": `${canonicalUrl}#webpage`,
    url: canonicalUrl,
    name: routeMeta.title,
    description: routeMeta.description,
    inLanguage: schemaCfg.inLanguage,
    isPartOf: { "@id": `${SITE_ORIGIN}/#website` },
  };
  if (isShopPage) {
    delete pageNode.inLanguage;
    delete pageNode.isPartOf;
    pageNode["@id"] = `${canonicalUrl}#store`;
    pageNode.mainEntityOfPage = canonicalUrl;
  }

  const graphNodes: Record<string, unknown>[] = [
    {
      "@type": "Organization",
      "@id": `${SITE_ORIGIN}/#organization`,
      name: "CasaLavoroPRO",
      url: `${SITE_ORIGIN}/`,
      logo: `${SITE_ORIGIN}/pwa-512x512.png`,
      description: schemaCfg.orgDescription,
      areaServed: schemaCfg.areaServed,
      sameAs: [
        "https://www.facebook.com/share/1FJHmFrYxj/",
        "https://www.facebook.com/share/g/1AL3hQKWZr/",
        "https://www.instagram.com/casalavoropro/",
        "https://www.tiktok.com/@casalavoropro",
      ],
      contactPoint: {
        "@type": "ContactPoint",
        email: "info@casalavoropro.com",
        contactType: "customer support",
        availableLanguage: schemaCfg.availableLanguage,
      },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_ORIGIN}/#website`,
      url: websiteHomeUrl,
      name: "CasaLavoroPRO",
      inLanguage: schemaCfg.inLanguage,
      publisher: {
        "@id": `${SITE_ORIGIN}/#organization`,
      },
      potentialAction: {
        "@type": "SearchAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: searchTargetTemplate,
        },
        "query-input": "required name=search_term_string",
      },
    },
  ];
  if (!isPrivateRoute(cleanPath) && cleanPath !== "/") {
    graphNodes.push(pageNode);
  }

  const jsonLdPayload = {
    "@context": "https://schema.org",
    "@graph": graphNodes,
  };

  // Escape '<' so </script> can never break out of <script type="application/ld+json">
  const jsonLdString = JSON.stringify(jsonLdPayload, null, 2).replace(/</g, "\\u003c");

  return {
    lang,
    strippedPath: cleanPath,
    canonicalUrl,
    ogLocale: langCfg.ogLocale,
    robots: isPrivateRoute(cleanPath) ? "noindex, nofollow" : "index, follow",
    metaLanguage: schemaCfg.metaLanguage,
    title: routeMeta.title,
    description: routeMeta.description,
    ogSiteName: "CasaLavoroPRO",
    ogImage: isReviewInviteRoute ? SITE_LOGO_OG_IMAGE : DEFAULT_OG_IMAGE,
    isReviewInviteRoute,
    hreflangLinks,
    jsonLdString,
  };
}

interface HtmlRewriterElement {
  setAttribute(name: string, value: string): void;
  setInnerContent(content: string, options?: { html?: boolean }): void;
  append(content: string, options?: { html?: boolean }): void;
  remove(): void;
}

interface HtmlRewriterLike {
  on(
    selector: string,
    handlers: { element?: (el: HtmlRewriterElement) => void }
  ): HtmlRewriterLike;
  transform(response: Response): Response;
}

interface CfPagesContext {
  request: Request;
  env?: {
    INDEXNOW_KEY?: string;
    [key: string]: unknown;
  };
  next: () => Promise<Response>;
}

export async function onRequest(context: CfPagesContext): Promise<Response> {
  const url = new URL(context.request.url);
  const method = context.request.method.toUpperCase();
  if (method === "GET" || method === "HEAD") {
    const matchedKey = matchIndexNowKeyFile(url.pathname, String(context.env?.INDEXNOW_KEY || ""));
    if (matchedKey) {
      return new Response(method === "HEAD" ? null : matchedKey, {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "public, max-age=3600",
        },
      });
    }
  }

  if (shouldBypassEdgeSeo(url.pathname, context.request.method)) {
    return context.next();
  }

  const response = await context.next();
  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  if (!contentType.includes("text/html")) {
    return response;
  }

  const RewriterCtor = (globalThis as { HTMLRewriter?: new () => HtmlRewriterLike }).HTMLRewriter;
  if (!RewriterCtor) {
    return response;
  }

  const seo = buildEdgeSeoContext(url.pathname);
  const hreflangHtml = seo.hreflangLinks
    .map(
      (item) =>
        `\n    <link rel="alternate" hreflang="${escapeAttr(item.hreflang)}" href="${escapeAttr(item.href)}" />`
    )
    .join("");

  let replacedBaseJsonLd = false;

  const rewriter = new RewriterCtor()
    .on("html", {
      element(el) {
        el.setAttribute("lang", seo.lang);
      },
    })
    .on("title", {
      element(el) {
        el.setInnerContent(seo.title, { html: false });
      },
    })
    .on('meta[name="description"]', {
      element(el) {
        el.setAttribute("content", seo.description);
      },
    })
    .on('meta[name="robots"]', {
      element(el) {
        el.setAttribute("content", seo.robots);
      },
    })
    .on('meta[name="language"]', {
      element(el) {
        el.setAttribute("content", seo.metaLanguage);
      },
    })
    .on('link[rel="canonical"]', {
      element(el) {
        el.setAttribute("href", seo.canonicalUrl);
      },
    })
    .on('meta[property="og:site_name"]', {
      element(el) {
        el.setAttribute("content", seo.ogSiteName);
      },
    })
    .on('meta[property="og:locale"]', {
      element(el) {
        el.setAttribute("content", seo.ogLocale);
      },
    })
    .on('meta[property="og:url"]', {
      element(el) {
        el.setAttribute("content", seo.canonicalUrl);
      },
    })
    .on('meta[property="og:title"]', {
      element(el) {
        el.setAttribute("content", seo.title);
      },
    })
    .on('meta[property="og:description"]', {
      element(el) {
        el.setAttribute("content", seo.description);
      },
    })
    .on('meta[property="og:image"]', {
      element(el) {
        el.setAttribute("content", seo.ogImage);
      },
    })
    .on('meta[name="twitter:title"]', {
      element(el) {
        el.setAttribute("content", seo.title);
      },
    })
    .on('meta[name="twitter:description"]', {
      element(el) {
        el.setAttribute("content", seo.description);
      },
    })
    .on('meta[name="twitter:image"]', {
      element(el) {
        el.setAttribute("content", seo.ogImage);
      },
    })
    .on('link[rel="alternate"][hreflang]', {
      element(el) {
        el.remove();
      },
    })
    .on("head", {
      element(el) {
        const extraOgImageMeta = seo.isReviewInviteRoute
          ? `\n    <meta property="og:image:secure_url" content="${escapeAttr(seo.ogImage)}" />\n    <meta property="og:image:type" content="image/png" />\n    <meta property="og:image:width" content="512" />\n    <meta property="og:image:height" content="512" />\n    <meta property="og:image:alt" content="Logo CasaLavoroPRO" />`
          : "";
        el.append(`${extraOgImageMeta}${hreflangHtml}`, { html: true });
      },
    })
    .on('script[type="application/ld+json"]', {
      element(el) {
        if (!replacedBaseJsonLd) {
          replacedBaseJsonLd = true;
          el.setInnerContent(`\n${seo.jsonLdString}\n    `, { html: true });
        }
      },
    });

  return rewriter.transform(response);
}
