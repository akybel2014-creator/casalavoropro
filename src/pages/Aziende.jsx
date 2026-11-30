import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search, MapPin, ShieldCheck, Star, ArrowRight, SearchX, Siren, Navigation, Phone, Globe, Loader2 } from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SERVICE_CATEGORIES } from "@/components/landing/CategoryGrid";
import LocationPicker from "@/components/LocationPicker";
import MapView from "@/components/MapView";
import { LayoutGrid, Map as MapIcon } from "lucide-react";
import { usePreferiti } from "@/hooks/usePreferiti";
import { PreferitaButton } from "@/components/PreferitaButton";

const CATEGORY_SYNONYMS = {
    "Idraulica": ["Idraulica", "Idraulico"],
    "Idraulico": ["Idraulico", "Idraulica"],
    "Termoidraulica": ["Termoidraulica", "Installazione Condizionatori"],
    "Elettricità": ["Elettricità", "Elettricista"],
    "Edilizia": ["Edilizia", "Ristrutturazioni", "Ristrutturazione Casa", "Geometra"],
    "Imbiancatura": ["Imbiancatura", "Imbianchino"],
    "Imbianchino": ["Imbianchino", "Imbiancatura"],
    "Giardinaggio": ["Giardinaggio", "Giardiniere"],
    "Giardiniere": ["Giardiniere", "Giardinaggio"],
    "Consulenti Luce e Gas": ["Consulenti Luce e Gas", "Broker"],
};

export function parseAziendaDescrizione(raw) {
    const text = String(raw || "").replace(/\s+(?=(?:Tipo contatto|Sito web|WhatsApp):\s*)/gi, "\n");
    const lines = text.split(/\r?\n/);
    const cleanLines = [];
    let tipo_telefono = "";
    let sito = "";
    let whatsapp = "";

    for (const line of lines) {
        const trimmed = line.trim();
        if (/^Tipo contatto:\s*/i.test(trimmed)) {
            tipo_telefono = trimmed.replace(/^Tipo contatto:\s*/i, "").trim();
        } else if (/^Sito web:\s*/i.test(trimmed)) {
            sito = trimmed.replace(/^Sito web:\s*/i, "").trim();
        } else if (/^WhatsApp:\s*/i.test(trimmed)) {
            whatsapp = trimmed.replace(/^WhatsApp:\s*/i, "").trim();
        } else {
            cleanLines.push(line);
        }
    }

    return {
        descrizione: cleanLines.join("\n").trim(),
        tipo_telefono,
        sito,
        whatsapp,
    };
}

const AVATAR_GRADIENTS = [
    "from-orange-500 to-amber-400",
    "from-blue-500 to-cyan-400",
    "from-violet-500 to-fuchsia-400",
    "from-emerald-500 to-teal-400",
    "from-rose-500 to-orange-400",
];

const FILES_BASE = "/api/files/";

// URL del logo/foto reale dell'azienda (se disponibile), altrimenti null -> iniziali.
function aziendaLogoUrl(logo, foto) {
    if (logo) {
        if (logo.startsWith("http") || logo.startsWith("/")) return logo;
        return `${FILES_BASE}${logo}`;
    }
    const f = foto?.[0];
    if (f?.path) return `${FILES_BASE}${f.path}`;
    return null;
}

export function AziendaAvatar({ nome, logo, foto, verified = false, size = "h-14 w-14 text-lg" }) {
    const [err, setErr] = useState(false);
    const url = aziendaLogoUrl(logo, foto);
    const inner = url && !err ? (
        <img
            src={url}
            alt={nome}
            title={nome}
            onError={() => setErr(true)}
            loading="lazy"
            className={`inline-flex ${size} shrink-0 rounded-2xl object-cover bg-navy border border-white/10`}
        />
    ) : (() => {
        const initials = (nome || "?").split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();
        const idx = (nome || "").length % AVATAR_GRADIENTS.length;
        return (
            <span className={`inline-flex ${size} shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${AVATAR_GRADIENTS[idx]} font-display font-black text-navy`}>
                {initials}
            </span>
        );
    })();

    if (!verified) return inner;
    return (
        <span className="relative inline-flex shrink-0" data-testid="avatar-verified">
            {inner}
            <span
                title="Azienda verificata"
                className="absolute -bottom-1 -right-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 border-2 border-navy-700 shadow-md"
            >
                <ShieldCheck className="h-3 w-3 text-white" />
            </span>
        </span>
    );
}

