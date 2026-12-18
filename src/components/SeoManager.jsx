import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const SITE_ORIGIN = "https://casalavoropro.com";
const DEFAULT_TITLE = "CasaLavoroPRO — Trova Artigiani e Professionisti in tutta Italia";
const DEFAULT_DESCRIPTION =
    "Piattaforma gratuita per trovare artigiani, idraulici, elettricisti, imbianchini e imprese edili in tutta Italia. Nessun costo a preventivo, contatto diretto e annunci locali.";
const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/og-image.svg`;

const ROUTE_META = {
    "/": {
        title: DEFAULT_TITLE,
        description: DEFAULT_DESCRIPTION,
    },
    "/aziende": {
        title: "Directory Artigiani, Imprese e Professionisti in Italia | CasaLavoroPRO",
        description:
            "Cerca artigiani, idraulici, elettricisti, imbianchini, consulenti energetici e imprese edili nella tua città. Contatto diretto senza commissioni.",
    },
    "/noleggio": {
        title: "Noleggio Attrezzature e Mezzi da Cantiere in Italia | CasaLavoroPRO",
        description:
            "Trova attrezzature edili, piattaforme, ponteggi e mezzi da cantiere a noleggio dalle imprese locali in tutta Italia.",
    },
    "/marketplace": {
        title: "Annunci Attrezzature Usate e Materiali Edili | CasaLavoroPRO",
        description:
            "Esplora gli annunci locali di attrezzature usate, utensili e macchinari da lavoro su CasaLavoroPRO.",
    },
    "/ristrutturazioni": {
        title: "Ristrutturazioni Casa: Contatto Diretto con Imprese Italiane | CasaLavoroPRO",
        description:
            "Trova imprese per ristrutturare casa, bagno, cucina o impianti in tutta Italia con contatto diretto e zero costi a preventivo.",
    },
    "/prezzi": {
        title: "Piattaforma Gratuita per Artigiani e Privati | CasaLavoroPRO",
        description:
            "CasaLavoroPRO è gratuita: nessun costo a preventivo, nessun credito da acquistare e contatto diretto tra privati e professionisti.",
    },
    "/blog": {
        title: "Guide Casa, Impianti, Ristrutturazioni e Lavoro | CasaLavoroPRO",
        description:
            "Approfondimenti pratici su ristrutturazioni, impianti termici, efficienza energetica, attrezzature e normative in Italia.",
    },
    "/registrati": {
        title: "Registrati Gratis — Privati, Artigiani e Aziende | CasaLavoroPRO",
        description:
            "Crea gratuitamente il tuo account privato o aziendale su CasaLavoroPRO e entra in contatto diretto in tutta Italia.",
    },
    "/login": {
        title: "Accedi al tuo Account | CasaLavoroPRO",
        description: "Accedi alla tua area personale o aziendale su CasaLavoroPRO.",
    },
};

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

export default function SeoManager() {
    const { pathname } = useLocation();

    useEffect(() => {
        const cleanPath = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
        const canonicalUrl = `${SITE_ORIGIN}${cleanPath}`;
        const isPrivateArea =
            cleanPath.startsWith("/dashboard") ||
            cleanPath.startsWith("/area-privato") ||
            cleanPath.startsWith("/admin") ||
            cleanPath.startsWith("/payment") ||
            cleanPath === "/cambia-password" ||
            cleanPath === "/imposta-password" ||
            cleanPath === "/reset-password";

        const routeEntry = ROUTE_META[cleanPath] || {
            title: DEFAULT_TITLE,
            description: DEFAULT_DESCRIPTION,
        };

        if (document.documentElement.getAttribute("lang") !== "it") {
            document.documentElement.setAttribute("lang", "it");
        }
        document.title = routeEntry.title;
        upsertCanonical(canonicalUrl);
        upsertMeta('meta[name="description"]', "name", "description", routeEntry.description);
        upsertMeta(
            'meta[name="robots"]',
            "name",
            "robots",
            isPrivateArea ? "noindex, nofollow" : "index, follow"
        );
        upsertMeta('meta[property="og:type"]', "property", "og:type", "website");
        upsertMeta('meta[property="og:site_name"]', "property", "og:site_name", "CasaLavoroPRO");
        upsertMeta('meta[property="og:locale"]', "property", "og:locale", "it_IT");
        upsertMeta('meta[property="og:url"]', "property", "og:url", canonicalUrl);
        upsertMeta('meta[property="og:title"]', "property", "og:title", routeEntry.title);
        upsertMeta('meta[property="og:description"]', "property", "og:description", routeEntry.description);
        upsertMeta('meta[property="og:image"]', "property", "og:image", DEFAULT_OG_IMAGE);
        upsertMeta('meta[name="twitter:card"]', "name", "twitter:card", "summary_large_image");
        upsertMeta('meta[name="twitter:title"]', "name", "twitter:title", routeEntry.title);
        upsertMeta('meta[name="twitter:description"]', "name", "twitter:description", routeEntry.description);
        upsertMeta('meta[name="twitter:image"]', "name", "twitter:image", DEFAULT_OG_IMAGE);
    }, [pathname]);

    return null;
}
