import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search, MapPin, Star, ArrowRight, SearchX, Siren, Navigation, LayoutGrid, Map as MapIcon, SlidersHorizontal, X } from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useServiceCategoryMeta } from "@/lib/useCategories";
import RegisterCategorySelector from "@/components/RegisterCategorySelector";
import LocationPicker from "@/components/LocationPicker";
import MapView from "@/components/MapView";
import { AziendaAvatar, VerifiedBadge, parseAziendaDescrizione } from "@/components/AziendaUi";
import { usePreferiti } from "@/hooks/usePreferiti";
import { PreferitaButton } from "@/components/PreferitaButton";
import { useLanguage } from "@/context/LanguageContext";

export { AziendaAvatar, VerifiedBadge };

const RAGGI = [10, 25, 50, 100];

const splitPipeParam = (raw) =>
    String(raw || "")
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean);

export default function Aziende() {
    const { t, localizePath } = useLanguage();
    const [params, setParams] = useSearchParams();
    const [q, setQ] = useState(params.get("q") || "");
    const [zona, setZona] = useState(params.get("zona") || "");
    const [selectedCats, setSelectedCats] = useState(() => splitPipeParam(params.get("categoria")));
    const [selectedSubs, setSelectedSubs] = useState(() => splitPipeParam(params.get("sottocategoria")));
    const [showCategoryPanel, setShowCategoryPanel] = useState(
        () => splitPipeParam(params.get("categoria")).length > 0 || splitPipeParam(params.get("sottocategoria")).length > 0
    );
    const [verificate, setVerificate] = useState(params.get("verificate") === "true");
    const [emergenze, setEmergenze] = useState(params.get("emergenze") === "true");
    const [geo, setGeo] = useState(null);
    const [radius, setRadius] = useState(25);
    const [vista, setVista] = useState("griglia");
    const [items, setItems] = useState(null);
    const [error, setError] = useState("");
    const { isPreferita, toggle: togglePreferita, canSave } = usePreferiti();
    const { macroGroups: liveMacroGroups, source: categoryMetaSource } = useServiceCategoryMeta();
    const isLiveNeonCategories = categoryMetaSource === "neon" && liveMacroGroups.length > 0;

    useEffect(() => {
        setQ(params.get("q") || "");
        setZona(params.get("zona") || "");
        const nextCats = splitPipeParam(params.get("categoria"));
        const nextSubs = splitPipeParam(params.get("sottocategoria"));
        setSelectedCats(nextCats);
        setSelectedSubs(nextSubs);
        setVerificate(params.get("verificate") === "true");
        setEmergenze(params.get("emergenze") === "true");
    }, [params]);

    const addCat = (c) => {
        const clean = String(c || "").trim();
        if (!clean) return;
        setSelectedCats((prev) => (prev.some((x) => x.toLowerCase() === clean.toLowerCase()) ? prev : [...prev, clean]));
    };

    const removeCat = (c) => {
        const targetLow = String(c || "").trim().toLowerCase();
        setSelectedCats((prev) => {
            const next = prev.filter((x) => x !== c);
            const removedGroup = liveMacroGroups.find((g) => g.label.toLowerCase() === targetLow);
            if (removedGroup) {
                const stillSelectedSubs = new Set();
                for (const remainingCat of next) {
                    const remLow = String(remainingCat || "").trim().toLowerCase();
                    const grp = liveMacroGroups.find((g) => g.label.toLowerCase() === remLow);
                    if (grp) {
                        for (const item of grp.items || []) {
                            stillSelectedSubs.add(String(item || "").trim().toLowerCase());
                        }
                    }
                }
                const removedSubSet = new Set(
                    (removedGroup.items || []).map((item) => String(item || "").trim().toLowerCase())
                );
                setSelectedSubs((subs) =>
                    subs.filter((s) => {
                        const sLow = String(s || "").trim().toLowerCase();
                        return !removedSubSet.has(sLow) || stillSelectedSubs.has(sLow);
                    })
                );
            }
            return next;
        });
    };

    const addSub = (s) => {
        const clean = String(s || "").trim();
        if (!clean) return;
        setSelectedSubs((prev) => (prev.some((x) => x.toLowerCase() === clean.toLowerCase()) ? prev : [...prev, clean]));
    };

    const removeSub = (s) => {
        const target = String(s || "").trim().toLowerCase();
        setSelectedSubs((prev) => prev.filter((x) => String(x || "").trim().toLowerCase() !== target));
    };

    const fetchItems = useMemo(() => {
        return async () => {
            setError("");
            try {
                const query = new URLSearchParams();
                if (q) query.set("q", q);
                if (zona) query.set("zona", zona);
                if (selectedCats.length > 0) query.set("categoria", selectedCats.join(" | "));
                if (selectedSubs.length > 0) query.set("sottocategoria", selectedSubs.join(" | "));
                if (verificate) query.set("verificate", "true");
                if (emergenze) query.set("emergenze", "true");
                if (geo) {
                    query.set("lat", String(geo.lat));
                    query.set("lng", String(geo.lng));
                    query.set("radius_km", String(radius));
                }
                query.set("limit", "200");
                const { data } = await api.get(`/aziende?${query.toString()}`);
                setItems(Array.isArray(data) ? data : []);
            } catch (e) {
                setError(formatApiError(e));
            }
        };
    }, [q, zona, selectedCats, selectedSubs, verificate, emergenze, geo, radius]);

    useEffect(() => {
        fetchItems();
    }, [fetchItems]);

    const applyFilters = (e) => {
        e?.preventDefault();
        const query = new URLSearchParams();
        if (q) query.set("q", q);
        if (zona) query.set("zona", zona);
        if (selectedCats.length > 0) query.set("categoria", selectedCats.join(" | "));
        if (selectedSubs.length > 0) query.set("sottocategoria", selectedSubs.join(" | "));
        if (verificate) query.set("verificate", "true");
        if (emergenze) query.set("emergenze", "true");
        setParams(query);
    };

    const totalCategoryFilters = selectedCats.length + selectedSubs.length;

    return (
        <div className="bg-navy min-h-screen">
            <section className="relative z-20 border-b border-white/10 bg-navy-600/30 pt-28 sm:pt-32 pb-10">
                <div className="absolute inset-0 grid-pattern opacity-50" aria-hidden="true" />
                <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <p className="text-xs uppercase tracking-[0.24em] font-semibold text-brand">{t.directory.eyebrow}</p>
                    <h1 className="mt-2 font-display font-black tracking-tight text-3xl sm:text-4xl text-white">
                        {t.directory.title}
                    </h1>
                    <form onSubmit={applyFilters} data-testid="directory-filters" className="mt-6 flex flex-col md:flex-row gap-2 md:items-center">
                        <label className="flex-1 flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-navy/80 border border-white/10">
                            <Search className="h-4 w-4 text-brand shrink-0" />
                            <Input
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                placeholder={t.directory.searchPlaceholder}
                                className="border-0 bg-transparent h-auto p-0 focus-visible:ring-0 text-white placeholder:text-slate-500"
                            />
                        </label>
                        <label className="flex-1 flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-navy/80 border border-white/10">
                            <MapPin className="h-4 w-4 text-brand shrink-0" />
                            <Input
                                value={zona}
                                onChange={(e) => setZona(e.target.value)}
                                placeholder={t.directory.zonePlaceholder}
                                className="border-0 bg-transparent h-auto p-0 focus-visible:ring-0 text-white placeholder:text-slate-500"
                            />
                        </label>
                        <Button
                            type="button"
                            variant="outline"
                            data-testid="directory-category-select"
                            onClick={() => setShowCategoryPanel((v) => !v)}
                            className={`rounded-xl border px-4 gap-2 text-sm ${
                                showCategoryPanel || totalCategoryFilters > 0
                                    ? "border-brand/60 bg-brand/15 text-white hover:bg-brand/20"
                                    : "border-white/10 bg-navy/80 text-slate-200 hover:bg-white/5"
                            }`}
                        >
                            <SlidersHorizontal className="h-4 w-4 text-brand" />
                            <span>
                                {totalCategoryFilters > 0
                                    ? `Categorie (${totalCategoryFilters})`
                                    : t.directory.categoryPlaceholder}
                            </span>
                        </Button>
                        <Button type="submit" className="rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold px-6">
                            {t.directory.filterButton}
                        </Button>
                        <label className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-navy/80 border border-white/10 text-sm text-slate-300 cursor-pointer">
                            <input
                                type="checkbox"
                                data-testid="directory-verified-only-checkbox"
                                checked={verificate}
                                onChange={(e) => setVerificate(e.target.checked)}
                                className="h-4 w-4 accent-[#FF5A1F]"
                            />
                            {t.directory.verifiedOnly}
                        </label>
                        <label className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-navy/80 border border-brand/40 text-sm text-brand cursor-pointer">
                            <input
                                type="checkbox"
                                data-testid="directory-emergenze-checkbox"
                                checked={emergenze}
                                onChange={(e) => setEmergenze(e.target.checked)}
                                className="h-4 w-4 accent-[#FF5A1F]"
                            />
                            <Siren className="h-4 w-4" /> {t.directory.emergencies247}
                        </label>
                    </form>

                    {!showCategoryPanel && totalCategoryFilters > 0 && (
                        <div className="mt-3 flex flex-wrap items-center gap-1.5" data-testid="directory-active-category-chips">
                            {selectedCats.map((cat) => (
                                <span
                                    key={`cat-${cat}`}
                                    className="inline-flex items-center gap-1.5 rounded-full border border-brand/50 bg-brand/15 px-3 py-1 text-xs font-medium text-white"
                                >
                                    {t.categories.service[cat] || cat}
                                    <button
                                        type="button"
                                        onClick={() => removeCat(cat)}
                                        aria-label={`Rimuovi ${cat}`}
                                        className="rounded-full p-0.5 text-brand hover:text-white hover:bg-brand/30"
                                    >
                                        <X className="h-3 w-3" />
                                    </button>
                                </span>
                            ))}
                            {selectedSubs.map((sub) => (
                                <span
                                    key={`sub-${sub}`}
                                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-3 py-1 text-xs font-medium text-slate-100"
                                >
                                    {sub}
                                    <button
                                        type="button"
                                        onClick={() => removeSub(sub)}
                                        aria-label={`Rimuovi ${sub}`}
                                        className="rounded-full p-0.5 text-slate-400 hover:text-white hover:bg-white/15"
                                    >
                                        <X className="h-3 w-3" />
                                    </button>
                                </span>
                            ))}
                            <button
                                type="button"
                                onClick={() => {
                                    setSelectedCats([]);
                                    setSelectedSubs([]);
                                }}
                                className="text-xs text-slate-400 hover:text-white underline px-2 py-1"
                            >
                                Azzera categorie
                            </button>
                        </div>
                    )}

                    {showCategoryPanel && (
                        <div className="mt-3 rounded-2xl border border-white/10 bg-navy-700/60 p-4 space-y-3" data-testid="directory-category-panel">
                            <RegisterCategorySelector
                                label="Filtra per macrocategorie e sottocategorie"
                                macroGroupsOverride={liveMacroGroups}
                                multiMacroMode
                                selectedCategories={selectedCats}
                                selectedSubcategories={selectedSubs}
                                onAddCategory={addCat}
                                onRemoveCategory={removeCat}
                                onAddSubcategory={addSub}
                                onRemoveSubcategory={removeSub}
                                sourceLabel={
                                    isLiveNeonCategories
                                        ? "Catalogo attivo sincronizzato con Neon"
                                        : "Catalogo locale di fallback"
                                }
                                testIdPrefix="directory"
                            />
                            <div className="flex flex-wrap items-center justify-end gap-2">
                                {totalCategoryFilters > 0 && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            setSelectedCats([]);
                                            setSelectedSubs([]);
                                        }}
                                        className="text-xs text-slate-300 hover:text-white"
                                    >
                                        Azzera selezione
                                    </Button>
                                )}
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => setShowCategoryPanel(false)}
                                    className="rounded-lg bg-brand hover:bg-brand-dark text-white text-xs font-semibold"
                                >
                                    Chiudi filtri categorie
                                </Button>
                            </div>
                        </div>
                    )}

                    <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-3" data-testid="directory-nearby-controls">
                        <div className="sm:w-96">
                            <LocationPicker
                                value={geo}
                                onChange={setGeo}
                                testPrefix="directory"
                                placeholder={t.directory.nearbyPlaceholder}
                            />
                        </div>
                        {geo && (
                            <Select value={String(radius)} onValueChange={(v) => setRadius(Number(v))}>
                                <SelectTrigger data-testid="directory-radius-select" className="sm:w-40 rounded-xl bg-navy/80 border-white/10 text-white">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="bg-navy-700 border-white/10 text-white">
                                    {RAGGI.map((r) => (
                                        <SelectItem key={r} value={String(r)}>{t.directory.radiusPrefix} {r} km</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                        <p className="text-xs text-slate-500 flex items-center gap-1.5">
                            <Navigation className="h-3.5 w-3.5 text-brand" />
                            {geo ? t.directory.sortedByDistance : t.directory.enableLocationHint}
                        </p>
                    </div>
                </div>
            </section>

            <section className="relative z-0 py-10 sm:py-14">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    {error && <p className="text-red-400" data-testid="directory-error">{error}</p>}
                    {!items && !error && <p className="text-slate-400" data-testid="directory-loading">{t.directory.loading}</p>}
                    {items && items.length === 0 && (
                        <div className="rounded-2xl border border-white/10 bg-navy-700/60 p-10 text-center" data-testid="directory-empty">
                            <SearchX className="h-10 w-10 text-slate-500 mx-auto" />
                            <h3 className="mt-4 font-display font-bold text-white text-lg">{t.directory.emptyTitle}</h3>
                            <p className="mt-1 text-sm text-slate-400">
                                {geo ? t.directory.emptyRadiusHint : t.directory.emptyDefaultHint}
                            </p>
                        </div>
                    )}
                    {items && items.length > 0 && (
                        <>
                            <div className="flex items-center justify-between gap-3 mb-6">
                                <p className="text-sm text-slate-400" data-testid="directory-count">
                                    {items.length} {items.length === 1 ? t.directory.foundSingular : t.directory.foundPlural}
                                    {geo ? ` ${t.directory.sortedSuffix}` : ""}
                                </p>
                                <div className="flex rounded-full border border-white/10 bg-navy-700/80 p-1" data-testid="directory-view-toggle">
                                    {[
                                        { v: "griglia", label: t.directory.viewGrid, icon: LayoutGrid, t: "directory-view-grid" },
                                        { v: "mappa", label: t.directory.viewMap, icon: MapIcon, t: "directory-view-map" },
                                    ].map((o) => (
                                        <button
                                            key={o.v}
                                            type="button"
                                            data-testid={o.t}
                                            onClick={() => setVista(o.v)}
                                            className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                                                vista === o.v ? "bg-brand text-white" : "text-slate-400 hover:text-white"
                                            }`}
                                        >
                                            <o.icon className="h-3.5 w-3.5" /> {o.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            {vista === "mappa" && <MapView items={items} geo={geo} radius={radius} />}
                            {vista === "mappa" && (
                                <p className="mt-3 text-xs text-slate-500">
                                    {t.directory.mapHint}
                                </p>
                            )}
                        </>
                    )}
                    <div className={vista === "mappa" ? "hidden" : "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6"}>
                        {items && items.map((a) => {
                            const descClean = parseAziendaDescrizione(a.descrizione).descrizione || a.descrizione;
                            const isVerified = Boolean(a.is_verified ?? a.verificato ?? a.verificata ?? a.verified);
                            return (
                                <div
                                    key={a.id}
                                    data-testid={`company-card-${(a.nome || "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                                    className="group flex flex-col h-full rounded-2xl border border-white/10 bg-navy-700/60 p-6 hover:-translate-y-1.5 hover:border-brand/40 hover:shadow-xl transition-all duration-300"
                                >
                                    <div className="flex items-start gap-4">
                                        <AziendaAvatar nome={a.nome} logo={a.logo} foto={a.foto} verified={isVerified} />
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h3 className="font-display font-bold text-white truncate">{a.nome}</h3>
                                                <VerifiedBadge verified={isVerified} />
                                                {a.emergenze && (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-white" data-testid="company-card-emergenze-badge">
                                                        <Siren className="h-3 w-3" /> {t.directory.emergenciesBadge}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="mt-1 flex items-center gap-1 text-sm text-brand-amber">
                                                <Star className="h-3.5 w-3.5 fill-current" />
                                                <span className="font-semibold text-white">{a.rating > 0 ? a.rating.toFixed(1) : t.common.newLabel}</span>
                                                {a.recensioni > 0 && <span className="text-slate-500">({a.recensioni})</span>}
                                            </div>
                                        </div>
                                        {a.distance_km != null && (
                                            <span className="ml-auto shrink-0 rounded-full bg-white/5 border border-white/10 px-2.5 py-1 text-xs font-semibold text-slate-200" data-testid={`company-distance-${a.id}`}>
                                                {a.distance_km} km
                                            </span>
                                        )}
                                        {canSave && (
                                            <PreferitaButton
                                                aziendaId={a.id}
                                                nome={a.nome}
                                                saved={isPreferita(a.id)}
                                                onToggle={togglePreferita}
                                                className={a.distance_km != null ? "shrink-0" : "ml-auto shrink-0"}
                                            />
                                        )}
                                    </div>
                                    <p className="mt-4 text-sm text-slate-400 leading-relaxed line-clamp-3">{descClean}</p>
                                    <div className="mt-4 flex flex-wrap gap-1.5">
                                        {a.categorie?.slice(0, 3).map((c) => (
                                            <span key={c} className="rounded-full bg-white/5 border border-white/10 px-2.5 py-0.5 text-xs text-slate-300">
                                                {t.categories.service[c] || c}
                                            </span>
                                        ))}
                                        {a.sottocategorie?.slice(0, 2).map((sub) => (
                                            <span key={sub} className="rounded-full bg-brand/10 border border-brand/25 px-2.5 py-0.5 text-xs text-brand">{sub}</span>
                                        ))}
                                    </div>
                                    <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
                                        <MapPin className="h-3.5 w-3.5 text-brand" /> {a.zone?.join(" · ")}
                                    </div>
                                    <div className="mt-auto pt-5">
                                        <Button asChild className="w-full rounded-xl bg-white/5 border border-white/10 text-white hover:bg-brand hover:text-navy hover:border-brand font-semibold">
                                            <Link to={localizePath(`/aziende/${a.id}`)} data-testid={`company-view-${a.id}`}>
                                                {t.directory.viewProfile} <ArrowRight className="h-4 w-4 ml-1.5" />
                                            </Link>
                                        </Button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>
        </div>
    );
}
