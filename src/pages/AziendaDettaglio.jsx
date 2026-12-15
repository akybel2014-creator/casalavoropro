import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
    ArrowLeft,
    MapPin,
    Star,
    ShieldCheck,
    Phone,
    Globe,
    Mail,
    Copy,
    Check,
    FileText,
    Building2,
    Siren,
    PhoneCall,
    CalendarCheck,
    Moon,
    Camera,
    MessageSquareHeart,
    Megaphone,
    ChevronLeft,
    ChevronRight,
    GraduationCap,
    Package,
    X,
} from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { AziendaAvatar, VerifiedBadge, parseAziendaDescrizione } from "@/components/AziendaUi";
import ReviewCard from "@/components/ReviewCard";
import { AnnuncioCard } from "@/components/AnnuncioCard";
import { useAuth, dashboardPathFor } from "@/context/AuthContext";
import { usePreferiti } from "@/hooks/usePreferiti";
import { PreferitaButton } from "@/components/PreferitaButton";
import { BlurImage } from "@/components/BlurImage";
import { hasCorsiCategorySelected } from "@/lib/serviceCategories";
import { extractCorsiFromSubcategories } from "@/components/CorsiFormazioneSelector";

const FILES_BASE = "/api/files/";

function resolvePhotoUrl(path) {
    if (!path) return "";
    if (path.startsWith("http") || path.startsWith("/") || path.startsWith("data:")) return path;
    return `${FILES_BASE}${path}`;
}

