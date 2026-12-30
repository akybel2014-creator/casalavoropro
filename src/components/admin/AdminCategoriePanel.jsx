import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
    FolderTree,
    Plus,
    Search,
    RefreshCw,
    Pencil,
    Trash2,
    Check,
    X,
    ChevronDown,
    ChevronRight,
    AlertTriangle,
    Power,
    ArrowRightLeft,
    Globe,
    Layers,
    ShoppingBag,
    Wrench,
} from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { notifyCategoriesUpdated } from "@/lib/useCategories";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const EXTRA_LOCALES = ["es", "en", "pt", "fr", "de"];

function emptyTranslations() {
    return { es: "", en: "", pt: "", fr: "", de: "" };
}

function hydrateTranslations(raw) {
    const base = emptyTranslations();
    if (raw && typeof raw === "object") {
        for (const loc of EXTRA_LOCALES) {
            base[loc] = String(raw[loc] || "");
        }
    }
    return base;
}

function cleanTranslations(obj) {
    const out = {};
    for (const loc of EXTRA_LOCALES) {
        const val = String(obj?.[loc] || "").trim();
        if (val) out[loc] = val;
    }
    return out;
}

function flattenProductOptions(nodes, excludeId = null, depthPrefix = "") {
    const out = [];
    for (const n of Array.isArray(nodes) ? nodes : []) {
        if (String(n.id) === String(excludeId)) continue;
        out.push({
            value: String(n.id),
            label: `${depthPrefix}${n.nome}`,
            path: n.path || n.nome,
            isRoot: !n.parent_id,
        });
        if (Array.isArray(n.children) && n.children.length > 0) {
            out.push(...flattenProductOptions(n.children, excludeId, `${depthPrefix}  └ `));
        }
    }
    return out;
}

function filterProductTree(nodes, term, statusFilter) {
    const low = term.trim().toLowerCase();
    const out = [];
    for (const node of Array.isArray(nodes) ? nodes : []) {
        const filteredChildren = filterProductTree(node.children || [], term, statusFilter);
        const matchesStatus =
            statusFilter === "all" ||
            (statusFilter === "active" && node.attiva !== false) ||
            (statusFilter === "inactive" && node.attiva === false);
        const matchesText =
            !low ||
            String(node.nome || "").toLowerCase().includes(low) ||
            String(node.slug || "").toLowerCase().includes(low) ||
            String(node.path || "").toLowerCase().includes(low) ||
            EXTRA_LOCALES.some((loc) => String(node.translations?.[loc] || "").toLowerCase().includes(low));

        if ((matchesStatus && matchesText) || filteredChildren.length > 0) {
            out.push({
                ...node,
                children: filteredChildren,
                _forceExpand: Boolean(low && filteredChildren.length > 0),
            });
        }
    }
    return out;
}

