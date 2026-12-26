import { useRef, useState, useEffect, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
    Search, ShieldCheck, Star, MapPin, Camera,
    ImagePlus, X, Loader2, Send, FileText, Smartphone, Download
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, extractApiList, formatApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { optimizeRemoteImg, prepareWorkPhotoFile } from "@/lib/img";
import { resolveCanonicalCategory } from "@/lib/serviceCategories";
import PlatformReviewBox from "@/components/landing/PlatformReviewBox";

const LINE_EASE = [0.22, 1, 0.36, 1];
const APP_GESTIONALE_URL = "https://gestionale.applicazione.workers.dev";
const APP_GESTIONALE_STANDBY = true;
const ENABLE_GESTIONALE_STANDBY_BANNER =
    String(import.meta.env.VITE_ENABLE_GESTIONALE_STANDBY_BANNER || "").trim().toLowerCase() === "true";
const APP_GESTIONALE_STANDBY_MESSAGE =
    "App Gestionale in standby: accesso momentaneamente sospeso perché la registrazione di nuove aziende non è ancora attiva.";
const HERO_IMG = "https://images.pexels.com/photos/6473978/pexels-photo-6473978.jpeg?auto=compress&cs=tinysrgb&w=1200";
const CATS = [
    "Idraulica & Termoidraulica",
    "Elettricità & Fotovoltaico",
    "Edilizia & Muratura",
    "Pittura, Cartongesso & Finiture",
    "Serramenti, Infissi & Fabbro",
    "Giardinaggio & Esterni",
];
const FILES_BASE = "/api/files/";
const MAX_WORK_PHOTOS = 6;

// URL del vero logo/foto dell'artigiano (se disponibile), altrimenti null -> iniziali.
function avatarUrl(a) {
    const logo = a?.logo || a?.logo_url;
    if (typeof logo === "string" && logo.trim()) {
        const clean = logo.trim();
        if (clean.startsWith("http") || clean.startsWith("/") || clean.startsWith("data:")) return clean;
        return `${FILES_BASE}${clean}`;
    }
    const f = a?.foto?.[0];
    const fotoPath = typeof f === "string" ? f : f?.path || f?.url;
    if (typeof fotoPath === "string" && fotoPath.trim()) {
        const clean = fotoPath.trim();
        if (clean.startsWith("http") || clean.startsWith("/") || clean.startsWith("data:")) return clean;
        return `${FILES_BASE}${clean}`;
    }
    return null;
}

function AvatarCircle({ a }) {
    const [err, setErr] = useState(false);
    const url = avatarUrl(a);
    if (url && !err) {
        return (
            <img src={url} alt={a.nome} title={a.nome} onError={() => setErr(true)} loading="lazy"
                className="h-10 w-10 rounded-full border-2 border-navy object-cover bg-navy shadow-md" />
        );
    }
    return (
        <div title={a.nome}
            className="h-10 w-10 rounded-full border-2 border-navy bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center text-white text-sm font-bold shadow-md">
            {(a.nome || "?").trim().charAt(0).toUpperCase()}
        </div>
    );
}

function RevealLine({ children, delay = 0 }) {
    return (
        <span className="mask-line">
            <motion.span className="block" initial={{ y: "112%" }} animate={{ y: 0 }}
                transition={{ duration: 1, delay, ease: LINE_EASE }}>
                {children}
            </motion.span>
        </span>
    );
}

const fileToBase64 = (file) =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve({ data: reader.result, name: file.name, mime: file.type, size: file.size });
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });

