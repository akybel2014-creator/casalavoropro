import { useEffect, useMemo, useState, useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
    Search,
    MapPin,
    SearchX,
    Truck,
    Recycle,
    Euro,
    ArrowRight,
    Loader2,
    RefreshCw,
    CheckCircle2,
} from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import {
    ANNUNCI_CATEGORIES,
    DEFAULT_ANNUNCI_META,
    getAnnunciSubcategoriesFor,
    getCascadeLevelsForCategory,
    matchAnnuncioCategoryAndBranch,
    mergeAnnunciMeta,
    resolveProductCategoryNode,
} from "@/lib/serviceCategories";
import { useAuth } from "@/context/AuthContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AnnuncioCard } from "@/components/AnnuncioCard";
import { Skeleton } from "@/components/ui/skeleton";
import CompanyReviewsSection from "@/components/CompanyReviewsSection";

const COPY = {
    noleggio: {
        eyebrow: "Noleggio Attrezzi",
        icon: Truck,
        title: "Macchinari e attrezzature a noleggio",
        text: "Catalogo aggiornato su PostgreSQL: attrezzature professionali verificate, noleggio a giornata e tariffe trasparenti.",
        empty: "Nessun attrezzo disponibile con i filtri selezionati.",
    },
    usato: {
        eyebrow: "Marketplace",
        icon: Recycle,
        title: "Prodotti nuovi e attrezzatura usata",
        text: "Catalogo aggiornato su PostgreSQL: materiali nuovi, utensili e attrezzature professionali venduti da imprese e professionisti verificati.",
        empty: "Nessun articolo del marketplace con questi filtri.",
    },
};

export const PRESET_CATEGORIES = [
    "Tutti",
    ...ANNUNCI_CATEGORIES,
];

const inputWrap = "flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-navy/80 border border-white/10";
const inputCls = "border-0 bg-transparent h-auto p-0 focus-visible:ring-0 text-white placeholder:text-slate-500";

function CardSkeleton() {
    return (
        <div className="flex flex-col h-full overflow-hidden rounded-2xl border border-white/10 bg-navy-700/60 p-0">
            <Skeleton className="h-48 w-full bg-white/5" />
            <div className="p-5 space-y-3 flex-1 flex flex-col">
                <Skeleton className="h-5 w-3/4 bg-white/10" />
                <Skeleton className="h-3 w-full bg-white/5" />
                <div className="flex gap-2 pt-2">
                    <Skeleton className="h-4 w-20 bg-white/5 rounded-full" />
                    <Skeleton className="h-4 w-24 bg-white/5 rounded-full" />
                </div>
                <div className="mt-auto pt-4 space-y-2">
                    <Skeleton className="h-6 w-24 bg-white/10" />
                    <div className="flex gap-2">
                        <Skeleton className="h-8 flex-1 bg-white/5 rounded-full" />
                        <Skeleton className="h-8 w-20 bg-white/5 rounded-full" />
                    </div>
                </div>
            </div>
        </div>
    );
}

const PAGE_SIZE = 24;

