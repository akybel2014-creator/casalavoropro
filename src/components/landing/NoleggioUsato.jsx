import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Recycle, ShieldCheck, Clock, Tag, ArrowRight, BadgeCheck, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, extractApiList } from "@/lib/api";
import { AnnuncioCard } from "@/components/AnnuncioCard";
import { useLanguage } from "@/context/LanguageContext";

const fade = {
    initial: { opacity: 0, y: 28 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.15 },
    transition: { duration: 0.55 },
};

function BlockHeader({ eyebrow, title, text, perks, to, linkLabel }) {
    return (
        <motion.div {...fade} className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
            <div className="max-w-2xl">
                <p className="text-xs uppercase tracking-[0.24em] font-semibold text-brand">{eyebrow}</p>
                <h2 className="mt-3 font-display font-black tracking-tight text-2xl sm:text-3xl lg:text-4xl text-white">{title}</h2>
                <p className="mt-3 text-sm sm:text-base text-slate-400 leading-relaxed">{text}</p>
            </div>
            <div className="flex flex-col items-start lg:items-end gap-3">
                <ul className="flex flex-wrap gap-2">
                    {perks.map((p) => (
                        <li key={p.label} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200">
                            <p.icon className="h-3.5 w-3.5 text-brand" /> {p.label}
                        </li>
                    ))}
                </ul>
                <Link to={to} data-testid={`home-link-${to.replace("/", "")}`} className="text-sm font-semibold text-brand hover:text-white transition-colors inline-flex items-center gap-1.5">
                    {linkLabel} <ArrowUpRight className="h-4 w-4" />
                </Link>
            </div>
        </motion.div>
    );
}

const CACHE_KEYS = {
    noleggio: "clpro_home_noleggio_cache_v1",
    usato: "clpro_home_usato_cache_v1",
};

function readListingCache(key) {
    try {
        const raw = window.sessionStorage.getItem(key);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.slice(0, 4) : [];
    } catch {
        return [];
    }
}

function writeListingCache(key, list) {
    try {
        if (Array.isArray(list) && list.length > 0) {
            window.sessionStorage.setItem(key, JSON.stringify(list.slice(0, 4)));
        } else {
            window.sessionStorage.removeItem(key);
        }
    } catch {
        // ignora errori storage (modalità privata / quota piena)
    }
}