export default function Hero() {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const { user, loading: authLoading } = useAuth();
    const { t, localizePath } = useLanguage();
    const cosaRef = useRef(null);
    const doveRef = useRef(null);
    const fileInputRef = useRef(null);

    const [aziende, setAziende] = useState([]);
    const [heroStats, setHeroStats] = useState(null);
    const [descrizione, setDescrizione] = useState("");
    const [photos, setPhotos] = useState([]); // { id, file, previewUrl, name, size }
    const [photoError, setPhotoError] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const normalizeAzienda = useCallback((a) => {
        const logo = a?.logo_url || a?.logo || a?.avatar_url || null;
        const foto = Array.isArray(a?.foto) ? a.foto : a?.prima_foto ? [a.prima_foto] : [];
        const isVerif = Boolean(a?.is_verified ?? a?.verificata ?? a?.verified ?? true);
        const rating = Number(a?.rating) || 0;
        const recensioni = Number(a?.recensioni_count ?? a?.recensioni ?? 0);
        return {
            id: a?.id,
            nome: String(a?.nome || a?.nome_ditta || a?.company_name || a?.name || "Azienda"),
            logo,
            foto,
            verified: isVerif,
            is_claimed: Boolean(a?.is_claimed ?? a?.owner_id ?? true),
            is_verified: isVerif,
            is_premium: Boolean(a?.is_premium || a?.piano === "pro" || a?.plan === "pro"),
            rating,
            recensioni,
            created_at: a?.created_at || new Date().toISOString(),
        };
    }, []);

    const loadAziende = useCallback(async ({ force = false } = {}) => {
        let gotStats = false;
        const reqCfg = force ? { headers: { "Cache-Control": "no-cache" } } : undefined;
        try {
            const heroUrl = force ? `/stats/hero?_t=${Date.now()}` : "/stats/hero";
            const { data: heroData } = await api.get(heroUrl, reqCfg);
            if (heroData && typeof heroData === "object") {
                gotStats = true;
                const avatarRows = Array.isArray(heroData.avatars) ? heroData.avatars.map(normalizeAzienda) : [];
                setHeroStats({
                    verifiedCount: Number(heroData.total_count ?? heroData.verified_count ?? avatarRows.length),
                    avgRating: heroData.avg_rating !== null && heroData.avg_rating !== undefined ? Number(heroData.avg_rating) : null,
                    totalRecensioni: Number(heroData.total_recensioni || 0),
                });
                if (avatarRows.length > 0) {
                    setAziende(avatarRows);
                    return;
                }
            }
        } catch {
            /* fallback leggero */
        }

        try {
            const azUrl = force ? `/aziende?limit=5&_t=${Date.now()}` : "/aziende?limit=5";
            const { data } = await api.get(azUrl, reqCfg);
            const list = extractApiList(data);
            if (list.length > 0) {
                if (!gotStats) setHeroStats(null);
                setAziende(list.map(normalizeAzienda));
            }
        } catch {
            /* silenzioso */
        }
    }, [normalizeAzienda]);

    useEffect(() => {
        loadAziende();

        // Eventi locali finestra (stesso tab al submit registrazione/modifica/eliminazione azienda)
        const handleNewAziendaEvent = (e) => {
            const az = e?.detail;
            const shouldOptimistic = e?.type === "azienda-registered";
            if (shouldOptimistic && az && az.nome) {
                const normalized = normalizeAzienda(az);
                setAziende((prev) => {
                    if (prev.some((a) => a.id && a.id === normalized.id)) return prev;
                    return [normalized, ...prev].slice(0, 5);
                });
                setHeroStats((prev) =>
                    prev
                        ? { ...prev, verifiedCount: prev.verifiedCount + 1 }
                        : prev
                );
            }
            loadAziende({ force: true });
        };

        window.addEventListener("azienda-registered", handleNewAziendaEvent);
        window.addEventListener("aziende-updated", handleNewAziendaEvent);

        // Canale broadcast cross-tab
        let bc = null;
        try {
            bc = new BroadcastChannel("casalavoropro_realtime");
            bc.onmessage = (msg) => {
                if (msg.data?.type === "AZIENDA_REGISTERED" && msg.data?.payload) {
                    handleNewAziendaEvent({ type: "azienda-registered", detail: msg.data.payload });
                } else if (msg.data?.type === "AZIENDE_UPDATED") {
                    loadAziende({ force: true });
                }
            };
        } catch { /* ignora */ }

        return () => {
            window.removeEventListener("azienda-registered", handleNewAziendaEvent);
            window.removeEventListener("aziende-updated", handleNewAziendaEvent);
            if (bc) bc.close();
        };
    }, [loadAziende, normalizeAzienda]);

    const verifiedAziende = aziende.filter((a) => a.verified !== false);
    const verifiedCount = heroStats ? heroStats.verifiedCount : aziende.length;
    const totalRecensioni = heroStats ? heroStats.totalRecensioni : aziende.reduce((s, a) => s + (a.recensioni || 0), 0);
    const rated = aziende.filter((a) => (a.rating || 0) > 0);
    const avgRating = heroStats
        ? heroStats.totalRecensioni > 0 && heroStats.avgRating && heroStats.avgRating > 0
            ? heroStats.avgRating
            : 4.8
        : rated.length
            ? rated.reduce((s, a) => s + (a.rating || 0), 0) / rated.length
            : 4.8;
    const avatars = (aziende.length > 0 ? aziende : verifiedAziende).slice(0, 5);

    const handleFileChange = async (e) => {
        const files = Array.from(e.target.files || []);
        if (fileInputRef.current) fileInputRef.current.value = "";
        if (files.length === 0) return;

        setPhotoError("");
        const remaining = MAX_WORK_PHOTOS - photos.length;
        if (remaining <= 0) {
            const msg = `Puoi caricare al massimo ${MAX_WORK_PHOTOS} fotografie del lavoro.`;
            setPhotoError(msg);
            toast.error(msg);
            return;
        }
        if (files.length > remaining) {
            const msg = `Puoi aggiungere ancora ${remaining} foto (massimo ${MAX_WORK_PHOTOS}).`;
            setPhotoError(msg);
            toast.error(msg);
        }

        const validPhotos = [];
        const errors = [];
        for (const rawFile of files.slice(0, remaining)) {
            try {
                const prepared = await prepareWorkPhotoFile(rawFile);
                validPhotos.push({
                    id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                    file: prepared.file,
                    previewUrl: URL.createObjectURL(prepared.file),
                    name: prepared.name,
                    size: prepared.size,
                });
            } catch (err) {
                const msg = err?.message || `Formato o dimensione non valida per "${rawFile.name}".`;
                errors.push(msg);
                toast.error(msg);
            }
        }

        if (validPhotos.length > 0) {
            setPhotos((prev) => [...prev, ...validPhotos].slice(0, MAX_WORK_PHOTOS));
        }
        if (errors.length > 0) {
            setPhotoError(errors[0]);
        }
    };

    const removePhoto = (id) => {
        setPhotoError("");
        setPhotos((prev) => {
            const removed = prev.find((p) => p.id === id);
            if (removed?.previewUrl && removed.previewUrl.startsWith("blob:")) {
                URL.revokeObjectURL(removed.previewUrl);
            }
            return prev.filter((p) => p.id !== id);
        });
    };

    // Avvia richiesta preventivo pre-compilata con i campi inseriti (sostituisce la directory pubblica)
    const submitPlainSearch = () => {
        const cosa = (cosaRef.current?.value || "").trim();
        const dove = (doveRef.current?.value || "").trim();
        const mappedCat = resolveCanonicalCategory(cosa) || "";
        const params = new URLSearchParams();
        if (mappedCat) params.set("categoria", mappedCat);
        else if (cosa) params.set("titolo", `Richiesta: ${cosa}`);
        if (dove) params.set("zona", dove);
        const query = params.toString();
        const target = localizePath(query ? `/nuova-richiesta?${query}` : "/nuova-richiesta");

        if (user && user.role === "privato") {
            navigate(target);
            return;
        }
        sessionStorage.setItem(
            "clpro_pending_richiesta",
            JSON.stringify({ cosa, dove, descrizione: "", foto_base64: [] })
        );
        navigate(target);
    };

    // Invio intelligente: se l'utente ha inserito una descrizione o foto, invia richiesta reale di preventivo
    const handleSubmit = async (e) => {
        e.preventDefault();
        const cosa = (cosaRef.current?.value || "").trim();
        const dove = (doveRef.current?.value || "").trim();
        const desc = descrizione.trim();

        // Se non c'è descrizione e non ci sono foto, esegue la ricerca semplice delle aziende
        if (!desc && photos.length === 0) {
            submitPlainSearch();
            return;
        }

        // L'utente vuole inviare una richiesta con dettagli del lavoro / foto
        setSubmitting(true);
        try {
            // Se l'utente è autenticato come privato, invia direttamente la richiesta reale
            if (user && user.role === "privato") {
                const fd = new FormData();
                const titolo = cosa ? `Richiesta: ${cosa}` : (desc.length > 50 ? `${desc.slice(0, 47)}...` : desc);
                const mappedCat = resolveCanonicalCategory(cosa) || cosa || "Edilizia & Muratura";

                fd.append("titolo", titolo);
                fd.append("categoria", mappedCat);
                fd.append("zona", dove || "Italia");
                fd.append("descrizione", desc || `Lavoro da realizzare in zona ${dove || "da concordare"}`);
                photos.forEach((p) => fd.append("files", p.file, p.name || p.file.name || "foto.jpg"));

                await api.post("/richieste", fd);

                toast.success(
                    photos.length > 0
                        ? `Richiesta inviata con ${photos.length} foto! Gli artigiani della tua zona sono state avvisati.`
                        : "Richiesta inviata! Gli artigiani della tua zona sono stati avvisati."
                );
                navigate(localizePath("/area-privato"));
                return;
            }

            // Se l'utente non è loggato (o non è privato): salviamo in modo sicuro la bozza
            // compresi i file convertiti in base64 e accompagniamo l'utente al flusso di accesso
            const base64Photos = await Promise.all(photos.map((p) => fileToBase64(p.file)));
            const draft = {
                cosa,
                dove,
                descrizione: desc,
                foto_base64: base64Photos,
            };
            sessionStorage.setItem("clpro_pending_richiesta", JSON.stringify(draft));

            toast.info("Accedi o registrati come privato per completare l'invio della tua richiesta con foto.");
            navigate(localizePath("/login"), { state: { from: localizePath("/nuova-richiesta"), has_pending: true } });
        } catch (err) {
            toast.error(formatApiError(err));
        } finally {
            setSubmitting(false);
        }
    };

    const cercaCategoria = (cat) => navigate(localizePath(`/nuova-richiesta?categoria=${encodeURIComponent(cat)}`));

    const hasWorkDetails = descrizione.trim().length > 0 || photos.length > 0;

    const isCompanyUser = Boolean(user && (user.role === "azienda" || user.role === "company"));

    useEffect(() => {
        if (authLoading || !user) return;
        if (searchParams.get("download-app") !== "1") return;
        const nextParams = new URLSearchParams(searchParams);
        nextParams.delete("download-app");
        setSearchParams(nextParams, { replace: true });
        if (APP_GESTIONALE_STANDBY) {
            toast.info(APP_GESTIONALE_STANDBY_MESSAGE);
            return;
        }
        if (!isCompanyUser) {
            toast.info("L'App Gestionale Mobile è riservata esclusivamente alle aziende.");
            return;
        }
        window.location.assign(APP_GESTIONALE_URL);
    }, [authLoading, user, isCompanyUser, searchParams, setSearchParams]);

    const handleAppInstallClick = () => {
        if (APP_GESTIONALE_STANDBY) return;
        if (authLoading) return;
        if (!user) {
            toast.info("Registrati come azienda per accedere all'App Gestionale Mobile.");
            navigate(localizePath("/registrati?type=company&redirect=download-app"));
            return;
        }
        if (!isCompanyUser) {
            toast.info("L'App Gestionale Mobile è riservata esclusivamente alle aziende.");
            navigate(localizePath("/registrati?type=company&redirect=download-app"));
            return;
        }
        window.location.assign(APP_GESTIONALE_URL);
    };

    const appButtonClassName = APP_GESTIONALE_STANDBY
        ? "inline-flex items-center gap-3 rounded-full border border-white/15 bg-navy-700/70 px-6 py-2.5 text-slate-300 opacity-55 pointer-events-none select-none shadow-none"
        : "group inline-flex items-center gap-3 rounded-full bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 px-6 py-2.5 text-white shadow-lg shadow-orange-500/25 transition-all duration-300 hover:-translate-y-0.5 cursor-pointer";

    const appButtonContent = (
        <>
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${APP_GESTIONALE_STANDBY ? "bg-white/5 border-white/15" : "bg-navy/25 border-white/20"}`}>
                <Smartphone className={`h-4 w-4 ${APP_GESTIONALE_STANDBY ? "text-slate-400" : "text-white"}`} />
            </span>
            <span className="flex flex-col text-left leading-tight">
                <span className={`text-[11px] font-medium uppercase tracking-wider ${APP_GESTIONALE_STANDBY ? "text-amber-300/90" : "text-white/90"}`}>
                    {APP_GESTIONALE_STANDBY ? t.hero.appStandbyBadge : t.hero.appDownloadBadge}
                </span>
                <span className={`font-display text-sm sm:text-base font-bold ${APP_GESTIONALE_STANDBY ? "text-slate-200" : "text-white"}`}>
                    {t.hero.appTitle}
                </span>
            </span>
            <Download className={`h-4 w-4 ml-1 ${APP_GESTIONALE_STANDBY ? "text-slate-400" : "text-white transition-transform duration-300 group-hover:translate-y-0.5"}`} />
        </>
    );

    return (
        <section className="relative overflow-hidden bg-navy" data-testid="hero-section">
            <div className="absolute inset-0 grid-pattern opacity-60" aria-hidden="true" />
            <div className="absolute -top-40 -right-40 h-[560px] w-[560px] rounded-full bg-brand/25 blur-[160px] glow-orange" aria-hidden="true" />
            <div className="absolute bottom-0 left-0 h-72 w-72 rounded-full bg-brand-amber/10 blur-[120px]" aria-hidden="true" />

            <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 sm:pt-32 pb-16 sm:pb-24">
                {/* Pulsante App Gestionale Mobile centrato sotto il menu di navigazione */}
                {(!APP_GESTIONALE_STANDBY || ENABLE_GESTIONALE_STANDBY_BANNER) && (
                    <motion.div
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6 }}
                        className="mb-8 sm:mb-10 flex flex-col items-center justify-center gap-2"
                        data-testid="hero-app-download-wrapper"
                    >
                        {APP_GESTIONALE_STANDBY ? (
                            <>
                                <span title={APP_GESTIONALE_STANDBY_MESSAGE} className="inline-block cursor-not-allowed">
                                    <button
                                        type="button"
                                        disabled
                                        aria-disabled="true"
                                        title={APP_GESTIONALE_STANDBY_MESSAGE}
                                        data-testid="hero-app-download-button"
                                        className={appButtonClassName}
                                    >
                                        {appButtonContent}
                                    </button>
                                </span>
                                <p
                                    className="text-xs text-slate-400 text-center max-w-md"
                                    data-testid="hero-app-standby-note"
                                >
                                    {t.hero.appStandbyNote}
                                </p>
                            </>
                        ) : isCompanyUser ? (
                            <a
                                href={APP_GESTIONALE_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-testid="hero-app-download-button"
                                className={appButtonClassName}
                            >
                                {appButtonContent}
                            </a>
                        ) : (
                            <button
                                type="button"
                                onClick={handleAppInstallClick}
                                data-testid="hero-app-download-button"
                                className={appButtonClassName}
                            >
                                {appButtonContent}
                            </button>
                        )}
                    </motion.div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-14 items-center">
                    {/* Colonna sinistra: testo + ricerca */}
                    <div className="min-w-0">
                        <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.05 }}
                            className="text-xs uppercase tracking-[0.24em] font-semibold text-brand">
                            {t.hero.eyebrow}
                        </motion.p>
                        <h1 className="mt-4 font-display font-black tracking-tight leading-[1.02] text-4xl sm:text-5xl lg:text-6xl">
                            <RevealLine delay={0.15}>{t.hero.titleLine1}</RevealLine>
                            <RevealLine delay={0.28}>{t.hero.titleLine2Before}<span className="text-brand">{t.hero.titleLine2Highlight}</span></RevealLine>
                        </h1>
                        <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.5 }}
                            className="mt-5 text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                            {t.hero.subtitle}
                        </motion.p>

                        {/* Ricerca: Trova Professionista con descrizione e foto */}
                        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.6 }}
                            className="mt-8 rounded-2xl border border-white/10 bg-navy-700/70 backdrop-blur-xl p-4 sm:p-6 shadow-2xl" data-testid="hero-block-cerca">
                            <p className="font-display font-bold text-white text-lg">{t.hero.searchTitle}</p>
                            <p className="mt-1 text-sm text-slate-400">{t.hero.searchSubtitle}</p>

                            <form onSubmit={handleSubmit} className="mt-4 space-y-3" data-testid="hero-search-form">
                                {/* Riga 1: Cosa cerchi e Dove */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-xs font-semibold text-slate-400">{t.hero.whatLabel}</label>
                                        <Input ref={cosaRef} data-testid="hero-search-category-input" placeholder={t.hero.whatPlaceholder}
                                            className="mt-1 bg-navy border-white/15 text-white placeholder:text-slate-500" />
                                    </div>
                                    <div>
                                        <label className="text-xs font-semibold text-slate-400">{t.hero.whereLabel}</label>
                                        <Input ref={doveRef} data-testid="hero-search-location-input" placeholder={t.hero.wherePlaceholder}
                                            className="mt-1 bg-navy border-white/15 text-white placeholder:text-slate-500" />
                                    </div>
                                </div>

                                {/* Riga 2: Descrivi il lavoro da fare (facoltativo) */}
                                <div>
                                    <label className="text-xs font-semibold text-slate-400 flex items-center justify-between">
                                        <span>{t.hero.descLabel} <span className="text-slate-500 font-normal">{t.hero.descOptional}</span></span>
                                    </label>
                                    <Input
                                        value={descrizione}
                                        onChange={(e) => setDescrizione(e.target.value)}
                                        data-testid="hero-search-descrizione-input"
                                        placeholder={t.hero.descPlaceholder}
                                        className="mt-1 bg-navy border-white/15 text-white placeholder:text-slate-500"
                                    />
                                </div>

                                {/* Riga 3: Carica foto del lavoro da fare */}
                                <div>
                                    <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                                        <label className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                                            <Camera className="h-3.5 w-3.5 text-brand" />
                                            {t.hero.photoLabel} <span className="text-slate-500 font-normal hidden sm:inline">{t.hero.photoHint}</span>
                                        </label>
                                        {photos.length > 0 && (
                                            <span className="text-[11px] text-brand font-semibold">
                                                {photos.length}/{MAX_WORK_PHOTOS} {t.hero.photoWord}
                                            </span>
                                        )}
                                    </div>

                                    {/* Input file nascosto */}
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                                        multiple
                                        className="hidden"
                                        onChange={handleFileChange}
                                        data-testid="hero-photo-input"
                                    />

                                    {photos.length < MAX_WORK_PHOTOS && (
                                        <button
                                            type="button"
                                            onClick={() => fileInputRef.current?.click()}
                                            data-testid="hero-photo-upload-button"
                                            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-dashed border-white/20 hover:border-brand/60 bg-navy/40 hover:bg-navy/70 text-slate-300 hover:text-white text-xs font-medium transition-colors cursor-pointer"
                                        >
                                            <ImagePlus className="h-4 w-4 text-brand" />
                                            <span>
                                                {photos.length === 0
                                                    ? t.hero.photoUpload
                                                    : t.hero.photoAddMore}
                                            </span>
                                        </button>
                                    )}

                                    {photoError && (
                                        <p className="mt-1.5 text-xs text-red-400" data-testid="hero-photo-error">
                                            {photoError}
                                        </p>
                                    )}

                                    {/* Anteprima miniature con possibilità di rimozione prima dell'invio */}
                                    {photos.length > 0 && (
                                        <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2" data-testid="hero-photo-previews">
                                            {photos.map((p, idx) => (
                                                <div
                                                    key={p.id}
                                                    data-testid={`hero-photo-preview-${idx}`}
                                                    className="relative group rounded-xl border border-white/10 bg-navy p-1.5 flex items-center gap-2 overflow-hidden"
                                                >
                                                    <img
                                                        src={p.previewUrl}
                                                        alt={p.name}
                                                        className="h-10 w-10 rounded-lg object-cover bg-navy-800 shrink-0"
                                                    />
                                                    <div className="min-w-0 flex-1 pr-5">
                                                        <p className="text-[11px] font-medium text-white truncate">{p.name}</p>
                                                        <p className="text-[10px] text-slate-400">{(p.size / (1024 * 1024)).toFixed(1)} MB</p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => removePhoto(p.id)}
                                                        data-testid={`hero-photo-remove-${idx}`}
                                                        title="Rimuovi questa foto"
                                                        className="absolute right-1.5 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full bg-white/10 hover:bg-red-500/20 hover:text-red-400 text-slate-400 flex items-center justify-center transition-colors"
                                                    >
                                                        <X className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Pulsante di invio/ricerca */}
                                <div className="pt-1">
                                    <Button
                                        type="submit"
                                        disabled={submitting}
                                        data-testid="hero-search-submit-button"
                                        className="w-full rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold shadow-lg shadow-orange-500/25 h-11"
                                    >
                                        {submitting ? (
                                            <>
                                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                                {t.hero.submitting}
                                            </>
                                        ) : hasWorkDetails ? (
                                            <>
                                                <Send className="h-4 w-4 mr-1.5" />
                                                {t.hero.submitQuote} {photos.length > 0 ? `(${photos.length} ${t.hero.photoWord})` : ""}
                                            </>
                                        ) : (
                                            <>
                                                <Search className="h-4 w-4 mr-1.5" />
                                                {t.hero.submitSearch}
                                            </>
                                        )}
                                    </Button>
                                </div>
                            </form>

                            {/* Categorie in evidenza: ricerca con un tap */}
                            <div className="mt-4" data-testid="hero-quick-categories">
                                <p className="text-xs font-semibold text-slate-400 mb-2">{t.hero.popularCats}</p>
                                <div className="flex flex-wrap gap-2">
                                    {CATS.map((c) => (
                                        <button key={c} type="button" onClick={() => cercaCategoria(c)}
                                            data-testid={`hero-cat-${c.toLowerCase()}`}
                                            className="rounded-full border border-white/15 bg-navy/60 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-brand hover:text-white hover:bg-brand/10 transition-colors">
                                            {c}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </motion.div>

                        {/* Prova sociale: artigiani verificati reali + rating */}
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.7, delay: 0.8 }}
                            className="mt-6 flex items-center gap-4" data-testid="hero-social-proof">
                            <div className="flex -space-x-3">
                                {avatars.length > 0 ? (
                                    avatars.map((a, i) => (
                                        <AvatarCircle key={a.id || i} a={a} />
                                    ))
                                ) : (
                                    <div className="h-10 w-10 rounded-full border-2 border-navy bg-white/10 flex items-center justify-center text-slate-400 text-xs font-bold shadow-md">
                                        0
                                    </div>
                                )}
                            </div>
                            <div>
                                <div className="flex items-center gap-0.5" data-testid="hero-social-rating">
                                    {[1, 2, 3, 4, 5].map((n) => (
                                        <Star key={n} className={`h-4 w-4 ${n <= Math.round(avgRating) ? "text-brand fill-current" : "text-slate-600"}`} />
                                    ))}
                                    <span className="ml-1.5 text-sm font-bold text-white">{Number(avgRating).toFixed(1)}</span>
                                </div>
                                <p className="text-xs text-slate-400">
                                    {verifiedCount === 1 ? t.hero.verifiedSingular : `${verifiedCount} ${t.hero.verifiedPlural}`}{` · ${totalRecensioni} ${totalRecensioni === 1 ? t.hero.reviewSingular : t.hero.reviewPlural}`}
                                </p>
                            </div>
                        </motion.div>
                    </div>

                    {/* Colonna destra: immagine esplicativa */}
                    <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.9, delay: 0.4, ease: LINE_EASE }}
                        className="relative hidden lg:block" data-testid="hero-image">
                        <div className="relative overflow-hidden rounded-3xl border border-white/10 shadow-2xl">
                            <img src={optimizeRemoteImg(HERO_IMG, 1200)} alt="Artigiano al lavoro durante una ristrutturazione di casa"
                                className="w-full h-[460px] object-cover" loading="eager" fetchPriority="high" decoding="async" width="1200" height="920" />
                            <div className="absolute inset-0 bg-gradient-to-t from-navy via-navy/10 to-transparent" aria-hidden="true" />
                        </div>
                        {/* Badge flottante: numero reale di aziende verificate */}
                        <div className="absolute -bottom-5 -left-5 rounded-2xl border border-white/10 bg-navy-700/90 backdrop-blur-xl px-5 py-4 shadow-2xl" data-testid="hero-verified-badge">
                            <p className="font-display font-black text-2xl text-white">{verifiedCount}</p>
                            <p className="text-xs text-slate-400">{verifiedCount === 1 ? t.hero.companySingular : t.hero.companyPlural}</p>
                        </div>
                        <div className="absolute -top-4 right-6 inline-flex items-center gap-1.5 rounded-full bg-brand px-3 py-1.5 text-xs font-bold text-white shadow-lg">
                            <ShieldCheck className="h-3.5 w-3.5" /> {t.hero.controlledProfiles}
                        </div>
                    </motion.div>
                </div>

                <PlatformReviewBox />
            </div>
        </section>
    );
}