export default function Annunci({ tipo = "noleggio" }) {
    const [params, setParams] = useSearchParams();
    const { user } = useAuth();
    const isAzienda = user?.role === "azienda";
    const c = COPY[tipo] || COPY.noleggio;

    const [q, setQ] = useState(params.get("q") || "");
    const [comune, setComune] = useState(params.get("comune") || params.get("zona") || "");
    const [categoria, setCategoria] = useState(params.get("categoria") || "Tutti");
    const [sottocategoria, setSottocategoria] = useState(params.get("sottocategoria") || "Tutti");
    const [categoriaSlug, setCategoriaSlug] = useState(params.get("categoria_slug") || "");
    const [condizione, setCondizione] = useState(params.get("condizione") || "tutti");
    const [min, setMin] = useState(params.get("min") || "");
    const [max, setMax] = useState(params.get("max") || "");
    const [debouncedFilters, setDebouncedFilters] = useState({
        q: params.get("q") || "",
        comune: params.get("comune") || params.get("zona") || "",
        min: params.get("min") || "",
        max: params.get("max") || "",
    });
    const [metaInfo, setMetaInfo] = useState(DEFAULT_ANNUNCI_META);

    const [items, setItems] = useState([]);
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [rawCount, setRawCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [savedIds, setSavedIds] = useState(new Set());

    useEffect(() => {
        api.get("/annunci/meta")
            .then(({ data }) => {
                if (data && typeof data === "object") {
                    setMetaInfo(mergeAnnunciMeta(data));
                }
            })
            .catch(() => {});
    }, []);



    // Caricamento preferiti se utente azienda
    useEffect(() => {
        if (!isAzienda) {
            setSavedIds(new Set());
            return;
        }
        api.get("/preferiti-annunci/ids")
            .then(({ data }) => setSavedIds(new Set(data)))
            .catch(() => {});
    }, [isAzienda]);

    const toggleFav = async (a) => {
        const saved = savedIds.has(a.id);
        setSavedIds((prev) => {
            const n = new Set(prev);
            saved ? n.delete(a.id) : n.add(a.id);
            return n;
        });
        try {
            if (saved) await api.delete(`/preferiti-annunci/${a.id}`);
            else {
                await api.put(`/preferiti-annunci/${a.id}`);
                toast.success("Salvato nei preferiti.");
            }
        } catch (e) {
            setSavedIds((prev) => {
                const n = new Set(prev);
                saved ? n.add(a.id) : n.delete(a.id);
                return n;
            });
            toast.error(formatApiError(e));
        }
    };

    // Debounce su input testuali/prezzo (350 ms) prima di interrogare il server
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedFilters({ q, comune, min, max });
            setPage(0);
        }, 350);
        return () => clearTimeout(timer);
    }, [q, comune, min, max]);

    // Query paginata e filtrata lato server su Neon PostgreSQL
    const fetchItems = useCallback(async (targetPage = 0, append = false) => {
        if (append) setLoadingMore(true);
        else setLoading(true);
        setError(null);

        try {
            const query = new URLSearchParams();
            query.set("tipo", tipo);
            query.set("limit", String(PAGE_SIZE));
            query.set("offset", String(targetPage * PAGE_SIZE));
            query.set("paginated", "1");
            if (tipo !== "noleggio" && (condizione === "nuovo" || condizione === "usato")) {
                query.set("condizione", condizione);
            }
            if (debouncedFilters.q.trim()) query.set("q", debouncedFilters.q.trim());
            if (debouncedFilters.comune.trim()) query.set("zona", debouncedFilters.comune.trim());
            if (categoria && categoria !== "Tutti") query.set("categoria", categoria);
            if (sottocategoria && sottocategoria !== "Tutti") query.set("sottocategoria", sottocategoria);
            if (categoriaSlug) query.set("categoria_slug", categoriaSlug);
            if (debouncedFilters.min) query.set("prezzo_min", debouncedFilters.min);
            if (debouncedFilters.max) query.set("prezzo_max", debouncedFilters.max);

            const { data } = await api.get(`/annunci?${query.toString()}`);
            const listaSicura = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
            const nextHasMore = Array.isArray(data) ? false : Boolean(data?.has_more);
            const available = listaSicura.filter((r) => r && r.disponibile !== false && r.attivo !== false);

            setHasMore(nextHasMore);
            setItems((prev) => {
                const next = append ? [...prev, ...available] : available;
                setRawCount(next.length);
                return next;
            });
        } catch (err) {
            if (!append) {
                setItems([]);
                setRawCount(0);
            }
            setHasMore(false);
            setError(formatApiError(err));
        } finally {
            setLoading(false);
            setLoadingMore(false);
        }
    }, [tipo, condizione, categoria, sottocategoria, categoriaSlug, debouncedFilters]);

    useEffect(() => {
        setPage(0);
        fetchItems(0, false);
    }, [fetchItems]);

    // Sincronizza i parametri URL
    useEffect(() => {
        const nextQ = params.get("q") || "";
        const nextComune = params.get("comune") || params.get("zona") || "";
        const nextMin = params.get("min") || "";
        const nextMax = params.get("max") || "";
        setQ(nextQ);
        setComune(nextComune);
        setCategoria(params.get("categoria") || "Tutti");
        setSottocategoria(params.get("sottocategoria") || "Tutti");
        setCategoriaSlug(params.get("categoria_slug") || "");
        setCondizione(params.get("condizione") || "tutti");
        setMin(nextMin);
        setMax(nextMax);
        setDebouncedFilters({ q: nextQ, comune: nextComune, min: nextMin, max: nextMax });
        setPage(0);
    }, [params]);

    // Categorie dinamiche in ordine esatto dal backend / albero prodotti
    const availableCategories = useMemo(() => {
        const set = new Set();
        const listaSicura = Array.isArray(items) ? items : [];
        listaSicura.forEach((item) => {
            if (item?.categoria && typeof item.categoria === "string") {
                const cTrim = item.categoria.trim();
                if (cTrim) set.add(cTrim);
            }
        });

        const baseOrdered =
            Array.isArray(metaInfo?.categorie) && metaInfo.categorie.length > 0
                ? metaInfo.categorie
                : ANNUNCI_CATEGORIES;
        const list = ["Tutti", ...baseOrdered];
        set.forEach((cat) => {
            if (!list.some((p) => p.toLowerCase() === cat.toLowerCase())) {
                list.push(cat);
            }
        });
        return list;
    }, [metaInfo, items]);

    const cascadeState = useMemo(
        () =>
            categoria && categoria !== "Tutti"
                ? getCascadeLevelsForCategory(
                      metaInfo,
                      categoria,
                      sottocategoria === "Tutti" ? "" : sottocategoria,
                      categoriaSlug
                  )
                : { isTreeRoot: false, rootNode: null, selectedNodes: [], levels: [], resolvedNode: null },
        [metaInfo, categoria, sottocategoria, categoriaSlug]
    );

    const availableSubcategories = useMemo(() => {
        if (cascadeState.isTreeRoot) {
            return ["Tutti"];
        }
        const set = new Set();
        if (categoria && categoria !== "Tutti") {
            getAnnunciSubcategoriesFor(categoria, metaInfo?.sottocategorie).forEach((s) => {
                if (s) set.add(s);
            });
        }
        const listaSicura = Array.isArray(items) ? items : [];
        listaSicura.forEach((item) => {
            if (item?.sottocategoria && typeof item.sottocategoria === "string") {
                const sTrim = item.sottocategoria.trim();
                if (sTrim && (categoria === "Tutti" || String(item.categoria || "").toLowerCase().includes(categoria.toLowerCase()))) {
                    set.add(sTrim);
                }
            }
        });
        return ["Tutti", ...Array.from(set)];
    }, [cascadeState.isTreeRoot, metaInfo, items, categoria]);

    // Filtraggio dinamico degli elementi
    const filteredItems = useMemo(() => {
        const listaSicura = Array.isArray(items) ? items : [];
        return listaSicura.filter((item) => {
            if (!item) return false;

            if (item.tipo) {
                const tLower = String(item.tipo).toLowerCase();
                if (tipo === "noleggio" && ["vendita", "usato", "marketplace", "nuovo"].includes(tLower)) {
                    return false;
                }
                if (tipo === "usato" && tLower === "noleggio") {
                    return false;
                }
            }

            if (tipo !== "noleggio" && (condizione === "nuovo" || condizione === "usato")) {
                const itemCond =
                    item.condizione ||
                    (item.tipo === "nuovo" || item.stato === "Nuovo" ? "nuovo" : "usato");
                if (String(itemCond).toLowerCase() !== condizione) {
                    return false;
                }
            }

            // Filtro categoria / ramo gerarchico / sottocategoria
            if ((categoria && categoria !== "Tutti") || (sottocategoria && sottocategoria !== "Tutti") || categoriaSlug) {
                if (!matchAnnuncioCategoryAndBranch(item, categoria, sottocategoria, categoriaSlug, metaInfo)) {
                    return false;
                }
            }

            // Filtro comune / zona di ritiro
            if (comune) {
                const searchComune = comune.toLowerCase();
                const itemComune = String(item.comune || item.zona || "").toLowerCase();
                if (!itemComune.includes(searchComune)) {
                    return false;
                }
            }

            // Filtro testuale di ricerca (titolo, descrizione, comune, categoria, percorso gerarchico, sottocategoria)
            if (q) {
                const queryText = q.toLowerCase();
                const matchTitle = String(item.titolo || "").toLowerCase().includes(queryText);
                const matchDesc = String(item.descrizione || "").toLowerCase().includes(queryText);
                const matchCat = String(item.categoria || "").toLowerCase().includes(queryText);
                const matchPath = String(item.categoria_path || "").toLowerCase().includes(queryText);
                const matchSub = String(item.sottocategoria || "").toLowerCase().includes(queryText);
                const matchCom = String(item.comune || item.zona || "").toLowerCase().includes(queryText);
                const matchSeller = String(item.azienda_nome || "").toLowerCase().includes(queryText);
                if (!matchTitle && !matchDesc && !matchCat && !matchPath && !matchSub && !matchCom && !matchSeller) {
                    return false;
                }
            }

            // Filtro prezzo min
            if (min) {
                const minVal = parseFloat(min);
                if (!isNaN(minVal) && Number(item.prezzo || 0) < minVal) {
                    return false;
                }
            }

            // Filtro prezzo max
            if (max) {
                const maxVal = parseFloat(max);
                if (!isNaN(maxVal) && Number(item.prezzo || 0) > maxVal) {
                    return false;
                }
            }

            return true;
        });
    }, [items, tipo, condizione, categoria, sottocategoria, categoriaSlug, metaInfo, comune, q, min, max]);

    const applyFilters = (e) => {
        e?.preventDefault();
        setDebouncedFilters({ q, comune, min, max });
        setPage(0);
        const query = new URLSearchParams();
        if (q) query.set("q", q);
        if (comune) query.set("comune", comune);
        if (categoria && categoria !== "Tutti") query.set("categoria", categoria);
        if (sottocategoria && sottocategoria !== "Tutti") query.set("sottocategoria", sottocategoria);
        if (categoriaSlug) query.set("categoria_slug", categoriaSlug);
        if (tipo !== "noleggio" && (condizione === "nuovo" || condizione === "usato")) query.set("condizione", condizione);
        if (min) query.set("min", min);
        if (max) query.set("max", max);
        setParams(query);
    };

    const handleSelectCategory = (cat) => {
        setCategoria(cat);
        setSottocategoria("Tutti");
        const rootNode = cat && cat !== "Tutti" ? resolveProductCategoryNode(metaInfo, cat) : null;
        const nextSlug = rootNode && rootNode.depth === 1 ? rootNode.slug : "";
        setCategoriaSlug(nextSlug);
        setPage(0);
        const query = new URLSearchParams(params);
        query.delete("sottocategoria");
        if (cat === "Tutti" || !cat) {
            query.delete("categoria");
            query.delete("categoria_slug");
        } else {
            query.set("categoria", cat);
            if (nextSlug) query.set("categoria_slug", nextSlug);
            else query.delete("categoria_slug");
        }
        setParams(query);
    };

    const handleSelectSubcategory = (sub) => {
        setSottocategoria(sub);
        setPage(0);
        const query = new URLSearchParams(params);
        if (sub === "Tutti" || !sub) {
            query.delete("sottocategoria");
            const rootNode = categoria && categoria !== "Tutti" ? resolveProductCategoryNode(metaInfo, categoria) : null;
            const rootSlug = rootNode && rootNode.depth === 1 ? rootNode.slug : "";
            setCategoriaSlug(rootSlug);
            if (rootSlug) query.set("categoria_slug", rootSlug);
            else query.delete("categoria_slug");
        } else {
            query.set("sottocategoria", sub);
            const node = resolveProductCategoryNode(metaInfo, categoria, sub);
            if (node?.slug) {
                setCategoriaSlug(node.slug);
                query.set("categoria_slug", node.slug);
            } else {
                setCategoriaSlug("");
                query.delete("categoria_slug");
            }
        }
        setParams(query);
    };

    const handleSelectCascadeLevel = (levelIdx, slugOrAll) => {
        const query = new URLSearchParams(params);
        setPage(0);
        if (slugOrAll === "__all__") {
            const parentNode = levelIdx > 0 ? cascadeState.selectedNodes[levelIdx - 1] : cascadeState.rootNode;
            const nextSub = parentNode?.sub_path || "Tutti";
            const nextSlug = parentNode?.slug || "";
            setSottocategoria(nextSub);
            setCategoriaSlug(nextSlug);
            if (nextSub && nextSub !== "Tutti") query.set("sottocategoria", nextSub);
            else query.delete("sottocategoria");
            if (nextSlug) query.set("categoria_slug", nextSlug);
            else query.delete("categoria_slug");
            setParams(query);
            return;
        }
        const level = cascadeState.levels[levelIdx];
        const chosen = level?.options?.find((opt) => opt.slug === slugOrAll);
        if (!chosen) return;
        const nextSub = chosen.sub_path || chosen.nome;
        setSottocategoria(nextSub);
        setCategoriaSlug(chosen.slug);
        query.set("sottocategoria", nextSub);
        query.set("categoria_slug", chosen.slug);
        setParams(query);
    };

    const handleSelectCondizione = (nextCond) => {
        setCondizione(nextCond);
        setPage(0);
        const query = new URLSearchParams(params);
        if (nextCond === "nuovo" || nextCond === "usato") {
            query.set("condizione", nextCond);
        } else {
            query.delete("condizione");
        }
        setParams(query);
    };

    const resetFilters = () => {
        setQ("");
        setComune("");
        setCategoria("Tutti");
        setSottocategoria("Tutti");
        setCategoriaSlug("");
        setCondizione("tutti");
        setMin("");
        setMax("");
        setDebouncedFilters({ q: "", comune: "", min: "", max: "" });
        setPage(0);
        setParams(new URLSearchParams());
    };

    const loadMore = () => {
        const nextPage = page + 1;
        setPage(nextPage);
        fetchItems(nextPage, true);
    };

    const hasFilters =
        [...params.keys()].length > 0 ||
        (categoria && categoria !== "Tutti") ||
        (sottocategoria && sottocategoria !== "Tutti") ||
        Boolean(categoriaSlug) ||
        (tipo !== "noleggio" && condizione !== "tutti");

    return (
        <div className="bg-navy min-h-screen" data-testid={`annunci-page-${tipo}`}>
            {/* Header di sezione con filtri */}
            <section className="relative border-b border-white/10 bg-navy-600/30 pt-28 sm:pt-32 pb-10 overflow-hidden">
                <div className="absolute inset-0 grid-pattern opacity-50" aria-hidden="true" />
                <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <p className="text-xs uppercase tracking-[0.24em] font-semibold text-brand flex items-center gap-2">
                                <c.icon className="h-4 w-4" /> {c.eyebrow}
                            </p>
                            <h1 className="mt-2 font-display font-black tracking-tight text-3xl sm:text-4xl text-white">
                                {c.title}
                            </h1>
                            <p className="mt-3 max-w-2xl text-sm sm:text-base text-slate-400">
                                {c.text}
                            </p>
                        </div>
                    </div>

                    {tipo !== "noleggio" && (
                        <div className="mt-6 flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none text-xs" data-testid="marketplace-condizione-filters">
                            <span className="text-slate-500 font-semibold uppercase tracking-wider text-[11px] shrink-0 mr-1">
                                Condizione:
                            </span>
                            {[
                                { v: "tutti", l: "Tutti (Nuovo e Usato)" },
                                { v: "nuovo", l: "Solo Nuovo" },
                                { v: "usato", l: "Solo Usato" },
                            ].map((opt) => (
                                <button
                                    key={opt.v}
                                    type="button"
                                    onClick={() => handleSelectCondizione(opt.v)}
                                    data-testid={`condizione-filter-${opt.v}`}
                                    className={`px-3.5 py-1.5 rounded-full font-semibold whitespace-nowrap transition-all duration-200 border touch-manipulation ${
                                        condizione === opt.v
                                            ? "bg-sky-400 text-navy border-sky-400 shadow-md shadow-sky-400/20"
                                            : "bg-navy-800/80 text-slate-300 border-white/10 hover:border-brand/40 hover:text-white"
                                    }`}
                                >
                                    {opt.l}
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Form di ricerca avanzata */}
                    <form
                        onSubmit={applyFilters}
                        data-testid="annunci-filters"
                        className={`${tipo !== "noleggio" ? "mt-4" : "mt-6"} grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5`}
                    >
                        <label className={`${inputWrap} min-h-[44px] sm:col-span-2 lg:col-span-4`}>
                            <Search className="h-4 w-4 text-brand shrink-0" />
                            <Input
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                data-testid="annunci-q-input"
                                placeholder="Cerca prodotto, modello o marca"
                                className={inputCls}
                            />
                        </label>

                        <label className={`${inputWrap} min-h-[44px] sm:col-span-1 lg:col-span-2`}>
                            <MapPin className="h-4 w-4 text-brand shrink-0" />
                            <Input
                                value={comune}
                                onChange={(e) => setComune(e.target.value)}
                                data-testid="annunci-zona-input"
                                placeholder="Comune / zona"
                                className={inputCls}
                            />
                        </label>

                        <div className="sm:col-span-1 lg:col-span-4 min-w-0">
                            <Select
                                value={categoria || "Tutti"}
                                onValueChange={(v) => handleSelectCategory(v)}
                            >
                                <SelectTrigger
                                    aria-label="Categoria"
                                    data-testid="annunci-categoria-select"
                                    className="w-full min-h-[44px] h-full rounded-xl bg-navy/80 border-white/10 text-white hover:border-white/25 focus:ring-brand"
                                >
                                    <SelectValue placeholder="Tutte le categorie" />
                                </SelectTrigger>
                                <SelectContent className="bg-navy-700 border-white/15 text-white max-h-72 w-[var(--radix-select-trigger-width)] min-w-[240px]">
                                    {availableCategories.map((x) => (
                                        <SelectItem
                                            key={x}
                                            value={x}
                                            className="text-slate-100 focus:bg-brand/20 focus:text-white data-[highlighted]:bg-brand/20 data-[highlighted]:text-white"
                                        >
                                            {x === "Tutti" ? "Tutte le categorie" : x}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="sm:col-span-2 lg:col-span-2 grid grid-cols-2 gap-2">
                            <label className={`${inputWrap} min-h-[44px]`}>
                                <Euro className="h-4 w-4 text-brand shrink-0" />
                                <Input
                                    type="number"
                                    min="0"
                                    value={min}
                                    onChange={(e) => setMin(e.target.value)}
                                    data-testid="annunci-min-input"
                                    placeholder="Min"
                                    className={inputCls}
                                />
                            </label>

                            <label className={`${inputWrap} min-h-[44px]`}>
                                <Euro className="h-4 w-4 text-brand shrink-0" />
                                <Input
                                    type="number"
                                    min="0"
                                    value={max}
                                    onChange={(e) => setMax(e.target.value)}
                                    data-testid="annunci-max-input"
                                    placeholder="Max"
                                    className={inputCls}
                                />
                            </label>
                        </div>

                        {categoria && categoria !== "Tutti" && (cascadeState.isTreeRoot ? cascadeState.levels.length > 0 : availableSubcategories.length > 1) && (
                            <div
                                className="sm:col-span-2 lg:col-span-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5"
                                data-testid="annunci-cascade-sublevels"
                            >
                                {cascadeState.isTreeRoot ? (
                                    cascadeState.levels.map((lvl) => {
                                        const isRootSubLevel = lvl.levelIndex === 0;
                                        return (
                                            <div key={`filter-lvl-${lvl.levelIndex}`} className="min-w-0">
                                                <Select
                                                    value={lvl.selectedNode?.slug || "__all__"}
                                                    onValueChange={(v) => handleSelectCascadeLevel(lvl.levelIndex, v)}
                                                >
                                                    <SelectTrigger
                                                        aria-label={isRootSubLevel ? "Sottocategoria" : "Dettaglio sottocategoria"}
                                                        data-testid={
                                                            isRootSubLevel
                                                                ? "annunci-sottocategoria-select"
                                                                : `annunci-sottocategoria-level-${lvl.depth}`
                                                        }
                                                        className="w-full min-h-[44px] h-full rounded-xl bg-navy/80 border-white/10 text-white hover:border-white/25 focus:ring-brand"
                                                    >
                                                        <SelectValue
                                                            placeholder={
                                                                isRootSubLevel ? "Tutte le sottocategorie" : "Tutte le tipologie"
                                                            }
                                                        />
                                                    </SelectTrigger>
                                                    <SelectContent className="bg-navy-700 border-white/15 text-white max-h-72 w-[var(--radix-select-trigger-width)] min-w-[240px]">
                                                        <SelectItem
                                                            value="__all__"
                                                            className="text-slate-100 focus:bg-brand/20 focus:text-white data-[highlighted]:bg-brand/20 data-[highlighted]:text-white"
                                                        >
                                                            {isRootSubLevel ? "Tutte le sottocategorie" : "Tutte le tipologie"}
                                                        </SelectItem>
                                                        {lvl.options.map((opt) => (
                                                            <SelectItem
                                                                key={opt.slug}
                                                                value={opt.slug}
                                                                className="text-slate-100 focus:bg-brand/20 focus:text-white data-[highlighted]:bg-brand/20 data-[highlighted]:text-white"
                                                            >
                                                                {opt.nome}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        );
                                    })
                                ) : (
                                    <div className="min-w-0">
                                        <Select
                                            value={sottocategoria || "Tutti"}
                                            onValueChange={(v) => handleSelectSubcategory(v)}
                                        >
                                            <SelectTrigger
                                                aria-label="Sottocategoria"
                                                data-testid="annunci-sottocategoria-select"
                                                className="w-full min-h-[44px] h-full rounded-xl bg-navy/80 border-white/10 text-white hover:border-white/25 focus:ring-brand"
                                            >
                                                <SelectValue placeholder="Tutte le sottocategorie" />
                                            </SelectTrigger>
                                            <SelectContent className="bg-navy-700 border-white/15 text-white max-h-72 w-[var(--radix-select-trigger-width)] min-w-[240px]">
                                                {availableSubcategories.map((s) => (
                                                    <SelectItem
                                                        key={s}
                                                        value={s}
                                                        className="text-slate-100 focus:bg-brand/20 focus:text-white data-[highlighted]:bg-brand/20 data-[highlighted]:text-white"
                                                    >
                                                        {s === "Tutti" ? "Tutte le sottocategorie" : s}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="sm:col-span-2 lg:col-span-12 flex flex-wrap items-center gap-2 pt-2">
                            <Button
                                type="submit"
                                data-testid="annunci-filter-button"
                                className="rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold px-6 shadow-md shadow-brand/20"
                            >
                                Filtra
                            </Button>

                            {hasFilters && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    onClick={resetFilters}
                                    data-testid="annunci-reset-button"
                                    className="rounded-xl text-slate-300 hover:text-white hover:bg-white/5"
                                >
                                    Azzera filtri
                                </Button>
                            )}

                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => {
                                    setPage(0);
                                    fetchItems(0, false);
                                }}
                                disabled={loading}
                                className="rounded-xl border-white/10 text-slate-300 hover:text-white hover:bg-white/5 gap-1.5"
                                title="Aggiorna catalogo"
                            >
                                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                                Ricarica
                            </Button>

                            <Link
                                to={tipo === "noleggio" ? "/marketplace" : "/noleggio"}
                                data-testid="annunci-switch-link"
                                className="ml-auto inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-white transition-colors"
                            >
                                {tipo === "noleggio" ? "Vai al Marketplace" : "Vai al Noleggio Attrezzi"}
                                <ArrowRight className="h-4 w-4" />
                            </Link>
                        </div>
                    </form>
                </div>
            </section>

            {/* Griglia annunci / Stati di Caricamento ed Errore */}
            <section className="py-10 sm:py-14">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">


                    {/* Stato di Caricamento (Skeleton) */}
                    {loading && (
                        <div data-testid="annunci-loading">
                            <div className="flex items-center gap-2 mb-6 text-slate-400 text-sm">
                                <Loader2 className="h-4 w-4 animate-spin text-brand" />
                                <span>Caricamento attrezzi in corso…</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
                                <CardSkeleton />
                                <CardSkeleton />
                                <CardSkeleton />
                                <CardSkeleton />
                            </div>
                        </div>
                    )}

                    {/* Stato vuoto */}
                    {(() => {
                        const listaSicura = Array.isArray(filteredItems) ? filteredItems : [];
                        if (!loading && listaSicura.length === 0) {
                            return (
                                <div
                                    className="rounded-2xl border border-white/10 bg-navy-700/60 p-10 text-center max-w-xl mx-auto"
                                    data-testid="annunci-empty"
                                >
                                    <SearchX className="h-10 w-10 text-slate-500 mx-auto" />
                                    <h3 className="mt-4 font-display font-bold text-white text-lg">
                                        {c.empty}
                                    </h3>
                                    <p className="mt-1 text-sm text-slate-400">
                                        Prova a selezionare un'altra categoria o ad azzerare i filtri di ricerca.
                                    </p>
                                    {hasFilters && (
                                        <Button
                                            onClick={resetFilters}
                                            variant="outline"
                                            className="mt-5 rounded-full border-white/20 text-white hover:bg-white/10"
                                        >
                                            Mostra tutti gli annunci
                                        </Button>
                                    )}
                                </div>
                            );
                        }

                        if (!loading && listaSicura.length > 0) {
                            return (
                                <>
                                    <div className="flex items-center justify-between gap-4 mb-6">
                                        <p className="text-sm text-slate-400" data-testid="annunci-count">
                                            <span className="font-semibold text-white">{listaSicura.length}</span>{" "}
                                            {listaSicura.length === 1 ? "attrezzo disponibile" : "attrezzi disponibili"}
                                            {categoria && categoria !== "Tutti" && (
                                                <span> per <strong className="text-brand">{categoria}</strong></span>
                                            )}
                                        </p>
                                    </div>

                                    <div
                                        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6"
                                        data-testid="annunci-grid"
                                    >
                                        {listaSicura.map((a, i) => (
                                            <AnnuncioCard
                                                key={a?.id || i}
                                                a={a}
                                                index={i}
                                                fav={
                                                    isAzienda
                                                        ? {
                                                              active: true,
                                                              saved: savedIds.has(a?.id),
                                                              onToggle: toggleFav,
                                                          }
                                                        : null
                                                }
                                            />
                                        ))}
                                    </div>
                                    {hasMore && (
                                        <div className="mt-8 flex justify-center">
                                            <Button
                                                type="button"
                                                variant="outline"
                                                onClick={loadMore}
                                                disabled={loadingMore}
                                                data-testid="annunci-load-more"
                                                className="rounded-full border-white/20 text-white hover:bg-white/10 px-6"
                                            >
                                                {loadingMore ? (
                                                    <>
                                                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                                        Caricamento…
                                                    </>
                                                ) : (
                                                    "Carica altri annunci"
                                                )}
                                            </Button>
                                        </div>
                                    )}
                                </>
                            );
                        }
                        return null;
                    })()}
                </div>
            </section>
            <CompanyReviewsSection variant="compact" maxItems={3} />
        </div>
    );
}
