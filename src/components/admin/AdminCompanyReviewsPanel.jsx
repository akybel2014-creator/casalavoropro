import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
    Calendar,
    CheckCircle2,
    Eye,
    EyeOff,
    MapPin,
    MessageSquarePlus,
    Pencil,
    RefreshCw,
    Search,
    Star,
    Tag,
    Trash2,
    User,
    X,
} from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { Stars, StarInput } from "@/components/StarRating";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const CATEGORY_SUGGESTIONS = [
    "Idraulico",
    "Muratore / Edilizia",
    "Elettricista",
    "Ristrutturazioni",
    "Termoidraulica",
    "Imbianchino",
    "Giardiniere",
    "Noleggio attrezzature",
];

function todayDateInput() {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
}

function toDateInputValue(isoStr) {
    if (!isoStr) return todayDateInput();
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return todayDateInput();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
}

function formatDateIt(isoStr) {
    if (!isoStr) return "—";
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("it-IT", { day: "2-digit", month: "short", year: "numeric" });
}

function emptyCreateForm() {
    return {
        author_name: "",
        rating: 5,
        comment: "",
        created_at: todayDateInput(),
        location: "",
        service_category: "",
        is_active: true,
    };
}

export default function AdminCompanyReviewsPanel({ authorized, adminHeaders, onUnauthorized, onCountsChanged }) {
    const [reviews, setReviews] = useState([]);
    const [counts, setCounts] = useState({
        all_total: 0,
        active_total: 0,
        inactive_total: 0,
        average_rating: 0,
    });
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");

    const [form, setForm] = useState(emptyCreateForm);
    const [creating, setCreating] = useState(false);

    const [editModal, setEditModal] = useState(null);
    const [savingEdit, setSavingEdit] = useState(false);
    const [actionBusyId, setActionBusyId] = useState(null);
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [deletingId, setDeletingId] = useState(null);

    const loadReviews = useCallback(
        async (searchVal = search, statusVal = statusFilter) => {
            if (!authorized) return;
            setLoading(true);
            try {
                const params = new URLSearchParams();
                if (searchVal.trim()) params.set("q", searchVal.trim());
                params.set("status", statusVal);
                params.set("limit", "100");
                const { data } = await api.get(`/admin/company-reviews?${params.toString()}`, {
                    headers: adminHeaders(),
                });
                setReviews(Array.isArray(data?.items) ? data.items : []);
                setCounts({
                    all_total: Number(data?.all_total ?? 0),
                    active_total: Number(data?.active_total ?? 0),
                    inactive_total: Number(data?.inactive_total ?? 0),
                    average_rating: Number(data?.average_rating ?? 0),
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
        [authorized, adminHeaders, onUnauthorized, search, statusFilter]
    );

    useEffect(() => {
        if (authorized) {
            loadReviews(search, statusFilter);
        }
    }, [authorized, statusFilter, loadReviews]);

    const handleCreate = async (e) => {
        e.preventDefault();
        if (form.author_name.trim().length < 2) {
            toast.error("Inserisci il nome del cliente o autore (minimo 2 caratteri).");
            return;
        }
        if (form.comment.trim().length < 3) {
            toast.error("Inserisci il testo della recensione.");
            return;
        }
        if (!form.rating || form.rating < 1 || form.rating > 5) {
            toast.error("Seleziona una valutazione da 1 a 5 stelle.");
            return;
        }

        setCreating(true);
        try {
            const payload = {
                author_name: form.author_name.trim(),
                rating: Number(form.rating),
                comment: form.comment.trim(),
                created_at: form.created_at || todayDateInput(),
                location: form.location.trim() || null,
                service_category: form.service_category.trim() || null,
                is_active: Boolean(form.is_active),
            };
            await api.post("/admin/company-reviews", payload, { headers: adminHeaders() });
            toast.success("Recensione salvata su Neon.");
            setForm(emptyCreateForm());
            await Promise.all([loadReviews(search, statusFilter), onCountsChanged?.()]);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setCreating(false);
        }
    };

    const handleToggleActive = async (item) => {
        setActionBusyId(item.id);
        try {
            const nextActive = !item.is_active;
            await api.patch(
                `/admin/company-reviews/${encodeURIComponent(item.id)}`,
                { is_active: nextActive },
                { headers: adminHeaders() }
            );
            toast.success(nextActive ? "Recensione attivata e visibile sul sito." : "Recensione nascosta dal sito.");
            await Promise.all([loadReviews(search, statusFilter), onCountsChanged?.()]);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setActionBusyId(null);
        }
    };

    const handleSaveEdit = async (e) => {
        e.preventDefault();
        if (!editModal) return;
        if (editModal.author_name.trim().length < 2) {
            toast.error("Il nome dell'autore è obbligatorio.");
            return;
        }
        if (editModal.comment.trim().length < 3) {
            toast.error("Il testo della recensione è obbligatorio.");
            return;
        }

        setSavingEdit(true);
        try {
            await api.patch(
                `/admin/company-reviews/${encodeURIComponent(editModal.id)}`,
                {
                    author_name: editModal.author_name.trim(),
                    rating: Number(editModal.rating),
                    comment: editModal.comment.trim(),
                    created_at: editModal.created_at || todayDateInput(),
                    location: editModal.location.trim() || null,
                    service_category: editModal.service_category.trim() || null,
                    is_active: Boolean(editModal.is_active),
                },
                { headers: adminHeaders() }
            );
            toast.success("Recensione aggiornata.");
            setEditModal(null);
            await Promise.all([loadReviews(search, statusFilter), onCountsChanged?.()]);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setSavingEdit(false);
        }
    };

    const handleDelete = async (id) => {
        setDeletingId(id);
        try {
            await api.delete(`/admin/company-reviews/${encodeURIComponent(id)}`, {
                headers: adminHeaders(),
            });
            toast.success("Recensione eliminata da Neon.");
            setConfirmDeleteId(null);
            await Promise.all([loadReviews(search, statusFilter), onCountsChanged?.()]);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setDeletingId(null);
        }
    };

    return (
        <div className="space-y-6" data-testid="admin-company-reviews-panel">
            {/* Riepilogo KPI */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-white/10 bg-navy-700/60 p-4">
                    <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
                        Totale recensioni
                    </p>
                    <p className="mt-1 font-display font-black text-2xl text-white">
                        {counts.all_total.toLocaleString("it-IT")}
                    </p>
                </div>
                <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                    <p className="text-[11px] uppercase tracking-wider font-semibold text-emerald-300">
                        Attive / Visibili
                    </p>
                    <p className="mt-1 font-display font-black text-2xl text-white">
                        {counts.active_total.toLocaleString("it-IT")}
                    </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-navy-700/60 p-4">
                    <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
                        Disattivate
                    </p>
                    <p className="mt-1 font-display font-black text-2xl text-slate-300">
                        {counts.inactive_total.toLocaleString("it-IT")}
                    </p>
                </div>
                <div className="rounded-2xl border border-brand/25 bg-brand/5 p-4">
                    <p className="text-[11px] uppercase tracking-wider font-semibold text-brand">
                        Media voti attivi
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                        <span className="font-display font-black text-2xl text-white">
                            {counts.average_rating > 0 ? counts.average_rating.toFixed(1) : "—"}
                        </span>
                        {counts.average_rating > 0 && (
                            <Stars value={Math.round(counts.average_rating)} className="h-4 w-4" />
                        )}
                    </div>
                </div>
            </div>

            {/* Modulo inserimento recensione */}
            <form
                onSubmit={handleCreate}
                data-testid="admin-review-create-form"
                className="rounded-3xl border border-white/10 bg-navy-700/60 p-5 sm:p-7 space-y-5"
            >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                    <div className="flex items-center gap-2.5">
                        <div className="h-10 w-10 rounded-xl bg-brand/15 border border-brand/30 flex items-center justify-center text-brand">
                            <MessageSquarePlus className="h-5 w-5" />
                        </div>
                        <div>
                            <h2 className="font-display font-bold text-lg text-white">
                                Nuova recensione dell&apos;azienda
                            </h2>
                            <p className="text-xs text-slate-400">
                                Inserisci una recensione verificata: verrà salvata nella tabella{" "}
                                <code className="text-slate-300">company_reviews</code> su Neon.
                            </p>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="rev-author" className="text-slate-300 flex items-center gap-1.5">
                            <User className="h-3.5 w-3.5 text-brand" /> Nome autore / cliente *
                        </Label>
                        <Input
                            id="rev-author"
                            required
                            value={form.author_name}
                            onChange={(e) => setForm((p) => ({ ...p, author_name: e.target.value }))}
                            placeholder="Es. Marco Bellini"
                            data-testid="review-author-input"
                            className="bg-navy/80 border-white/10 text-white placeholder:text-slate-500"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label className="text-slate-300 flex items-center gap-1.5">
                            <Star className="h-3.5 w-3.5 text-brand" /> Valutazione (1–5 stelle) *
                        </Label>
                        <div className="flex items-center justify-between rounded-xl bg-navy/80 border border-white/10 px-3 py-1.5">
                            <StarInput
                                value={form.rating}
                                onChange={(v) => setForm((p) => ({ ...p, rating: v }))}
                                testPrefix="admin-review"
                            />
                            <span className="text-xs font-semibold text-brand-amber">{form.rating} / 5</span>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="rev-date" className="text-slate-300 flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-brand" /> Data (opzionale)
                        </Label>
                        <Input
                            id="rev-date"
                            type="date"
                            value={form.created_at}
                            onChange={(e) => setForm((p) => ({ ...p, created_at: e.target.value }))}
                            data-testid="review-date-input"
                            className="bg-navy/80 border-white/10 text-white"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="rev-location" className="text-slate-300 flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-brand" /> Città / Provincia (opzionale)
                        </Label>
                        <Input
                            id="rev-location"
                            value={form.location}
                            onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                            placeholder="Es. Milano (MI)"
                            data-testid="review-location-input"
                            className="bg-navy/80 border-white/10 text-white placeholder:text-slate-500"
                        />
                    </div>

                    <div className="space-y-2 md:col-span-2">
                        <Label htmlFor="rev-category" className="text-slate-300 flex items-center gap-1.5">
                            <Tag className="h-3.5 w-3.5 text-brand" /> Categoria o servizio collegato (opzionale)
                        </Label>
                        <Input
                            id="rev-category"
                            value={form.service_category}
                            onChange={(e) => setForm((p) => ({ ...p, service_category: e.target.value }))}
                            placeholder="Es. Idraulico, Muratore, Ristrutturazioni…"
                            data-testid="review-category-input"
                            className="bg-navy/80 border-white/10 text-white placeholder:text-slate-500"
                        />
                        <div className="flex flex-wrap gap-1.5 pt-1">
                            {CATEGORY_SUGGESTIONS.map((cat) => {
                                const selected = form.service_category.trim().toLowerCase() === cat.toLowerCase();
                                return (
                                    <button
                                        key={cat}
                                        type="button"
                                        onClick={() =>
                                            setForm((p) => ({
                                                ...p,
                                                service_category: selected ? "" : cat,
                                            }))
                                        }
                                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium border transition-colors ${
                                            selected
                                                ? "bg-brand text-white border-brand"
                                                : "bg-navy/70 text-slate-300 border-white/10 hover:border-brand/50 hover:text-white"
                                        }`}
                                    >
                                        + {cat}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>

                <div className="space-y-2">
                    <Label htmlFor="rev-comment" className="text-slate-300">
                        Testo della recensione *
                    </Label>
                    <Textarea
                        id="rev-comment"
                        required
                        rows={3}
                        value={form.comment}
                        onChange={(e) => setForm((p) => ({ ...p, comment: e.target.value }))}
                        placeholder="Scrivi il feedback del cliente sull'esperienza, puntualità, qualità del lavoro o del servizio…"
                        data-testid="review-comment-input"
                        className="bg-navy/80 border-white/10 text-white placeholder:text-slate-500"
                    />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none text-sm text-slate-200">
                        <input
                            type="checkbox"
                            checked={form.is_active}
                            onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                            data-testid="review-active-checkbox"
                            className="h-4 w-4 accent-[#FF5A1F] rounded"
                        />
                        <span>Attiva e visibile subito sul sito</span>
                    </label>

                    <div className="flex items-center gap-2.5">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setForm(emptyCreateForm())}
                            className="rounded-xl border-white/15 text-slate-300 hover:bg-white/5"
                        >
                            Svuota campi
                        </Button>
                        <Button
                            type="submit"
                            disabled={creating}
                            data-testid="review-submit-button"
                            className="rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold shadow-lg shadow-orange-500/20"
                        >
                            {creating ? "Salvataggio…" : "Salva recensione"}
                        </Button>
                    </div>
                </div>
            </form>

            {/* Lista / Tabella recensioni salvate */}
            <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-5 sm:p-6 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                        <h3 className="font-display font-bold text-lg text-white">
                            Recensioni salvate su Neon ({reviews.length})
                        </h3>
                        <p className="text-xs text-slate-400">
                            Attiva, disattiva, modifica o elimina le recensioni mostrate pubblicamente su CasaLavoroPRO.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <div className="relative flex-1 min-w-[200px]">
                            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <Input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                        e.preventDefault();
                                        loadReviews(search, statusFilter);
                                    }
                                }}
                                placeholder="Cerca autore, città, testo…"
                                className="pl-8 bg-navy/80 border-white/10 text-white text-xs h-9"
                            />
                        </div>

                        <Select value={statusFilter} onValueChange={setStatusFilter}>
                            <SelectTrigger className="w-36 bg-navy/80 border-white/10 text-white text-xs h-9">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="bg-navy-700 border-white/10 text-white">
                                <SelectItem value="all">Tutte</SelectItem>
                                <SelectItem value="active">Solo attive</SelectItem>
                                <SelectItem value="inactive">Solo nascoste</SelectItem>
                            </SelectContent>
                        </Select>

                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => loadReviews(search, statusFilter)}
                            className="h-9 rounded-xl border-white/15 text-slate-200 hover:bg-white/5 gap-1.5"
                        >
                            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                            Aggiorna
                        </Button>
                    </div>
                </div>

                {loading && reviews.length === 0 ? (
                    <p className="text-sm text-slate-400 py-8 text-center">Caricamento recensioni in corso…</p>
                ) : reviews.length === 0 ? (
                    <div className="rounded-2xl border border-white/10 bg-navy/50 p-8 text-center">
                        <Star className="h-8 w-8 text-slate-600 mx-auto mb-2" />
                        <p className="text-sm font-semibold text-white">Nessuna recensione trovata</p>
                        <p className="text-xs text-slate-400 mt-1">
                            Usa il modulo sopra per inserire la prima recensione aziendale su Neon.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs" data-testid="admin-reviews-table">
                            <thead>
                                <tr className="border-b border-white/10 text-slate-400">
                                    <th className="py-3 px-3 font-semibold">Cliente &amp; Data</th>
                                    <th className="py-3 px-3 font-semibold">Valutazione</th>
                                    <th className="py-3 px-3 font-semibold">Servizio</th>
                                    <th className="py-3 px-3 font-semibold min-w-[260px]">Recensione</th>
                                    <th className="py-3 px-3 font-semibold">Stato</th>
                                    <th className="py-3 px-3 font-semibold text-right">Azioni</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {reviews.map((rev) => (
                                    <tr key={rev.id} className="hover:bg-white/[0.02]" data-testid={`admin-review-row-${rev.id}`}>
                                        <td className="py-3.5 px-3 align-top">
                                            <p className="font-semibold text-white text-sm">{rev.author_name}</p>
                                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                                                {rev.location && (
                                                    <span className="inline-flex items-center gap-1">
                                                        <MapPin className="h-3 w-3 text-brand" /> {rev.location}
                                                    </span>
                                                )}
                                                <span>{formatDateIt(rev.created_at)}</span>
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-3 align-top whitespace-nowrap">
                                            <div className="flex items-center gap-1.5">
                                                <Stars value={rev.rating} className="h-3.5 w-3.5" />
                                                <span className="font-semibold text-slate-200">{rev.rating}/5</span>
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-3 align-top">
                                            {rev.service_category ? (
                                                <span className="inline-block rounded-full bg-brand/15 border border-brand/30 px-2.5 py-0.5 text-[11px] text-brand font-medium">
                                                    {rev.service_category}
                                                </span>
                                            ) : (
                                                <span className="text-slate-500">—</span>
                                            )}
                                        </td>
                                        <td className="py-3.5 px-3 align-top">
                                            <p className="text-slate-200 leading-relaxed max-w-md">{rev.comment}</p>
                                        </td>
                                        <td className="py-3.5 px-3 align-top whitespace-nowrap">
                                            {rev.is_active ? (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                                                    <CheckCircle2 className="h-3 w-3" /> Attiva
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-white/5 border border-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-400">
                                                    <EyeOff className="h-3 w-3" /> Nascosta
                                                </span>
                                            )}
                                        </td>
                                        <td className="py-3.5 px-3 align-top text-right whitespace-nowrap">
                                            <div className="inline-flex items-center gap-1.5">
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={actionBusyId === rev.id}
                                                    onClick={() => handleToggleActive(rev)}
                                                    data-testid={`review-toggle-${rev.id}`}
                                                    className="h-8 rounded-lg border-white/15 text-slate-200 hover:bg-white/10 text-xs gap-1"
                                                    title={rev.is_active ? "Nascondi recensione" : "Attiva recensione"}
                                                >
                                                    {rev.is_active ? (
                                                        <>
                                                            <EyeOff className="h-3.5 w-3.5 text-amber-400" /> Disattiva
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Eye className="h-3.5 w-3.5 text-emerald-400" /> Attiva
                                                        </>
                                                    )}
                                                </Button>

                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() =>
                                                        setEditModal({
                                                            id: rev.id,
                                                            author_name: rev.author_name || "",
                                                            rating: rev.rating || 5,
                                                            comment: rev.comment || "",
                                                            created_at: toDateInputValue(rev.created_at),
                                                            location: rev.location || "",
                                                            service_category: rev.service_category || "",
                                                            is_active: Boolean(rev.is_active),
                                                        })
                                                    }
                                                    className="h-8 rounded-lg border-white/15 text-slate-200 hover:bg-white/10 px-2.5"
                                                    title="Modifica recensione"
                                                >
                                                    <Pencil className="h-3.5 w-3.5" />
                                                </Button>

                                                {confirmDeleteId === rev.id ? (
                                                    <div className="inline-flex items-center gap-1">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            disabled={deletingId === rev.id}
                                                            onClick={() => handleDelete(rev.id)}
                                                            data-testid={`review-confirm-delete-${rev.id}`}
                                                            className="h-8 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs px-2.5"
                                                        >
                                                            {deletingId === rev.id ? "…" : "Conferma"}
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="ghost"
                                                            onClick={() => setConfirmDeleteId(null)}
                                                            className="h-8 rounded-lg text-slate-400 hover:text-white text-xs px-2"
                                                        >
                                                            Annulla
                                                        </Button>
                                                    </div>
                                                ) : (
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => setConfirmDeleteId(rev.id)}
                                                        data-testid={`review-delete-${rev.id}`}
                                                        className="h-8 rounded-lg border-red-500/30 text-red-300 hover:bg-red-500/15 px-2.5"
                                                        title="Elimina recensione"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </Button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Modale modifica recensione */}
            {editModal && (
                <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
                    <form
                        onSubmit={handleSaveEdit}
                        className="w-full max-w-lg rounded-3xl border border-white/15 bg-navy-700 p-6 space-y-4 shadow-2xl"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="font-display font-bold text-lg text-white">Modifica recensione</h3>
                            <button
                                type="button"
                                onClick={() => setEditModal(null)}
                                className="rounded-lg p-1 text-slate-400 hover:text-white hover:bg-white/10"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <Label className="text-slate-300 text-xs">Nome autore / cliente *</Label>
                                <Input
                                    required
                                    value={editModal.author_name}
                                    onChange={(e) => setEditModal((p) => ({ ...p, author_name: e.target.value }))}
                                    className="bg-navy/80 border-white/10 text-white"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-slate-300 text-xs">Data</Label>
                                <Input
                                    type="date"
                                    value={editModal.created_at}
                                    onChange={(e) => setEditModal((p) => ({ ...p, created_at: e.target.value }))}
                                    className="bg-navy/80 border-white/10 text-white"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-slate-300 text-xs">Città / Provincia</Label>
                                <Input
                                    value={editModal.location}
                                    onChange={(e) => setEditModal((p) => ({ ...p, location: e.target.value }))}
                                    className="bg-navy/80 border-white/10 text-white"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-slate-300 text-xs">Categoria / Servizio</Label>
                                <Input
                                    value={editModal.service_category}
                                    onChange={(e) => setEditModal((p) => ({ ...p, service_category: e.target.value }))}
                                    className="bg-navy/80 border-white/10 text-white"
                                />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">Valutazione *</Label>
                            <StarInput
                                value={editModal.rating}
                                onChange={(v) => setEditModal((p) => ({ ...p, rating: v }))}
                                testPrefix="edit-review"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">Testo recensione *</Label>
                            <Textarea
                                required
                                rows={3}
                                value={editModal.comment}
                                onChange={(e) => setEditModal((p) => ({ ...p, comment: e.target.value }))}
                                className="bg-navy/80 border-white/10 text-white"
                            />
                        </div>

                        <label className="inline-flex items-center gap-2 text-sm text-slate-200 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={editModal.is_active}
                                onChange={(e) => setEditModal((p) => ({ ...p, is_active: e.target.checked }))}
                                className="h-4 w-4 accent-[#FF5A1F]"
                            />
                            Attiva e visibile pubblicamente
                        </label>

                        <div className="flex justify-end gap-2 pt-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setEditModal(null)}
                                className="rounded-xl border-white/15 text-slate-300 hover:bg-white/5"
                            >
                                Annulla
                            </Button>
                            <Button
                                type="submit"
                                disabled={savingEdit}
                                className="rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold"
                            >
                                {savingEdit ? "Salvataggio…" : "Salva modifiche"}
                            </Button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