export function VerifiedBadge({ verified }) {
    if (!verified) return null;
    return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" /> Verificata
        </span>
    );
}

const RAGGI = [10, 25, 50, 100];
const PAGE_SIZE = 24;

function haversineKm(lat1, lng1, lat2, lng2) {
    const toRad = (v) => (v * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

function normalizeAziendaItem(d) {
    const parsed = parseAziendaDescrizione(d.descrizione);
    return {
        ...d,
        descrizione: parsed.descrizione,
        tipo_telefono: d.tipo_telefono || parsed.tipo_telefono || "",
        sito: d.sito || parsed.sito || "",
        whatsapp: d.whatsapp || parsed.whatsapp || "",
        categorie: Array.isArray(d.categorie) ? d.categorie : [],
        zone: Array.isArray(d.zone) ? d.zone : [],
        foto: Array.isArray(d.foto) ? d.foto : [],
        logo: d.logo || d.logo_url || null,
        rating: Number(d.rating) || 0,
        recensioni: Number(d.recensioni ?? d.recensioni_count ?? 0),
    };
}

export default function Aziende() {
    const [params, setParams] = useSearchParams();
    const [q, setQ] = useState(params.get("q") || "");
    const [zona, setZona] = useState(params.get("zona") || "");
    const [debouncedQ, setDebouncedQ] = useState(params.get("q") || "");
    const [debouncedZona, setDebouncedZona] = useState(params.get("zona") || "");
    const [categoria, setCategoria] = useState(params.get("categoria") || "");
    const [verificate, setVerificate] = useState(false);
    const [emergenze, setEmergenze] = useState(params.get("emergenze") === "true");
    const [geo, setGeo] = useState(null);
    const [radius, setRadius] = useState(25);
    const [vista, setVista] = useState("griglia");
    const [rawItems, setRawItems] = useState(null);
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState("");
    const { isPreferita, toggle: togglePreferita, canSave } = usePreferiti();

    useEffect(() => {
        const nextQ = params.get("q") || "";
        const nextZona = params.get("zona") || "";
        setQ(nextQ);
        setZona(nextZona);
        setDebouncedQ(nextQ);
        setDebouncedZona(nextZona);
        setCategoria(params.get("categoria") || "");
        setEmergenze(params.get("emergenze") === "true");
        setPage(0);
    }, [params]);

    // Debounce su ricerca testuale e zona (350 ms) per evitare query ad ogni singolo tasto
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedQ(q);
            setDebouncedZona(zona);
            setPage(0);
        }, 350);
        return () => clearTimeout(timer);
    }, [q, zona]);

    const fetchItems = useMemo(() => {
        return async (targetPage = 0, append = false) => {
            if (append) setLoadingMore(true);
            try {
                const query = new URLSearchParams();
                if (debouncedQ.trim()) query.set("q", debouncedQ.trim());
                if (debouncedZona.trim()) query.set("zona", debouncedZona.trim());
                if (categoria) query.set("categoria", categoria);
                if (verificate) query.set("verificate", "true");
                if (emergenze) query.set("emergenze", "true");
                query.set("limit", String(PAGE_SIZE));
                query.set("offset", String(targetPage * PAGE_SIZE));
                query.set("paginated", "1");

                const { data } = await api.get(`/aziende?${query.toString()}`);
                const rawList = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
                const list = rawList.map(normalizeAziendaItem);
                const nextHasMore = Array.isArray(data) ? false : Boolean(data?.has_more);

                setHasMore(nextHasMore);
                setRawItems((prev) => (append && Array.isArray(prev) ? [...prev, ...list] : list));
                setError("");
            } catch (e) {
                if (!append) setRawItems([]);
                setHasMore(false);
                setError(formatApiError(e));
            } finally {
                if (append) setLoadingMore(false);
            }
        };
    }, [debouncedQ, debouncedZona, categoria, verificate, emergenze]);

    useEffect(() => {
        fetchItems(0, false);

        const onUpdate = () => {
            setPage(0);
            fetchItems(0, false);
        };
        window.addEventListener("azienda-registered", onUpdate);
        window.addEventListener("aziende-updated", onUpdate);

        return () => {
            window.removeEventListener("azienda-registered", onUpdate);
            window.removeEventListener("aziende-updated", onUpdate);
        };
    }, [fetchItems]);

    // Gestisce raggio e ordinamento per distanza sui risultati già caricati senza rilanciare query sul database
    const items = useMemo(() => {
        if (rawItems === null) return null;
        if (!geo) return rawItems;

        const withCoords = [];
        const withoutCoords = [];
        for (const a of rawItems) {
            const coords = a?.location?.coordinates;
            if (Array.isArray(coords) && coords.length === 2) {
                const dist = haversineKm(geo.lat, geo.lng, coords[1], coords[0]);
                if (dist <= radius) {
                    withCoords.push({ ...a, distance_km: dist });
                }
            } else {
                withoutCoords.push(a);
            }
        }
        withCoords.sort((a, b) => a.distance_km - b.distance_km);
        return withCoords.length > 0 ? withCoords : withoutCoords;
    }, [rawItems, geo, radius]);

    const loadMore = () => {
        const nextPage = page + 1;
        setPage(nextPage);
        fetchItems(nextPage, true);
    };

    const applyFilters = (e) => {
        e?.preventDefault();
        setDebouncedQ(q);
        setDebouncedZona(zona);
        setPage(0);
        const query = new URLSearchParams();
        if (q) query.set("q", q);
        if (zona) query.set("zona", zona);
        if (categoria) query.set("categoria", categoria);
        if (emergenze) query.set("emergenze", "true");
        setParams(query);
    };

    return (
        <div className="bg-navy min-h-screen">
            <section className="relative border-b border-white/10 bg-navy-600/30 pt-28 sm:pt-32 pb-10 overflow-hidden">
                <div className="absolute inset-0 grid-pattern opacity-50" aria-hidden="true" />
                <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <p className="text-xs uppercase tracking-[0.24em] font-semibold text-brand">Directory</p>
                    <h1 className="mt-2 font-display font-black tracking-tight text-3xl sm:text-4xl text-white">
                        Aziende del settore casa
                    </h1>
                    <form onSubmit={applyFilters} data-testid="directory-filters" className="mt-6 flex flex-col md:flex-row gap-2 md:items-center">
                        <label className="flex-1 flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-navy/80 border border-white/10">
                            <Search className="h-4 w-4 text-brand shrink-0" />
                            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca per nome o attività" className="border-0 bg-transparent h-auto p-0 focus-visible:ring-0 text-white placeholder:text-slate-500" />
                        </label>
                        <label className="flex-1 flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-navy/80 border border-white/10">
                            <MapPin className="h-4 w-4 text-brand shrink-0" />
                            <Input value={zona} onChange={(e) => setZona(e.target.value)} placeholder="Zona: città o provincia" className="border-0 bg-transparent h-auto p-0 focus-visible:ring-0 text-white placeholder:text-slate-500" />
                        </label>
                        <Select value={categoria || "all"} onValueChange={(v) => setCategoria(v === "all" ? "" : v)}>
                            <SelectTrigger data-testid="directory-category-select" className="md:w-52 rounded-xl bg-navy/80 border-white/10 text-white">
                                <SelectValue placeholder="Categoria" />
                            </SelectTrigger>
                            <SelectContent className="bg-navy-700 border-white/10">
                                <SelectItem value="all">Tutte le categorie</SelectItem>
                                {SERVICE_CATEGORIES.map((c) => (
                                    <SelectItem key={c} value={c}>{c}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Button type="submit" className="rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold px-6">
                            Filtra
                        </Button>
                        <label className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-navy/80 border border-white/10 text-sm text-slate-300 cursor-pointer">
                            <input
                                type="checkbox"
                                data-testid="directory-verified-only-checkbox"
                                checked={verificate}
                                onChange={(e) => setVerificate(e.target.checked)}
                                className="h-4 w-4 accent-[#FF5A1F]"
                            />
                            Solo verificate
                        </label>
                        <label className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-navy/80 border border-brand/40 text-sm text-brand cursor-pointer">
                            <input
                                type="checkbox"
                                data-testid="directory-emergenze-checkbox"
                                checked={emergenze}
                                onChange={(e) => setEmergenze(e.target.checked)}
                                className="h-4 w-4 accent-[#FF5A1F]"
                            />
                            <Siren className="h-4 w-4" /> Emergenze 24/7
                        </label>
                    </form>

                    <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-3" data-testid="directory-nearby-controls">
                        <div className="sm:w-96">
                            <LocationPicker value={geo} onChange={setGeo} testPrefix="directory" placeholder="Cerca un indirizzo per trovare le aziende vicine" />
                        </div>
                        {geo && (
                            <Select value={String(radius)} onValueChange={(v) => setRadius(Number(v))}>
                                <SelectTrigger data-testid="directory-radius-select" className="sm:w-40 rounded-xl bg-navy/80 border-white/10 text-white">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="bg-navy-700 border-white/10">
                                    {RAGGI.map((r) => (
                                        <SelectItem key={r} value={String(r)}>Raggio {r} km</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                        <p className="text-xs text-slate-500 flex items-center gap-1.5">
                            <Navigation className="h-3.5 w-3.5 text-brand" />
                            {geo ? "Aziende ordinate per distanza" : "Attiva la posizione per vedere la distanza e ordinare per vicinanza"}
                        </p>
                    </div>
                </div>
            </section>

            <section className="py-10 sm:py-14">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    {error && <p className="text-red-400" data-testid="directory-error">{error}</p>}
                    {items === null && !error && <p className="text-slate-400" data-testid="directory-loading">Caricamento aziende…</p>}
                    {Array.isArray(items) && items.length === 0 && (
                        <div className="rounded-2xl border border-white/10 bg-navy-700/60 p-10 text-center" data-testid="directory-empty">
                            <SearchX className="h-10 w-10 text-slate-500 mx-auto" />
                            <h3 className="mt-4 font-display font-bold text-white text-lg">Nessuna azienda trovata</h3>
                            <p className="mt-1 text-sm text-slate-400">
                                {geo ? "Nessuna azienda entro il raggio scelto: prova ad allargarlo o rimuovi i filtri." : "Prova a rimuovere qualche filtro o amplia la zona di ricerca."}
                            </p>
                        </div>
                    )}
                    {Array.isArray(items) && items.length > 0 && (
                        <>
                        <div className="flex items-center justify-between gap-3 mb-6">
                            <p className="text-sm text-slate-400" data-testid="directory-count">
                                {items.length} {items.length === 1 ? "azienda trovata" : "aziende trovate"}
                                {geo ? " · ordinate per distanza" : ""}
                            </p>
                            <div className="flex rounded-full border border-white/10 bg-navy-700/80 p-1" data-testid="directory-view-toggle">
                                {[
                                    { v: "griglia", label: "Griglia", icon: LayoutGrid, t: "directory-view-grid" },
                                    { v: "mappa", label: "Mappa", icon: MapIcon, t: "directory-view-map" },
                                ].map((o) => (
                                    <button key={o.v} type="button" data-testid={o.t} onClick={() => setVista(o.v)}
                                        className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                                            vista === o.v ? "bg-brand text-white" : "text-slate-400 hover:text-white"
                                        }`}>
                                        <o.icon className="h-3.5 w-3.5" /> {o.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        {vista === "mappa" && <MapView items={items} geo={geo} radius={radius} />}
                        {vista === "mappa" && (
                            <p className="mt-3 text-xs text-slate-500">
                                Clicca su un pin per aprire il profilo azienda. Mostrata con OpenStreetMap.
                            </p>
                        )}
                        </>
                    )}
                    <div className={vista === "mappa" ? "hidden" : "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6"}>
                        {Array.isArray(items) && items.map((a) => (
                            <div key={a.id} data-testid={`company-card-${a.nome.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                                className="group flex flex-col h-full rounded-2xl border border-white/10 bg-navy-700/60 p-6 hover:-translate-y-1.5 hover:border-brand/40 hover:shadow-xl transition-all duration-300">
                                <div className="flex items-start gap-4">
                                    <AziendaAvatar nome={a.nome} logo={a.logo} foto={a.foto} verified={a.verified} />
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h3 className="font-display font-bold text-white truncate">{a.nome}</h3>
                                            <VerifiedBadge verified={a.verified} />
                                            {a.unclaimed && (
                                                <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300" data-testid="company-card-unclaimed-badge">
                                                    Scheda non reclamata
                                                </span>
                                            )}
                                            {a.plan === "pro" && (
                                                <span className="rounded-full bg-brand/15 px-2 py-0.5 text-[11px] font-bold text-brand uppercase tracking-wide">PRO</span>
                                            )}
                                            {a.emergenze && (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-white" data-testid="company-card-emergenze-badge">
                                                    <Siren className="h-3 w-3" /> Emergenze
                                                </span>
                                            )}
                                        </div>
                                        {!a.unclaimed && (
                                            <div className="mt-1 flex items-center gap-1 text-sm text-brand-amber">
                                                <Star className="h-3.5 w-3.5 fill-current" />
                                                <span className="font-semibold text-white">{a.rating > 0 ? a.rating.toFixed(1) : "Nuova"}</span>
                                                {a.recensioni > 0 && <span className="text-slate-500">({a.recensioni})</span>}
                                            </div>
                                        )}
                                    </div>
                                    {a.distance_km != null && (
                                        <span className="ml-auto shrink-0 rounded-full bg-white/5 border border-white/10 px-2.5 py-1 text-xs font-semibold text-slate-200" data-testid={`company-distance-${a.id}`}>
                                            {a.distance_km} km
                                        </span>
                                    )}
                                    {canSave && (
                                        <PreferitaButton aziendaId={a.id} nome={a.nome} saved={isPreferita(a.id)} onToggle={togglePreferita}
                                            className={a.distance_km != null ? "shrink-0" : "ml-auto shrink-0"} />
                                    )}
                                </div>
                                {a.descrizione && (
                                    <p className="mt-4 text-sm text-slate-400 leading-relaxed line-clamp-3 whitespace-pre-line">{a.descrizione}</p>
                                )}
                                <div className="mt-4 flex flex-wrap gap-1.5">
                                    {a.categorie?.slice(0, 3).map((c) => (
                                        <span key={c} className="rounded-full bg-white/5 border border-white/10 px-2.5 py-0.5 text-xs text-slate-300">{c}</span>
                                    ))}
                                </div>
                                <div className="mt-3 space-y-1.5 text-xs text-slate-400">
                                    <div className="flex items-start gap-1.5">
                                        <MapPin className="h-3.5 w-3.5 text-brand shrink-0 mt-0.5" />
                                        <span className="truncate">{a.indirizzo || a.zone?.join(" · ")}</span>
                                    </div>
                                    {a.telefono && (
                                        <div className="flex items-center gap-1.5">
                                            <Phone className="h-3.5 w-3.5 text-brand shrink-0" />
                                            <span>{a.telefono}</span>
                                        </div>
                                    )}
                                    {a.tipo_telefono && (
                                        <div className="text-slate-500 pl-5">
                                            Tipo contatto: {a.tipo_telefono}
                                        </div>
                                    )}
                                    {a.sito && (
                                        <div className="flex items-center gap-1.5 min-w-0">
                                            <Globe className="h-3.5 w-3.5 text-brand shrink-0" />
                                            <span className="truncate">{a.sito}</span>
                                        </div>
                                    )}
                                </div>
                                <div className="mt-auto pt-5">
                                    <Button asChild className="w-full rounded-xl bg-white/5 border border-white/10 text-white hover:bg-brand hover:text-navy hover:border-brand font-semibold">
                                        <Link to={`/aziende/${a.id}`} data-testid={`company-view-${a.id}`}>
                                            Vedi profilo <ArrowRight className="h-4 w-4 ml-1.5" />
                                        </Link>
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                    {hasMore && vista === "griglia" && (
                        <div className="mt-8 flex justify-center">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={loadMore}
                                disabled={loadingMore}
                                data-testid="directory-load-more"
                                className="rounded-full border-white/20 text-white hover:bg-white/10 px-6"
                            >
                                {loadingMore ? (
                                    <>
                                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                        Caricamento…
                                    </>
                                ) : (
                                    "Carica altre aziende"
                                )}
                            </Button>
                        </div>
                    )}
                </div>
            </section>
        </div>
    );
}