export default function AziendaDettaglio() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { user } = useAuth();
    const [a, setA] = useState(null);
    const [recensioni, setRecensioni] = useState([]);
    const [offerte, setOfferte] = useState([]);
    const [prodotti, setProdotti] = useState([]);
    const [prodottiFilter, setProdottiFilter] = useState("all");
    const [error, setError] = useState("");
    const [lightboxIdx, setLightboxIdx] = useState(null);
    const [copiedContact, setCopiedContact] = useState("");
    const { isPreferita, toggle: togglePreferita, canSave } = usePreferiti();

    const handleCopyContact = (key, value) => {
        if (!value) return;
        try {
            navigator.clipboard?.writeText(String(value));
            setCopiedContact(key);
            setTimeout(() => {
                setCopiedContact((cur) => (cur === key ? "" : cur));
            }, 1800);
        } catch {}
    };

    useEffect(() => {
        setError("");
        setA(null);
        setProdotti([]);
        setProdottiFilter("all");
        api.get(`/aziende/${id}`)
            .then(({ data }) => setA(data))
            .catch((e) => setError(formatApiError(e)));
        api.get(`/aziende/${id}/recensioni`)
            .then(({ data }) => setRecensioni(Array.isArray(data) ? data : []))
            .catch(() => {});
        api.get(`/aziende/${id}/offerte-lavoro`)
            .then(({ data }) => setOfferte(Array.isArray(data) ? data : []))
            .catch(() => {});
        api.get(`/annunci?tipo=usato&azienda_id=${encodeURIComponent(id)}&limit=48`)
            .then(({ data }) => setProdotti(Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : []))
            .catch(() => {});
    }, [id]);

    const askQuote = () => {
        if (!user) return navigate("/login");
        if (user.role === "privato") {
            navigate(`/nuova-richiesta?categoria=${encodeURIComponent(a?.categorie?.[0] || "")}&zona=${encodeURIComponent(a?.zone?.[0] || "")}`);
        } else {
            navigate(dashboardPathFor(user.role));
        }
    };

    const descMeta = parseAziendaDescrizione(a?.descrizione);
    const sitoDisplay = a?.sito || descMeta.sito;
    const sediList = [
        a?.indirizzo ? { label: "Sede principale / legale", value: a.indirizzo } : null,
        a?.indirizzo_2 ? { label: "Seconda sede / operativa", value: a.indirizzo_2 } : null,
        a?.indirizzo_3 ? { label: "Terza sede", value: a.indirizzo_3 } : null,
    ].filter(Boolean);
    const offersCorsi = hasCorsiCategorySelected(a?.categorie);
    const selectedCorsi = offersCorsi ? extractCorsiFromSubcategories(a?.sottocategorie) : [];
    const selectedCorsiSet = new Set(selectedCorsi.map((c) => c.toLowerCase()));
    const nonCorsiSubs = Array.isArray(a?.sottocategorie)
        ? a.sottocategorie.filter((sub) => !selectedCorsiSet.has(String(sub || "").toLowerCase()))
        : [];

    const isVerified = Boolean(a?.is_verified ?? a?.verificato ?? a?.verificata ?? a?.verified);

    return (
        <div className="bg-navy min-h-screen pt-32 sm:pt-36 pb-20">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <Link to="/aziende" className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-brand transition-colors">
                    <ArrowLeft className="h-4 w-4" /> Tutte le aziende
                </Link>

                {error && <p className="mt-10 text-red-400" data-testid="company-detail-error">{error}</p>}
                {!a && !error && <p className="mt-10 text-slate-400" data-testid="company-detail-loading">Caricamento profilo…</p>}

                {a && (
                    <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8" data-testid="company-detail">
                        <div className="lg:col-span-8 space-y-6">
                            <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-6 sm:p-8">
                                <div className="flex flex-col sm:flex-row sm:items-start gap-5">
                                    <AziendaAvatar nome={a.nome} logo={a.logo} foto={a.foto} verified={isVerified} size="h-20 w-20 text-2xl" />
                                    <div className="flex-1">
                                        <div className="flex flex-wrap items-center gap-2.5">
                                            <h1 className="font-display font-black text-2xl sm:text-3xl text-white tracking-tight">{a.nome}</h1>
                                            <VerifiedBadge verified={isVerified} />
                                            {a.emergenze && (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2.5 py-0.5 text-xs font-bold text-white" data-testid="company-detail-emergenze-badge">
                                                    <Siren className="h-3.5 w-3.5" /> Emergenze 24/7
                                                </span>
                                            )}
                                        </div>
                                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-400">
                                            <span className="flex items-center gap-1 text-brand-amber">
                                                <Star className="h-4 w-4 fill-current" />
                                                <span className="font-semibold text-white">{a.rating > 0 ? a.rating.toFixed(1) : "Nuova"}</span>
                                                {a.recensioni > 0 && <span>({a.recensioni} recensioni)</span>}
                                            </span>
                                            <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4 text-brand" /> {a.zone?.join(" · ")}</span>
                                        </div>
                                        <div className="mt-4 flex flex-wrap gap-1.5">
                                            {a.categorie?.map((c) => (
                                                <span key={c} className="rounded-full bg-brand/10 border border-brand/30 px-3 py-1 text-xs font-medium text-brand">{c}</span>
                                            ))}
                                        </div>
                                        {nonCorsiSubs.length > 0 && (
                                            <div className="mt-2.5 flex flex-wrap gap-1.5" data-testid="company-detail-subcategories">
                                                {nonCorsiSubs.map((sub) => (
                                                    <span key={sub} className="rounded-full bg-white/5 border border-white/10 px-2.5 py-0.5 text-xs text-slate-300">{sub}</span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <p className="mt-6 text-slate-300 leading-relaxed whitespace-pre-line">{descMeta.descrizione || a.descrizione}</p>
                                {sediList.length > 0 && (
                                    <div
                                        className="mt-6 pt-5 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
                                        data-testid="company-addresses"
                                    >
                                        {sediList.map((sede, idx) => (
                                            <div key={`${sede.label}-${idx}`} className="rounded-xl border border-white/10 bg-navy/60 p-3.5">
                                                <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1.5">
                                                    <MapPin className="h-3.5 w-3.5 text-brand shrink-0" /> {sede.label}
                                                </p>
                                                <p className="mt-1 text-sm text-white font-medium break-words">{sede.value}</p>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {offersCorsi && (
                                <div className="rounded-3xl border border-brand/35 bg-navy-700/60 p-6 sm:p-8" data-testid="company-courses-card">
                                    <div className="flex items-center gap-2.5">
                                        <GraduationCap className="h-5 w-5 text-brand" />
                                        <h2 className="font-display font-bold text-white text-xl">Corsi di formazione</h2>
                                    </div>
                                    {selectedCorsi.length > 0 ? (
                                        <div className="mt-4 flex flex-wrap gap-2">
                                            {selectedCorsi.map((corso) => (
                                                <span
                                                    key={corso}
                                                    className="inline-flex items-center gap-1.5 rounded-xl border border-brand/35 bg-brand/10 px-3 py-1.5 text-xs font-semibold text-white"
                                                >
                                                    <GraduationCap className="h-3.5 w-3.5 text-brand shrink-0" />
                                                    {corso}
                                                </span>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="mt-2 text-sm text-slate-300">
                                            Azienda abilitata all&apos;organizzazione di corsi di formazione professionale. Contattala per conoscere il calendario disponibile.
                                        </p>
                                    )}
                                </div>
                            )}

                            {a.emergenze && (
                                <div className="rounded-3xl border-2 border-brand/50 bg-gradient-to-b from-brand/15 to-navy-700/60 p-6 sm:p-8" data-testid="company-emergency-card">
                                    <div className="flex items-center gap-2.5">
                                        <Siren className="h-5 w-5 text-brand" />
                                        <h2 className="font-display font-bold text-white text-xl">Emergenze 24/7</h2>
                                    </div>
                                    <p className="mt-2 text-sm text-slate-300">
                                        Questa azienda dichiara la disponibilità ad intervenire in emergenza, fuori dagli orari standard.
                                    </p>
                                    <div className="mt-4 flex flex-wrap gap-2">
                                        {a.emergenze_weekend && (
                                            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand/15 px-3 py-1 text-xs font-semibold text-brand" data-testid="company-emergency-weekend-chip">
                                                <CalendarCheck className="h-3.5 w-3.5" /> Disponibile nel weekend
                                            </span>
                                        )}
                                        {a.emergenze_notturno && (
                                            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand/15 px-3 py-1 text-xs font-semibold text-brand" data-testid="company-emergency-night-chip">
                                                <Moon className="h-3.5 w-3.5" /> Disponibile di notte
                                            </span>
                                        )}
                                        {!a.emergenze_weekend && !a.emergenze_notturno && (
                                            <span className="text-xs text-slate-500">Solo orario diurno — chiamare per conferma</span>
                                        )}
                                    </div>
                                    {(a.emergenze_telefono || a.telefono) && (
                                        <a
                                            href={`tel:${(a.emergenze_telefono || a.telefono).replace(/\s/g, "")}`}
                                            data-testid="company-emergency-phone-link"
                                            className="mt-5 inline-flex items-center gap-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold px-5 py-3 transition-colors"
                                        >
                                            <PhoneCall className="h-4 w-4" /> {a.emergenze_telefono || a.telefono}
                                        </a>
                                    )}
                                </div>
                            )}

                            {a.foto?.length > 0 && (
                                <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-6 sm:p-8" data-testid="company-gallery">
                                    <div className="flex items-center justify-between gap-2">
                                        <h2 className="font-display font-bold text-white text-xl flex items-center gap-2">
                                            <Camera className="h-5 w-5 text-brand" /> Lavori realizzati
                                        </h2>
                                        <span className="text-xs text-slate-400">{a.foto.length} foto</span>
                                    </div>
                                    <div className="mt-5 grid grid-cols-2 md:grid-cols-3 gap-4">
                                        {a.foto.map((f, idx) => (
                                            <button
                                                type="button"
                                                key={f.id || idx}
                                                onClick={() => setLightboxIdx(idx)}
                                                className="relative rounded-2xl overflow-hidden border border-white/10 text-left focus:outline-none focus:ring-2 focus:ring-brand/60"
                                                data-testid={`company-gallery-item-${f.id || idx}`}
                                            >
                                                <BlurImage src={resolvePhotoUrl(f.path)} alt={f.filename || "Lavoro realizzato"} loading="lazy" imgClassName="w-full h-40 object-cover hover:scale-105" />
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {prodotti.length > 0 && (() => {
                                const visibleProdotti = prodotti.filter((p) => {
                                    if (prodottiFilter === "all") return true;
                                    const isNuovo = p.condizione === "nuovo" || p.tipo === "nuovo" || p.stato === "Nuovo";
                                    return prodottiFilter === "nuovo" ? isNuovo : !isNuovo;
                                });
                                return (
                                    <div
                                        className="rounded-3xl border border-white/10 bg-navy-700/60 p-6 sm:p-8"
                                        data-testid="company-prodotti-section"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <div>
                                                <h2 className="font-display font-bold text-white text-xl flex items-center gap-2">
                                                    <Package className="h-5 w-5 text-brand" /> Prodotti in vendita
                                                </h2>
                                                <p className="text-xs text-slate-400 mt-0.5">
                                                    Articoli nuovi e usati disponibili sul Marketplace di {a.nome}
                                                </p>
                                            </div>
                                            <div className="inline-flex rounded-xl border border-white/10 bg-navy/70 p-1">
                                                {[
                                                    { key: "all", label: `Tutti (${prodotti.length})` },
                                                    { key: "nuovo", label: "Nuovo" },
                                                    { key: "usato", label: "Usato" },
                                                ].map((tab) => (
                                                    <button
                                                        key={tab.key}
                                                        type="button"
                                                        onClick={() => setProdottiFilter(tab.key)}
                                                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                                                            prodottiFilter === tab.key
                                                                ? "bg-brand text-white"
                                                                : "text-slate-300 hover:text-white"
                                                        }`}
                                                    >
                                                        {tab.label}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        {visibleProdotti.length === 0 ? (
                                            <p className="mt-4 text-sm text-slate-400">
                                                Nessun prodotto presente per la condizione selezionata.
                                            </p>
                                        ) : (
                                            <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-5">
                                                {visibleProdotti.map((prod, idx) => (
                                                    <AnnuncioCard key={prod.id} annuncio={prod} index={idx} />
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                );
                            })()}

                            <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-6 sm:p-8" data-testid="company-reviews">
                                <h2 className="font-display font-bold text-white text-xl flex items-center gap-2">
                                    <MessageSquareHeart className="h-5 w-5 text-brand" /> Recensioni dei clienti
                                </h2>
                                {recensioni.length === 0 ? (
                                    <p className="mt-4 text-sm text-slate-500">Ancora nessuna recensione scritta dai clienti.</p>
                                ) : (
                                    <div className="mt-5 space-y-4">
                                        {recensioni.map((r) => (
                                            <ReviewCard
                                                key={r.id}
                                                review={r}
                                                showCompanyName={false}
                                                testIdPrefix="company-review"
                                                className="bg-navy/60 border-white/5"
                                            />
                                        ))}
                                    </div>
                                )}
                            </div>

                            {offerte.length > 0 && (
                                <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-6 sm:p-8" data-testid="company-jobs">
                                    <h2 className="font-display font-bold text-white text-xl flex items-center gap-2">
                                        <Megaphone className="h-5 w-5 text-brand" /> Offerte di lavoro
                                    </h2>
                                    <div className="mt-5 space-y-4">
                                        {offerte.map((o) => (
                                            <div key={o.id} className="rounded-2xl border border-white/5 bg-navy/60 p-5" data-testid={`company-job-${o.id}`}>
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <h3 className="font-display font-bold text-white">{o.titolo}</h3>
                                                    <span className="rounded-full bg-brand/15 text-brand text-xs font-semibold px-2 py-0.5">{o.tipo_contratto}</span>
                                                </div>
                                                <p className="mt-2 text-sm text-slate-300 whitespace-pre-line">{o.descrizione}</p>
                                                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                                                    <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-brand" /> {o.zona}</span>
                                                    {o.retribuzione && <span>{o.retribuzione}</span>}
                                                    {o.contatto_email && <a className="text-brand hover:underline" href={`mailto:${o.contatto_email}`} data-testid={`company-job-email-${o.id}`}>{o.contatto_email}</a>}
                                                    {o.contatto_telefono && <a className="text-brand hover:underline" href={`tel:${o.contatto_telefono}`}>{o.contatto_telefono}</a>}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-6 sm:p-8">
                                <h2 className="font-display font-bold text-white text-xl flex items-center gap-2">
                                    <ShieldCheck className="h-5 w-5 text-brand" /> Verifica e qualifiche
                                </h2>
                                <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="rounded-xl border border-white/10 bg-navy/60 p-4">
                                        <p className="text-xs uppercase tracking-wider text-slate-500 font-semibold">Partita IVA</p>
                                        <p className="mt-1 font-medium text-white" data-testid="company-detail-piva">{isVerified ? a.piva || "Verificata" : "— Visibile dopo verifica —"}</p>
                                    </div>
                                    <div className="rounded-xl border border-white/10 bg-navy/60 p-4">
                                        <p className="text-xs uppercase tracking-wider text-slate-500 font-semibold">Stato verifica</p>
                                        <p className={`mt-1 font-medium ${isVerified ? "text-emerald-400" : "text-brand-amber"}`}>
                                            {isVerified ? "Verificata dallo staff" : "Verifica in corso / in attesa"}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <aside className="lg:col-span-4">
                            <div className="sticky top-24 rounded-3xl border border-brand/30 bg-gradient-to-b from-brand/15 to-navy-700/60 p-6 sm:p-8">
                                <h3 className="font-display font-black text-white text-xl">Richiedi un preventivo</h3>
                                <p className="mt-2 text-sm text-slate-300">
                                    Racconta il lavoro da fare: riceverai un'offerta gratuita e senza impegno da questa azienda.
                                </p>
                                <ul className="mt-5 space-y-2.5 text-sm text-slate-300">
                                    <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-brand" /> Azienda controllata dallo staff</li>
                                    <li className="flex items-center gap-2"><FileText className="h-4 w-4 text-brand" /> Preventivo trasparente e gratuito</li>
                                    <li className="flex items-center gap-2"><Building2 className="h-4 w-4 text-brand" /> Un solo intermediario</li>
                                </ul>
                                <Button
                                    data-testid="company-detail-cta-button"
                                    onClick={askQuote}
                                    className="mt-6 w-full rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white shadow-lg shadow-orange-500/25 font-semibold"
                                >
                                    Richiedi preventivo gratuito
                                </Button>
                                {canSave && (
                                    <div className="mt-3">
                                        <PreferitaButton size="wide" aziendaId={a.id} nome={a.nome} saved={isPreferita(a.id)} onToggle={togglePreferita} />
                                    </div>
                                )}
                                <div className="mt-5 space-y-2 text-sm">
                                    {sediList[0] && (
                                        <p className="flex items-start gap-2 text-slate-400">
                                            <MapPin className="h-4 w-4 text-brand shrink-0 mt-0.5" />
                                            <span>{sediList[0].value}</span>
                                        </p>
                                    )}
                                    {a.telefono && (
                                        <p className="flex items-center gap-2 text-slate-400"><Phone className="h-4 w-4 text-brand shrink-0" /> <span>{a.telefono}</span></p>
                                    )}
                                    {a.email && (
                                        <div className="flex items-start justify-between gap-2 pt-0.5" data-testid="company-detail-email">
                                            <div className="flex items-start gap-2 min-w-0">
                                                <Mail className="h-4 w-4 text-brand shrink-0 mt-0.5" />
                                                <div className="min-w-0">
                                                    <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-400 block leading-none mb-1">
                                                        Email
                                                    </span>
                                                    <a
                                                        href={`mailto:${a.email}`}
                                                        className="text-slate-200 hover:text-brand break-all transition-colors"
                                                    >
                                                        {a.email}
                                                    </a>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handleCopyContact("email", a.email)}
                                                aria-label="Copia email ordinaria"
                                                title="Copia email"
                                                className="shrink-0 rounded-lg border border-white/10 bg-white/5 hover:border-brand/40 hover:bg-brand/15 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:text-brand inline-flex items-center gap-1 transition-colors"
                                            >
                                                {copiedContact === "email" ? (
                                                    <>
                                                        <Check className="h-3 w-3 text-brand" />
                                                        <span className="text-brand">Copiato</span>
                                                    </>
                                                ) : (
                                                    <Copy className="h-3 w-3" />
                                                )}
                                            </button>
                                        </div>
                                    )}
                                    {a.pec && (
                                        <div className="flex items-start justify-between gap-2 pt-0.5" data-testid="company-detail-pec">
                                            <div className="flex items-start gap-2 min-w-0">
                                                <span className="inline-flex items-center justify-center rounded border border-brand/40 bg-brand/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand shrink-0 mt-0.5">
                                                    PEC
                                                </span>
                                                <div className="min-w-0">
                                                    <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-400 block leading-none mb-1">
                                                        Email PEC
                                                    </span>
                                                    <a
                                                        href={`mailto:${a.pec}`}
                                                        className="text-slate-200 hover:text-brand break-all transition-colors"
                                                    >
                                                        {a.pec}
                                                    </a>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handleCopyContact("pec", a.pec)}
                                                aria-label="Copia email PEC"
                                                title="Copia PEC"
                                                className="shrink-0 rounded-lg border border-white/10 bg-white/5 hover:border-brand/40 hover:bg-brand/15 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:text-brand inline-flex items-center gap-1 transition-colors"
                                            >
                                                {copiedContact === "pec" ? (
                                                    <>
                                                        <Check className="h-3 w-3 text-brand" />
                                                        <span className="text-brand">Copiato</span>
                                                    </>
                                                ) : (
                                                    <Copy className="h-3 w-3" />
                                                )}
                                            </button>
                                        </div>
                                    )}
                                    {sitoDisplay && (
                                        <p className="flex items-center gap-2 text-slate-400"><Globe className="h-4 w-4 text-brand shrink-0" /> <span className="break-all">{sitoDisplay}</span></p>
                                    )}
                                </div>
                            </div>
                        </aside>
                    </div>
                )}

                {lightboxIdx !== null && a?.foto?.[lightboxIdx] && (
                    <div
                        className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
                        onClick={() => setLightboxIdx(null)}
                        data-testid="company-gallery-lightbox"
                    >
                        <div
                            className="relative max-w-4xl w-full flex flex-col items-center gap-3"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <button
                                type="button"
                                onClick={() => setLightboxIdx(null)}
                                aria-label="Chiudi galleria"
                                className="self-end p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
                            >
                                <X className="h-5 w-5" />
                            </button>
                            <div className="relative w-full flex items-center justify-center">
                                {a.foto.length > 1 && (
                                    <button
                                        type="button"
                                        onClick={() => setLightboxIdx((prev) => (prev - 1 + a.foto.length) % a.foto.length)}
                                        aria-label="Foto precedente"
                                        className="absolute left-2 sm:left-4 z-10 p-2.5 rounded-full bg-black/60 hover:bg-brand text-white transition-colors"
                                    >
                                        <ChevronLeft className="h-5 w-5" />
                                    </button>
                                )}
                                <img
                                    src={resolvePhotoUrl(a.foto[lightboxIdx].path)}
                                    alt={a.foto[lightboxIdx].filename || `Lavoro ${lightboxIdx + 1}`}
                                    className="max-h-[78vh] w-auto max-w-full rounded-2xl border border-white/15 object-contain shadow-2xl"
                                />
                                {a.foto.length > 1 && (
                                    <button
                                        type="button"
                                        onClick={() => setLightboxIdx((prev) => (prev + 1) % a.foto.length)}
                                        aria-label="Foto successiva"
                                        className="absolute right-2 sm:right-4 z-10 p-2.5 rounded-full bg-black/60 hover:bg-brand text-white transition-colors"
                                    >
                                        <ChevronRight className="h-5 w-5" />
                                    </button>
                                )}
                            </div>
                            <p className="text-xs text-slate-300">
                                {lightboxIdx + 1} / {a.foto.length}
                            </p>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
