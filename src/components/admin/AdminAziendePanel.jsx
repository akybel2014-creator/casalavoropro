import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
    Building2,
    CheckCircle2,
    ClipboardPaste,
    Eye,
    EyeOff,
    ImagePlus,
    Mail,
    MapPin,
    PauseCircle,
    Pencil,
    Phone,
    PlayCircle,
    Plus,
    RefreshCw,
    Search,
    ShieldAlert,
    ShieldCheck,
    Siren,
    Sparkles,
    Star,
    Trash2,
    X,
} from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { compressImageToDataUrl } from "@/lib/img";
import { parseBulkReviewsText } from "@/lib/reviewParser";
import { AziendaAvatar } from "@/components/AziendaUi";
import { Stars } from "@/components/StarRating";
import { SERVICE_CATEGORIES } from "@/components/landing/CategoryGrid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

function reviewInitials(name) {
    const parts = String(name || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (parts.length === 0) return "CL";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function emptyCompanyForm() {
    return {
        mode: "create",
        id: "",
        nome: "",
        categorieText: "",
        zoneText: "",
        piva: "",
        telefono: "",
        whatsapp: "",
        email: "",
        indirizzo: "",
        sito: "",
        logo_url: "",
        descrizione: "",
        verified: true,
        suspended: false,
        emergenze: false,
        plan: "free",
        is_public: false,
    };
}

export default function AdminAziendePanel({ authorized, adminHeaders, onUnauthorized, onCountsChanged }) {
    const [aziendeList, setAziendeList] = useState([]);
    const [aziendeTotal, setAziendeTotal] = useState(0);
    const [counts, setCounts] = useState({
        all_total: 0,
        imported_total: 0,
        registered_total: 0,
        approved_total: 0,
        pending_total: 0,
        suspended_total: 0,
    });
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState("");
    const [scope, setScope] = useState("all");
    const [statusFilter, setStatusFilter] = useState("all");

    const [formModal, setFormModal] = useState(null);
    const [companyReviews, setCompanyReviews] = useState([]);
    const [reviewsLoading, setReviewsLoading] = useState(false);
    const [pastedReviewsText, setPastedReviewsText] = useState("");
    const [pastedAvatarUrl, setPastedAvatarUrl] = useState("");
    const [pastedReviewsActive, setPastedReviewsActive] = useState(true);
    const [avatarBusy, setAvatarBusy] = useState(false);
    const [addingReviewBusy, setAddingReviewBusy] = useState(false);
    const [reviewBusyId, setReviewBusyId] = useState(null);
    const [saving, setSaving] = useState(false);
    const [logoBusy, setLogoBusy] = useState(false);
    const [actionBusyId, setActionBusyId] = useState(null);
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [deletingId, setDeletingId] = useState(null);
    const logoInputRef = useRef(null);
    const reviewAvatarInputRef = useRef(null);
    const itemAvatarInputRef = useRef(null);
    const [itemAvatarTargetId, setItemAvatarTargetId] = useState(null);

    const parsedPreviewReviews = useMemo(
        () =>
            parseBulkReviewsText(pastedReviewsText, pastedAvatarUrl.trim() || null).map((item) => ({
                ...item,
                is_active: Boolean(pastedReviewsActive),
            })),
        [pastedReviewsText, pastedAvatarUrl, pastedReviewsActive]
    );

    const loadAziende = useCallback(
        async (searchVal = search, scopeVal = scope, statusVal = statusFilter) => {
            if (!authorized) return;
            setLoading(true);
            try {
                const params = new URLSearchParams();
                if (searchVal.trim()) params.set("q", searchVal.trim());
                params.set("scope", scopeVal);
                params.set("status", statusVal);
                params.set("limit", "100");
                const { data } = await api.get(`/admin/aziende?${params.toString()}`, {
                    headers: adminHeaders(),
                });
                setAziendeList(Array.isArray(data?.items) ? data.items : []);
                setAziendeTotal(Number(data?.total ?? 0));
                setCounts({
                    all_total: Number(data?.all_total ?? 0),
                    imported_total: Number(data?.imported_total ?? 0),
                    registered_total: Number(data?.registered_total ?? 0),
                    approved_total: Number(data?.approved_total ?? 0),
                    pending_total: Number(data?.pending_total ?? 0),
                    suspended_total: Number(data?.suspended_total ?? 0),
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
        [authorized, adminHeaders, onUnauthorized, search, scope, statusFilter]
    );

    useEffect(() => {
        if (authorized) {
            loadAziende(search, scope, statusFilter);
        }
    }, [authorized, scope, statusFilter, loadAziende]);

    const resetPasteBox = () => {
        setPastedReviewsText("");
        setPastedAvatarUrl("");
        setPastedReviewsActive(true);
    };

    const openCreateModal = () => {
        setFormModal(emptyCompanyForm());
        setCompanyReviews([]);
        resetPasteBox();
        setReviewsLoading(false);
    };

    const loadReviewsForCompany = useCallback(
        async (aziendaId) => {
            if (!aziendaId) return;
            setReviewsLoading(true);
            try {
                const { data } = await api.get(
                    `/admin/company-reviews?azienda_id=${encodeURIComponent(aziendaId)}&limit=100`,
                    { headers: adminHeaders() }
                );
                setCompanyReviews(Array.isArray(data?.items) ? data.items : []);
            } catch (err) {
                if (err?.response?.status === 401 || err?.response?.status === 403) {
                    await onUnauthorized?.(err);
                } else {
                    toast.error(formatApiError(err));
                }
            } finally {
                setReviewsLoading(false);
            }
        },
        [adminHeaders, onUnauthorized]
    );

    const openEditModal = (company) => {
        setFormModal({
            mode: "edit",
            id: company.id,
            nome: company.nome || "",
            categorieText: Array.isArray(company.categorie) ? company.categorie.join(", ") : "",
            zoneText: Array.isArray(company.zone) ? company.zone.join(", ") : "",
            piva: company.piva || "",
            telefono: company.telefono || "",
            whatsapp: company.whatsapp || "",
            email: company.email || "",
            indirizzo: company.indirizzo || "",
            sito: company.sito || "",
            logo_url: company.logo_url || company.logo || "",
            descrizione: company.descrizione || "",
            verified: Boolean(company.verified),
            suspended: Boolean(company.suspended),
            emergenze: Boolean(company.emergenze),
            plan: company.plan === "pro" ? "pro" : "free",
            is_public: !company.created_by_admin,
        });
        setCompanyReviews([]);
        resetPasteBox();
        loadReviewsForCompany(company.id);
    };

    const handleLogoUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file || !formModal) return;
        setLogoBusy(true);
        try {
            const dataUrl = await compressImageToDataUrl(file, { maxWidth: 420, maxHeight: 420, quality: 0.84 });
            setFormModal((prev) => (prev ? { ...prev, logo_url: dataUrl } : prev));
            toast.success("Logo compresso e caricato.");
        } catch (err) {
            toast.error(err?.message || "Errore durante il caricamento del logo.");
        } finally {
            setLogoBusy(false);
            e.target.value = "";
        }
    };

    const toggleCategoryChip = (cat) => {
        if (!formModal) return;
        const current = formModal.categorieText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
        const exists = current.some((c) => c.toLowerCase() === cat.toLowerCase());
        const next = exists
            ? current.filter((c) => c.toLowerCase() !== cat.toLowerCase())
            : [...current, cat];
        setFormModal((prev) => (prev ? { ...prev, categorieText: next.join(", ") } : prev));
    };

    const compressAvatarFile = async (file) =>
        compressImageToDataUrl(file, { maxWidth: 256, maxHeight: 256, quality: 0.84 });

    const handleReviewAvatarUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setAvatarBusy(true);
        try {
            const dataUrl = await compressAvatarFile(file);
            setPastedAvatarUrl(dataUrl);
            toast.success("Foto profilo caricata e compressa.");
        } catch (err) {
            toast.error(err?.message || "Errore durante il caricamento della foto profilo.");
        } finally {
            setAvatarBusy(false);
            e.target.value = "";
        }
    };

    const handleClipboardImagePaste = async (e) => {
        const items = Array.from(e.clipboardData?.items || []);
        const imageItem = items.find((it) => it.type && it.type.startsWith("image/"));
        if (!imageItem) return;
        const file = imageItem.getAsFile();
        if (!file) return;
        const hasText = Boolean(e.clipboardData?.getData("text/plain")?.trim());
        if (!hasText) {
            e.preventDefault();
        }
        setAvatarBusy(true);
        try {
            const dataUrl = await compressAvatarFile(file);
            setPastedAvatarUrl(dataUrl);
            toast.success("Immagine profilo incollata dagli appunti.");
        } catch (err) {
            toast.error(err?.message || "Impossibile leggere l'immagine incollata.");
        } finally {
            setAvatarBusy(false);
        }
    };

    const handleItemAvatarUpload = async (e) => {
        const file = e.target.files?.[0];
        const targetId = itemAvatarTargetId;
        e.target.value = "";
        setItemAvatarTargetId(null);
        if (!file || !targetId || !formModal) return;

        setReviewBusyId(targetId);
        try {
            const dataUrl = await compressAvatarFile(file);
            if (formModal.mode === "create") {
                setCompanyReviews((prev) =>
                    prev.map((item) => (item.id === targetId ? { ...item, avatar_url: dataUrl } : item))
                );
                toast.success("Foto profilo associata alla recensione.");
                return;
            }
            const { data } = await api.patch(
                `/admin/company-reviews/${encodeURIComponent(targetId)}`,
                { avatar_url: dataUrl },
                { headers: adminHeaders() }
            );
            if (data?.item) {
                setCompanyReviews((prev) => prev.map((item) => (item.id === targetId ? data.item : item)));
            }
            toast.success("Foto profilo salvata su Neon.");
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setReviewBusyId(null);
        }
    };

    const handleQuickImportPastedReviews = async () => {
        if (!formModal) return;
        if (!pastedReviewsText.trim()) {
            toast.error("Incolla almeno una recensione nel box prima di procedere.");
            return;
        }
        if (parsedPreviewReviews.length === 0) {
            toast.error("Non riesco a riconoscere autore e testo: controlla il testo incollato.");
            return;
        }

        if (formModal.mode === "create") {
            const stamped = parsedPreviewReviews.map((rev, idx) => ({
                id: `draft-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
                ...rev,
            }));
            setCompanyReviews((prev) => [...stamped, ...prev]);
            resetPasteBox();
            toast.success(
                `${stamped.length} ${stamped.length === 1 ? "recensione estratta" : "recensioni estratte"}. Verranno salvate su Neon con la creazione dell'azienda.`
            );
            return;
        }

        setAddingReviewBusy(true);
        try {
            const createdItems = [];
            for (const rev of parsedPreviewReviews) {
                const { data } = await api.post(
                    "/admin/company-reviews",
                    {
                        ...rev,
                        azienda_id: formModal.id,
                        azienda_nome: formModal.nome.trim() || undefined,
                    },
                    { headers: adminHeaders() }
                );
                if (data?.item) createdItems.push(data.item);
            }
            if (createdItems.length > 0) {
                setCompanyReviews((prev) => [...createdItems, ...prev]);
            }
            resetPasteBox();
            toast.success(
                `${createdItems.length} ${createdItems.length === 1 ? "recensione salvata" : "recensioni salvate"} su Neon.`
            );
            await Promise.all([loadAziende(search, scope, statusFilter), onCountsChanged?.()]);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setAddingReviewBusy(false);
        }
    };

    const handleToggleCompanyReview = async (rev) => {
        if (!formModal) return;
        if (formModal.mode === "create") {
            setCompanyReviews((prev) =>
                prev.map((item) => (item.id === rev.id ? { ...item, is_active: !item.is_active } : item))
            );
            return;
        }
        setReviewBusyId(rev.id);
        try {
            const { data } = await api.patch(
                `/admin/company-reviews/${encodeURIComponent(rev.id)}`,
                { is_active: !rev.is_active },
                { headers: adminHeaders() }
            );
            if (data?.item) {
                setCompanyReviews((prev) => prev.map((item) => (item.id === rev.id ? data.item : item)));
            }
            toast.success(!rev.is_active ? "Recensione resa visibile." : "Recensione nascosta.");
            await loadAziende(search, scope, statusFilter);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setReviewBusyId(null);
        }
    };

    const handleDeleteCompanyReview = async (rev) => {
        if (!formModal) return;
        if (formModal.mode === "create") {
            setCompanyReviews((prev) => prev.filter((item) => item.id !== rev.id));
            return;
        }
        setReviewBusyId(rev.id);
        try {
            await api.delete(`/admin/company-reviews/${encodeURIComponent(rev.id)}`, {
                headers: adminHeaders(),
            });
            setCompanyReviews((prev) => prev.filter((item) => item.id !== rev.id));
            toast.success("Recensione eliminata.");
            await loadAziende(search, scope, statusFilter);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setReviewBusyId(null);
        }
    };

    const handleSaveModal = async (e) => {
        e.preventDefault();
        if (!formModal) return;
        if (!formModal.nome.trim()) {
            toast.error("Il nome dell'azienda è obbligatorio.");
            return;
        }

        const hasPendingPaste = pastedReviewsText.trim().length > 0;
        if (hasPendingPaste && parsedPreviewReviews.length === 0) {
            toast.error(
                "Testo recensioni incollato non valido: verifica che includa nome autore e testo recensione oppure svuota il box."
            );
            return;
        }

        setSaving(true);
        try {
            const payload = {
                nome: formModal.nome.trim(),
                categorie: formModal.categorieText
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                zone: formModal.zoneText
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                piva: formModal.piva.trim(),
                telefono: formModal.telefono.trim(),
                whatsapp: formModal.whatsapp.trim(),
                email: formModal.email.trim(),
                indirizzo: formModal.indirizzo.trim(),
                sito: formModal.sito.trim(),
                logo_url: formModal.logo_url.trim() || null,
                descrizione: formModal.descrizione,
                verified: Boolean(formModal.verified),
                suspended: Boolean(formModal.suspended),
                emergenze: Boolean(formModal.emergenze),
                plan: formModal.plan,
            };

            if (formModal.mode === "create") {
                payload.is_public = Boolean(formModal.is_public);
                const reviewsToCreate = [
                    ...companyReviews.map(({ id: _draftId, ...rest }) => rest),
                    ...parsedPreviewReviews,
                ];
                if (reviewsToCreate.length > 0) {
                    payload.reviews = reviewsToCreate;
                }
                await api.post("/admin/aziende", payload, { headers: adminHeaders() });
                toast.success(
                    reviewsToCreate.length > 0
                        ? `Nuova azienda e ${reviewsToCreate.length} ${reviewsToCreate.length === 1 ? "recensione" : "recensioni"} salvate su Neon.`
                        : "Nuova azienda inserita nel database Neon."
                );
            } else {
                await api.put(`/admin/aziende/${encodeURIComponent(formModal.id)}`, payload, {
                    headers: adminHeaders(),
                });
                for (const rev of parsedPreviewReviews) {
                    await api.post(
                        "/admin/company-reviews",
                        {
                            ...rev,
                            azienda_id: formModal.id,
                            azienda_nome: payload.nome,
                        },
                        { headers: adminHeaders() }
                    );
                }
                toast.success(
                    parsedPreviewReviews.length > 0
                        ? `Profilo aggiornato e ${parsedPreviewReviews.length} ${parsedPreviewReviews.length === 1 ? "recensione salvata" : "recensioni salvate"} su Neon.`
                        : "Profilo azienda aggiornato."
                );
            }
            setFormModal(null);
            setCompanyReviews([]);
            resetPasteBox();
            await Promise.all([loadAziende(search, scope, statusFilter), onCountsChanged?.()]);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setSaving(false);
        }
    };

    const handleQuickUpdate = async (company, patch, successMsg) => {
        setActionBusyId(company.id);
        try {
            await api.put(`/admin/aziende/${encodeURIComponent(company.id)}`, patch, {
                headers: adminHeaders(),
            });
            toast.success(successMsg);
            await Promise.all([loadAziende(search, scope, statusFilter), onCountsChanged?.()]);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setActionBusyId(null);
        }
    };

    const handleDeleteCompany = async (id) => {
        setDeletingId(id);
        try {
            await api.delete(`/admin/aziende/${encodeURIComponent(id)}`, {
                headers: adminHeaders(),
            });
            toast.success("Profilo azienda eliminato.");
            setConfirmDeleteId(null);
            await Promise.all([loadAziende(search, scope, statusFilter), onCountsChanged?.()]);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setDeletingId(null);
        }
    };

    const kpiCards = [
        { key: "all", label: "Tutte le aziende", value: counts.all_total, accent: "text-white" },
        { key: "approved", label: "Approvate", value: counts.approved_total, accent: "text-emerald-400" },
        { key: "pending", label: "In attesa", value: counts.pending_total, accent: "text-amber-300" },
        { key: "suspended", label: "Sospese", value: counts.suspended_total, accent: "text-red-400" },
    ];

    return (
        <div className="space-y-5" data-testid="admin-aziende-panel">
            {/* KPI Status Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {kpiCards.map((card) => {
                    const active = statusFilter === card.key;
                    return (
                        <button
                            key={card.key}
                            type="button"
                            onClick={() => setStatusFilter(card.key)}
                            data-testid={`admin-aziende-kpi-${card.key}`}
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
                            <Building2 className="h-5 w-5 text-brand" />
                            Gestione Completa Aziende
                        </h2>
                        <p className="text-xs text-slate-400 mt-0.5">
                            Approva, sospendi, modifica o crea manualmente aziende registrate ({counts.registered_total}) e importate ({counts.imported_total}).
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => loadAziende(search, scope, statusFilter)}
                            className="text-xs text-slate-300 hover:text-white gap-1.5"
                        >
                            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Aggiorna
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            onClick={openCreateModal}
                            data-testid="admin-azienda-create-button"
                            className="rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold gap-1.5 shadow-lg shadow-orange-500/20"
                        >
                            <Plus className="h-4 w-4" /> Nuova Azienda
                        </Button>
                    </div>
                </div>

                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        loadAziende(search, scope, statusFilter);
                    }}
                    className="grid grid-cols-1 md:grid-cols-12 gap-3"
                >
                    <label className="md:col-span-5 flex items-center gap-2.5 px-3 py-2 rounded-xl bg-navy/80 border border-white/10">
                        <Search className="h-4 w-4 text-brand shrink-0" />
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Cerca per nome, città/zona, email, P.IVA o indirizzo…"
                            data-testid="admin-aziende-search"
                            className="border-0 bg-transparent h-auto p-0 focus-visible:ring-0 text-white placeholder:text-slate-500"
                        />
                    </label>
                    <div className="md:col-span-3">
                        <Select value={statusFilter} onValueChange={setStatusFilter}>
                            <SelectTrigger data-testid="admin-aziende-status" className="bg-navy/80 border-white/10 text-white">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="bg-navy-700 border-white/10 text-white">
                                <SelectItem value="all">Tutti gli stati ({counts.all_total})</SelectItem>
                                <SelectItem value="approved">Approvate ({counts.approved_total})</SelectItem>
                                <SelectItem value="pending">In attesa ({counts.pending_total})</SelectItem>
                                <SelectItem value="suspended">Sospese ({counts.suspended_total})</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="md:col-span-3">
                        <Select value={scope} onValueChange={setScope}>
                            <SelectTrigger data-testid="admin-aziende-scope" className="bg-navy/80 border-white/10 text-white">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="bg-navy-700 border-white/10 text-white">
                                <SelectItem value="all">Tutte ({counts.all_total})</SelectItem>
                                <SelectItem value="registered">Registrate ({counts.registered_total})</SelectItem>
                                <SelectItem value="imported">Importate Admin ({counts.imported_total})</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <Button type="submit" className="md:col-span-1 rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold">
                        Cerca
                    </Button>
                </form>
            </div>

            {/* Companies Table */}
            {loading && aziendeList.length === 0 ? (
                <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-8 text-center text-sm text-slate-400">
                    Caricamento schede aziendali in corso…
                </div>
            ) : aziendeList.length === 0 ? (
                <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-10 text-center" data-testid="admin-aziende-empty">
                    <Building2 className="h-10 w-10 text-slate-500 mx-auto mb-3" />
                    <p className="font-display font-bold text-white">Nessuna azienda trovata</p>
                    <p className="mt-1 text-xs text-slate-400">
                        Modifica i filtri oppure clicca su "Nuova Azienda" per crearne una manualmente.
                    </p>
                </div>
            ) : (
                <div className="rounded-3xl border border-white/10 bg-navy-700/60 overflow-hidden" data-testid="admin-aziende-list">
                    <div className="px-5 py-3 border-b border-white/10 flex items-center justify-between text-xs text-slate-400">
                        <span>
                            Mostrate <strong className="text-white">{aziendeList.length}</strong> su{" "}
                            <strong className="text-white">{aziendeTotal}</strong> schede aziendali
                        </span>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                            <thead>
                                <tr className="border-b border-white/10 bg-navy/40 text-[11px] uppercase tracking-wider text-slate-400">
                                    <th className="py-3 px-4 font-semibold">Azienda</th>
                                    <th className="py-3 px-4 font-semibold">Categorie &amp; Zone</th>
                                    <th className="py-3 px-4 font-semibold">Contatti</th>
                                    <th className="py-3 px-4 font-semibold">Stato</th>
                                    <th className="py-3 px-4 font-semibold text-right">Azioni</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {aziendeList.map((az) => {
                                    const isBusy = actionBusyId === az.id;
                                    const isSuspended = Boolean(az.suspended);
                                    const isApproved = Boolean(az.verified) && !isSuspended;
                                    return (
                                        <tr
                                            key={az.id}
                                            data-testid={`admin-azienda-card-${az.id}`}
                                            className="hover:bg-white/[0.02] align-top transition-colors"
                                        >
                                            <td className="py-4 px-4 min-w-[240px]">
                                                <div className="flex items-start gap-3">
                                                    <AziendaAvatar
                                                        nome={az.nome}
                                                        logo={az.logo_url || az.logo}
                                                        foto={az.foto}
                                                        verified={isApproved}
                                                        size="h-11 w-11 text-sm"
                                                    />
                                                    <div className="min-w-0">
                                                        <p className="font-display font-bold text-white leading-snug">
                                                            {az.nome}
                                                        </p>
                                                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                                            {az.created_by_admin ? (
                                                                <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                                                                    Importata Admin
                                                                </span>
                                                            ) : (
                                                                <span className="rounded-full bg-cyan-500/15 border border-cyan-500/30 px-2 py-0.5 text-[10px] font-semibold text-cyan-300">
                                                                    Registrata
                                                                </span>
                                                            )}
                                                            {az.plan === "pro" && (
                                                                <span className="rounded-full bg-brand/15 px-2 py-0.5 text-[10px] font-bold text-brand uppercase">
                                                                    PRO
                                                                </span>
                                                            )}
                                                            {az.emergenze && (
                                                                <span className="inline-flex items-center gap-0.5 rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-white">
                                                                    <Siren className="h-2.5 w-2.5" /> 24/7
                                                                </span>
                                                            )}
                                                        </div>
                                                        {az.piva && (
                                                            <p className="mt-1 text-[11px] text-slate-400">P.IVA: {az.piva}</p>
                                                        )}
                                                        <p className="mt-0.5 text-[10px] text-slate-500 font-mono truncate max-w-[220px]">
                                                            {az.id}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="py-4 px-4 min-w-[200px] max-w-[260px]">
                                                <div className="flex flex-wrap gap-1">
                                                    {(az.categorie || []).length > 0 ? (
                                                        az.categorie.map((c) => (
                                                            <span
                                                                key={c}
                                                                className="rounded-full bg-white/5 border border-white/10 px-2 py-0.5 text-[11px] text-slate-200"
                                                            >
                                                                {c}
                                                            </span>
                                                        ))
                                                    ) : (
                                                        <span className="text-xs text-slate-500">—</span>
                                                    )}
                                                </div>
                                                {(az.zone?.length > 0 || az.indirizzo) && (
                                                    <p className="mt-2 inline-flex items-start gap-1 text-xs text-slate-400">
                                                        <MapPin className="h-3.5 w-3.5 text-brand shrink-0 mt-0.5" />
                                                        <span>{az.indirizzo || az.zone.join(", ")}</span>
                                                    </p>
                                                )}
                                            </td>

                                            <td className="py-4 px-4 min-w-[190px] text-xs text-slate-300 space-y-1">
                                                {az.telefono && (
                                                    <div className="flex items-center gap-1.5">
                                                        <Phone className="h-3.5 w-3.5 text-brand shrink-0" />
                                                        <span>{az.telefono}</span>
                                                    </div>
                                                )}
                                                {az.email && (
                                                    <div className="flex items-center gap-1.5 break-all">
                                                        <Mail className="h-3.5 w-3.5 text-brand shrink-0" />
                                                        <span>{az.email}</span>
                                                    </div>
                                                )}
                                                {!az.telefono && !az.email && (
                                                    <span className="text-slate-500">Nessun contatto</span>
                                                )}
                                            </td>

                                            <td className="py-4 px-4 whitespace-nowrap">
                                                {isSuspended ? (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 border border-red-500/30 px-2.5 py-1 text-xs font-semibold text-red-400">
                                                        <ShieldAlert className="h-3.5 w-3.5" /> Sospesa
                                                    </span>
                                                ) : isApproved ? (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-xs font-semibold text-emerald-400">
                                                        <ShieldCheck className="h-3.5 w-3.5" /> Approvata
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 text-xs font-semibold text-amber-300">
                                                        In attesa
                                                    </span>
                                                )}
                                            </td>

                                            <td className="py-4 px-4 text-right">
                                                <div className="flex flex-wrap items-center justify-end gap-1.5">
                                                    {(!az.verified || isSuspended) && (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            disabled={isBusy}
                                                            onClick={() =>
                                                                handleQuickUpdate(
                                                                    az,
                                                                    { verified: true, suspended: false },
                                                                    `"${az.nome}" approvata.`
                                                                )
                                                            }
                                                            data-testid={`admin-azienda-approve-${az.id}`}
                                                            className="rounded-xl bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/30 text-xs h-8 px-2.5 gap-1"
                                                        >
                                                            <CheckCircle2 className="h-3.5 w-3.5" /> Approva
                                                        </Button>
                                                    )}

                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        disabled={isBusy}
                                                        onClick={() =>
                                                            handleQuickUpdate(
                                                                az,
                                                                { suspended: !isSuspended },
                                                                isSuspended
                                                                    ? `"${az.nome}" riattivata.`
                                                                    : `"${az.nome}" sospesa.`
                                                            )
                                                        }
                                                        data-testid={`admin-azienda-suspend-${az.id}`}
                                                        className={`rounded-xl text-xs h-8 px-2.5 gap-1 ${
                                                            isSuspended
                                                                ? "border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/15"
                                                                : "border-amber-500/30 text-amber-300 hover:bg-amber-500/15"
                                                        }`}
                                                    >
                                                        {isSuspended ? (
                                                            <>
                                                                <PlayCircle className="h-3.5 w-3.5" /> Riattiva
                                                            </>
                                                        ) : (
                                                            <>
                                                                <PauseCircle className="h-3.5 w-3.5" /> Sospendi
                                                            </>
                                                        )}
                                                    </Button>

                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => openEditModal(az)}
                                                        data-testid={`admin-azienda-edit-${az.id}`}
                                                        className="rounded-xl border-white/15 text-slate-200 hover:bg-white/10 text-xs h-8 px-2.5 gap-1"
                                                    >
                                                        <Pencil className="h-3.5 w-3.5 text-brand" /> Modifica
                                                    </Button>

                                                    {confirmDeleteId === az.id ? (
                                                        <div className="flex items-center gap-1">
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                disabled={deletingId === az.id}
                                                                onClick={() => handleDeleteCompany(az.id)}
                                                                data-testid={`admin-azienda-confirm-delete-${az.id}`}
                                                                className="rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs h-8 px-2.5"
                                                            >
                                                                {deletingId === az.id ? "Elimino…" : "Conferma"}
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
                                                            onClick={() => setConfirmDeleteId(az.id)}
                                                            data-testid={`admin-azienda-delete-${az.id}`}
                                                            className="rounded-xl text-red-400 hover:text-red-300 hover:bg-red-500/10 text-xs h-8 px-2.5 gap-1"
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

            {/* Create / Edit Modal */}
            {formModal && (
                <div
                    className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
                    data-testid="admin-azienda-edit-modal"
                >
                    <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-white/15 bg-navy-800 p-6 sm:p-7 shadow-2xl">
                        <div className="flex items-center justify-between gap-3 mb-5">
                            <h2 className="font-display font-bold text-xl text-white">
                                {formModal.mode === "create" ? "Nuova Azienda" : "Modifica Profilo Azienda"}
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
                            {/* Logo Upload + Preview */}
                            <div className="rounded-2xl border border-white/10 bg-navy/50 p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                                <AziendaAvatar
                                    nome={formModal.nome || "AZ"}
                                    logo={formModal.logo_url}
                                    verified={formModal.verified && !formModal.suspended}
                                    size="h-16 w-16 text-lg"
                                />
                                <div className="flex-1 space-y-2">
                                    <Label className="text-slate-300 text-xs">Logo aziendale (URL o carica immagine)</Label>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Input
                                            value={formModal.logo_url}
                                            onChange={(e) => setFormModal((p) => ({ ...p, logo_url: e.target.value }))}
                                            placeholder="https://… oppure carica un file logo"
                                            className="flex-1 min-w-[200px] bg-navy/80 border-white/10 text-white text-xs"
                                        />
                                        <input
                                            ref={logoInputRef}
                                            type="file"
                                            accept="image/*"
                                            onChange={handleLogoUpload}
                                            className="hidden"
                                        />
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={logoBusy}
                                            onClick={() => logoInputRef.current?.click()}
                                            className="rounded-xl border-white/15 text-slate-200 hover:bg-white/5 gap-1.5 text-xs"
                                        >
                                            <ImagePlus className="h-3.5 w-3.5 text-brand" />
                                            {logoBusy ? "Carico…" : "Carica file"}
                                        </Button>
                                        {formModal.logo_url && (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                onClick={() => setFormModal((p) => ({ ...p, logo_url: "" }))}
                                                className="rounded-xl text-slate-400 hover:text-white text-xs"
                                            >
                                                Rimuovi
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <Label className="text-slate-300">Nome azienda *</Label>
                                    <Input
                                        required
                                        value={formModal.nome}
                                        onChange={(e) => setFormModal((p) => ({ ...p, nome: e.target.value }))}
                                        placeholder="Es. Edilizia Rossi Srl"
                                        data-testid="admin-azienda-input-nome"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-slate-300">Partita IVA</Label>
                                    <Input
                                        value={formModal.piva}
                                        onChange={(e) => setFormModal((p) => ({ ...p, piva: e.target.value }))}
                                        placeholder="Es. 12345678901"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                                <div className="space-y-1.5 sm:col-span-2">
                                    <Label className="text-slate-300">Categorie (separate da virgola)</Label>
                                    <Input
                                        value={formModal.categorieText}
                                        onChange={(e) => setFormModal((p) => ({ ...p, categorieText: e.target.value }))}
                                        placeholder="Es. Edilizia, Idraulica, Ristrutturazioni"
                                        data-testid="admin-azienda-input-categorie"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                        {SERVICE_CATEGORIES.slice(0, 12).map((cat) => {
                                            const selected = formModal.categorieText
                                                .split(",")
                                                .map((s) => s.trim().toLowerCase())
                                                .includes(cat.toLowerCase());
                                            return (
                                                <button
                                                    key={cat}
                                                    type="button"
                                                    onClick={() => toggleCategoryChip(cat)}
                                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium border transition-colors ${
                                                        selected
                                                            ? "bg-brand/20 border-brand text-brand"
                                                            : "bg-white/5 border-white/10 text-slate-400 hover:text-white"
                                                    }`}
                                                >
                                                    + {cat}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-slate-300">Città / Zone (separate da virgola)</Label>
                                    <Input
                                        value={formModal.zoneText}
                                        onChange={(e) => setFormModal((p) => ({ ...p, zoneText: e.target.value }))}
                                        placeholder="Es. Milano, Monza, Bergamo"
                                        data-testid="admin-azienda-input-zone"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-slate-300">Indirizzo completo</Label>
                                    <Input
                                        value={formModal.indirizzo}
                                        onChange={(e) => setFormModal((p) => ({ ...p, indirizzo: e.target.value }))}
                                        placeholder="Via Roma 10, Milano"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-slate-300">Telefono</Label>
                                    <Input
                                        value={formModal.telefono}
                                        onChange={(e) => setFormModal((p) => ({ ...p, telefono: e.target.value }))}
                                        placeholder="+39 02 1234567"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-slate-300">WhatsApp</Label>
                                    <Input
                                        value={formModal.whatsapp}
                                        onChange={(e) => setFormModal((p) => ({ ...p, whatsapp: e.target.value }))}
                                        placeholder="+39 333 1234567"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-slate-300">Email</Label>
                                    <Input
                                        type="email"
                                        value={formModal.email}
                                        onChange={(e) => setFormModal((p) => ({ ...p, email: e.target.value }))}
                                        placeholder="info@azienda.it"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-slate-300">Sito web</Label>
                                    <Input
                                        value={formModal.sito}
                                        onChange={(e) => setFormModal((p) => ({ ...p, sito: e.target.value }))}
                                        placeholder="https://www.azienda.it"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-slate-300">Descrizione</Label>
                                <Textarea
                                    rows={3}
                                    value={formModal.descrizione}
                                    onChange={(e) => setFormModal((p) => ({ ...p, descrizione: e.target.value }))}
                                    placeholder="Descrizione dei servizi offerti dall'azienda…"
                                    className="bg-navy/80 border-white/10 text-white"
                                />
                            </div>

                            <div className="flex flex-wrap items-center gap-5 pt-1">
                                <label className="inline-flex items-center gap-2 text-sm text-slate-200 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={formModal.verified}
                                        onChange={(e) => setFormModal((p) => ({ ...p, verified: e.target.checked }))}
                                        className="h-4 w-4 accent-[#FF5A1F]"
                                    />
                                    Approvata / Verificata
                                </label>
                                <label className="inline-flex items-center gap-2 text-sm text-slate-200 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={formModal.suspended}
                                        onChange={(e) => setFormModal((p) => ({ ...p, suspended: e.target.checked }))}
                                        className="h-4 w-4 accent-[#FF5A1F]"
                                    />
                                    Sospesa
                                </label>
                                <label className="inline-flex items-center gap-2 text-sm text-slate-200 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={formModal.emergenze}
                                        onChange={(e) => setFormModal((p) => ({ ...p, emergenze: e.target.checked }))}
                                        className="h-4 w-4 accent-[#FF5A1F]"
                                    />
                                    Emergenze 24/7
                                </label>
                                {formModal.mode === "create" && (
                                    <label className="inline-flex items-center gap-2 text-sm text-slate-200 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={formModal.is_public}
                                            onChange={(e) => setFormModal((p) => ({ ...p, is_public: e.target.checked }))}
                                            className="h-4 w-4 accent-[#FF5A1F]"
                                        />
                                        Attiva come registrata (visibile ai match/ricerche)
                                    </label>
                                )}
                                <div className="flex items-center gap-2">
                                    <Label className="text-slate-300 text-xs">Piano:</Label>
                                    <Select
                                        value={formModal.plan}
                                        onValueChange={(v) => setFormModal((p) => ({ ...p, plan: v }))}
                                    >
                                        <SelectTrigger className="w-28 h-8 bg-navy/80 border-white/10 text-white text-xs">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent className="bg-navy-700 border-white/10 text-white">
                                            <SelectItem value="free">Free</SelectItem>
                                            <SelectItem value="pro">PRO</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            {/* Gestione Recensioni Azienda su Neon (Copia e incolla rapido) */}
                            <div
                                className="rounded-2xl border border-white/10 bg-navy/50 p-4 space-y-3"
                                data-testid="admin-azienda-reviews-section"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <Star className="h-4 w-4 text-brand" />
                                        <h3 className="font-display font-bold text-sm text-white">
                                            Recensioni dell&apos;azienda ({companyReviews.length})
                                        </h3>
                                    </div>
                                    <span className="text-[11px] text-slate-400">
                                        Salvate su Neon e visibili nella scheda azienda e sul sito
                                    </span>
                                </div>

                                <input
                                    ref={itemAvatarInputRef}
                                    type="file"
                                    accept="image/*"
                                    onChange={handleItemAvatarUpload}
                                    className="hidden"
                                />

                                {/* Lista recensioni collegate */}
                                {reviewsLoading ? (
                                    <p className="text-xs text-slate-400">Caricamento recensioni…</p>
                                ) : companyReviews.length > 0 ? (
                                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1" data-testid="admin-azienda-reviews-list">
                                        {companyReviews.map((rev) => {
                                            const busy = reviewBusyId === rev.id;
                                            return (
                                                <div
                                                    key={rev.id}
                                                    data-testid={`admin-azienda-review-item-${rev.id}`}
                                                    className="rounded-xl border border-white/10 bg-navy-800/70 p-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5"
                                                >
                                                    <div className="flex items-start gap-2.5 min-w-0">
                                                        {rev.avatar_url ? (
                                                            <img
                                                                src={rev.avatar_url}
                                                                alt={rev.author_name}
                                                                className="h-8 w-8 shrink-0 rounded-full object-cover border border-brand/30"
                                                            />
                                                        ) : (
                                                            <div className="h-8 w-8 shrink-0 rounded-full bg-brand/15 border border-brand/30 flex items-center justify-center font-display font-bold text-[10px] text-brand">
                                                                {reviewInitials(rev.author_name)}
                                                            </div>
                                                        )}
                                                        <div className="min-w-0 space-y-1">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <Stars value={rev.rating} className="h-3.5 w-3.5" />
                                                                <span className="text-xs font-bold text-white">{rev.author_name}</span>
                                                                {rev.period_label && (
                                                                    <span className="text-[11px] text-slate-400">{rev.period_label}</span>
                                                                )}
                                                                <span
                                                                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                                        rev.is_active
                                                                            ? "bg-emerald-500/15 text-emerald-400"
                                                                            : "bg-amber-500/15 text-amber-300"
                                                                    }`}
                                                                >
                                                                    {rev.is_active ? "Attiva" : "Nascosta"}
                                                                </span>
                                                                {rev.service_category && (
                                                                    <span className="text-[11px] text-brand">{rev.service_category}</span>
                                                                )}
                                                            </div>
                                                            {rev.author_meta && (
                                                                <p className="text-[11px] text-slate-400 truncate">{rev.author_meta}</p>
                                                            )}
                                                            <p className="text-xs text-slate-300 line-clamp-2">{rev.comment}</p>
                                                            {rev.positiva && (
                                                                <p className="text-[11px] text-emerald-300/90">
                                                                    Positiva: {rev.positiva}
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-1 shrink-0">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="ghost"
                                                            disabled={busy}
                                                            onClick={() => {
                                                                setItemAvatarTargetId(rev.id);
                                                                itemAvatarInputRef.current?.click();
                                                            }}
                                                            title="Carica/cambia foto profilo"
                                                            className="h-7 px-2 rounded-lg text-[11px] text-slate-300 hover:text-white hover:bg-white/10"
                                                        >
                                                            <ImagePlus className="h-3.5 w-3.5 text-brand" />
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="ghost"
                                                            disabled={busy}
                                                            onClick={() => handleToggleCompanyReview(rev)}
                                                            className="h-7 px-2 rounded-lg text-[11px] text-slate-300 hover:text-white hover:bg-white/10 gap-1"
                                                        >
                                                            {rev.is_active ? (
                                                                <>
                                                                    <EyeOff className="h-3 w-3" /> Nascondi
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Eye className="h-3 w-3 text-emerald-400" /> Mostra
                                                                </>
                                                            )}
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="ghost"
                                                            disabled={busy}
                                                            onClick={() => handleDeleteCompanyReview(rev)}
                                                            className="h-7 px-2 rounded-lg text-[11px] text-red-400 hover:text-red-300 hover:bg-red-500/10"
                                                            aria-label="Elimina recensione"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </Button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : null}

                                {/* Box rapido Copia e incolla recensioni + Foto profilo */}
                                <div className="pt-2 border-t border-white/10 space-y-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <Label className="text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5">
                                            <ClipboardPaste className="h-3.5 w-3.5 text-brand" />
                                            Copia e incolla recensioni (una o più in blocco)
                                        </Label>
                                        {parsedPreviewReviews.length > 0 && (
                                            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                                                <Sparkles className="h-3 w-3" />
                                                {parsedPreviewReviews.length}{" "}
                                                {parsedPreviewReviews.length === 1 ? "recensione estratta" : "recensioni estratte"}
                                            </span>
                                        )}
                                    </div>

                                    <Textarea
                                        rows={5}
                                        value={pastedReviewsText}
                                        onChange={(e) => setPastedReviewsText(e.target.value)}
                                        onPaste={handleClipboardImagePaste}
                                        placeholder={`Incolla qui direttamente una o più recensioni copiate (es. da Google):\n\nMario Rossi\nLocal Guide · 40 recensioni · 17 foto\n★★★★★ 6 anni fa\nPersonale qualificato e preciso.\nPositiva: Puntualità, Qualità\nServizi: Ponteggi\n\n---\n\nAnna Bianchi\n★★★★★ 2 mesi fa\nOttimo servizio!`}
                                        data-testid="admin-azienda-reviews-paste"
                                        className="bg-navy/80 border-white/10 text-white text-xs leading-relaxed"
                                    />

                                    {/* Foto profilo (avatar) associata: incolla immagine, carica file o URL */}
                                    <div
                                        onPaste={handleClipboardImagePaste}
                                        className="rounded-xl border border-white/10 bg-navy/70 p-2.5 flex flex-wrap items-center gap-2.5"
                                    >
                                        {pastedAvatarUrl ? (
                                            <img
                                                src={pastedAvatarUrl}
                                                alt="Anteprima foto profilo"
                                                className="h-9 w-9 shrink-0 rounded-full object-cover border border-brand/40"
                                            />
                                        ) : (
                                            <div className="h-9 w-9 shrink-0 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-slate-400">
                                                <ImagePlus className="h-4 w-4" />
                                            </div>
                                        )}
                                        <Input
                                            value={pastedAvatarUrl}
                                            onChange={(e) => setPastedAvatarUrl(e.target.value)}
                                            placeholder="Foto profilo (opzionale): incolla immagine/URL oppure carica file"
                                            data-testid="admin-azienda-review-avatar-url"
                                            className="flex-1 min-w-[180px] bg-navy/80 border-white/10 text-white h-8 text-xs"
                                        />
                                        <input
                                            ref={reviewAvatarInputRef}
                                            type="file"
                                            accept="image/*"
                                            onChange={handleReviewAvatarUpload}
                                            className="hidden"
                                        />
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={avatarBusy}
                                            onClick={() => reviewAvatarInputRef.current?.click()}
                                            data-testid="admin-azienda-review-avatar-upload"
                                            className="rounded-xl border-white/15 text-slate-200 hover:bg-white/5 gap-1.5 h-8 text-xs"
                                        >
                                            <ImagePlus className="h-3.5 w-3.5 text-brand" />
                                            {avatarBusy ? "Carico…" : "Carica foto/avatar"}
                                        </Button>
                                        {pastedAvatarUrl && (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                onClick={() => setPastedAvatarUrl("")}
                                                className="rounded-xl text-slate-400 hover:text-white h-8 text-xs px-2"
                                            >
                                                Rimuovi
                                            </Button>
                                        )}
                                    </div>

                                    {/* Anteprima estrazione automatica */}
                                    {parsedPreviewReviews.length > 0 && (
                                        <div
                                            className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-2.5 space-y-2 max-h-40 overflow-y-auto"
                                            data-testid="admin-azienda-reviews-preview"
                                        >
                                            {parsedPreviewReviews.map((item, idx) => (
                                                <div
                                                    key={`${item.author_name}-${idx}`}
                                                    className="flex items-start gap-2.5 text-xs border-b border-white/5 last:border-b-0 pb-2 last:pb-0"
                                                >
                                                    {item.avatar_url ? (
                                                        <img
                                                            src={item.avatar_url}
                                                            alt={item.author_name}
                                                            className="h-7 w-7 shrink-0 rounded-full object-cover border border-brand/30"
                                                        />
                                                    ) : (
                                                        <div className="h-7 w-7 shrink-0 rounded-full bg-brand/15 border border-brand/30 flex items-center justify-center font-display font-bold text-[10px] text-brand">
                                                            {reviewInitials(item.author_name)}
                                                        </div>
                                                    )}
                                                    <div className="min-w-0 flex-1 space-y-0.5">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span className="font-bold text-white">{item.author_name}</span>
                                                            <Stars value={item.rating} className="h-3 w-3" />
                                                            {item.period_label && (
                                                                <span className="text-[11px] text-slate-400">{item.period_label}</span>
                                                            )}
                                                        </div>
                                                        {item.author_meta && (
                                                            <p className="text-[11px] text-slate-400 truncate">{item.author_meta}</p>
                                                        )}
                                                        <p className="text-slate-300 line-clamp-2">{item.comment}</p>
                                                        {(item.positiva || item.service_category) && (
                                                            <p className="text-[11px] text-emerald-300/90">
                                                                {item.positiva ? `Positiva: ${item.positiva}` : ""}
                                                                {item.positiva && item.service_category ? " · " : ""}
                                                                {item.service_category ? `Servizi: ${item.service_category}` : ""}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={pastedReviewsActive}
                                                onChange={(e) => setPastedReviewsActive(e.target.checked)}
                                                data-testid="admin-azienda-review-active"
                                                className="h-3.5 w-3.5 accent-[#FF5A1F]"
                                            />
                                            Attive / visibili sul sito
                                        </label>

                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={addingReviewBusy || parsedPreviewReviews.length === 0}
                                            onClick={handleQuickImportPastedReviews}
                                            data-testid="admin-azienda-review-add-button"
                                            className="rounded-xl border-brand/40 text-brand hover:bg-brand/15 h-8 text-xs font-semibold gap-1.5"
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                            {addingReviewBusy
                                                ? "Salvataggio su Neon…"
                                                : formModal.mode === "create"
                                                  ? `Estrai e aggiungi${parsedPreviewReviews.length ? ` (${parsedPreviewReviews.length})` : ""}`
                                                  : `Salva subito su Neon${parsedPreviewReviews.length ? ` (${parsedPreviewReviews.length})` : ""}`}
                                        </Button>
                                    </div>
                                </div>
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
                                    data-testid="admin-azienda-save-button"
                                    className="rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold px-6"
                                >
                                    {saving
                                        ? "Salvataggio…"
                                        : formModal.mode === "create"
                                          ? "Crea Azienda"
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
