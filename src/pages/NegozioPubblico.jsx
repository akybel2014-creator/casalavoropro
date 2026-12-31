import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Building2, Check, Loader2, Mail, MapPin, MessageCircle, Package, Phone, Store, Truck } from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { AnnuncioCard, resolveFotoPath, waLink } from "@/components/AnnuncioCard";
import { useLanguage } from "@/context/LanguageContext";
import { getTranslation } from "@/lib/i18n";

function ShopLogo({ name, logoUrl }) {
    const resolved = logoUrl ? resolveFotoPath(logoUrl) : null;
    const initial = String(name || "N").trim().charAt(0).toUpperCase() || "N";

    if (resolved) {
        return (
            <img
                src={resolved}
                alt={name}
                className="h-20 w-20 sm:h-24 sm:w-24 rounded-2xl border border-white/15 bg-[#070B14] object-cover shrink-0 shadow-lg"
            />
        );
    }

    return (
        <div
            aria-hidden="true"
            className="flex h-20 w-20 sm:h-24 sm:w-24 shrink-0 items-center justify-center rounded-2xl border border-[#FF6A00]/30 bg-[#FF6A00]/15 font-display text-3xl sm:text-4xl font-black text-[#FF6A00] shadow-lg"
        >
            {initial}
        </div>
    );
}

