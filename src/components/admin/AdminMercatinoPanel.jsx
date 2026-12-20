import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
    Building2,
    CheckCircle2,
    ClipboardPaste,
    ImagePlus,
    MapPin,
    Package,
    PauseCircle,
    Pencil,
    Phone,
    PlayCircle,
    Plus,
    Recycle,
    RefreshCw,
    Search,
    ShoppingBag,
    Tag,
    Trash2,
    Truck,
    User,
    X,
} from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { convertImageUrlToWebpFileOrPath, uploadMediaFileToApi } from "@/lib/media";
import { normalizeCatalogDuplicateKey } from "@/lib/smartCatalogParser";
import { PrezzoIva, PrezzoIvaLine } from "@/components/PrezzoIva";
import { annuncioImg, prezzoLabel, resolveFotoPath } from "@/components/AnnuncioCard";
import SmartPageCatalogImporter from "@/components/admin/SmartPageCatalogImporter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
    DEFAULT_ANNUNCI_META,
    getAnnunciSubcategoriesFor,
    getCascadeLevelsForCategory,
    mergeAnnunciMeta,
    resolveProductCategoryNode,
} from "@/lib/serviceCategories";

const LEVEL_NONE_VALUE = "__none__";

function emptyProductForm(defaultCat = DEFAULT_ANNUNCI_META.categorie[0] || "Edilizia") {
    const rootNode = resolveProductCategoryNode(null, defaultCat);
    return {
        mode: "create",
        id: "",
        tipo: "nuovo",
        modalita_prezzo: "fisso",
        chiedi_info: false,
        titolo: "",
        prezzo: "",
        iva_inclusa: false,
        unita_misura: "fisso",
        stato: "Nuovo",
        cauzione: "",
        categoria: defaultCat,
        sottocategoria: "",
        categoria_slug: rootNode && rootNode.depth === 1 ? rootNode.slug : "",
        comune: "",
        descrizione: "",
        immagine_url: "",
        foto: [],
        imageInputUrl: "",
        sellerMode: "azienda",
        azienda_id: "",
        azienda_nome: "",
        contatto_telefono: "",
        email_contatto: "",
        attivo: true,
        venduto: false,
    };
}