function Grid({ items, error, isCached, fallbackCategories, basePath, onRetry, emptyText }) {
    if (items === null && !error) {
        return <p className="mt-10 text-sm text-slate-500">Caricamento annunci…</p>;
    }
    const listaSicura = Array.isArray(items) ? items : [];
    if (listaSicura.length === 0 && error) {
        const cats = Array.isArray(fallbackCategories) ? fallbackCategories.slice(0, 6) : [];
        return (
            <div
                role="status"
                aria-live="polite"
                className="mt-10 rounded-2xl border border-brand/30 bg-brand/5 p-6 text-sm text-slate-200 space-y-4"
            >
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                    <p>{error}</p>
                    <Button
                        type="button"
                        variant="outline"
                        onClick={onRetry}
                        className="rounded-full border-brand/40 bg-transparent text-brand hover:bg-brand hover:text-white shrink-0"
                    >
                        Riprova
                    </Button>
                </div>
                {cats.length > 0 && (
                    <div className="pt-3 border-t border-white/10">
                        <p className="text-xs text-slate-400 mb-2">Esplora comunque le categorie del catalogo:</p>
                        <div className="flex flex-wrap gap-2">
                            {cats.map((cat) => (
                                <Link
                                    key={cat}
                                    to={`${basePath}?categoria=${encodeURIComponent(cat)}`}
                                    className="inline-flex items-center rounded-full border border-white/15 bg-navy/70 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-brand hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                                >
                                    {cat}
                                </Link>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        );
    }
    if (listaSicura.length === 0) {
        return (
            <p className="mt-10 text-sm text-slate-500 border border-dashed border-white/10 rounded-2xl p-8 text-center">
                {emptyText}
            </p>
        );
    }
    return (
        <div className="mt-10">
            {error && (
                <div
                    role="status"
                    aria-live="polite"
                    className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
                >
                    <span>
                        {isCached
                            ? `${error} Mostriamo gli ultimi annunci salvati in sessione.`
                            : error}
                    </span>
                    <button
                        type="button"
                        onClick={onRetry}
                        className="font-semibold underline underline-offset-2 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded"
                    >
                        Riprova
                    </button>
                </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
                {listaSicura.map((a, i) => (
                    <AnnuncioCard key={a?.id || i} a={a} index={i} />
                ))}
            </div>
        </div>
    );
}

function formatListingLoadError(err) {
    const status = err?.response?.status;
    if (status === 402) {
        return "Catalogo temporaneamente non disponibile per limite richieste database. Riprova tra poco.";
    }
    if (status >= 500) {
        return "Errore temporaneo nel caricamento degli annunci. Riprova tra qualche istante.";
    }
    return "Impossibile caricare gli annunci in questo momento. Verifica la connessione e riprova.";
}

export default function NoleggioUsato() {
    const { lang } = useLanguage();
    const [noleggio, setNoleggio] = useState(null);
    const [usato, setUsato] = useState(null);
    const [noleggioError, setNoleggioError] = useState(null);
    const [usatoError, setUsatoError] = useState(null);
    const [noleggioCached, setNoleggioCached] = useState(false);
    const [usatoCached, setUsatoCached] = useState(false);
    const [metaCategories, setMetaCategories] = useState([]);
    const hasItemsRef = useRef({ noleggio: false, usato: false });

    const loadMetaFallback = useCallback((isAlive = () => true) => {
        api.get("/annunci/meta")
            .then(({ data }) => {
                if (!isAlive()) return;
                const rawCats = Array.isArray(data?.categorie) ? data.categorie : [];
                const cleanCats = rawCats
                    .map((c) => (typeof c === "string" ? c.trim() : String(c?.nome || c?.label || "").trim()))
                    .filter(Boolean);
                if (cleanCats.length > 0) {
                    setMetaCategories(cleanCats);
                }
            })
            .catch((metaErr) => {
                console.warn("[NoleggioUsato] Fallback /annunci/meta non disponibile:", {
                    status: metaErr?.response?.status ?? null,
                    detail: metaErr?.message ?? "unknown",
                });
            });
    }, []);

    const loadListings = useCallback((isAlive = () => true) => {
        let metaRequested = false;
        const triggerMetaFallback = () => {
            if (metaRequested) return;
            metaRequested = true;
            loadMetaFallback(isAlive);
        };

        api.get("/annunci?tipo=noleggio&limit=4", { params: { lang } })
            .then(({ data }) => {
                if (!isAlive()) return;
                const list = extractApiList(data).slice(0, 4);
                hasItemsRef.current.noleggio = list.length > 0;
                setNoleggio(list);
                setNoleggioError(null);
                setNoleggioCached(false);
                if (lang === "it") writeListingCache(CACHE_KEYS.noleggio, list);
            })
            .catch((err) => {
                console.warn("[NoleggioUsato] Errore caricamento noleggio:", {
                    status: err?.response?.status ?? null,
                    detail: err?.response?.data?.detail ?? err?.message ?? "unknown",
                });
                if (!isAlive()) return;
                setNoleggioError(formatListingLoadError(err));
                if (hasItemsRef.current.noleggio) return;
                const cached = lang === "it" ? readListingCache(CACHE_KEYS.noleggio) : [];
                if (cached.length > 0) {
                    hasItemsRef.current.noleggio = true;
                    setNoleggioCached(true);
                    setNoleggio(cached);
                } else {
                    setNoleggio([]);
                    triggerMetaFallback();
                }
            });

        api.get("/annunci?tipo=usato&limit=4", { params: { lang } })
            .then(({ data }) => {
                if (!isAlive()) return;
                const list = extractApiList(data).slice(0, 4);
                hasItemsRef.current.usato = list.length > 0;
                setUsato(list);
                setUsatoError(null);
                setUsatoCached(false);
                if (lang === "it") writeListingCache(CACHE_KEYS.usato, list);
            })
            .catch((err) => {
                console.warn("[NoleggioUsato] Errore caricamento marketplace:", {
                    status: err?.response?.status ?? null,
                    detail: err?.response?.data?.detail ?? err?.message ?? "unknown",
                });
                if (!isAlive()) return;
                setUsatoError(formatListingLoadError(err));
                if (hasItemsRef.current.usato) return;
                const cached = lang === "it" ? readListingCache(CACHE_KEYS.usato) : [];
                if (cached.length > 0) {
                    hasItemsRef.current.usato = true;
                    setUsatoCached(true);
                    setUsato(cached);
                } else {
                    setUsato([]);
                    triggerMetaFallback();
                }
            });
    }, [loadMetaFallback, lang]);

    useEffect(() => {
        let alive = true;
        loadListings(() => alive);

        const handleRefresh = () => {
            loadListings(() => alive);
        };

        window.addEventListener("clpro:noleggio-updated", handleRefresh);
        let bc = null;
        if (typeof window.BroadcastChannel === "function") {
            try {
                bc = new window.BroadcastChannel("clpro_noleggio_updates");
                bc.onmessage = handleRefresh;
            } catch {
                bc = null;
            }
        }

        return () => {
            alive = false;
            window.removeEventListener("clpro:noleggio-updated", handleRefresh);
            if (bc) {
                try {
                    bc.close();
                } catch {
                    // ignora
                }
            }
        };
    }, [loadListings]);

    return (
        <>
            <section id="noleggio-attrezzi" className="relative bg-navy-600/30 border-y border-white/5 py-16 sm:py-24 lg:py-32" data-testid="section-noleggio">
                <div className="absolute inset-0 grid-pattern opacity-40" aria-hidden="true" />
                <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <BlockHeader
                        eyebrow="Noleggio Attrezzi"
                        title="I macchinari giusti, solo per il tempo che serve"
                        text="Le aziende con Partita IVA iscritte mettono a disposizione il proprio parco macchine: prenoti il mezzo, lo ricevi in cantiere e paghi solo i giorni di utilizzo."
                        perks={[
                            { icon: ShieldCheck, label: "Mezzi revisionati e assicurati" },
                            { icon: Clock, label: "Consegna in 24/48h" },
                            { icon: Tag, label: "Tariffe giornaliere chiare" },
                        ]}
                        to="/noleggio" linkLabel="Vedi tutti i mezzi a noleggio"
                    />
                    <Grid
                        items={noleggio}
                        error={noleggioError}
                        isCached={noleggioCached}
                        fallbackCategories={metaCategories}
                        basePath="/noleggio"
                        onRetry={() => loadListings()}
                        emptyText="Nessun mezzo a noleggio pubblicato al momento."
                    />
                </div>
            </section>

            <section id="marketplace-usato" className="relative bg-navy py-16 sm:py-24 lg:py-32" data-testid="section-marketplace">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <BlockHeader
                        eyebrow="Marketplace"
                        title="Attrezzatura professionale usata, contatto diretto"
                        text="Imprese e professionisti pubblicano utensili e macchinari con stato dichiarato e contatto diretto: il controllo riguarda il profilo (dati e P.IVA), non la perizia tecnica del singolo bene."
                        perks={[
                            { icon: BadgeCheck, label: "Profili con verifica formale" },
                            { icon: Recycle, label: "Stato dichiarato e foto reali" },
                            { icon: Tag, label: "Fino al 60% in meno del nuovo" },
                        ]}
                        to="/marketplace" linkLabel="Vedi tutto il Marketplace"
                    />
                    <Grid
                        items={usato}
                        error={usatoError}
                        isCached={usatoCached}
                        fallbackCategories={metaCategories}
                        basePath="/marketplace"
                        onRetry={() => loadListings()}
                        emptyText="Nessun articolo usato pubblicato al momento."
                    />
                    <motion.div {...fade} className="mt-10 flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border border-brand/30 bg-brand/5 p-6">
                        <p className="flex-1 text-sm text-slate-300">
                            <span className="font-semibold text-white">Sei un'azienda iscritta?</span> Pubblica dalla tua dashboard i mezzi a noleggio e gli utensili usati: raggiungi privati e imprese della tua provincia.
                        </p>
                        <Button asChild className="rounded-full bg-brand hover:bg-brand-dark text-white font-semibold shrink-0">
                            <Link to="/registrati?ruolo=azienda" data-testid="marketplace-azienda-cta">Pubblica un annuncio <ArrowRight className="h-4 w-4 ml-1.5" /></Link>
                        </Button>
                    </motion.div>
                </div>
            </section>
        </>
    );
}