export default function NegozioPubblico() {
    const { slug } = useParams();
    const { t, localizePath, lang } = useLanguage();
    const sm = t?.shopManager ?? getTranslation("it").shopManager;

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [negozio, setNegozio] = useState(null);
    const [prodotti, setProdotti] = useState([]);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            setLoading(true);
            setError("");
            try {
                const { data } = await api.get(`/negozi/${encodeURIComponent(slug || "")}`, {
                    params: { _t: Date.now(), lang },
                });
                if (cancelled) return;
                setNegozio(data?.negozio || null);
                setProdotti(Array.isArray(data?.prodotti) ? data.prodotti : []);
            } catch (err) {
                if (cancelled) return;
                setNegozio(null);
                setProdotti([]);
                setError(err?.response?.status === 404 ? "not_found" : formatApiError(err));
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        load();
        return () => {
            cancelled = true;
        };
    }, [slug, lang]);

    useEffect(() => {
        if (typeof document === "undefined") return undefined;

        const existingShopScript = document.head.querySelector('script[data-seo-shop="true"]');
        if (existingShopScript) existingShopScript.remove();

        const robotsMeta = document.head.querySelector('meta[name="robots"]');
        const prevRobots = robotsMeta ? robotsMeta.getAttribute("content") : null;

        if (!loading && (!negozio || error === "not_found")) {
            if (robotsMeta) robotsMeta.setAttribute("content", "noindex, nofollow");
            return () => {
                if (robotsMeta && prevRobots) robotsMeta.setAttribute("content", prevRobots);
            };
        }

        if (!negozio) return undefined;

        const canonicalUrl = `${window.location.origin}${localizePath(`/negozio/${negozio.slug || slug || ""}`)}`;
        const zone = [negozio.citta, negozio.provincia ? `(${negozio.provincia})` : ""].filter(Boolean).join(" ");
        const pageTitle = `${negozio.nome} | CasaLavoroPRO`;
        const pageDesc = (
            negozio.bio ||
            `Scopri i prodotti e le attrezzature di ${negozio.nome}${zone ? ` a ${zone}` : ""} su CasaLavoroPRO.`
        ).slice(0, 160);

        document.title = pageTitle;
        const setMeta = (selector, value) => {
            const el = document.head.querySelector(selector);
            if (el) el.setAttribute("content", value);
        };
        const canonicalEl = document.head.querySelector('link[rel="canonical"]');
        if (canonicalEl) canonicalEl.setAttribute("href", canonicalUrl);
        if (robotsMeta) robotsMeta.setAttribute("content", "index, follow");
        setMeta('meta[name="description"]', pageDesc);
        setMeta('meta[property="og:url"]', canonicalUrl);
        setMeta('meta[property="og:title"]', pageTitle);
        setMeta('meta[property="og:description"]', pageDesc);
        setMeta('meta[name="twitter:title"]', pageTitle);
        setMeta('meta[name="twitter:description"]', pageDesc);

        const shopJsonLd = {
            "@context": "https://schema.org",
            "@type": "Store",
            name: negozio.nome,
            url: canonicalUrl,
            description: pageDesc,
            ...(negozio.logo_url ? { image: resolveFotoPath(negozio.logo_url) } : {}),
            ...(negozio.citta || negozio.provincia
                ? {
                      address: {
                          "@type": "PostalAddress",
                          ...(negozio.citta ? { addressLocality: negozio.citta } : {}),
                          ...(negozio.provincia ? { addressRegion: negozio.provincia } : {}),
                          addressCountry: "IT",
                      },
                  }
                : {}),
        };

        const script = document.createElement("script");
        script.type = "application/ld+json";
        script.setAttribute("data-seo-shop", "true");
        script.textContent = JSON.stringify(shopJsonLd).replace(/</g, "\\u003c");
        document.head.appendChild(script);

        return () => {
            script.remove();
        };
    }, [loading, negozio, error, slug, localizePath]);

    if (loading) {
        return (
            <div className="min-h-screen bg-[#070B14] px-4 pt-32 pb-24 flex items-center justify-center text-slate-300">
                <Loader2 className="h-6 w-6 animate-spin text-[#FF6A00] mr-2.5" aria-hidden="true" />
                <span>{t?.common?.loading || "Caricamento…"}</span>
            </div>
        );
    }

    if (!negozio || error === "not_found") {
        return (
            <div className="min-h-screen bg-[#070B14] px-4 pt-32 pb-24 flex items-center justify-center">
                <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#101726] p-8 text-center text-[#F8FAFC] shadow-2xl">
                    <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 text-slate-400">
                        <Store className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <h1 className="font-display text-2xl font-bold">{sm.publicNotFoundTitle}</h1>
                    <p className="mt-2 text-sm text-slate-400">{error && error !== "not_found" ? error : sm.publicNotFoundBody}</p>
                    <Link
                        to={localizePath("/marketplace")}
                        className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF6A00] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#e55f00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101726]"
                    >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        {sm.backToMarketplace}
                    </Link>
                </div>
            </div>
        );
    }

    const isArtigiano = negozio.tipo_venditore === "artigiano";
    const zoneLabel = [negozio.citta, negozio.provincia ? `(${negozio.provincia})` : ""].filter(Boolean).join(" ");
    const waHref = negozio.telefono ? waLink(negozio.telefono, `${negozio.nome}`) : null;
    const safeAziendaId =
        isArtigiano && /^[a-zA-Z0-9_-]{3,80}$/.test(String(negozio.azienda_id || ""))
            ? String(negozio.azienda_id)
            : "";
    const hasRagioneSociale =
        isArtigiano &&
        negozio.ragione_sociale &&
        String(negozio.ragione_sociale).trim().toLowerCase() !== String(negozio.nome || "").trim().toLowerCase();
    const countLabel =
        prodotti.length === 1
            ? `1 ${sm.publicProductsCountSingular}`
            : `${prodotti.length} ${sm.publicProductsCountPlural}`;

    return (
        <div className="min-h-screen bg-[#070B14] text-[#F8FAFC] pt-28 sm:pt-32 pb-24" data-testid="negozio-pubblico-page">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <Link
                    to={localizePath("/marketplace")}
                    className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 transition-colors hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00] rounded-lg px-1 py-0.5"
                >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    {sm.backToMarketplace}
                </Link>

                {/* Header vetrina */}
                <section className="rounded-3xl border border-white/10 bg-[#101726] p-6 sm:p-8 shadow-2xl">
                    <div className="flex flex-col sm:flex-row sm:items-start gap-5 sm:gap-6">
                        <ShopLogo name={negozio.nome} logoUrl={negozio.logo_url} />

                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <h1 className="font-display text-2xl sm:text-3xl font-black tracking-tight text-[#F8FAFC]">
                                    {negozio.nome}
                                </h1>
                                <span
                                    className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${
                                        isArtigiano
                                            ? "border-[#10B981]/30 bg-[#10B981]/15 text-[#10B981]"
                                            : "border-white/15 bg-white/5 text-slate-200"
                                    }`}
                                >
                                    {isArtigiano ? sm.vendorArtisan : sm.vendorPrivate}
                                </span>
                            </div>

                            {hasRagioneSociale && (
                                <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-medium text-slate-300">
                                    <Building2 className="h-4 w-4 text-[#10B981] shrink-0" aria-hidden="true" />
                                    {negozio.ragione_sociale}
                                </p>
                            )}

                            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-slate-300">
                                {zoneLabel && (
                                    <span className="inline-flex items-center gap-1.5">
                                        <MapPin className="h-4 w-4 text-[#FF6A00] shrink-0" aria-hidden="true" />
                                        {zoneLabel}
                                    </span>
                                )}
                                <span className="inline-flex items-center gap-1.5 text-slate-400">
                                    <Package className="h-4 w-4 text-[#10B981] shrink-0" aria-hidden="true" />
                                    {countLabel}
                                </span>
                                {negozio.ritiro_mano !== false && (
                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-200">
                                        <Check className="h-3.5 w-3.5 text-[#FF6A00] shrink-0" aria-hidden="true" />
                                        Ritiro a mano
                                    </span>
                                )}
                                {negozio.spedizione && (
                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-200">
                                        <Truck className="h-3.5 w-3.5 text-[#FF6A00] shrink-0" aria-hidden="true" />
                                        Spedizione
                                    </span>
                                )}
                            </div>

                            {negozio.bio && (
                                <p className="mt-4 max-w-3xl text-sm leading-relaxed text-slate-300 whitespace-pre-line">
                                    {negozio.bio}
                                </p>
                            )}

                            {(waHref || negozio.telefono || negozio.email_contatto || safeAziendaId) && (
                                <div className="mt-5 flex flex-wrap items-center gap-2.5">
                                    {waHref && (
                                        <a
                                            href={waHref}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-2 rounded-xl bg-[#FF6A00] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#e55f00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101726]"
                                        >
                                            <MessageCircle className="h-4 w-4" aria-hidden="true" />
                                            {sm.contactWhatsApp}
                                        </a>
                                    )}
                                    {negozio.telefono && (
                                        <a
                                            href={`tel:${negozio.telefono.replace(/\s/g, "")}`}
                                            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-[#F8FAFC] transition-colors hover:border-[#FF6A00]/50 hover:text-[#FF6A00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101726]"
                                        >
                                            <Phone className="h-4 w-4" aria-hidden="true" />
                                            {sm.contactCall}
                                        </a>
                                    )}
                                    {negozio.email_contatto && (
                                        <a
                                            href={`mailto:${negozio.email_contatto}`}
                                            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-[#F8FAFC] transition-colors hover:border-[#FF6A00]/50 hover:text-[#FF6A00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101726]"
                                        >
                                            <Mail className="h-4 w-4" aria-hidden="true" />
                                            {sm.contactEmail}
                                        </a>
                                    )}
                                    {safeAziendaId && (
                                        <Link
                                            to={localizePath(`/aziende/${encodeURIComponent(safeAziendaId)}`)}
                                            className="inline-flex items-center gap-2 rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 px-4 py-2 text-sm font-semibold text-[#10B981] transition-colors hover:bg-[#10B981]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101726]"
                                        >
                                            <Building2 className="h-4 w-4" aria-hidden="true" />
                                            Scheda aziendale
                                        </Link>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </section>

                {/* Griglia prodotti */}
                <section className="mt-10">
                    {prodotti.length === 0 ? (
                        <div className="rounded-2xl border border-white/10 bg-[#101726] p-12 text-center">
                            <Package className="mx-auto h-10 w-10 text-slate-500" aria-hidden="true" />
                            <p className="mt-3 text-sm text-slate-300">{sm.publicEmptyProducts}</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                            {prodotti.map((p, idx) => (
                                <AnnuncioCard key={p.id} a={p} index={idx} />
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}