export default function AdminMercatinoPanel({
    authorized,
    adminHeaders,
    onUnauthorized,
    onCountsChanged,
    categoriesVersion = 0,
}) {
    const [items, setItems] = useState([]);
    const [total, setTotal] = useState(0);
    const [counts, setCounts] = useState({
        all_total: 0,
        active_total: 0,
        suspended_total: 0,
        sold_total: 0,
    });
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState("");
    const [tipoFilter, setTipoFilter] = useState("all");
    const [statusFilter, setStatusFilter] = useState("all");

    const [meta, setMeta] = useState(DEFAULT_ANNUNCI_META);
    const [companies, setCompanies] = useState([]);
    const [formModal, setFormModal] = useState(null);
    const [showSmartImporter, setShowSmartImporter] = useState(false);
    const [saving, setSaving] = useState(false);
    const [photoBusy, setPhotoBusy] = useState(false);
    const [actionBusyId, setActionBusyId] = useState(null);
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [deletingId, setDeletingId] = useState(null);
    const photoInputRef = useRef(null);

    const loadMetaAndCompanies = useCallback(async () => {
        try {
            const [metaRes, azRes] = await Promise.all([
                api.get("/annunci/meta").catch(() => null),
                authorized
                    ? api.get("/admin/aziende?scope=all&limit=200", { headers: adminHeaders() }).catch(() => null)
                    : Promise.resolve(null),
            ]);
            if (metaRes?.data && typeof metaRes.data === "object") {
                setMeta(mergeAnnunciMeta(metaRes.data));
            }
            if (Array.isArray(azRes?.data?.items)) {
                setCompanies(azRes.data.items);
            }
        } catch {
            // fallback silenzioso ai default
        }
    }, [authorized, adminHeaders]);

    const loadProducts = useCallback(
        async (searchVal = search, tipoVal = tipoFilter, statusVal = statusFilter) => {
            if (!authorized) return;
            setLoading(true);
            try {
                const params = new URLSearchParams();
                if (searchVal.trim()) params.set("q", searchVal.trim());
                params.set("tipo", tipoVal);
                params.set("status", statusVal);
                params.set("limit", "100");
                const { data } = await api.get(`/admin/mercatino?${params.toString()}`, {
                    headers: adminHeaders(),
                });
                setItems(Array.isArray(data?.items) ? data.items : []);
                setTotal(Number(data?.total ?? 0));
                setCounts({
                    all_total: Number(data?.all_total ?? 0),
                    active_total: Number(data?.active_total ?? 0),
                    suspended_total: Number(data?.suspended_total ?? 0),
                    sold_total: Number(data?.sold_total ?? 0),
                });
            } catch (err) {
                if (err?.response?.status === 401 || err?.response?.status === 403) {
                    await onUnauthorized?.(err);
                } else {
                    toast.error(formatApiError(err));
                }
            } finally {
                setLoading(false);
            }
        },
        [authorized, adminHeaders, onUnauthorized, search, tipoFilter, statusFilter]
    );

    useEffect(() => {
        if (authorized) {
            loadProducts(search, tipoFilter, statusFilter);
            loadMetaAndCompanies();
        }
    }, [authorized, tipoFilter, statusFilter, categoriesVersion, loadProducts, loadMetaAndCompanies]);

    const openCreateModal = () => {
        loadMetaAndCompanies();
        setFormModal(emptyProductForm(meta.categorie[0] || "Edilizia"));
    };

    const openEditModal = (item) => {
        loadMetaAndCompanies();
        const isNoleggio = item.tipo === "noleggio";
        const isNuovo =
            !isNoleggio &&
            (item.tipo === "nuovo" ||
                String(item.condizione || "").toLowerCase() === "nuovo" ||
                String(item.stato || "").toLowerCase() === "nuovo");
        const resolvedTipo = isNoleggio ? "noleggio" : isNuovo ? "nuovo" : "usato";
        const isPrivato = Boolean(item.venditore_privato) || !item.azienda_id;
        const normalizedFoto = Array.isArray(item.foto)
            ? item.foto
                  .map((f, idx) =>
                      typeof f === "string"
                          ? { id: `f-${idx}`, path: f, filename: `foto-${idx + 1}.jpg` }
                          : f
                  )
                  .filter((f) => f?.path)
            : [];
        if (item.immagine_url && !normalizedFoto.some((f) => f.path === item.immagine_url)) {
            normalizedFoto.unshift({ id: "main", path: item.immagine_url, filename: "principale.jpg" });
        }

        const resolvedNode = resolveProductCategoryNode(
            meta,
            item.categoria || "",
            item.sottocategoria || "",
            item.categoria_slug || ""
        );
        const nextCat = resolvedNode ? resolvedNode.root_nome : (item.categoria || meta.categorie[0] || "Edilizia");
        const nextSub = resolvedNode && resolvedNode.sub_path ? resolvedNode.sub_path : (item.sottocategoria || "");
        const nextSlug = resolvedNode ? resolvedNode.slug : (item.categoria_slug || "");
        const isSaleChiediInfo =
            item.chiedi_info === true ||
            item.modalita_prezzo === "chiedi_info" ||
            item.prezzo === null ||
            item.prezzo === undefined ||
            item.prezzo === "";
        const modalita = isNoleggio
            ? isSaleChiediInfo
                ? "chiedi_info"
                : item.modalita_prezzo === "ora" || item.unita_misura === "ora" || item.unita === "ora"
                  ? "ora"
                  : "giorno"
            : isSaleChiediInfo
              ? "chiedi_info"
              : "fisso";

        setFormModal({
            mode: "edit",
            id: item.id,
            tipo: resolvedTipo,
            modalita_prezzo: modalita,
            chiedi_info: modalita === "chiedi_info",
            titolo: item.titolo || "",
            prezzo: item.prezzo !== undefined && item.prezzo !== null ? String(item.prezzo) : "",
            iva_inclusa: Boolean(item.iva_inclusa),
            unita_misura: isNoleggio ? (modalita === "ora" ? "ora" : "giorno") : "fisso",
            stato: isNuovo ? "Nuovo" : item.stato || "Buono",
            cauzione: item.cauzione !== undefined && item.cauzione !== null ? String(item.cauzione) : "",
            categoria: nextCat,
            sottocategoria: nextSub,
            categoria_slug: nextSlug,
            comune: item.comune || item.zona || "",
            descrizione: item.descrizione || "",
            immagine_url: item.immagine_url || normalizedFoto[0]?.path || "",
            foto: normalizedFoto,
            imageInputUrl: "",
            sellerMode: isPrivato ? "privato" : "azienda",
            azienda_id: item.azienda_id || "",
            azienda_nome: item.azienda_nome || "",
            contatto_telefono:
                item.telefono_whatsapp || item.contatto_telefono || item.azienda_whatsapp || item.azienda_telefono || "",
            email_contatto: item.email_contatto || item.azienda_email || "",
            attivo: item.attivo !== false && item.disponibile !== false,
            venduto: Boolean(item.venduto),
        });
    };

    const handleSelectCompany = (aziendaId) => {
        const comp = companies.find((c) => c.id === aziendaId);
        setFormModal((prev) =>
            prev
                ? {
                      ...prev,
                      azienda_id: aziendaId,
                      azienda_nome: comp?.nome || prev.azienda_nome,
                      contatto_telefono: comp?.whatsapp || comp?.telefono || prev.contatto_telefono || "",
                      email_contatto: comp?.email || prev.email_contatto || "",
                      comune: prev.comune || comp?.zone?.[0] || "",
                  }
                : prev
        );
    };

    const getModalUploadEndpoint = (modalState) =>
        modalState?.sellerMode === "azienda" && modalState?.azienda_id
            ? `/admin/mercatino/upload-foto?azienda_id=${encodeURIComponent(modalState.azienda_id)}`
            : "/admin/mercatino/upload-foto";

    const handleAddImageUrl = async () => {
        if (!formModal) return;
        const url = formModal.imageInputUrl.trim();
        if (!url) return;
        setPhotoBusy(true);
        try {
            const converted = await convertImageUrlToWebpFileOrPath(url, {
                kind: "photo",
                apiClient: api,
                uploadEndpoint: getModalUploadEndpoint(formModal),
                headers: adminHeaders(),
            });
            const resolvedPath = converted.path || url;
            const entry = {
                id: `img-${Date.now()}`,
                path: resolvedPath,
                filename: converted.filename || "immagine.webp",
            };
            setFormModal((prev) => {
                if (!prev) return prev;
                const nextFoto = [...prev.foto, entry];
                return {
                    ...prev,
                    foto: nextFoto,
                    immagine_url: prev.immagine_url || resolvedPath,
                    imageInputUrl: "",
                };
            });
            if (converted.converted) {
                toast.success("Immagine da URL convertita automaticamente in WebP.");
            }
        } catch (err) {
            toast.error(err?.message || "Impossibile convertire l'URL immagine.");
        } finally {
            setPhotoBusy(false);
        }
    };

    const handleUploadPhotos = async (e) => {
        const files = Array.from(e.target.files || []);
        if (!files.length || !formModal) return;
        setPhotoBusy(true);
        try {
            const uploadEndpoint = getModalUploadEndpoint(formModal);
            const uploaded = [];
            for (const f of files.slice(0, 6)) {
                const res = await uploadMediaFileToApi(api, f, {
                    endpoint: uploadEndpoint,
                    kind: "photo",
                    headers: adminHeaders(),
                });
                uploaded.push({
                    id: res.id || `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    path: res.path,
                    filename: res.filename,
                });
            }
            setFormModal((prev) => {
                if (!prev) return prev;
                const nextFoto = [...prev.foto, ...uploaded];
                return {
                    ...prev,
                    foto: nextFoto,
                    immagine_url: prev.immagine_url || uploaded[0]?.path || "",
                };
            });
            toast.success(`${uploaded.length} ${uploaded.length === 1 ? "foto WebP caricata" : "foto WebP caricate"}.`);
        } catch (err) {
            toast.error(err?.message || "Errore durante il caricamento della foto.");
        } finally {
            setPhotoBusy(false);
            e.target.value = "";
        }
    };

    const removePhotoAt = (idx) => {
        setFormModal((prev) => {
            if (!prev) return prev;
            const nextFoto = prev.foto.filter((_, i) => i !== idx);
            const removed = prev.foto[idx];
            const nextMain =
                prev.immagine_url === removed?.path ? nextFoto[0]?.path || "" : prev.immagine_url;
            return { ...prev, foto: nextFoto, immagine_url: nextMain };
        });
    };

    const handleSaveModal = async (e) => {
        e.preventDefault();
        if (!formModal) return;
        if (!formModal.titolo.trim()) {
            toast.error("Il titolo del prodotto è obbligatorio.");
            return;
        }
        const candidateKey = normalizeCatalogDuplicateKey(formModal.titolo);
        if (candidateKey && formModal.sellerMode === "azienda" && formModal.azienda_id) {
            const dupItem = items.find(
                (it) =>
                    String(it.azienda_id || "") === String(formModal.azienda_id) &&
                    String(it.id || "") !== String(formModal.id || "") &&
                    normalizeCatalogDuplicateKey(it.titolo) === candidateKey
            );
            if (dupItem) {
                toast.error("Esiste già un articolo con questo titolo per l'azienda selezionata.");
                return;
            }
        }
        const isNoleggio = formModal.tipo === "noleggio";
        const modalita = isNoleggio
            ? formModal.modalita_prezzo || "giorno"
            : formModal.modalita_prezzo === "chiedi_info" || Boolean(formModal.chiedi_info)
              ? "chiedi_info"
              : "fisso";
        const isChiediInfo = modalita === "chiedi_info" || Boolean(formModal.chiedi_info);
        const numPrezzo = formModal.prezzo !== "" && formModal.prezzo !== null ? Number(formModal.prezzo) : NaN;
        if (!isChiediInfo && (formModal.prezzo === "" || !Number.isFinite(numPrezzo) || numPrezzo < 0)) {
            toast.error("Inserisci un prezzo valido oppure seleziona Chiedi info.");
            return;
        }
        if (formModal.sellerMode === "azienda" && !formModal.azienda_id && !formModal.azienda_nome.trim()) {
            toast.error("Seleziona un'azienda associata o inserisci un venditore privato.");
            return;
        }

        setSaving(true);
        try {
            const isPrivato = formModal.sellerMode === "privato";
            const finalFoto = [...formModal.foto];
            if (formModal.imageInputUrl.trim()) {
                const converted = await convertImageUrlToWebpFileOrPath(formModal.imageInputUrl.trim(), {
                    kind: "photo",
                    apiClient: api,
                    uploadEndpoint: getModalUploadEndpoint(formModal),
                    headers: adminHeaders(),
                });
                finalFoto.push({
                    id: `img-${Date.now()}`,
                    path: converted.path || formModal.imageInputUrl.trim(),
                    filename: converted.filename || "immagine.webp",
                });
            }
            const mainImg = formModal.immagine_url.trim() || finalFoto[0]?.path || null;
            const phoneClean = formModal.contatto_telefono.trim();
            const emailClean = (formModal.email_contatto || "").trim();

            const resolvedNode = resolveProductCategoryNode(
                meta,
                formModal.categoria || "Edilizia",
                formModal.sottocategoria || "",
                formModal.categoria_slug || ""
            );

            const payload = {
                tipo: formModal.tipo,
                condizione:
                    formModal.tipo === "nuovo"
                        ? "nuovo"
                        : formModal.tipo === "usato"
                          ? "usato"
                          : null,
                titolo: formModal.titolo.trim(),
                modalita_prezzo: modalita,
                chiedi_info: isChiediInfo,
                prezzo: isChiediInfo ? null : numPrezzo,
                iva_inclusa: Boolean(formModal.iva_inclusa),
                unita_misura: isNoleggio ? (modalita === "ora" ? "ora" : "giorno") : "fisso",
                stato:
                    formModal.tipo === "nuovo"
                        ? "Nuovo"
                        : formModal.tipo === "usato"
                          ? formModal.stato || "Buono"
                          : null,
                cauzione:
                    isNoleggio && formModal.cauzione !== ""
                        ? Number(formModal.cauzione)
                        : null,
                categoria: formModal.categoria || "Edilizia",
                sottocategoria: formModal.sottocategoria || null,
                categoria_id: resolvedNode?.id ?? null,
                categoria_slug: String(formModal.categoria_slug || resolvedNode?.slug || "").trim() || null,
                categoria_path: resolvedNode?.path || null,
                comune: formModal.comune.trim(),
                zona: formModal.comune.trim(),
                descrizione: formModal.descrizione.trim(),
                immagine_url: mainImg,
                foto: finalFoto,
                venditore_privato: isPrivato,
                azienda_id: isPrivato ? "" : formModal.azienda_id,
                azienda_nome: formModal.azienda_nome.trim(),
                telefono_whatsapp: phoneClean,
                contatto_telefono: phoneClean,
                email_contatto: emailClean,
                attivo: Boolean(formModal.attivo),
                disponibile: Boolean(formModal.attivo),
                venduto: Boolean(formModal.venduto),
            };

            if (formModal.mode === "create") {
                await api.post("/admin/mercatino", payload, { headers: adminHeaders() });
                toast.success("Prodotto inserito nel marketplace.");
            } else {
                await api.put(`/admin/mercatino/${encodeURIComponent(formModal.id)}`, payload, {
                    headers: adminHeaders(),
                });
                toast.success("Prodotto aggiornato.");
            }
            setFormModal(null);
            await Promise.all([loadProducts(search, tipoFilter, statusFilter), onCountsChanged?.()]);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setSaving(false);
        }
    };

    const handleQuickUpdate = async (item, patch, successMsg) => {
        setActionBusyId(item.id);
        try {
            await api.put(`/admin/mercatino/${encodeURIComponent(item.id)}`, patch, {
                headers: adminHeaders(),
            });
            toast.success(successMsg);
            await Promise.all([loadProducts(search, tipoFilter, statusFilter), onCountsChanged?.()]);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setActionBusyId(null);
        }
    };

    const handleDeleteProduct = async (id) => {
        setDeletingId(id);
        try {
            await api.delete(`/admin/mercatino/${encodeURIComponent(id)}`, {
                headers: adminHeaders(),
            });
            toast.success("Prodotto eliminato dal marketplace.");
            setConfirmDeleteId(null);
            await Promise.all([loadProducts(search, tipoFilter, statusFilter), onCountsChanged?.()]);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setDeletingId(null);
        }
    };

    const subcatsForSelected = formModal ? getAnnunciSubcategoriesFor(formModal.categoria, meta.sottocategorie) : [];
    const cascade = formModal
        ? getCascadeLevelsForCategory(meta, formModal.categoria, formModal.sottocategoria, formModal.categoria_slug)
        : { isTreeRoot: false, levels: [], selectedNodes: [], rootNode: null };

    const handleAdminCategoryChange = (v) => {
        const rootNode = resolveProductCategoryNode(meta, v);
        setFormModal((p) =>
            p
                ? {
                      ...p,
                      categoria: v,
                      sottocategoria: "",
                      categoria_slug: rootNode && rootNode.depth === 1 ? rootNode.slug : "",
                  }
                : p
        );
    };

    const handleAdminCascadeLevelSelect = (levelIdx, val) => {
        if (!formModal) return;
        if (val === LEVEL_NONE_VALUE) {
            const parentNode = levelIdx > 0 ? cascade.selectedNodes[levelIdx - 1] : cascade.rootNode;
            setFormModal((p) =>
                p
                    ? {
                          ...p,
                          sottocategoria: parentNode?.sub_path || "",
                          categoria_slug: parentNode?.slug || "",
                      }
                    : p
            );
            return;
        }
        const level = cascade.levels[levelIdx];
        const chosen = level?.options?.find((opt) => opt.slug === val);
        if (!chosen) return;
        setFormModal((p) =>
            p
                ? {
                      ...p,
                      sottocategoria: chosen.sub_path || chosen.nome,
                      categoria_slug: chosen.slug,
                  }
                : p
        );
    };

    const kpiCards = [
        { key: "all", label: "Tutti i prodotti", value: counts.all_total, accent: "text-white" },
        { key: "active", label: "Attivi", value: counts.active_total, accent: "text-brand" },
        { key: "suspended", label: "Sospesi", value: counts.suspended_total, accent: "text-slate-300" },
        { key: "sold", label: "Venduti", value: counts.sold_total, accent: "text-slate-400" },
    ];

    return (
        <div className="space-y-5" data-testid="admin-mercatino-panel">
            {/* KPI Status Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {kpiCards.map((card) => {
                    const active = statusFilter === card.key;
                    return (
                        <button
                            key={card.key}
                            type="button"
                            onClick={() => setStatusFilter(card.key)}
                            data-testid={`admin-mercatino-kpi-${card.key}`}
                            className={`text-left rounded-2xl border p-4 transition-all ${
                                active
                                    ? "border-brand bg-brand/10 shadow-lg shadow-brand/10"
                                    : "border-white/10 bg-navy-700/60 hover:border-white/25"
                            }`}
                        >
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                {card.label}
                            </p>
                            <p className={`mt-1 font-display font-black text-2xl ${card.accent}`}>
                                {card.value.toLocaleString("it-IT")}
                            </p>
                        </button>
                    );
                })}
            </div>

            {/* Filter & Search Bar + Create Button */}
            <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div>
                        <h2 className="font-display font-bold text-lg text-white flex items-center gap-2">
                            <ShoppingBag className="h-5 w-5 text-brand" />
                            Prodotti &amp; Annunci Marketplace
                        </h2>
                        <p className="text-xs text-slate-400 mt-0.5">
                            Modera, sospendi, modifica o pubblica nuovi prodotti (nuovo, usato e noleggio) associati alle aziende o ai venditori privati.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setShowSmartImporter((v) => !v)}
                            data-testid="admin-mercatino-toggle-smart-import"
                            className={`rounded-xl text-xs gap-1.5 ${
                                showSmartImporter
                                    ? "border-brand bg-brand/15 text-brand"
                                    : "border-white/15 text-slate-200 hover:bg-white/5"
                            }`}
                        >
                            <ClipboardPaste className="h-3.5 w-3.5 text-brand" />
                            Incolla testo / pagina
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => loadProducts(search, tipoFilter, statusFilter)}
                            className="text-xs text-slate-300 hover:text-white gap-1.5"
                        >
                            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Aggiorna
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            onClick={openCreateModal}
                            data-testid="admin-mercatino-create-button"
                            className="rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold gap-1.5 shadow-lg shadow-orange-500/20"
                        >
                            <Plus className="h-4 w-4" /> Nuovo Prodotto
                        </Button>
                    </div>
                </div>

                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        loadProducts(search, tipoFilter, statusFilter);
                    }}
                    className="grid grid-cols-1 md:grid-cols-12 gap-3"
                >
                    <label className="md:col-span-5 flex items-center gap-2.5 px-3 py-2 rounded-xl bg-navy/80 border border-white/10">
                        <Search className="h-4 w-4 text-brand shrink-0" />
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Cerca per titolo, categoria, comune o azienda…"
                            data-testid="admin-mercatino-search"
                            className="border-0 bg-transparent h-auto p-0 focus-visible:ring-0 text-white placeholder:text-slate-500"
                        />
                    </label>
                    <div className="md:col-span-3">
                        <Select value={statusFilter} onValueChange={setStatusFilter}>
                            <SelectTrigger data-testid="admin-mercatino-status" className="bg-navy/80 border-white/10 text-white">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="bg-navy-700 border-white/10 text-white">
                                <SelectItem value="all">Tutti gli stati ({counts.all_total})</SelectItem>
                                <SelectItem value="active">Attivi ({counts.active_total})</SelectItem>
                                <SelectItem value="suspended">Sospesi ({counts.suspended_total})</SelectItem>
                                <SelectItem value="sold">Venduti ({counts.sold_total})</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="md:col-span-3">
                        <Select value={tipoFilter} onValueChange={setTipoFilter}>
                            <SelectTrigger data-testid="admin-mercatino-tipo" className="bg-navy/80 border-white/10 text-white">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="bg-navy-700 border-white/10 text-white">
                                <SelectItem value="all">Tutti i tipi (Nuovo + Usato + Noleggio)</SelectItem>
                                <SelectItem value="nuovo">Solo Nuovo</SelectItem>
                                <SelectItem value="usato">Solo Usato</SelectItem>
                                <SelectItem value="noleggio">Solo Noleggio</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <Button type="submit" className="md:col-span-1 rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold">
                        Cerca
                    </Button>
                </form>
            </div>

            {showSmartImporter && (
                <SmartPageCatalogImporter
                    meta={meta}
                    adminHeaders={adminHeaders}
                    onUnauthorized={onUnauthorized}
                    onSavedItems={async () => {
                        await Promise.all([loadProducts(search, tipoFilter, statusFilter), onCountsChanged?.()]);
                    }}
                    onApplyToManualForm={(extracted) => {
                        setFormModal({
                            mode: "create",
                            id: null,
                            tipo: extracted.tipo || "noleggio",
                            modalita_prezzo: extracted.modalita_prezzo || "giorno",
                            chiedi_info: Boolean(extracted.chiedi_info),
                            titolo: extracted.titolo || "",
                            prezzo:
                                extracted.prezzo !== null && extracted.prezzo !== undefined
                                    ? String(extracted.prezzo)
                                    : "",
                            iva_inclusa: Boolean(extracted.iva_inclusa),
                            unita_misura: extracted.unita_misura || "giorno",
                            stato: extracted.stato || "Buono",
                            cauzione:
                                extracted.cauzione !== null && extracted.cauzione !== undefined
                                    ? String(extracted.cauzione)
                                    : "",
                            categoria: extracted.categoria || meta.categorie[0] || "Edilizia",
                            sottocategoria: extracted.sottocategoria || "",
                            categoria_slug: extracted.categoria_slug || "",
                            comune: extracted.comune || "",
                            descrizione: extracted.descrizione || "",
                            immagine_url: extracted.immagine_url || extracted.foto?.[0]?.path || "",
                            foto: Array.isArray(extracted.foto) ? extracted.foto : [],
                            imageInputUrl: "",
                            sellerMode: "azienda",
                            azienda_id: "",
                            azienda_nome: "",
                            contatto_telefono: extracted.telefono_whatsapp || "",
                            email_contatto: extracted.email_contatto || "",
                            attivo: true,
                            venduto: false,
                        });
                    }}
                />
            )}

            {/* Products Table */}
            {loading && items.length === 0 ? (
                <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-8 text-center text-sm text-slate-400">
                    Caricamento prodotti marketplace in corso…
                </div>
            ) : items.length === 0 ? (
                <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-10 text-center" data-testid="admin-mercatino-empty">
                    <Package className="h-10 w-10 text-slate-500 mx-auto mb-3" />
                    <p className="font-display font-bold text-white">Nessun prodotto trovato</p>
                    <p className="mt-1 text-xs text-slate-400">
                        Modifica i filtri oppure clicca su "Nuovo Prodotto" per aggiungerne uno al marketplace.
                    </p>
                </div>
            ) : (
                <div className="rounded-3xl border border-white/10 bg-navy-700/60 overflow-hidden" data-testid="admin-mercatino-list">
                    <div className="px-5 py-3 border-b border-white/10 flex items-center justify-between text-xs text-slate-400">
                        <span>
                            Mostrati <strong className="text-white">{items.length}</strong> su{" "}
                            <strong className="text-white">{total}</strong> annunci
                        </span>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                            <thead>
                                <tr className="border-b border-white/10 bg-navy/40 text-[11px] uppercase tracking-wider text-slate-400">
                                    <th className="py-3 px-4 font-semibold">Prodotto</th>
                                    <th className="py-3 px-4 font-semibold">Prezzo</th>
                                    <th className="py-3 px-4 font-semibold">Azienda / Venditore</th>
                                    <th className="py-3 px-4 font-semibold">Stato</th>
                                    <th className="py-3 px-4 font-semibold text-right">Azioni</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {items.map((item) => {
                                    const isBusy = actionBusyId === item.id;
                                    const isNoleggio = item.tipo === "noleggio";
                                    const isNuovo =
                                        !isNoleggio &&
                                        (item.tipo === "nuovo" ||
                                            String(item.condizione || "").toLowerCase() === "nuovo" ||
                                            String(item.stato || "").toLowerCase() === "nuovo");
                                    const isUsato = !isNoleggio && !isNuovo;
                                    const isSold = Boolean(item.venduto);
                                    const isActive = item.attivo !== false && item.disponibile !== false && !isSold;
                                    const isPrivato = Boolean(item.venditore_privato) || !item.azienda_id;
                                    const comune = item.comune || item.zona;
                                    const tel = item.contatto_telefono || item.azienda_telefono;

                                    return (
                                        <tr
                                            key={item.id}
                                            data-testid={`admin-mercatino-card-${item.id}`}
                                            className="hover:bg-white/[0.02] align-top transition-colors"
                                        >
                                            <td className="py-4 px-4 min-w-[260px]">
                                                <div className="flex items-start gap-3">
                                                    <img
                                                        src={annuncioImg(item)}
                                                        alt={item.titolo}
                                                        loading="lazy"
                                                        className="h-14 w-16 shrink-0 rounded-xl object-contain bg-navy-900 p-1 border border-white/10"
                                                    />
                                                    <div className="min-w-0">
                                                        <p className="font-display font-bold text-white leading-snug line-clamp-2">
                                                            {item.titolo}
                                                        </p>
                                                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                                            <span
                                                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                                                    isNoleggio
                                                                        ? "bg-brand/20 text-brand"
                                                                        : "bg-white/10 text-slate-200"
                                                                }`}
                                                            >
                                                                {isNuovo ? (
                                                                    <Package className="h-2.5 w-2.5" />
                                                                ) : isUsato ? (
                                                                    <Recycle className="h-2.5 w-2.5" />
                                                                ) : (
                                                                    <Truck className="h-2.5 w-2.5" />
                                                                )}
                                                                {isNuovo ? "Nuovo" : isUsato ? "Usato" : "Noleggio"}
                                                            </span>
                                                            {(item.categoria_path || item.categoria) && (
                                                                <span className="inline-flex items-center gap-1 rounded-full bg-white/5 border border-white/10 px-2 py-0.5 text-[10px] text-slate-300">
                                                                    <Tag className="h-2.5 w-2.5 text-brand" />
                                                                    {item.categoria_path ||
                                                                        (item.sottocategoria
                                                                            ? `${item.categoria} > ${item.sottocategoria}`
                                                                            : item.categoria)}
                                                                </span>
                                                            )}
                                                        </div>
                                                        {comune && (
                                                            <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-400">
                                                                <MapPin className="h-3 w-3 text-brand" /> {comune}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="py-4 px-4 whitespace-nowrap">
                                                <p className="font-display font-black text-brand text-base">
                                                    {prezzoLabel(item)}
                                                </p>
                                                <PrezzoIvaLine
                                                    prezzo={item.prezzo}
                                                    ivaInclusa={Boolean(item.iva_inclusa)}
                                                    chiediInfo={Boolean(item.chiedi_info) || item.modalita_prezzo === "chiedi_info"}
                                                    unitLabel={isNoleggio ? (item.modalita_prezzo === "ora" ? "ora" : "giorno") : ""}
                                                />
                                                {item.cauzione !== null &&
                                                    item.cauzione !== undefined &&
                                                    Number(item.cauzione) > 0 && (
                                                        <p className="text-[11px] text-slate-300 mt-0.5">
                                                            Cauzione: {Number(item.cauzione).toLocaleString("it-IT")} €
                                                        </p>
                                                    )}
                                                {(isUsato || isNuovo) && item.stato && (
                                                    <p className="text-[11px] text-slate-400 mt-0.5">
                                                        Stato: {item.stato}
                                                    </p>
                                                )}
                                            </td>

                                            <td className="py-4 px-4 min-w-[180px] text-xs">
                                                <div className="flex items-center gap-1.5 font-semibold text-white">
                                                    {isPrivato ? (
                                                        <User className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                                                    ) : (
                                                        <Building2 className="h-3.5 w-3.5 text-brand shrink-0" />
                                                    )}
                                                    <span>{item.azienda_nome || (isPrivato ? "Venditore Privato" : "Azienda")}</span>
                                                </div>
                                                <p className="text-[11px] text-slate-400 mt-0.5">
                                                    {isPrivato ? "Privato" : "Azienda associata"}
                                                </p>
                                                {tel && (
                                                    <p className="mt-1 inline-flex items-center gap-1 text-slate-300">
                                                        <Phone className="h-3 w-3 text-brand" /> {tel}
                                                    </p>
                                                )}
                                            </td>

                                            <td className="py-4 px-4 whitespace-nowrap">
                                                {isSold ? (
                                                    <span className="inline-flex items-center rounded-full bg-white/10 border border-white/20 px-2.5 py-1 text-xs font-semibold text-slate-200">
                                                        Venduto
                                                    </span>
                                                ) : isActive ? (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-brand/15 border border-brand/30 px-2.5 py-1 text-xs font-semibold text-brand">
                                                        <CheckCircle2 className="h-3.5 w-3.5" /> Attivo
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-white/5 border border-white/15 px-2.5 py-1 text-xs font-semibold text-slate-300">
                                                        <PauseCircle className="h-3.5 w-3.5" /> Sospeso
                                                    </span>
                                                )}
                                            </td>

                                            <td className="py-4 px-4 text-right">
                                                <div className="flex flex-wrap items-center justify-end gap-1.5">
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        disabled={isBusy}
                                                        onClick={() =>
                                                            handleQuickUpdate(
                                                                item,
                                                                isActive
                                                                    ? { attivo: false, disponibile: false }
                                                                    : { attivo: true, disponibile: true, venduto: false },
                                                                isActive
                                                                    ? `"${item.titolo}" sospeso.`
                                                                    : `"${item.titolo}" riattivato.`
                                                            )
                                                        }
                                                        data-testid={`admin-mercatino-toggle-${item.id}`}
                                                        className={`rounded-xl text-xs h-8 px-2.5 gap-1 ${
                                                            isActive
                                                                ? "border-white/15 text-slate-300 hover:bg-white/10"
                                                                : "border-brand/40 text-brand hover:bg-brand/15"
                                                        }`}
                                                    >
                                                        {isActive ? (
                                                            <>
                                                                <PauseCircle className="h-3.5 w-3.5" /> Sospendi
                                                            </>
                                                        ) : (
                                                            <>
                                                                <PlayCircle className="h-3.5 w-3.5" /> Attiva
                                                            </>
                                                        )}
                                                    </Button>

                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        disabled={isBusy}
                                                        onClick={() =>
                                                            handleQuickUpdate(
                                                                item,
                                                                {
                                                                    venduto: !isSold,
                                                                    attivo: isSold ? true : item.attivo,
                                                                    disponibile: isSold ? true : false,
                                                                },
                                                                isSold
                                                                    ? `"${item.titolo}" rimesso disponibile.`
                                                                    : `"${item.titolo}" segnato venduto.`
                                                            )
                                                        }
                                                        data-testid={`admin-mercatino-sold-${item.id}`}
                                                        className="rounded-xl border-white/15 text-slate-300 hover:bg-white/10 text-xs h-8 px-2.5"
                                                    >
                                                        {isSold ? "Disponibile" : "Venduto"}
                                                    </Button>

                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => openEditModal(item)}
                                                        data-testid={`admin-mercatino-edit-${item.id}`}
                                                        className="rounded-xl border-white/15 text-slate-200 hover:bg-white/10 text-xs h-8 px-2.5 gap-1"
                                                    >
                                                        <Pencil className="h-3.5 w-3.5 text-brand" /> Modifica
                                                    </Button>

                                                    {confirmDeleteId === item.id ? (
                                                        <div className="flex items-center gap-1">
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                disabled={deletingId === item.id}
                                                                onClick={() => handleDeleteProduct(item.id)}
                                                                data-testid={`admin-mercatino-confirm-delete-${item.id}`}
                                                                className="rounded-xl bg-brand hover:bg-brand-dark text-white text-xs h-8 px-2.5"
                                                            >
                                                                {deletingId === item.id ? "Elimino…" : "Conferma"}
                                                            </Button>
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="ghost"
                                                                onClick={() => setConfirmDeleteId(null)}
                                                                className="rounded-xl text-slate-400 hover:text-white text-xs h-8 px-2"
                                                            >
                                                                Annulla
                                                            </Button>
                                                        </div>
                                                    ) : (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="ghost"
                                                            onClick={() => setConfirmDeleteId(item.id)}
                                                            data-testid={`admin-mercatino-delete-${item.id}`}
                                                            className="rounded-xl text-slate-300 hover:text-white hover:bg-white/10 text-xs h-8 px-2.5 gap-1"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" /> Elimina
                                                        </Button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Create / Edit Product Modal */}
            {formModal && (
                <div
                    className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
                    data-testid="admin-mercatino-edit-modal"
                >
                    <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-white/15 bg-navy-800 p-6 sm:p-7 shadow-2xl">
                        <div className="flex items-center justify-between gap-3 mb-5">
                            <h2 className="font-display font-bold text-xl text-white">
                                {formModal.mode === "create"
                                    ? "Nuovo Prodotto Marketplace"
                                    : "Modifica Prodotto Marketplace"}
                            </h2>
                            <button
                                type="button"
                                onClick={() => setFormModal(null)}
                                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10"
                                aria-label="Chiudi"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSaveModal} className="space-y-4">
                            {/* Tipo annuncio */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1 rounded-2xl bg-navy/70 border border-white/10">
                                {[
                                    { key: "nuovo", label: "Marketplace Nuovo", icon: Package },
                                    { key: "usato", label: "Vendita Usato", icon: Recycle },
                                    { key: "noleggio", label: "Noleggio Mezzo / Attrezzo", icon: Truck },
                                ].map((opt) => (
                                    <button
                                        key={opt.key}
                                        type="button"
                                        data-testid={`admin-mercatino-modal-tipo-${opt.key}`}
                                        onClick={() =>
                                            setFormModal((p) => ({
                                                ...p,
                                                tipo: opt.key,
                                                modalita_prezzo: opt.key === "noleggio" ? "giorno" : "fisso",
                                                chiedi_info: false,
                                                unita_misura: opt.key === "noleggio" ? "giorno" : "fisso",
                                                stato:
                                                    opt.key === "nuovo"
                                                        ? "Nuovo"
                                                        : opt.key === "usato"
                                                          ? p.stato === "Nuovo"
                                                              ? "Buono"
                                                              : p.stato || "Buono"
                                                          : p.stato,
                                            }))
                                        }
                                        className={`inline-flex items-center justify-center gap-2 rounded-xl py-2.5 px-2 text-xs font-semibold transition-colors ${
                                            formModal.tipo === opt.key
                                                ? "bg-brand text-white shadow"
                                                : "text-slate-400 hover:text-white"
                                        }`}
                                    >
                                        <opt.icon className="h-4 w-4" />
                                        {opt.label}
                                    </button>
                                ))}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5 sm:col-span-2">
                                    <Label className="text-slate-300">Titolo prodotto *</Label>
                                    <Input
                                        required
                                        value={formModal.titolo}
                                        onChange={(e) => setFormModal((p) => ({ ...p, titolo: e.target.value }))}
                                        placeholder="Es. Martello Demolitore Bosch GSH 11 E"
                                        data-testid="admin-mercatino-input-titolo"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>

                                {formModal.tipo === "noleggio" ? (
                                    <>
                                        <div className="space-y-1.5">
                                            <Label className="text-slate-300">Modalità prezzo noleggio *</Label>
                                            <Select
                                                value={formModal.modalita_prezzo || "giorno"}
                                                onValueChange={(v) =>
                                                    setFormModal((p) => ({
                                                        ...p,
                                                        modalita_prezzo: v,
                                                        chiedi_info: v === "chiedi_info",
                                                        unita_misura: v === "ora" ? "ora" : "giorno",
                                                    }))
                                                }
                                            >
                                                <SelectTrigger data-testid="admin-mercatino-modalita-prezzo" className="bg-navy/80 border-white/10 text-white">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-navy-700 border-white/10 text-white">
                                                    <SelectItem value="giorno">Prezzo al giorno</SelectItem>
                                                    <SelectItem value="ora">Prezzo all&apos;ora</SelectItem>
                                                    <SelectItem value="chiedi_info">Chiedi info (prezzo facoltativo)</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>

                                        <div className="space-y-1.5">
                                            <Label className="text-slate-300">
                                                {formModal.modalita_prezzo === "chiedi_info"
                                                    ? "Prezzo (€ opzionale)"
                                                    : formModal.modalita_prezzo === "ora"
                                                      ? "Prezzo (€ / ora) *"
                                                      : "Prezzo (€ / giorno) *"}
                                            </Label>
                                            <Input
                                                required={formModal.modalita_prezzo !== "chiedi_info"}
                                                disabled={formModal.modalita_prezzo === "chiedi_info"}
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                value={formModal.modalita_prezzo === "chiedi_info" ? "" : formModal.prezzo}
                                                onChange={(e) => setFormModal((p) => ({ ...p, prezzo: e.target.value }))}
                                                placeholder={formModal.modalita_prezzo === "chiedi_info" ? "Chiedi info via WhatsApp / Email" : "Es. 120"}
                                                data-testid="admin-mercatino-input-prezzo"
                                                className="bg-navy/80 border-white/10 text-white disabled:opacity-60"
                                            />
                                        </div>
                                    </>
                                ) : (
                                    <>
                                        <div className="space-y-1.5">
                                            <Label className="text-slate-300">Modalità prezzo *</Label>
                                            <Select
                                                value={
                                                    formModal.modalita_prezzo === "chiedi_info" || formModal.chiedi_info
                                                        ? "chiedi_info"
                                                        : "fisso"
                                                }
                                                onValueChange={(v) =>
                                                    setFormModal((p) => ({
                                                        ...p,
                                                        modalita_prezzo: v,
                                                        chiedi_info: v === "chiedi_info",
                                                        unita_misura: "fisso",
                                                    }))
                                                }
                                            >
                                                <SelectTrigger data-testid="admin-mercatino-modalita-prezzo" className="bg-navy/80 border-white/10 text-white">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent className="bg-navy-700 border-white/10 text-white">
                                                    <SelectItem value="fisso">Prezzo fisso (€)</SelectItem>
                                                    <SelectItem value="chiedi_info">Trattativa / Chiedi info (prezzo facoltativo)</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>

                                        <div className="space-y-1.5">
                                            <Label className="text-slate-300">
                                                {formModal.modalita_prezzo === "chiedi_info" || formModal.chiedi_info
                                                    ? "Prezzo (€ opzionale)"
                                                    : "Prezzo (€) *"}
                                            </Label>
                                            <Input
                                                required={formModal.modalita_prezzo !== "chiedi_info" && !formModal.chiedi_info}
                                                disabled={formModal.modalita_prezzo === "chiedi_info" || Boolean(formModal.chiedi_info)}
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                value={
                                                    formModal.modalita_prezzo === "chiedi_info" || formModal.chiedi_info
                                                        ? ""
                                                        : formModal.prezzo
                                                }
                                                onChange={(e) => setFormModal((p) => ({ ...p, prezzo: e.target.value }))}
                                                placeholder={
                                                    formModal.modalita_prezzo === "chiedi_info" || formModal.chiedi_info
                                                        ? "Trattativa / Chiedi info"
                                                        : "Es. 180"
                                                }
                                                data-testid="admin-mercatino-input-prezzo"
                                                className="bg-navy/80 border-white/10 text-white disabled:opacity-60"
                                            />
                                        </div>
                                    </>
                                )}

                                <div className="sm:col-span-2">
                                    <PrezzoIva
                                        prezzo={formModal.prezzo}
                                        ivaInclusa={Boolean(formModal.iva_inclusa)}
                                        chiediInfo={formModal.modalita_prezzo === "chiedi_info" || Boolean(formModal.chiedi_info)}
                                        onChangeIvaInclusa={(val) => setFormModal((p) => (p ? { ...p, iva_inclusa: val } : p))}
                                        unitLabel={
                                            formModal.tipo === "noleggio"
                                                ? formModal.modalita_prezzo === "ora"
                                                    ? "ora"
                                                    : "giorno"
                                                : ""
                                        }
                                        testIdPrefix="admin-mercatino-prezzo-iva"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <Label className="text-slate-300">Categoria *</Label>
                                    <Select
                                        value={formModal.categoria}
                                        onValueChange={handleAdminCategoryChange}
                                    >
                                        <SelectTrigger data-testid="admin-mercatino-categoria" className="bg-navy/80 border-white/10 text-white">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent className="bg-navy-700 border-white/10 text-white max-h-72">
                                            {meta.categorie.map((c) => (
                                                <SelectItem key={c} value={c}>
                                                    {c}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>

                                {cascade.isTreeRoot && cascade.levels[0] ? (
                                    <div className="space-y-1.5">
                                        <Label className="text-slate-300">Sottocategoria</Label>
                                        <Select
                                            value={cascade.levels[0]?.selectedNode?.slug || LEVEL_NONE_VALUE}
                                            onValueChange={(v) => handleAdminCascadeLevelSelect(0, v)}
                                        >
                                            <SelectTrigger data-testid="admin-mercatino-sottocategoria" className="bg-navy/80 border-white/10 text-white">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent className="bg-navy-700 border-white/10 text-white max-h-72">
                                                <SelectItem value={LEVEL_NONE_VALUE}>Nessuna</SelectItem>
                                                {cascade.levels[0].options.map((opt) => (
                                                    <SelectItem key={opt.slug} value={opt.slug}>
                                                        {opt.nome}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                ) : subcatsForSelected.length > 0 ? (
                                    <div className="space-y-1.5">
                                        <Label className="text-slate-300">Sottocategoria</Label>
                                        <Select
                                            value={formModal.sottocategoria || LEVEL_NONE_VALUE}
                                            onValueChange={(v) => {
                                                const nextSub = v === LEVEL_NONE_VALUE ? "" : v;
                                                const node = resolveProductCategoryNode(meta, formModal.categoria, nextSub);
                                                setFormModal((p) => ({
                                                    ...p,
                                                    sottocategoria: nextSub,
                                                    categoria_slug: node?.slug || "",
                                                }));
                                            }}
                                        >
                                            <SelectTrigger data-testid="admin-mercatino-sottocategoria" className="bg-navy/80 border-white/10 text-white">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent className="bg-navy-700 border-white/10 text-white max-h-72">
                                                <SelectItem value={LEVEL_NONE_VALUE}>Nessuna</SelectItem>
                                                {subcatsForSelected.map((sc) => (
                                                    <SelectItem key={sc} value={sc}>
                                                        {sc}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                ) : null}

                                {cascade.isTreeRoot &&
                                    cascade.levels.slice(1).map((lvl, sliceIdx) => {
                                        const levelIdx = sliceIdx + 1;
                                        const parentName = cascade.selectedNodes[levelIdx - 1]?.nome || formModal.categoria;
                                        const labelText = lvl.depth === 3 ? "Tipologia prodotto" : "Dettaglio prodotto";
                                        return (
                                            <div key={lvl.depth} className="space-y-1.5">
                                                <Label className="text-slate-300">{labelText}</Label>
                                                <Select
                                                    value={lvl.selectedNode?.slug || LEVEL_NONE_VALUE}
                                                    onValueChange={(v) => handleAdminCascadeLevelSelect(levelIdx, v)}
                                                >
                                                    <SelectTrigger
                                                        data-testid={`admin-mercatino-sottocategoria-level-${lvl.depth}`}
                                                        className="bg-navy/80 border-white/10 text-white"
                                                    >
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent className="bg-navy-700 border-white/10 text-white max-h-72">
                                                        <SelectItem value={LEVEL_NONE_VALUE}>Tutto in {parentName}</SelectItem>
                                                        {lvl.options.map((opt) => (
                                                            <SelectItem key={opt.slug} value={opt.slug}>
                                                                {opt.nome}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        );
                                    })}

                                <div className="space-y-1.5">
                                    <Label className="text-slate-300">Comune / Città ritiro</Label>
                                    <Input
                                        value={formModal.comune}
                                        onChange={(e) => setFormModal((p) => ({ ...p, comune: e.target.value }))}
                                        placeholder="Es. Milano"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>

                                {formModal.tipo === "nuovo" ? (
                                    <div className="space-y-1.5">
                                        <Label className="text-slate-300">Condizione prodotto</Label>
                                        <div className="h-10 rounded-md border border-white/15 bg-white/5 px-3 flex items-center text-xs font-semibold text-slate-200">
                                            Nuovo (Marketplace Nuovo)
                                        </div>
                                    </div>
                                ) : formModal.tipo === "usato" ? (
                                    <div className="space-y-1.5">
                                        <Label className="text-slate-300">Condizioni usato</Label>
                                        <Select
                                            value={formModal.stato || "Buono"}
                                            onValueChange={(v) => setFormModal((p) => ({ ...p, stato: v }))}
                                        >
                                            <SelectTrigger className="bg-navy/80 border-white/10 text-white">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent className="bg-navy-700 border-white/10 text-white">
                                                {meta.stati_usato
                                                    .filter((st) => st !== "Nuovo")
                                                    .map((st) => (
                                                        <SelectItem key={st} value={st}>
                                                            {st}
                                                        </SelectItem>
                                                    ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                ) : (
                                    <div className="space-y-1.5">
                                        <Label className="text-slate-300">Cauzione richiesta (€)</Label>
                                        <Input
                                            type="number"
                                            min="0"
                                            step="1"
                                            value={formModal.cauzione}
                                            onChange={(e) => setFormModal((p) => ({ ...p, cauzione: e.target.value }))}
                                            placeholder="Opzionale, es. 150"
                                            className="bg-navy/80 border-white/10 text-white"
                                        />
                                    </div>
                                )}
                            </div>

                            {/* Associazione azienda o venditore privato */}
                            <div className="rounded-2xl border border-white/10 bg-navy/50 p-4 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <Label className="text-slate-200 font-semibold">
                                        Associazione Venditore / Azienda
                                    </Label>
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setFormModal((p) => ({ ...p, sellerMode: "azienda" }))}
                                            className={`rounded-lg px-3 py-1 text-xs font-semibold border transition-colors ${
                                                formModal.sellerMode === "azienda"
                                                    ? "bg-brand/20 border-brand text-brand"
                                                    : "border-white/10 text-slate-400 hover:text-white"
                                            }`}
                                        >
                                            Azienda
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setFormModal((p) => ({
                                                    ...p,
                                                    sellerMode: "privato",
                                                    azienda_id: "",
                                                }))
                                            }
                                            className={`rounded-lg px-3 py-1 text-xs font-semibold border transition-colors ${
                                                formModal.sellerMode === "privato"
                                                    ? "bg-brand/20 border-brand text-brand"
                                                    : "border-white/10 text-slate-400 hover:text-white"
                                            }`}
                                        >
                                            Venditore Privato
                                        </button>
                                    </div>
                                </div>

                                {formModal.sellerMode === "azienda" ? (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div className="space-y-1.5">
                                            <Label className="text-slate-400 text-xs">Seleziona azienda esistente</Label>
                                            <Select
                                                value={formModal.azienda_id || "__none__"}
                                                onValueChange={(v) =>
                                                    handleSelectCompany(v === "__none__" ? "" : v)
                                                }
                                            >
                                                <SelectTrigger
                                                    data-testid="admin-mercatino-company-select"
                                                    className="bg-navy/80 border-white/10 text-white text-xs"
                                                >
                                                    <SelectValue placeholder="Seleziona un'azienda…" />
                                                </SelectTrigger>
                                                <SelectContent className="bg-navy-700 border-white/10 text-white max-h-60">
                                                    <SelectItem value="__none__">— Nessuna / nome manuale —</SelectItem>
                                                    {companies.map((c) => (
                                                        <SelectItem key={c.id} value={c.id}>
                                                            {c.nome} {c.zone?.[0] ? `(${c.zone[0]})` : ""}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-slate-400 text-xs">Nome azienda visualizzato</Label>
                                            <Input
                                                value={formModal.azienda_nome}
                                                onChange={(e) =>
                                                    setFormModal((p) => ({ ...p, azienda_nome: e.target.value }))
                                                }
                                                placeholder="Es. EdilNoleggi Nord"
                                                className="bg-navy/80 border-white/10 text-white text-xs"
                                            />
                                        </div>
                                    </div>
                                ) : (
                                    <div className="space-y-1.5">
                                        <Label className="text-slate-400 text-xs">Nome venditore privato</Label>
                                        <Input
                                            value={formModal.azienda_nome}
                                            onChange={(e) =>
                                                setFormModal((p) => ({ ...p, azienda_nome: e.target.value }))
                                            }
                                            placeholder="Es. Marco Bianchi"
                                            className="bg-navy/80 border-white/10 text-white text-xs"
                                        />
                                    </div>
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <Label className="text-slate-400 text-xs">Cellulare / WhatsApp contatti</Label>
                                        <Input
                                            value={formModal.contatto_telefono}
                                            onChange={(e) =>
                                                setFormModal((p) => ({ ...p, contatto_telefono: e.target.value }))
                                            }
                                            placeholder="+39 333 1234567"
                                            data-testid="admin-mercatino-input-whatsapp"
                                            className="bg-navy/80 border-white/10 text-white text-xs"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label className="text-slate-400 text-xs">Email contatti</Label>
                                        <Input
                                            type="email"
                                            value={formModal.email_contatto || ""}
                                            onChange={(e) =>
                                                setFormModal((p) => ({ ...p, email_contatto: e.target.value }))
                                            }
                                            placeholder="info@azienda.it"
                                            data-testid="admin-mercatino-input-email"
                                            className="bg-navy/80 border-white/10 text-white text-xs"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Foto Prodotto */}
                            <div className="rounded-2xl border border-white/10 bg-navy/50 p-4 space-y-3">
                                <Label className="text-slate-200 font-semibold">Foto prodotto</Label>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Input
                                        value={formModal.imageInputUrl}
                                        onChange={(e) =>
                                            setFormModal((p) => ({ ...p, imageInputUrl: e.target.value }))
                                        }
                                        placeholder="Incolla URL immagine (https://…) e premi Aggiungi"
                                        className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-[200px] bg-navy/80 border-white/10 text-white text-xs"
                                    />
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={handleAddImageUrl}
                                        className="rounded-xl border-white/15 text-slate-200 hover:bg-white/5 text-xs"
                                    >
                                        Aggiungi URL
                                    </Button>
                                    <input
                                        ref={photoInputRef}
                                        type="file"
                                        accept="image/*"
                                        multiple
                                        onChange={handleUploadPhotos}
                                        className="hidden"
                                    />
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={photoBusy}
                                        onClick={() => photoInputRef.current?.click()}
                                        className="rounded-xl border-white/15 text-slate-200 hover:bg-white/5 gap-1.5 text-xs"
                                    >
                                        <ImagePlus className="h-3.5 w-3.5 text-brand" />
                                        {photoBusy ? "Compressione…" : "Carica foto"}
                                    </Button>
                                </div>

                                {formModal.foto.length > 0 && (
                                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 pt-1">
                                        {formModal.foto.map((f, idx) => (
                                            <div
                                                key={f.id || idx}
                                                className="relative group rounded-xl overflow-hidden border border-white/15 bg-navy-900/95 aspect-square p-1.5 flex items-center justify-center"
                                            >
                                                <img
                                                    src={resolveFotoPath(f.path)}
                                                    alt=""
                                                    className="max-h-full max-w-full object-contain"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => removePhotoAt(idx)}
                                                    className="absolute top-1 right-1 h-6 w-6 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-brand transition-colors"
                                                    aria-label="Rimuovi foto"
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-slate-300">Descrizione</Label>
                                <Textarea
                                    rows={3}
                                    value={formModal.descrizione}
                                    onChange={(e) => setFormModal((p) => ({ ...p, descrizione: e.target.value }))}
                                    placeholder="Condizioni, specifiche tecniche, dettagli per il ritiro…"
                                    className="bg-navy/80 border-white/10 text-white"
                                />
                            </div>

                            <div className="flex flex-wrap items-center gap-5 pt-1">
                                <label className="inline-flex items-center gap-2 text-sm text-slate-200 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={formModal.attivo}
                                        onChange={(e) => setFormModal((p) => ({ ...p, attivo: e.target.checked }))}
                                        className="h-4 w-4 accent-[#FF5A1F]"
                                    />
                                    Attivo e visibile nel marketplace
                                </label>
                                <label className="inline-flex items-center gap-2 text-sm text-slate-200 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={formModal.venduto}
                                        onChange={(e) => setFormModal((p) => ({ ...p, venduto: e.target.checked }))}
                                        className="h-4 w-4 accent-[#FF5A1F]"
                                    />
                                    Segna come venduto
                                </label>
                            </div>

                            <div className="flex justify-end gap-3 pt-3">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    onClick={() => setFormModal(null)}
                                    className="rounded-xl text-slate-300 hover:text-white"
                                >
                                    Annulla
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={saving}
                                    data-testid="admin-mercatino-save-button"
                                    className="rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold px-6"
                                >
                                    {saving
                                        ? "Salvataggio…"
                                        : formModal.mode === "create"
                                          ? "Pubblica Prodotto"
                                          : "Salva modifiche"}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