export default function AdminCategoriePanel({
    authorized,
    adminHeaders,
    onUnauthorized,
    onCategoriesChanged,
}) {
    const [domain, setDomain] = useState("servizi");
    const [loading, setLoading] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [data, setData] = useState({ servizi: null, prodotti: null, schema_capabilities: {} });
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [expandedKeys, setExpandedKeys] = useState(() => new Set());

    // Form nuova categoria root
    const [newCatForm, setNewCatForm] = useState({
        nome: "",
        slug: "",
        ordine: "",
        showTranslations: false,
        translations: emptyTranslations(),
    });
    const [creatingCat, setCreatingCat] = useState(false);

    // Form inline nuova sottocategoria
    const [subDraftParent, setSubDraftParent] = useState(null);
    const [subDraftForm, setSubDraftForm] = useState({
        nome: "",
        slug: "",
        ordine: "",
        translations: emptyTranslations(),
    });
    const [creatingSub, setCreatingSub] = useState(false);

    // Modifica inline / modale
    const [editing, setEditing] = useState(null);
    const [savingEdit, setSavingEdit] = useState(false);

    // Rimozione / disattivazione sicura
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [reassignTo, setReassignTo] = useState("");
    const [deleteBusy, setDeleteBusy] = useState(false);
    const [togglingKey, setTogglingKey] = useState(null);

    const loadCategories = useCallback(async () => {
        if (!authorized) return;
        setLoading(true);
        try {
            const { data: res } = await api.get("/admin/categories?scope=all", {
                headers: adminHeaders(),
            });
            setData({
                servizi: res?.servizi || null,
                prodotti: res?.prodotti || null,
                schema_capabilities: res?.schema_capabilities || {},
            });
        } catch (err) {
            toast.error(formatApiError(err));
            if (err?.response?.status === 401 || err?.response?.status === 403) {
                await onUnauthorized?.(err);
            }
        } finally {
            setLoading(false);
        }
    }, [authorized, adminHeaders, onUnauthorized]);

    useEffect(() => {
        loadCategories();
    }, [loadCategories]);

    const handleSyncMissingCategories = useCallback(async () => {
        if (!authorized || syncing) return;
        setSyncing(true);
        try {
            const { data: res } = await api.post(
                "/admin/categories/sync",
                {},
                { headers: adminHeaders() }
            );
            toast.success(
                res?.message ||
                    `Sincronizzazione completata: +${res?.inserted_categories ?? 0} macrocategorie e +${res?.inserted_subcategories ?? 0} sottocategorie.`
            );
            await loadCategories();
            onCategoriesChanged?.();
            notifyCategoriesUpdated({ source: "sync" });
        } catch (err) {
            toast.error(formatApiError(err));
            if (err?.response?.status === 401 || err?.response?.status === 403) {
                await onUnauthorized?.(err);
            }
        } finally {
            setSyncing(false);
        }
    }, [authorized, syncing, adminHeaders, loadCategories, onCategoriesChanged, onUnauthorized]);

    const toggleExpand = (key) => {
        setExpandedKeys((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };

    const handleCreateCategory = async (e) => {
        e.preventDefault();
        const nome = newCatForm.nome.trim();
        if (nome.length < 2) {
            toast.error("Inserisci il nome della categoria (almeno 2 caratteri).");
            return;
        }
        setCreatingCat(true);
        try {
            await api.post(
                "/admin/categories",
                {
                    domain,
                    kind: "category",
                    nome,
                    slug: newCatForm.slug.trim() || undefined,
                    ordine: newCatForm.ordine !== "" ? Number(newCatForm.ordine) : 0,
                    attiva: true,
                    translations: cleanTranslations(newCatForm.translations),
                },
                { headers: adminHeaders() }
            );
            toast.success(`Categoria "${nome}" salvata su Neon DB.`);
            setNewCatForm({
                nome: "",
                slug: "",
                ordine: "",
                showTranslations: false,
                translations: emptyTranslations(),
            });
            await loadCategories();
            onCategoriesChanged?.();
        } catch (err) {
            toast.error(formatApiError(err));
            if (err?.response?.status === 401 || err?.response?.status === 403) {
                await onUnauthorized?.(err);
            }
        } finally {
            setCreatingCat(false);
        }
    };

    const handleCreateSubcategory = async (e) => {
        e.preventDefault();
        if (!subDraftParent) return;
        const nome = subDraftForm.nome.trim();
        if (nome.length < 2) {
            toast.error("Inserisci il nome della sottocategoria (almeno 2 caratteri).");
            return;
        }
        setCreatingSub(true);
        try {
            await api.post(
                "/admin/categories",
                {
                    domain,
                    kind: "subcategory",
                    parent_slug: domain === "servizi" ? subDraftParent.slug : undefined,
                    parent_id: domain === "prodotti" ? subDraftParent.id : undefined,
                    nome,
                    slug: subDraftForm.slug.trim() || undefined,
                    ordine: subDraftForm.ordine !== "" ? Number(subDraftForm.ordine) : 0,
                    attiva: true,
                    translations: cleanTranslations(subDraftForm.translations),
                },
                { headers: adminHeaders() }
            );
            toast.success(`Sottocategoria "${nome}" aggiunta a "${subDraftParent.nome}" su Neon DB.`);
            setExpandedKeys((prev) => new Set([...prev, `${domain}:${subDraftParent.id ?? subDraftParent.slug}`]));
            setSubDraftParent(null);
            setSubDraftForm({ nome: "", slug: "", ordine: "", translations: emptyTranslations() });
            await loadCategories();
            onCategoriesChanged?.();
        } catch (err) {
            toast.error(formatApiError(err));
            if (err?.response?.status === 401 || err?.response?.status === 403) {
                await onUnauthorized?.(err);
            }
        } finally {
            setCreatingSub(false);
        }
    };

    const openEditModal = (itemDomain, kind, item) => {
        setEditing({
            domain: itemDomain,
            kind,
            id: itemDomain === "servizi" ? item.slug : String(item.id),
            slug: item.slug,
            originalNome: item.nome,
            nome: item.nome,
            ordine: String(itemDomain === "servizi" ? item.ordine ?? 0 : item.sort_order ?? 0),
            attiva: item.attiva !== false,
            sync_records: false,
            translations: hydrateTranslations(item.translations),
            showTranslations: EXTRA_LOCALES.some((loc) => Boolean(item.translations?.[loc])),
        });
    };

    const handleSaveEdit = async (e) => {
        e.preventDefault();
        if (!editing) return;
        const nome = editing.nome.trim();
        if (nome.length < 2) {
            toast.error("Il nome deve contenere almeno 2 caratteri.");
            return;
        }
        setSavingEdit(true);
        try {
            const encodedId = encodeURIComponent(editing.id);
            await api.patch(
                `/admin/categories/${editing.domain}/${editing.kind}/${encodedId}`,
                {
                    nome,
                    ordine: Number(editing.ordine) || 0,
                    sort_order: Number(editing.ordine) || 0,
                    attiva: editing.attiva,
                    sync_records: editing.sync_records,
                    translations: cleanTranslations(editing.translations),
                },
                { headers: adminHeaders() }
            );
            toast.success(`"${nome}" aggiornata su Neon DB.`);
            setEditing(null);
            await loadCategories();
            onCategoriesChanged?.();
        } catch (err) {
            toast.error(formatApiError(err));
            if (err?.response?.status === 401 || err?.response?.status === 403) {
                await onUnauthorized?.(err);
            }
        } finally {
            setSavingEdit(false);
        }
    };

    const handleToggleActive = async (itemDomain, kind, item) => {
        const id = itemDomain === "servizi" ? item.slug : String(item.id);
        const key = `${itemDomain}:${kind}:${id}`;
        setTogglingKey(key);
        try {
            const nextAttiva = item.attiva === false;
            await api.patch(
                `/admin/categories/${itemDomain}/${kind}/${encodeURIComponent(id)}`,
                { attiva: nextAttiva },
                { headers: adminHeaders() }
            );
            toast.success(
                nextAttiva
                    ? `"${item.nome}" riattivata su Neon DB.`
                    : `"${item.nome}" disattivata su Neon DB (dati collegati preservati).`
            );
            await loadCategories();
            onCategoriesChanged?.();
        } catch (err) {
            toast.error(formatApiError(err));
            if (err?.response?.status === 401 || err?.response?.status === 403) {
                await onUnauthorized?.(err);
            }
        } finally {
            setTogglingKey(null);
        }
    };

    const openDeleteDialog = (itemDomain, kind, item) => {
        setDeleteTarget({ domain: itemDomain, kind, item });
        setReassignTo("");
    };

    const handleDeleteAction = async (action) => {
        if (!deleteTarget) return;
        const { domain: d, kind, item } = deleteTarget;
        const id = d === "servizi" ? item.slug : String(item.id);
        if (action === "reassign" && !reassignTo) {
            toast.error("Seleziona una destinazione valida per la riassegnazione.");
            return;
        }
        setDeleteBusy(true);
        try {
            const params = new URLSearchParams({ action });
            if (action === "reassign") params.set("reassign_to", reassignTo);
            await api.delete(
                `/admin/categories/${d}/${kind}/${encodeURIComponent(id)}?${params.toString()}`,
                { headers: adminHeaders() }
            );
            if (action === "deactivate") {
                toast.success(`"${item.nome}" disattivata su Neon DB senza eliminare i record collegati.`);
            } else if (action === "reassign") {
                toast.success(`Record riassegnati e "${item.nome}" rimossa da Neon DB.`);
            } else {
                toast.success(`"${item.nome}" rimossa da Neon DB.`);
            }
            setDeleteTarget(null);
            setReassignTo("");
            await loadCategories();
            onCategoriesChanged?.();
        } catch (err) {
            toast.error(formatApiError(err));
            if (err?.response?.status === 401 || err?.response?.status === 403) {
                await onUnauthorized?.(err);
            }
        } finally {
            setDeleteBusy(false);
        }
    };

    const filteredServizi = useMemo(() => {
        const list = data.servizi?.items || [];
        const low = search.trim().toLowerCase();
        return list
            .map((cat) => {
                const filteredSubs = (cat.sottocategorie || []).filter((sub) => {
                    const stOk =
                        statusFilter === "all" ||
                        (statusFilter === "active" && sub.attiva !== false) ||
                        (statusFilter === "inactive" && sub.attiva === false);
                    const txOk =
                        !low ||
                        String(sub.nome || "").toLowerCase().includes(low) ||
                        String(sub.slug || "").toLowerCase().includes(low) ||
                        EXTRA_LOCALES.some((loc) =>
                            String(sub.translations?.[loc] || "").toLowerCase().includes(low)
                        );
                    return stOk && txOk;
                });
                const catStOk =
                    statusFilter === "all" ||
                    (statusFilter === "active" && cat.attiva !== false) ||
                    (statusFilter === "inactive" && cat.attiva === false);
                const catTxOk =
                    !low ||
                    String(cat.nome || "").toLowerCase().includes(low) ||
                    String(cat.slug || "").toLowerCase().includes(low) ||
                    EXTRA_LOCALES.some((loc) => String(cat.translations?.[loc] || "").toLowerCase().includes(low));
                if ((catStOk && catTxOk) || filteredSubs.length > 0) {
                    return {
                        ...cat,
                        sottocategorie: filteredSubs,
                        _forceExpand: Boolean(low && filteredSubs.length > 0),
                    };
                }
                return null;
            })
            .filter(Boolean);
    }, [data.servizi, search, statusFilter]);

    const filteredProdotti = useMemo(
        () => filterProductTree(data.prodotti?.items || [], search, statusFilter),
        [data.prodotti, search, statusFilter]
    );

    const reassignOptions = useMemo(() => {
        if (!deleteTarget) return [];
        const { domain: d, kind, item } = deleteTarget;
        if (d === "servizi") {
            if (kind === "category") {
                return (data.servizi?.items || [])
                    .filter((c) => c.slug !== item.slug)
                    .map((c) => ({ value: c.slug, label: `${c.nome}${c.attiva === false ? " (inattiva)" : ""}` }));
            }
            const opts = [];
            for (const c of data.servizi?.items || []) {
                for (const s of c.sottocategorie || []) {
                    if (s.slug === item.slug) continue;
                    opts.push({
                        value: s.slug,
                        label: `${c.nome} › ${s.nome}${s.attiva === false ? " (inattiva)" : ""}`,
                    });
                }
            }
            return opts;
        }
        return flattenProductOptions(data.prodotti?.items || [], item.id).map((o) => ({
            value: o.value,
            label: o.path,
        }));
    }, [deleteTarget, data.servizi, data.prodotti]);

    const renderProductNode = (node, depth = 0) => {
        const expKey = `prodotti:${node.id}`;
        const hasChildren = Array.isArray(node.children) && node.children.length > 0;
        const isExpanded = node._forceExpand || expandedKeys.has(expKey);
        const kind = node.parent_id ? "subcategory" : "category";
        const linkedTotal = Number(node.total_linked || 0);
        const tKey = `prodotti:${kind}:${node.id}`;

        return (
            <div key={node.id} className={depth > 0 ? "ml-5 sm:ml-7 border-l border-white/10 pl-3 mt-1.5" : ""}>
                <div
                    className={`rounded-2xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 transition-colors ${
                        node.attiva === false
                            ? "border-white/5 bg-navy/40 opacity-75"
                            : "border-white/10 bg-navy/70 hover:border-white/20"
                    }`}
                    data-testid={`cat-row-prodotti-${node.slug}`}
                >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                        {hasChildren ? (
                            <button
                                type="button"
                                onClick={() => toggleExpand(expKey)}
                                className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white shrink-0"
                                aria-label={isExpanded ? "Comprimi" : "Espandi"}
                            >
                                {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                            </button>
                        ) : (
                            <span className="w-6 shrink-0" />
                        )}
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className={`text-sm font-semibold truncate ${node.attiva === false ? "text-slate-400 line-through" : "text-white"}`}>
                                    {node.nome}
                                </span>
                                <span className="text-[11px] font-mono text-slate-500">#{node.sort_order ?? 0}</span>
                                <span
                                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                                        node.attiva === false
                                            ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                                            : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                                    }`}
                                >
                                    {node.attiva === false ? "Inattiva" : "Attiva"}
                                </span>
                                {linkedTotal > 0 && (
                                    <span className="text-[11px] text-slate-400">
                                        {node.children_count > 0 ? `${node.children_count} figlie` : ""}
                                        {node.children_count > 0 && (node.mercatino_count > 0 || node.prodotti_marketplace_count > 0) ? " · " : ""}
                                        {node.mercatino_count > 0 ? `${node.mercatino_count} annunci` : ""}
                                        {node.mercatino_count > 0 && node.prodotti_marketplace_count > 0 ? " · " : ""}
                                        {node.prodotti_marketplace_count > 0 ? `${node.prodotti_marketplace_count} prod.` : ""}
                                    </span>
                                )}
                            </div>
                            <p className="text-[11px] font-mono text-slate-500 truncate">{node.slug}</p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                                setSubDraftParent(node);
                                setSubDraftForm({ nome: "", slug: "", ordine: "", translations: emptyTranslations() });
                            }}
                            className="h-7 px-2 text-xs rounded-lg border-brand/40 text-brand hover:bg-brand/15 gap-1"
                        >
                            <Plus className="h-3 w-3" /> Sottocat.
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={togglingKey === tKey}
                            onClick={() => handleToggleActive("prodotti", kind, node)}
                            title={node.attiva === false ? "Riattiva" : "Disattiva"}
                            className="h-7 w-7 p-0 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
                        >
                            <Power className={`h-3.5 w-3.5 ${node.attiva === false ? "text-amber-400" : "text-emerald-400"}`} />
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => openEditModal("prodotti", kind, node)}
                            title="Modifica / rinomina"
                            className="h-7 w-7 p-0 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
                        >
                            <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => openDeleteDialog("prodotti", kind, node)}
                            title="Rimuovi / disattiva"
                            className="h-7 w-7 p-0 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10"
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                    </div>
                </div>

                {hasChildren && isExpanded && (
                    <div className="space-y-1.5 mt-1.5">
                        {node.children.map((ch) => renderProductNode(ch, depth + 1))}
                    </div>
                )}
            </div>
        );
    };

    const currentStats = domain === "servizi" ? data.servizi : data.prodotti;
    const hasTranslationsSupport =
        domain === "servizi"
            ? Boolean(data.schema_capabilities?.servizi_translations)
            : Boolean(data.schema_capabilities?.prodotti_translations);

    return (
        <div className="space-y-5" data-testid="admin-categories-panel">
            {/* Header & Switcher Servizi / Marketplace */}
            <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h2 className="font-display font-bold text-lg text-white flex items-center gap-2">
                            <FolderTree className="h-5 w-5 text-brand" />
                            Gestione Categorie &amp; Sottocategorie (Neon DB)
                        </h2>
                        <p className="text-xs text-slate-400 mt-1">
                            Crea, rinomina, riordina, disattiva o riassegna categorie e sottocategorie sincronizzate in tempo reale con Neon PostgreSQL.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            type="button"
                            size="sm"
                            data-testid="cat-sync-macrocategories-btn"
                            onClick={handleSyncMissingCategories}
                            disabled={syncing || loading}
                            className="rounded-xl bg-brand hover:bg-brand-dark text-white gap-1.5 text-xs font-semibold"
                        >
                            <Layers className={`h-3.5 w-3.5 ${syncing ? "animate-pulse" : ""}`} />
                            {syncing ? "Sincronizzazione..." : "Sincronizza macrocategorie"}
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={loadCategories}
                            disabled={loading || syncing}
                            className="rounded-xl border-white/15 text-slate-200 hover:bg-white/5 gap-1.5 text-xs"
                        >
                            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                            Ricarica da Neon
                        </Button>
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            data-testid="cat-domain-servizi"
                            onClick={() => {
                                setDomain("servizi");
                                setSubDraftParent(null);
                            }}
                            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                                domain === "servizi"
                                    ? "bg-brand text-white"
                                    : "bg-navy/70 text-slate-300 border border-white/10 hover:text-white"
                            }`}
                        >
                            <Wrench className="h-3.5 w-3.5" />
                            Servizi &amp; Aziende ({data.servizi?.total_categories ?? "—"} / {data.servizi?.total_subcategories ?? "—"})
                        </button>
                        <button
                            type="button"
                            data-testid="cat-domain-prodotti"
                            onClick={() => {
                                setDomain("prodotti");
                                setSubDraftParent(null);
                            }}
                            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                                domain === "prodotti"
                                    ? "bg-brand text-white"
                                    : "bg-navy/70 text-slate-300 border border-white/10 hover:text-white"
                            }`}
                        >
                            <ShoppingBag className="h-3.5 w-3.5" />
                            Marketplace &amp; Noleggio ({data.prodotti?.total_categories ?? "—"} / {data.prodotti?.total_subcategories ?? "—"})
                        </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                            <Layers className="h-3 w-3" />
                            Origine: {currentStats?.source === "neon" ? "Neon DB live" : "In attesa di seed"}
                        </span>
                        {hasTranslationsSupport && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-300">
                                <Globe className="h-3 w-3" />
                                Traduzioni i18n attive
                            </span>
                        )}
                    </div>
                </div>

                {/* Search & status filter */}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                    <div className="relative flex-1 min-w-[220px]">
                        <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Cerca per nome, slug o traduzione…"
                            data-testid="cat-search-input"
                            className="pl-9 bg-navy/80 border-white/10 text-white placeholder:text-slate-500 h-9 text-xs"
                        />
                    </div>
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                        <SelectTrigger className="w-[170px] h-9 bg-navy/80 border-white/10 text-white text-xs">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-navy-700 border-white/10 text-white">
                            <SelectItem value="all">Tutti gli stati</SelectItem>
                            <SelectItem value="active">Solo attive</SelectItem>
                            <SelectItem value="inactive">Solo inattive</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {/* Form creazione nuova categoria root */}
            <form
                onSubmit={handleCreateCategory}
                className="rounded-3xl border border-white/10 bg-navy-700/60 p-5 space-y-3"
                data-testid="cat-create-form"
            >
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Plus className="h-4 w-4 text-brand" />
                    Nuova categoria {domain === "servizi" ? "Servizi & Aziende" : "Marketplace & Noleggio"}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="sm:col-span-2">
                        <Label className="text-xs text-slate-300">Nome categoria *</Label>
                        <Input
                            value={newCatForm.nome}
                            onChange={(e) => setNewCatForm((p) => ({ ...p, nome: e.target.value }))}
                            placeholder={domain === "servizi" ? "Es. Domotica & Smart Home" : "Es. Sicurezza Cantiere"}
                            data-testid="cat-create-nome-input"
                            className="mt-1 bg-navy/80 border-white/10 text-white text-sm h-9"
                        />
                    </div>
                    <div>
                        <Label className="text-xs text-slate-300">Slug (opzionale)</Label>
                        <Input
                            value={newCatForm.slug}
                            onChange={(e) => setNewCatForm((p) => ({ ...p, slug: e.target.value }))}
                            placeholder="Generato in automatico"
                            data-testid="cat-create-slug-input"
                            className="mt-1 bg-navy/80 border-white/10 text-white font-mono text-xs h-9"
                        />
                    </div>
                    <div>
                        <Label className="text-xs text-slate-300">Ordine (opzionale)</Label>
                        <Input
                            type="number"
                            min="0"
                            value={newCatForm.ordine}
                            onChange={(e) => setNewCatForm((p) => ({ ...p, ordine: e.target.value }))}
                            placeholder="Auto"
                            className="mt-1 bg-navy/80 border-white/10 text-white text-xs h-9"
                        />
                    </div>
                </div>

                {hasTranslationsSupport && (
                    <div>
                        <button
                            type="button"
                            onClick={() => setNewCatForm((p) => ({ ...p, showTranslations: !p.showTranslations }))}
                            className="text-xs text-sky-300 hover:text-sky-200 inline-flex items-center gap-1.5"
                        >
                            <Globe className="h-3.5 w-3.5" />
                            {newCatForm.showTranslations ? "Nascondi traduzioni opzionali" : "Aggiungi traduzioni opzionali (ES/EN/PT/FR/DE)"}
                        </button>
                        {newCatForm.showTranslations && (
                            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 mt-2">
                                {EXTRA_LOCALES.map((loc) => (
                                    <Input
                                        key={loc}
                                        value={newCatForm.translations[loc]}
                                        onChange={(e) =>
                                            setNewCatForm((p) => ({
                                                ...p,
                                                translations: { ...p.translations, [loc]: e.target.value },
                                            }))
                                        }
                                        placeholder={loc.toUpperCase()}
                                        className="bg-navy/80 border-white/10 text-white text-xs h-8"
                                    />
                                ))}
                            </div>
                        )}
                    </div>
                )}

                <div className="flex justify-end">
                    <Button
                        type="submit"
                        disabled={creatingCat || !newCatForm.nome.trim()}
                        data-testid="cat-create-submit"
                        className="rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-semibold gap-1.5 h-9 px-4"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        {creatingCat ? "Salvataggio…" : "Crea categoria su Neon"}
                    </Button>
                </div>
            </form>

            {/* Form inline creazione sottocategoria */}
            {subDraftParent && (
                <form
                    onSubmit={handleCreateSubcategory}
                    className="rounded-3xl border border-brand/40 bg-brand/10 p-5 space-y-3"
                    data-testid="subcat-create-form"
                >
                    <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-white">
                            Nuova sottocategoria sotto <span className="text-brand">&ldquo;{subDraftParent.nome}&rdquo;</span>
                        </h3>
                        <button
                            type="button"
                            onClick={() => setSubDraftParent(null)}
                            className="text-slate-400 hover:text-white"
                            aria-label="Chiudi"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div className="sm:col-span-2">
                            <Input
                                value={subDraftForm.nome}
                                onChange={(e) => setSubDraftForm((p) => ({ ...p, nome: e.target.value }))}
                                placeholder="Nome nuova sottocategoria…"
                                autoFocus
                                data-testid="subcat-create-nome-input"
                                className="bg-navy/90 border-white/15 text-white text-sm h-9"
                            />
                        </div>
                        <Input
                            value={subDraftForm.slug}
                            onChange={(e) => setSubDraftForm((p) => ({ ...p, slug: e.target.value }))}
                            placeholder="Slug opzionale"
                            className="bg-navy/90 border-white/15 text-white font-mono text-xs h-9"
                        />
                        <Input
                            type="number"
                            min="0"
                            value={subDraftForm.ordine}
                            onChange={(e) => setSubDraftForm((p) => ({ ...p, ordine: e.target.value }))}
                            placeholder="Ordine (auto)"
                            className="bg-navy/90 border-white/15 text-white text-xs h-9"
                        />
                    </div>
                    <div className="flex justify-end gap-2">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setSubDraftParent(null)}
                            className="text-slate-300 hover:text-white h-8 text-xs"
                        >
                            Annulla
                        </Button>
                        <Button
                            type="submit"
                            disabled={creatingSub || !subDraftForm.nome.trim()}
                            data-testid="subcat-create-submit"
                            className="rounded-xl bg-brand hover:bg-brand-dark text-white h-8 text-xs font-semibold gap-1.5"
                        >
                            <Check className="h-3.5 w-3.5" />
                            {creatingSub ? "Salvataggio…" : "Salva sottocategoria"}
                        </Button>
                    </div>
                </form>
            )}

            {/* Albero categorie */}
            <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-4 sm:p-5 space-y-2.5">
                {loading && !currentStats ? (
                    <p className="text-sm text-slate-400 py-6 text-center">Caricamento categorie da Neon DB…</p>
                ) : domain === "servizi" ? (
                    filteredServizi.length === 0 ? (
                        <p className="text-sm text-slate-400 py-6 text-center">Nessuna categoria trovata con i filtri attuali.</p>
                    ) : (
                        filteredServizi.map((cat) => {
                            const expKey = `servizi:${cat.slug}`;
                            const isExpanded = cat._forceExpand || expandedKeys.has(expKey);
                            const linkedTotal = Number(cat.total_linked || 0);
                            const tKey = `servizi:category:${cat.slug}`;
                            return (
                                <div key={cat.slug} className="space-y-1.5">
                                    <div
                                        className={`rounded-2xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 ${
                                            cat.attiva === false
                                                ? "border-white/5 bg-navy/40 opacity-75"
                                                : "border-white/10 bg-navy/70 hover:border-white/20"
                                        }`}
                                        data-testid={`cat-row-servizi-${cat.slug}`}
                                    >
                                        <div className="flex items-center gap-2 min-w-0 flex-1">
                                            <button
                                                type="button"
                                                onClick={() => toggleExpand(expKey)}
                                                className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white shrink-0"
                                                aria-label={isExpanded ? "Comprimi" : "Espandi"}
                                            >
                                                {isExpanded ? (
                                                    <ChevronDown className="h-4 w-4" />
                                                ) : (
                                                    <ChevronRight className="h-4 w-4" />
                                                )}
                                            </button>
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span
                                                        className={`text-sm font-semibold truncate ${
                                                            cat.attiva === false ? "text-slate-400 line-through" : "text-white"
                                                        }`}
                                                    >
                                                        {cat.nome}
                                                    </span>
                                                    <span className="text-[11px] font-mono text-slate-500">#{cat.ordine ?? 0}</span>
                                                    <span
                                                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                                                            cat.attiva === false
                                                                ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                                                                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                                                        }`}
                                                    >
                                                        {cat.attiva === false ? "Inattiva" : "Attiva"}
                                                    </span>
                                                    <span className="text-[11px] text-slate-400">
                                                        {cat.children_count || 0} sottocat.
                                                        {cat.aziende_count > 0 ? ` · ${cat.aziende_count} aziende` : ""}
                                                        {cat.richieste_count > 0 ? ` · ${cat.richieste_count} richieste` : ""}
                                                    </span>
                                                    {linkedTotal === 0 && (
                                                        <span className="text-[10px] text-slate-500">(libera)</span>
                                                    )}
                                                </div>
                                                <p className="text-[11px] font-mono text-slate-500 truncate">{cat.slug}</p>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() => {
                                                    setSubDraftParent(cat);
                                                    setSubDraftForm({ nome: "", slug: "", ordine: "", translations: emptyTranslations() });
                                                }}
                                                className="h-7 px-2 text-xs rounded-lg border-brand/40 text-brand hover:bg-brand/15 gap-1"
                                            >
                                                <Plus className="h-3 w-3" /> Sottocat.
                                            </Button>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                disabled={togglingKey === tKey}
                                                onClick={() => handleToggleActive("servizi", "category", cat)}
                                                title={cat.attiva === false ? "Riattiva" : "Disattiva"}
                                                className="h-7 w-7 p-0 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
                                            >
                                                <Power className={`h-3.5 w-3.5 ${cat.attiva === false ? "text-amber-400" : "text-emerald-400"}`} />
                                            </Button>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                onClick={() => openEditModal("servizi", "category", cat)}
                                                title="Modifica / rinomina"
                                                className="h-7 w-7 p-0 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
                                            >
                                                <Pencil className="h-3.5 w-3.5" />
                                            </Button>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                onClick={() => openDeleteDialog("servizi", "category", cat)}
                                                title="Rimuovi / disattiva"
                                                className="h-7 w-7 p-0 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </Button>
                                        </div>
                                    </div>

                                    {isExpanded && (
                                        <div className="ml-5 sm:ml-7 border-l border-white/10 pl-3 space-y-1.5">
                                            {(cat.sottocategorie || []).length === 0 ? (
                                                <p className="text-xs text-slate-500 py-1.5 pl-2">Nessuna sottocategoria presente.</p>
                                            ) : (
                                                cat.sottocategorie.map((sub) => {
                                                    const stKey = `servizi:subcategory:${sub.slug}`;
                                                    return (
                                                        <div
                                                            key={sub.slug}
                                                            className={`rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 ${
                                                                sub.attiva === false
                                                                    ? "border-white/5 bg-navy/35 opacity-75"
                                                                    : "border-white/10 bg-navy/55"
                                                            }`}
                                                            data-testid={`subcat-row-servizi-${sub.slug}`}
                                                        >
                                                            <div className="min-w-0">
                                                                <div className="flex flex-wrap items-center gap-2">
                                                                    <span
                                                                        className={`text-xs font-semibold ${
                                                                            sub.attiva === false ? "text-slate-400 line-through" : "text-slate-100"
                                                                        }`}
                                                                    >
                                                                        {sub.nome}
                                                                    </span>
                                                                    <span className="text-[10px] font-mono text-slate-500">#{sub.ordine ?? 0}</span>
                                                                    {sub.attiva === false && (
                                                                        <span className="text-[10px] font-bold uppercase text-amber-300">Inattiva</span>
                                                                    )}
                                                                    {sub.aziende_count > 0 && (
                                                                        <span className="text-[11px] text-slate-400">{sub.aziende_count} aziende</span>
                                                                    )}
                                                                    {sub.richieste_count > 0 && (
                                                                        <span className="text-[11px] text-slate-400">{sub.richieste_count} richieste</span>
                                                                    )}
                                                                </div>
                                                                <p className="text-[10px] font-mono text-slate-500 truncate">{sub.slug}</p>
                                                            </div>
                                                            <div className="flex items-center gap-1 shrink-0">
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="ghost"
                                                                    disabled={togglingKey === stKey}
                                                                    onClick={() => handleToggleActive("servizi", "subcategory", sub)}
                                                                    className="h-7 w-7 p-0 rounded-lg text-slate-300 hover:bg-white/10"
                                                                >
                                                                    <Power className={`h-3.5 w-3.5 ${sub.attiva === false ? "text-amber-400" : "text-emerald-400"}`} />
                                                                </Button>
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="ghost"
                                                                    onClick={() => openEditModal("servizi", "subcategory", sub)}
                                                                    className="h-7 w-7 p-0 rounded-lg text-slate-300 hover:bg-white/10"
                                                                >
                                                                    <Pencil className="h-3.5 w-3.5" />
                                                                </Button>
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="ghost"
                                                                    onClick={() => openDeleteDialog("servizi", "subcategory", sub)}
                                                                    className="h-7 w-7 p-0 rounded-lg text-red-400 hover:bg-red-500/10"
                                                                >
                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    );
                                                })
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )
                ) : filteredProdotti.length === 0 ? (
                    <p className="text-sm text-slate-400 py-6 text-center">
                        Nessuna categoria marketplace trovata. Premi &ldquo;Inizializza Schema Neon&rdquo; se il DB è nuovo o crea la prima voce sopra.
                    </p>
                ) : (
                    filteredProdotti.map((node) => renderProductNode(node, 0))
                )}
            </div>

            {/* Modal Modifica / Rinomina */}
            {editing && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" data-testid="cat-edit-modal">
                    <form
                        onSubmit={handleSaveEdit}
                        className="w-full max-w-lg rounded-3xl border border-white/15 bg-navy-700 p-6 shadow-2xl space-y-4"
                    >
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="font-display font-bold text-lg text-white">
                                Modifica {editing.kind === "category" ? "categoria" : "sottocategoria"}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setEditing(null)}
                                className="text-slate-400 hover:text-white"
                                aria-label="Chiudi"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="space-y-3">
                            <div>
                                <Label className="text-xs text-slate-300">Nome *</Label>
                                <Input
                                    value={editing.nome}
                                    onChange={(e) => setEditing((p) => ({ ...p, nome: e.target.value }))}
                                    data-testid="cat-edit-nome-input"
                                    className="mt-1 bg-navy/80 border-white/10 text-white"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <Label className="text-xs text-slate-300">Ordine</Label>
                                    <Input
                                        type="number"
                                        min="0"
                                        value={editing.ordine}
                                        onChange={(e) => setEditing((p) => ({ ...p, ordine: e.target.value }))}
                                        className="mt-1 bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                                <div>
                                    <Label className="text-xs text-slate-300">Stato</Label>
                                    <Select
                                        value={editing.attiva ? "active" : "inactive"}
                                        onValueChange={(v) => setEditing((p) => ({ ...p, attiva: v === "active" }))}
                                    >
                                        <SelectTrigger className="mt-1 bg-navy/80 border-white/10 text-white">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent className="bg-navy-700 border-white/10 text-white">
                                            <SelectItem value="active">Attiva</SelectItem>
                                            <SelectItem value="inactive">Inattiva</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            {editing.nome.trim() !== editing.originalNome && (
                                <label className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={editing.sync_records}
                                        onChange={(e) => setEditing((p) => ({ ...p, sync_records: e.target.checked }))}
                                        className="mt-0.5"
                                    />
                                    <span>
                                        Aggiorna anche i record esistenti collegati che usano il nome precedente{" "}
                                        <strong>&ldquo;{editing.originalNome}&rdquo;</strong>.
                                    </span>
                                </label>
                            )}

                            {hasTranslationsSupport && (
                                <div className="space-y-2">
                                    <Label className="text-xs text-slate-300 flex items-center gap-1.5">
                                        <Globe className="h-3.5 w-3.5 text-sky-400" />
                                        Traduzioni opzionali (fallback su nome IT se vuote)
                                    </Label>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {EXTRA_LOCALES.map((loc) => (
                                            <div key={loc} className="flex items-center gap-2">
                                                <span className="w-7 text-[11px] font-bold uppercase text-slate-400">{loc}</span>
                                                <Input
                                                    value={editing.translations[loc]}
                                                    onChange={(e) =>
                                                        setEditing((p) => ({
                                                            ...p,
                                                            translations: { ...p.translations, [loc]: e.target.value },
                                                        }))
                                                    }
                                                    placeholder={`Nome ${loc.toUpperCase()}`}
                                                    className="bg-navy/80 border-white/10 text-white text-xs h-8"
                                                />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => setEditing(null)}
                                className="text-slate-300 hover:text-white"
                            >
                                Annulla
                            </Button>
                            <Button
                                type="submit"
                                disabled={savingEdit}
                                data-testid="cat-edit-save-button"
                                className="rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold gap-1.5"
                            >
                                <Check className="h-4 w-4" />
                                {savingEdit ? "Salvataggio…" : "Salva modifiche"}
                            </Button>
                        </div>
                    </form>
                </div>
            )}

            {/* Modal Conferma Rimozione / Disattivazione / Riassegnazione */}
            {deleteTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" data-testid="cat-delete-modal">
                    <div className="w-full max-w-lg rounded-3xl border border-white/15 bg-navy-700 p-6 shadow-2xl space-y-4">
                        <div className="flex items-start gap-3">
                            <div className="h-10 w-10 rounded-xl bg-red-500/15 flex items-center justify-center shrink-0">
                                <AlertTriangle className="h-5 w-5 text-red-400" />
                            </div>
                            <div className="min-w-0">
                                <h3 className="font-display font-bold text-lg text-white">
                                    Rimuovi &ldquo;{deleteTarget.item.nome}&rdquo;
                                </h3>
                                <p className="text-xs text-slate-300 mt-1">
                                    {Number(deleteTarget.item.total_linked || 0) > 0
                                        ? "Questa voce è collegata a record esistenti. Per evitare cancellazioni distruttive, scegli se disattivarla o riassegnare prima i record."
                                        : "Questa voce non ha record o sottocategorie collegate: puoi eliminarla definitivamente oppure disattivarla."}
                                </p>
                            </div>
                        </div>

                        {Number(deleteTarget.item.total_linked || 0) > 0 && (
                            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 space-y-3 text-xs text-amber-100">
                                <div className="flex flex-wrap gap-x-4 gap-y-1">
                                    {deleteTarget.item.children_count > 0 && (
                                        <span>Sottocategorie collegate: <strong>{deleteTarget.item.children_count}</strong></span>
                                    )}
                                    {deleteTarget.item.aziende_count > 0 && (
                                        <span>Aziende collegate: <strong>{deleteTarget.item.aziende_count}</strong></span>
                                    )}
                                    {deleteTarget.item.richieste_count > 0 && (
                                        <span>Richieste collegate: <strong>{deleteTarget.item.richieste_count}</strong></span>
                                    )}
                                    {deleteTarget.item.mercatino_count > 0 && (
                                        <span>Annunci collegati: <strong>{deleteTarget.item.mercatino_count}</strong></span>
                                    )}
                                    {deleteTarget.item.prodotti_marketplace_count > 0 && (
                                        <span>Prodotti collegati: <strong>{deleteTarget.item.prodotti_marketplace_count}</strong></span>
                                    )}
                                </div>

                                {reassignOptions.length > 0 && (
                                    <div className="space-y-1.5 pt-1">
                                        <Label className="text-[11px] text-amber-200 flex items-center gap-1.5">
                                            <ArrowRightLeft className="h-3.5 w-3.5" />
                                            Oppure riassegna tutti i record a:
                                        </Label>
                                        <Select value={reassignTo} onValueChange={setReassignTo}>
                                            <SelectTrigger className="bg-navy/90 border-white/15 text-white text-xs h-9">
                                                <SelectValue placeholder="Seleziona destinazione…" />
                                            </SelectTrigger>
                                            <SelectContent className="bg-navy-700 border-white/10 text-white max-h-60">
                                                {reassignOptions.map((opt) => (
                                                    <SelectItem key={opt.value} value={opt.value}>
                                                        {opt.label}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="flex flex-wrap justify-end gap-2 pt-2">
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => setDeleteTarget(null)}
                                disabled={deleteBusy}
                                className="text-slate-300 hover:text-white"
                            >
                                Annulla
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                disabled={deleteBusy}
                                onClick={() => handleDeleteAction("deactivate")}
                                data-testid="cat-delete-deactivate-button"
                                className="rounded-xl border-amber-500/40 text-amber-300 hover:bg-amber-500/15 gap-1.5"
                            >
                                <Power className="h-3.5 w-3.5" />
                                Disattiva
                            </Button>
                            {Number(deleteTarget.item.total_linked || 0) > 0 ? (
                                <Button
                                    type="button"
                                    disabled={deleteBusy || !reassignTo}
                                    onClick={() => handleDeleteAction("reassign")}
                                    data-testid="cat-delete-reassign-button"
                                    className="rounded-xl bg-red-600 hover:bg-red-700 text-white gap-1.5"
                                >
                                    <ArrowRightLeft className="h-3.5 w-3.5" />
                                    {deleteBusy ? "Elaborazione…" : "Riassegna e rimuovi"}
                                </Button>
                            ) : (
                                <Button
                                    type="button"
                                    disabled={deleteBusy}
                                    onClick={() => handleDeleteAction("block")}
                                    data-testid="cat-delete-confirm-button"
                                    className="rounded-xl bg-red-600 hover:bg-red-700 text-white gap-1.5"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    {deleteBusy ? "Rimozione…" : "Elimina definitivamente"}
                                </Button>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
