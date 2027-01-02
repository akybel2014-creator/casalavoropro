import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
    Building2,
    CheckCircle2,
    Clock,
    Globe,
    Link2,
    Loader2,
    RefreshCw,
    Search,
    Star,
    Trash2,
} from "lucide-react";
import { api, formatApiError, getCanonicalOrigin } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function formatDateIt(value) {
    if (!value) return "—";
    try {
        const d = new Date(value);
        if (Number.isNaN(d.getTime())) return "—";
        return d.toLocaleDateString("it-IT", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    } catch {
        return "—";
    }
}

function RatingStars({ rating }) {
    const val = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
    return (
        <span className="inline-flex items-center gap-0.5" aria-label={`${val} stelle su 5`}>
            {[1, 2, 3, 4, 5].map((n) => (
                <Star
                    key={n}
                    className={`h-3.5 w-3.5 ${
                        n <= val ? "text-brand fill-current" : "text-slate-600"
                    }`}
                />
            ))}
        </span>
    );
}

export default function AdminRecensioniPanel({
    authorized,
    adminHeaders,
    onUnauthorized,
    onCountsChanged,
}) {
    const [sourceFilter, setSourceFilter] = useState("all"); // all | company | platform
    const [statusFilter, setStatusFilter] = useState("inactive"); // inactive (In attesa) | active (Approvate) | all
    const [searchQuery, setSearchQuery] = useState("");
    const [companyItems, setCompanyItems] = useState([]);
    const [platformItems, setPlatformItems] = useState([]);
    const [companyStats, setCompanyStats] = useState({
        all_total: 0,
        active_total: 0,
        inactive_total: 0,
        average_rating: 0,
    });
    const [platformStats, setPlatformStats] = useState({
        all_total: 0,
        active_total: 0,
        inactive_total: 0,
        average_rating: 0,
    });
    const [loading, setLoading] = useState(true);
    const [busyKey, setBusyKey] = useState("");
    const [confirmDeleteKey, setConfirmDeleteKey] = useState("");

    const loadReviews = useCallback(async () => {
        if (!authorized) return;
        setLoading(true);
        try {
            const params = new URLSearchParams();
            params.set("status", statusFilter);
            params.set("limit", "200");
            if (searchQuery.trim()) {
                params.set("q", searchQuery.trim());
            }
            const qs = params.toString();
            const [companyRes, platformRes] = await Promise.all([
                api.get(`/admin/company-reviews?${qs}`, { headers: adminHeaders }),
                api.get(`/admin/platform-reviews?${qs}`, { headers: adminHeaders }),
            ]);
            const cd = companyRes?.data || {};
            const pd = platformRes?.data || {};
            setCompanyItems(Array.isArray(cd.items) ? cd.items : []);
            setPlatformItems(Array.isArray(pd.items) ? pd.items : []);
            setCompanyStats({
                all_total: Number(cd.all_total ?? 0),
                active_total: Number(cd.active_total ?? 0),
                inactive_total: Number(cd.inactive_total ?? 0),
                average_rating: Number(cd.average_rating ?? 0),
            });
            setPlatformStats({
                all_total: Number(pd.all_total ?? 0),
                active_total: Number(pd.active_total ?? 0),
                inactive_total: Number(pd.inactive_total ?? 0),
                average_rating: Number(pd.average_rating ?? 0),
            });
        } catch (err) {
            if (onUnauthorized?.(err)) return;
            toast.error(formatApiError(err));
        } finally {
            setLoading(false);
        }
    }, [authorized, adminHeaders, statusFilter, searchQuery, onUnauthorized]);

    useEffect(() => {
        loadReviews();
    }, [loadReviews]);

    const combinedItems = useMemo(() => {
        const list = [];
        if (sourceFilter === "all" || sourceFilter === "company") {
            for (const item of companyItems) {
                list.push({ ...item, _type: "company" });
            }
        }
        if (sourceFilter === "all" || sourceFilter === "platform") {
            for (const item of platformItems) {
                list.push({ ...item, _type: "platform" });
            }
        }
        return list.sort((a, b) =>
            String(b.created_at || "").localeCompare(String(a.created_at || ""))
        );
    }, [companyItems, platformItems, sourceFilter]);

    const totalPending = companyStats.inactive_total + platformStats.inactive_total;
    const totalApproved = companyStats.active_total + platformStats.active_total;
    const totalAll = companyStats.all_total + platformStats.all_total;

    const handleToggleActive = async (item, nextActive) => {
        const key = `${item._type}:${item.id}`;
        setBusyKey(key);
        setConfirmDeleteKey("");
        const endpoint =
            item._type === "company"
                ? `/admin/company-reviews/${encodeURIComponent(item.id)}`
                : `/admin/platform-reviews/${encodeURIComponent(item.id)}`;
        try {
            await api.patch(endpoint, { is_active: Boolean(nextActive) }, { headers: adminHeaders });
            toast.success(
                nextActive
                    ? "Recensione approvata e resa pubblica."
                    : "Recensione spostata in attesa e nascosta dal sito."
            );
            await loadReviews();
            onCountsChanged?.();
        } catch (err) {
            if (onUnauthorized?.(err)) return;
            toast.error(formatApiError(err));
        } finally {
            setBusyKey("");
        }
    };

    const handleDelete = async (item) => {
        const key = `${item._type}:${item.id}`;
        setBusyKey(key);
        const endpoint =
            item._type === "company"
                ? `/admin/company-reviews/${encodeURIComponent(item.id)}`
                : `/admin/platform-reviews/${encodeURIComponent(item.id)}`;
        try {
            await api.delete(endpoint, { headers: adminHeaders });
            setConfirmDeleteKey("");
            toast.success("Recensione eliminata.");
            await loadReviews();
            onCountsChanged?.();
        } catch (err) {
            if (onUnauthorized?.(err)) return;
            toast.error(formatApiError(err));
        } finally {
            setBusyKey("");
        }
    };

    const handleCopyCompanyPlatformReviewLink = async () => {
        const url = `${getCanonicalOrigin()}/recensione-piattaforma?ruolo=azienda`;
        try {
            if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(url);
            } else if (typeof document !== "undefined") {
                const ta = document.createElement("textarea");
                ta.value = url;
                ta.setAttribute("readonly", "");
                ta.style.position = "fixed";
                ta.style.opacity = "0";
                document.body.appendChild(ta);
                ta.select();
                document.execCommand("copy");
                document.body.removeChild(ta);
            }
            toast.success("Link recensione piattaforma copiato.");
        } catch {
            toast.error("Impossibile copiarlo automaticamente. URL: " + url);
        }
    };

    return (
        <div className="space-y-5" data-testid="admin-recensioni-panel">
            {/* Riepilogo contatori */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-brand/35 bg-navy-700/75 p-4">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-brand font-semibold">
                        In attesa
                    </p>
                    <p className="mt-1 font-display font-black text-2xl text-white" data-testid="admin-recensioni-pending-count">
                        {totalPending}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                        Aziende: {companyStats.inactive_total} · Piattaforma: {platformStats.inactive_total}
                    </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-navy-700/75 p-4">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-slate-300 font-semibold">
                        Approvate
                    </p>
                    <p className="mt-1 font-display font-black text-2xl text-white" data-testid="admin-recensioni-approved-count">
                        {totalApproved}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                        Aziende: {companyStats.active_total} · Piattaforma: {platformStats.active_total}
                    </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-navy-700/75 p-4">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-slate-300 font-semibold">
                        Totale
                    </p>
                    <p className="mt-1 font-display font-black text-2xl text-white">
                        {totalAll}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                        Aziende: {companyStats.all_total} · Piattaforma: {platformStats.all_total}
                    </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-navy-700/75 p-4">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-slate-300 font-semibold">
                        Media approvate
                    </p>
                    <div className="mt-1 flex items-baseline gap-2">
                        <span className="font-display font-black text-2xl text-white">
                            {companyStats.average_rating > 0 ? companyStats.average_rating.toFixed(1) : "—"}
                        </span>
                        <span className="text-xs text-slate-400">
                            Aziende · {platformStats.average_rating > 0 ? `${platformStats.average_rating.toFixed(1)} Piattaforma` : "— Piattaforma"}
                        </span>
                    </div>
                </div>
            </div>

            {/* Filtri */}
            <div className="rounded-2xl border border-white/10 bg-navy-700/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2" data-testid="admin-recensioni-status-filters">
                        {[
                            { id: "inactive", label: `In attesa (${totalPending})`, icon: Clock },
                            { id: "active", label: `Approvate (${totalApproved})`, icon: CheckCircle2 },
                            { id: "all", label: `Tutte (${totalAll})`, icon: Star },
                        ].map((tab) => {
                            const Icon = tab.icon;
                            const active = statusFilter === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    data-testid={`admin-recensioni-filter-${tab.id}`}
                                    onClick={() => setStatusFilter(tab.id)}
                                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors border ${
                                        active
                                            ? "bg-brand text-white border-brand"
                                            : "bg-navy-800/70 text-slate-300 border-white/10 hover:text-white hover:border-brand/40"
                                    }`}
                                >
                                    <Icon className="h-3.5 w-3.5" />
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2" data-testid="admin-recensioni-source-filters">
                        {[
                            { id: "all", label: "Tutte le fonti" },
                            { id: "company", label: "Aziende", icon: Building2 },
                            { id: "platform", label: "Piattaforma", icon: Globe },
                        ].map((src) => {
                            const Icon = src.icon;
                            const active = sourceFilter === src.id;
                            return (
                                <button
                                    key={src.id}
                                    type="button"
                                    data-testid={`admin-recensioni-source-${src.id}`}
                                    onClick={() => setSourceFilter(src.id)}
                                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors border ${
                                        active
                                            ? "border-brand/60 bg-brand/15 text-brand"
                                            : "border-white/10 bg-navy-800/60 text-slate-300 hover:text-white"
                                    }`}
                                >
                                    {Icon && <Icon className="h-3.5 w-3.5" />}
                                    {src.label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Cerca per autore, azienda o testo…"
                            data-testid="admin-recensioni-search"
                            className="pl-9 bg-navy/80 border-white/10 text-white placeholder:text-slate-500"
                        />
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        onClick={handleCopyCompanyPlatformReviewLink}
                        data-testid="admin-recensioni-copy-platform-link"
                        className="rounded-xl border-brand/40 bg-brand/10 text-brand hover:bg-brand/20 hover:text-brand"
                    >
                        <Link2 className="h-4 w-4 mr-1.5" />
                        Copia link recensione piattaforma
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        onClick={loadReviews}
                        disabled={loading}
                        data-testid="admin-recensioni-refresh"
                        className="rounded-xl border-white/15 bg-navy-800/70 text-slate-200 hover:border-brand/40 hover:text-white"
                    >
                        <RefreshCw className={`h-4 w-4 mr-1.5 ${loading ? "animate-spin" : ""}`} />
                        Aggiorna
                    </Button>
                </div>
            </div>

            {/* Lista recensioni */}
            {loading ? (
                <div className="rounded-2xl border border-white/10 bg-navy-700/60 p-10 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-brand mx-auto" />
                    <p className="mt-3 text-sm text-slate-300">Caricamento recensioni…</p>
                </div>
            ) : combinedItems.length === 0 ? (
                <div
                    className="rounded-2xl border border-white/10 bg-navy-700/60 p-10 text-center"
                    data-testid="admin-recensioni-empty"
                >
                    <p className="text-sm font-semibold text-white">Nessuna recensione trovata</p>
                    <p className="mt-1 text-xs text-slate-400">
                        {statusFilter === "inactive"
                            ? "Non ci sono recensioni in attesa di approvazione."
                            : "Prova a cambiare filtro o ricerca."}
                    </p>
                </div>
            ) : (
                <div className="space-y-3" data-testid="admin-recensioni-list">
                    {combinedItems.map((item) => {
                        const key = `${item._type}:${item.id}`;
                        const isBusy = busyKey === key;
                        const isApproved = item.is_active === true;
                        const isConfirmingDelete = confirmDeleteKey === key;
                        const isCompany = item._type === "company";

                        return (
                            <article
                                key={key}
                                data-testid={`admin-recensione-item-${item._type}-${item.id}`}
                                className={`rounded-2xl border p-4 sm:p-5 transition-colors bg-navy-700/75 ${
                                    isApproved ? "border-white/10" : "border-brand/40"
                                }`}
                            >
                                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                                    <div className="min-w-0 flex-1 space-y-2">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-navy-800/80 px-2 py-0.5 text-[11px] font-semibold text-slate-200">
                                                {isCompany ? (
                                                    <Building2 className="h-3 w-3 text-brand" />
                                                ) : (
                                                    <Globe className="h-3 w-3 text-brand" />
                                                )}
                                                {isCompany ? "Azienda" : "Piattaforma"}
                                            </span>
                                            {!isCompany && (
                                                <span
                                                    data-testid={`admin-recensione-role-${item.id}`}
                                                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                                        String(item.user_role || "").trim().toLowerCase() === "azienda" ||
                                                        String(item.user_role || "").trim().toLowerCase() === "company"
                                                            ? "border-brand/40 bg-brand/15 text-brand"
                                                            : "border-white/15 bg-white/5 text-slate-200"
                                                    }`}
                                                >
                                                    {String(item.user_role || "").trim().toLowerCase() === "azienda" ||
                                                    String(item.user_role || "").trim().toLowerCase() === "company"
                                                        ? "Azienda"
                                                        : "Privato iscritto"}
                                                </span>
                                            )}
                                            <span
                                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                                    isApproved
                                                        ? "border-white/15 bg-white/10 text-slate-100"
                                                        : "border-brand/40 bg-brand/15 text-brand"
                                                }`}
                                            >
                                                {isApproved ? (
                                                    <CheckCircle2 className="h-3 w-3" />
                                                ) : (
                                                    <Clock className="h-3 w-3" />
                                                )}
                                                {isApproved ? "Approvata" : "In attesa"}
                                            </span>
                                            <RatingStars rating={item.rating} />
                                            <span className="text-[11px] text-slate-400">
                                                {formatDateIt(item.created_at)}
                                            </span>
                                        </div>

                                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                            <p className="text-sm font-bold text-white">
                                                {item.author_name || "Anonimo"}
                                            </p>
                                            {isCompany && item.azienda_nome && (
                                                <p className="text-xs text-slate-300">
                                                    su <strong className="text-brand">{item.azienda_nome}</strong>
                                                </p>
                                            )}
                                            {!isCompany && item.author_label && (
                                                <p className="text-xs text-slate-400">{item.author_label}</p>
                                            )}
                                            {isCompany && item.author_meta && (
                                                <p className="text-xs text-slate-400">· {item.author_meta}</p>
                                            )}
                                        </div>

                                        <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">
                                            {item.comment}
                                        </p>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        {isApproved ? (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                disabled={isBusy}
                                                onClick={() => handleToggleActive(item, false)}
                                                data-testid={`admin-recensione-hide-${item.id}`}
                                                className="rounded-xl border-white/15 bg-navy-800/80 text-slate-200 hover:border-brand/50 hover:text-brand"
                                            >
                                                {isBusy ? (
                                                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                                                ) : (
                                                    <Clock className="h-3.5 w-3.5 mr-1.5" />
                                                )}
                                                Metti in attesa
                                            </Button>
                                        ) : (
                                            <Button
                                                type="button"
                                                size="sm"
                                                disabled={isBusy}
                                                onClick={() => handleToggleActive(item, true)}
                                                data-testid={`admin-recensione-approve-${item.id}`}
                                                className="rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold"
                                            >
                                                {isBusy ? (
                                                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                                                ) : (
                                                    <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                                                )}
                                                Approva
                                            </Button>
                                        )}

                                        {isConfirmingDelete ? (
                                            <div className="inline-flex items-center gap-1.5">
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    disabled={isBusy}
                                                    onClick={() => handleDelete(item)}
                                                    data-testid={`admin-recensione-confirm-delete-${item.id}`}
                                                    className="rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold"
                                                >
                                                    Conferma
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={isBusy}
                                                    onClick={() => setConfirmDeleteKey("")}
                                                    className="rounded-xl border-white/15 text-slate-300"
                                                >
                                                    Annulla
                                                </Button>
                                            </div>
                                        ) : (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                disabled={isBusy}
                                                onClick={() => setConfirmDeleteKey(key)}
                                                data-testid={`admin-recensione-delete-${item.id}`}
                                                className="rounded-xl border-white/15 bg-navy-800/80 text-slate-300 hover:border-red-500/40 hover:text-red-300"
                                            >
                                                <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                                                Elimina
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
