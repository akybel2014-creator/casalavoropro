import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const SITE_ORIGIN = "https://casalavoropro.com";
const ACTIVE_LANGS = ["it", "es", "en", "pt", "fr", "de"];
const DEFAULT_LANG = "it";

const SERVICE_CATEGORIES = [
    "Edilizia & Muratura",
    "Idraulica & Termoidraulica",
    "Elettricità & Fotovoltaico",
    "Pittura, Cartongesso & Finiture",
    "Serramenti, Infissi & Fabbro",
    "Pavimenti & Rivestimenti",
    "Giardinaggio & Esterni",
    "Pulizie, Sanificazioni & Sgomberi",
    "Traslochi & Trasporti",
    "Tecnici & Pratiche Edilizie",
    "Corsi di formazione",
];

const ANNUNCI_CATEGORIES = [
    "Edilizia",
    "Movimentazione",
    "Giardinaggio",
    "Climatizzazione ed eventi",
    "Illuminazione e generatori",
    "Pulizia",
    "Autonoleggio",
    "Vendita & Usato",
];

const STATIC_ROUTES = [
    { path: "/", changefreq: "daily", priority: "1.0" },
    { path: "/aziende", changefreq: "daily", priority: "0.95" },
    { path: "/noleggio", changefreq: "daily", priority: "0.9" },
    { path: "/marketplace", changefreq: "daily", priority: "0.9" },
    { path: "/ristrutturazioni", changefreq: "weekly", priority: "0.85" },
    { path: "/prezzi", changefreq: "monthly", priority: "0.75" },
    { path: "/blog", changefreq: "weekly", priority: "0.8" },
    { path: "/blog/noleggio-e-attrezzature", changefreq: "monthly", priority: "0.7" },
    { path: "/blog/bonus-edilizi-2027", changefreq: "monthly", priority: "0.7" },
    { path: "/blog/ristrutturazioni-casa", changefreq: "monthly", priority: "0.7" },
    { path: "/blog/impianti-riscaldamento-casa", changefreq: "monthly", priority: "0.7" },
    { path: "/blog/efficienza-energetica-casa", changefreq: "monthly", priority: "0.7" },
    { path: "/blog/noleggiare-o-comprare-attrezzature-edili", changefreq: "monthly", priority: "0.7" },
    { path: "/blog/attrezzature-usate-da-cantiere-annuncio-chiaro", changefreq: "monthly", priority: "0.7" },
    { path: "/registrati", changefreq: "monthly", priority: "0.7" },
    { path: "/login", changefreq: "monthly", priority: "0.5" },
    { path: "/privacy-policy", changefreq: "yearly", priority: "0.3" },
    { path: "/termini", changefreq: "yearly", priority: "0.3" },
    { path: "/cookie-policy", changefreq: "yearly", priority: "0.3" },
    { path: "/gdpr", changefreq: "yearly", priority: "0.3" },
];

const CATEGORY_ROUTES = [
    ...SERVICE_CATEGORIES.map((catName) => ({
        path: `/aziende?categoria=${encodeURIComponent(catName)}`,
        changefreq: "daily",
        priority: "0.85",
    })),
    ...ANNUNCI_CATEGORIES.map((catName) => ({
        path: `/noleggio?categoria=${encodeURIComponent(catName)}`,
        changefreq: "daily",
        priority: "0.8",
    })),
    ...ANNUNCI_CATEGORIES.map((catName) => ({
        path: `/marketplace?categoria=${encodeURIComponent(catName)}`,
        changefreq: "daily",
        priority: "0.8",
    })),
];

function localizeRoutePath(rawPath, lang) {
    const qIdx = rawPath.indexOf("?");
    const pathPart = qIdx === -1 ? rawPath : rawPath.slice(0, qIdx);
    const searchPart = qIdx === -1 ? "" : rawPath.slice(qIdx);

    let localizedBase;
    if (lang === DEFAULT_LANG) {
        localizedBase = pathPart || "/";
    } else if (!pathPart || pathPart === "/") {
        localizedBase = `/${lang}/`;
    } else {
        localizedBase = `/${lang}${pathPart.startsWith("/") ? pathPart : `/${pathPart}`}`;
    }

    return `${localizedBase}${searchPart}`;
}

function escapeXml(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function buildHreflangAlternates(rawPath) {
    const links = ACTIVE_LANGS.map((altLang) => {
        const href = escapeXml(`${SITE_ORIGIN}${localizeRoutePath(rawPath, altLang)}`);
        return `    <xhtml:link rel="alternate" hreflang="${altLang}" href="${href}"/>`;
    });
    const xDefaultHref = escapeXml(`${SITE_ORIGIN}${localizeRoutePath(rawPath, DEFAULT_LANG)}`);
    links.push(`    <xhtml:link rel="alternate" hreflang="x-default" href="${xDefaultHref}"/>`);
    return links.join("\n");
}

export function buildSitemapXml() {
    const baseEntries = [...STATIC_ROUTES, ...CATEGORY_ROUTES];
    const itemsXml = [];

    for (const entry of baseEntries) {
        const alternatesXml = buildHreflangAlternates(entry.path);
        for (const lang of ACTIVE_LANGS) {
            const loc = escapeXml(`${SITE_ORIGIN}${localizeRoutePath(entry.path, lang)}`);
            itemsXml.push(`  <url>
    <loc>${loc}</loc>
${alternatesXml}
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`);
        }
    }

    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${itemsXml.join("\n")}
</urlset>
`;
}

const outPath = path.join(ROOT, "public", "sitemap.xml");
fs.writeFileSync(outPath, buildSitemapXml(), "utf8");
const totalUrls = (STATIC_ROUTES.length + CATEGORY_ROUTES.length) * ACTIVE_LANGS.length;
console.log(`Generated sitemap.xml at ${outPath} with ${totalUrls} localized URLs across ${ACTIVE_LANGS.length} languages.`);

