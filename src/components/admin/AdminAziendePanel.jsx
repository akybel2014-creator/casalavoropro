import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
    Building2,
    CheckCircle2,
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
    Trash2,
    X,
} from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { compressImageToDataUrl } from "@/lib/img";
import { AziendaAvatar } from "@/components/AziendaUi";
import { SERVICE_CATEGORIES } from "@/components/landing/CategoryGrid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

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
    const [saving, setSaving] = useState(false);
    const [logoBusy, setLogoBusy] = useState(false);
    const [actionBusyId, setActionBusyId] = useState(null);
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [deletingId, setDeletingId] = useState(null);
    const logoInputRef = useRef(null);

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

    const openCreateModal = () => {
        setFormModal(emptyCompanyForm());
    };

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

    const handleSaveModal = async (e) => {
        e.preventDefault();
        if (!formModal) return;
        if (!formModal.nome.trim()) {
            toast.error("Il nome dell'azienda è obbligatorio.");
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
                await api.post("/admin/aziende", payload, { headers: adminHeaders() });
                toast.success("Nuova azienda inserita nel database Neon.");
            } else {
                await api.put(`/admin/aziende/${encodeURIComponent(formModal.id)}`, payload, {
                    headers: adminHeaders(),
                });
                toast.success("Profilo azienda aggiornato.");
            }
            setFormModal(null);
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
