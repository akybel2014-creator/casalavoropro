import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
    AlertTriangle,
    CheckCircle2,
    Copy,
    Download,
    ExternalLink,
    Eye,
    FileJson,
    FileSpreadsheet,
    FileUp,
    Link2,
    Loader2,
    Mail,
    MapPin,
    MessageCircle,
    PauseCircle,
    Pencil,
    Phone,
    PlayCircle,
    Plus,
    RefreshCw,
    Search,
    Send,
    ShieldAlert,
    ShieldCheck,
    Trash2,
    Upload,
    UserCheck,
    Users,
    X,
} from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { buildPlatformReviewPageUrl, normalizeItalianPhoneForWhatsApp } from "@/lib/serviceCategories";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const PRIVATI_JSON_SAMPLE = JSON.stringify(
    [
        {
            nome: "Marco",
            cognome: "Rossi",
            email: "marco.rossi@example.it",
            telefono: "+39 333 1234567",
            citta: "Milano",
            provincia: "MI",
            cap: "20121",
            indirizzo: "Via Torino 15",
            note_admin: "Contatto importato",
        },
        {
            nome: "Giulia",
            cognome: "Bianchi",
            email: "giulia.bianchi@example.it",
            telefono: "+39 347 7654321",
            citta: "Vicenza",
            provincia: "VI",
            cap: "36100",
            indirizzo: "Corso Palladio 40",
        },
    ],
    null,
    2
);

const PRIVATI_CSV_SAMPLE = `nome,cognome,email,telefono,citta,provincia,cap,indirizzo,note_admin
Marco,Rossi,marco.rossi@example.it,+39 333 1234567,Milano,MI,20121,"Via Torino 15","Cliente interessato a ristrutturazione"
Giulia,Bianchi,giulia.bianchi@example.it,+39 347 7654321,Vicenza,VI,36100,"Corso Palladio 40",""`;

const PLATFORM_REVIEW_WA_TEMPLATE_KEY = "clpro_admin_platform_review_wa_template";
const DEFAULT_PLATFORM_REVIEW_WA_TEMPLATE =
    "Ciao {nome}, grazie per esserti registrato su CasaLavoroPRO. Per far crescere la nostra piattaforma gratuita, puoi lasciare una breve recensione a questo link diretto (senza login): {link}";

function readSavedPlatformReviewWaTemplate() {
    try {
        const saved = localStorage.getItem(PLATFORM_REVIEW_WA_TEMPLATE_KEY);
        return typeof saved === "string" && saved.trim() ? saved : DEFAULT_PLATFORM_REVIEW_WA_TEMPLATE;
    } catch {
        return DEFAULT_PLATFORM_REVIEW_WA_TEMPLATE;
    }
}

function getPrivatoFirstName(privato, fallbackName) {
    const rawNome = String(privato?.nome || "").trim();
    if (rawNome) return rawNome.split(/\s+/)[0];
    const full = String(privato?.full_name || fallbackName || privato?.name || "").trim();
    if (full && !full.includes("@")) return full.split(/\s+/)[0];
    return "cliente";
}

function buildPlatformReviewWhatsappMessage(templateText, { nome, link }) {
    const rawTemplate = String(templateText || "").trim() || DEFAULT_PLATFORM_REVIEW_WA_TEMPLATE;
    const safeName = String(nome || "").trim() || "cliente";
    const safeLink = String(link || "").trim();
    let msg = rawTemplate.replace(/\{nome\}/gi, safeName);
    if (safeLink) {
        if (/\{link\}/i.test(msg)) {
            msg = msg.replace(/\{link\}/gi, safeLink);
        } else if (!msg.includes(safeLink)) {
            msg = `${msg}\n${safeLink}`;
        }
    } else {
        msg = msg.replace(/\{link\}/gi, "").trim();
    }
    return msg.trim();
}

function emptyPrivatoForm() {
    return {
        mode: "create",
        id: "",
        nome: "",
        cognome: "",
        email: "",
        telefono: "",
        citta: "",
        provincia: "",
        cap: "",
        indirizzo: "",
        note_admin: "",
        password: "",
        verified: false,
        suspended: false,
    };
}

function parseCsvRowsClient(text) {
    const cleaned = String(text || "").replace(/^\uFEFF/, "").trim();
    if (!cleaned) return [];

    const firstNewline = cleaned.search(/\r?\n/);
    const headerLine = firstNewline === -1 ? cleaned : cleaned.slice(0, firstNewline);
    const commaCount = (headerLine.match(/,/g) || []).length;
    const semiCount = (headerLine.match(/;/g) || []).length;
    const tabCount = (headerLine.match(/\t/g) || []).length;
    const delimiter = tabCount > semiCount && tabCount > commaCount ? "\t" : semiCount > commaCount ? ";" : ",";

    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < cleaned.length; i++) {
        const ch = cleaned[i];
        const next = cleaned[i + 1];
        if (inQuotes) {
            if (ch === '"' && next === '"') {
                field += '"';
                i++;
            } else if (ch === '"') {
                inQuotes = false;
            } else {
                field += ch;
            }
        } else if (ch === '"') {
            inQuotes = true;
        } else if (ch === delimiter) {
            row.push(field.trim());
            field = "";
        } else if (ch === "\n") {
            row.push(field.trim());
            if (row.some((cell) => cell !== "")) rows.push(row);
            row = [];
            field = "";
        } else if (ch !== "\r") {
            field += ch;
        }
    }
    row.push(field.trim());
    if (row.some((cell) => cell !== "")) rows.push(row);

    if (rows.length < 2) return [];
    const headers = rows[0].map((h) => h.trim().toLowerCase());
    return rows.slice(1).map((cols) => {
        const obj = {};
        headers.forEach((h, idx) => {
            if (h) obj[h] = cols[idx] ?? "";
        });
        return obj;
    });
}

function parsePrivatiBulkPreview(rawText, format = "auto") {
    const trimmed = String(rawText || "").replace(/^\uFEFF/, "").trim();
    if (!trimmed) return { rows: [], error: "" };

    let list = [];
    const useJson =
        format === "json" || (format === "auto" && (trimmed.startsWith("[") || trimmed.startsWith("{")));
    try {
        if (useJson) {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed)) list = parsed;
            else if (parsed && Array.isArray(parsed.rows)) list = parsed.rows;
            else if (parsed && Array.isArray(parsed.data)) list = parsed.data;
            else if (parsed && typeof parsed === "object") list = [parsed];
        } else {
            list = parseCsvRowsClient(trimmed);
        }
    } catch {
        return { rows: [], error: "Sintassi JSON/CSV non valida. Controlla i dati inseriti." };
    }

    if (!Array.isArray(list) || list.length === 0) {
        return { rows: [], error: "Nessuna riga trovata nel testo inserito." };
    }

    const seen = new Set();
    const mapped = list.map((raw, idx) => {
        const email = String(raw?.email || "").trim().toLowerCase();
        const rawNome = String(raw?.nome || raw?.first_name || "").trim();
        const rawCognome = String(raw?.cognome || raw?.last_name || "").trim();
        const rawFull = String(raw?.full_name || raw?.name || "").trim();
        const parts = rawFull ? rawFull.split(/\s+/).filter(Boolean) : [];
        const nome = rawNome || parts[0] || "";
        const cognome = rawCognome || (parts.length > 1 ? parts.slice(1).join(" ") : "");
        const fullName = `${nome} ${cognome}`.trim() || rawFull;

        let err = "";
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            err = "Email mancante o non valida";
        } else if (seen.has(email)) {
            err = "Email duplicata nel file";
        } else if (!nome && !fullName) {
            err = "Nome mancante";
        }
        if (email) seen.add(email);

        return {
            _row: idx + 1,
            _valid: !err,
            _error: err,
            nome,
            cognome,
            full_name: fullName,
            email,
            telefono: String(raw?.telefono || raw?.phone || "").trim(),
            citta: String(raw?.citta || raw?.city || raw?.comune || "").trim(),
            provincia: String(raw?.provincia || raw?.prov || "").trim().toUpperCase().slice(0, 10),
            cap: String(raw?.cap || raw?.postal_code || "").trim(),
            indirizzo: String(raw?.indirizzo || raw?.address || "").trim(),
            note_admin: String(raw?.note_admin || raw?.note || "").trim(),
        };
    });

    return { rows: mapped, error: "" };
}

function downloadTextFile(filename, content, mimeType) {
    try {
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    } catch {
        toast.error("Download non riuscito in questo browser.");
    }
}

export default function AdminPrivatiPanel({ authorized, adminHeaders, onUnauthorized, onCountsChanged }) {
    const [items, setItems] = useState([]);
    const [total, setTotal] = useState(0);
    const [counts, setCounts] = useState({
        all_total: 0,
        verified_total: 0,
        pending_total: 0,
        suspended_total: 0,
    });
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");

    const [formModal, setFormModal] = useState(null);
    const [saving, setSaving] = useState(false);
    const [actionBusyId, setActionBusyId] = useState(null);
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [deletingId, setDeletingId] = useState(null);
    const [reviewLinkModal, setReviewLinkModal] = useState(null);
    const [reviewLinkLoading, setReviewLinkLoading] = useState(false);
    const [reviewLinkError, setReviewLinkError] = useState("");
    const [reviewLinkData, setReviewLinkData] = useState(null);
    const [reviewWaTemplate, setReviewWaTemplate] = useState(() => readSavedPlatformReviewWaTemplate());
    const [reviewEmailSending, setReviewEmailSending] = useState(false);
    const [reviewEmailSentTo, setReviewEmailSentTo] = useState("");
    const [reviewEmailError, setReviewEmailError] = useState("");

    const handleReviewWaTemplateChange = (nextVal) => {
        setReviewWaTemplate(nextVal);
        try {
            if (String(nextVal || "").trim()) {
                localStorage.setItem(PLATFORM_REVIEW_WA_TEMPLATE_KEY, nextVal);
            } else {
                localStorage.removeItem(PLATFORM_REVIEW_WA_TEMPLATE_KEY);
            }
        } catch {
            // storage non disponibile
        }
    };

    const handleResetReviewWaTemplate = () => {
        setReviewWaTemplate(DEFAULT_PLATFORM_REVIEW_WA_TEMPLATE);
        try {
            localStorage.removeItem(PLATFORM_REVIEW_WA_TEMPLATE_KEY);
        } catch {
            // storage non disponibile
        }
        toast.success("Messaggio predefinito ripristinato.");
    };

    const composedReviewWaMessage = useMemo(() => {
        const targetLink = String(reviewLinkData?.review_url || "").trim() || buildPlatformReviewPageUrl();
        return buildPlatformReviewWhatsappMessage(reviewWaTemplate, {
            nome: getPrivatoFirstName(reviewLinkModal, reviewLinkData?.author_name),
            link: targetLink,
        });
    }, [reviewWaTemplate, reviewLinkModal, reviewLinkData]);

    const composedReviewWaUrl = useMemo(() => {
        const msg = composedReviewWaMessage || `Lascia una recensione su CasaLavoroPRO: ${buildPlatformReviewPageUrl()}`;
        const rawBase = String(reviewLinkData?.whatsapp_url || "").split("?")[0].trim();
        let base = rawBase.startsWith("https://wa.me/") ? rawBase : "";
        if (!base) {
            const digits = normalizeItalianPhoneForWhatsApp(
                reviewLinkData?.recipient_phone || reviewLinkModal?.telefono || ""
            );
            base = digits ? `https://wa.me/${digits}` : "https://wa.me/";
        }
        return `${base}?text=${encodeURIComponent(msg)}`;
    }, [reviewLinkData, reviewLinkModal, composedReviewWaMessage]);

    const composedReviewMailtoUrl = useMemo(() => {
        const email = String(reviewLinkData?.recipient_email || reviewLinkModal?.email || "").trim();
        if (!email || !composedReviewWaMessage) return "";
        const subject = String(reviewLinkData?.email_subject || "Lascia una recensione su CasaLavoroPRO").trim();
        return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(composedReviewWaMessage)}`;
    }, [reviewLinkData, reviewLinkModal, composedReviewWaMessage]);

    // Bulk import inline panel
    const [importOpen, setImportOpen] = useState(false);
    const [importFormat, setImportFormat] = useState("auto");
    const [importMode, setImportMode] = useState("upsert");
    const [importRawData, setImportRawData] = useState("");
    const [importFileName, setImportFileName] = useState("");
    const [importPreviewVisible, setImportPreviewVisible] = useState(false);
    const [importBusy, setImportBusy] = useState(false);
    const [importResult, setImportResult] = useState(null);
    const importFileRef = useRef(null);

    const parsedBulk = useMemo(
        () => parsePrivatiBulkPreview(importRawData, importFormat),
        [importRawData, importFormat]
    );

    const hasRecipientPhone = useMemo(() => {
        const raw = String(reviewLinkData?.recipient_phone || reviewLinkModal?.telefono || "").trim();
        return raw.replace(/\D+/g, "").length >= 6;
    }, [reviewLinkData, reviewLinkModal]);

    const recipientEmail = useMemo(
        () => String(reviewLinkData?.recipient_email || reviewLinkModal?.email || "").trim(),
        [reviewLinkData, reviewLinkModal]
    );

    const handleCloseReviewLinkModal = () => {
        setReviewLinkModal(null);
        setReviewLinkData(null);
        setReviewLinkError("");
        setReviewEmailSending(false);
        setReviewEmailSentTo("");
        setReviewEmailError("");
    };

    const handleOpenReviewLink = async (privato) => {
        setReviewLinkModal(privato);
        setReviewLinkData(null);
        setReviewLinkError("");
        setReviewEmailSending(false);
        setReviewEmailSentTo("");
        setReviewEmailError("");
        setReviewLinkLoading(true);
        try {
            const { data } = await api.post(
                `/admin/privati/${encodeURIComponent(privato.id)}/platform-review-invite`,
                { expires_in_days: 30 },
                { headers: adminHeaders() }
            );
            setReviewLinkData(data);
        } catch (err) {
            if (err?.response?.status === 401 || err?.response?.status === 403) {
                await onUnauthorized?.(err);
            }
            const msg = formatApiError(err);
            setReviewLinkError(msg);
            toast.error(msg);
        } finally {
            setReviewLinkLoading(false);
        }
    };

    const handleSendReviewEmail = async () => {
        if (!reviewLinkModal || !reviewLinkData || !recipientEmail) return;
        setReviewEmailSending(true);
        setReviewEmailError("");
        setReviewEmailSentTo("");
        try {
            const { data } = await api.post(
                `/admin/privati/${encodeURIComponent(reviewLinkModal.id)}/platform-review-invite/email`,
                {
                    token: reviewLinkData.token,
                    subject: reviewLinkData.email_subject || "Lascia una recensione su CasaLavoroPRO",
                    message: composedReviewWaMessage,
                    expires_in_days: reviewLinkData.expires_in_days || 30,
                },
                { headers: adminHeaders() }
            );
            const sentTo = String(data?.to || recipientEmail);
            setReviewEmailSentTo(sentTo);
            toast.success(`Link recensione inviato via email a ${sentTo}.`);
        } catch (err) {
            if (err?.response?.status === 401 || err?.response?.status === 403) {
                await onUnauthorized?.(err);
            }
            const msg = formatApiError(err);
            setReviewEmailError(msg);
            toast.error(msg);
        } finally {
            setReviewEmailSending(false);
        }
    };

    const handleCopyReviewText = async (value, label) => {
        try {
            await navigator.clipboard.writeText(String(value || ""));
            toast.success(`${label} copiato negli appunti.`);
        } catch {
            toast.error("Impossibile copiare automaticamente: seleziona il testo e copialo.");
        }
    };

    const getSafeShareHref = (raw, allowedProtocols) => {
        const cleaned = String(raw || "").trim();
        if (!cleaned) return "";
        try {
            if (cleaned.startsWith("mailto:") && allowedProtocols.includes("mailto:")) {
                return cleaned;
            }
            const parsed = new URL(cleaned);
            if (allowedProtocols.includes(parsed.protocol)) {
                return parsed.toString();
            }
            return "";
        } catch {
            return "";
        }
    };

    const loadPrivati = useCallback(
        async (searchVal = search, statusVal = statusFilter) => {
            if (!authorized) return;
            setLoading(true);
            try {
                const params = new URLSearchParams();
                if (searchVal.trim()) params.set("q", searchVal.trim());
                params.set("status", statusVal);
                params.set("limit", "100");
                const { data } = await api.get(`/admin/privati?${params.toString()}`, {
                    headers: adminHeaders(),
                });
                setItems(Array.isArray(data?.items) ? data.items : []);
                setTotal(Number(data?.total ?? 0));
                setCounts({
                    all_total: Number(data?.all_total ?? 0),
                    verified_total: Number(data?.verified_total ?? 0),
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
        [authorized, adminHeaders, onUnauthorized, search, statusFilter]
    );

    useEffect(() => {
        if (authorized) {
            loadPrivati(search, statusFilter);
        }
    }, [authorized, statusFilter, loadPrivati]);

    const openCreateModal = () => {
        setFormModal(emptyPrivatoForm());
    };

    const openEditModal = (u) => {
        const isVer = Boolean(u.verified ?? u.verificato);
        const isSusp = Boolean(u.suspended) || u.attivo === false || u.active === false;
        setFormModal({
            mode: "edit",
            id: u.id,
            nome: u.nome || "",
            cognome: u.cognome || "",
            email: u.email || "",
            telefono: u.telefono || "",
            citta: u.citta || "",
            provincia: u.provincia || "",
            cap: u.cap || "",
            indirizzo: u.indirizzo || "",
            note_admin: u.note_admin || "",
            password: "",
            verified: isVer,
            suspended: isSusp,
        });
    };

    const handleSaveModal = async (e) => {
        e.preventDefault();
        if (!formModal) return;
        const cleanEmail = String(formModal.email || "").trim().toLowerCase();
        if (!cleanEmail || !cleanEmail.includes("@")) {
            toast.error("Inserisci un indirizzo email valido.");
            return;
        }
        if (!String(formModal.nome || "").trim()) {
            toast.error("Il nome è obbligatorio.");
            return;
        }

        setSaving(true);
        try {
            if (formModal.mode === "create") {
                const payload = {
                    nome: formModal.nome.trim(),
                    cognome: formModal.cognome.trim(),
                    email: cleanEmail,
                    telefono: formModal.telefono.trim(),
                    citta: formModal.citta.trim(),
                    provincia: formModal.provincia.trim().toUpperCase(),
                    cap: formModal.cap.trim(),
                    indirizzo: formModal.indirizzo.trim(),
                    note_admin: formModal.note_admin.trim(),
                };
                if (formModal.password.trim()) {
                    payload.password = formModal.password.trim();
                }
                await api.post("/admin/privati", payload, { headers: adminHeaders() });
                toast.success("Utente privato creato (Non verificato · Attivo).");
            } else {
                const payload = {
                    nome: formModal.nome.trim(),
                    cognome: formModal.cognome.trim(),
                    email: cleanEmail,
                    telefono: formModal.telefono.trim(),
                    citta: formModal.citta.trim(),
                    provincia: formModal.provincia.trim().toUpperCase(),
                    cap: formModal.cap.trim(),
                    indirizzo: formModal.indirizzo.trim(),
                    note_admin: formModal.note_admin.trim(),
                    verified: Boolean(formModal.verified),
                    verificato: Boolean(formModal.verified),
                    suspended: Boolean(formModal.suspended),
                    attivo: !Boolean(formModal.suspended),
                    active: !Boolean(formModal.suspended),
                };
                await api.put(`/admin/privati/${encodeURIComponent(formModal.id)}`, payload, {
                    headers: adminHeaders(),
                });
                toast.success("Utente privato aggiornato su Neon.");
            }
            setFormModal(null);
            await Promise.all([loadPrivati(search, statusFilter), onCountsChanged?.()]);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setSaving(false);
        }
    };

    const handleQuickUpdate = async (privato, patch, successMsg) => {
        setActionBusyId(privato.id);
        try {
            await api.put(`/admin/privati/${encodeURIComponent(privato.id)}`, patch, {
                headers: adminHeaders(),
            });
            toast.success(successMsg);
            await Promise.all([loadPrivati(search, statusFilter), onCountsChanged?.()]);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setActionBusyId(null);
        }
    };

    const handleDeletePrivato = async (id) => {
        setDeletingId(id);
        try {
            await api.delete(`/admin/privati/${encodeURIComponent(id)}`, {
                headers: adminHeaders(),
            });
            toast.success("Utente privato eliminato.");
            setConfirmDeleteId(null);
            await Promise.all([loadPrivati(search, statusFilter), onCountsChanged?.()]);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setDeletingId(null);
        }
    };

    const handleBulkFileSelect = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            setImportRawData(text);
            setImportFileName(file.name);
            setImportResult(null);
            setImportPreviewVisible(true);
            const ext = file.name.toLowerCase();
            if (ext.endsWith(".csv") || ext.endsWith(".tsv")) setImportFormat("csv");
            else if (ext.endsWith(".json")) setImportFormat("json");
            else setImportFormat("auto");
            toast.success(`File "${file.name}" caricato pronto per l'anteprima.`);
        } catch {
            toast.error("Impossibile leggere il file selezionato.");
        } finally {
            e.target.value = "";
        }
    };

    const handleBulkImportSubmit = async (e) => {
        e.preventDefault();
        if (!importRawData.trim()) {
            toast.error("Incolla o carica un file JSON/CSV prima di importare.");
            return;
        }
        setImportBusy(true);
        setImportResult(null);
        try {
            const { data } = await api.post(
                "/admin/privati/import",
                {
                    format: importFormat,
                    mode: importMode,
                    data: importRawData,
                },
                { headers: adminHeaders() }
            );
            setImportResult(data);
            const countSaved = Number(data?.imported || 0) + Number(data?.updated || 0);
            toast.success(
                `Importazione privati completata: ${data?.imported || 0} nuovi, ${data?.updated || 0} aggiornati, ${data?.skipped || 0} saltati.`
            );
            if (countSaved > 0) {
                await Promise.all([loadPrivati(search, statusFilter), onCountsChanged?.()]);
            }
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setImportBusy(false);
        }
    };

    const kpiCards = [
        { key: "all", label: "Tutti i privati", value: counts.all_total, accent: "text-white" },
        { key: "verified", label: "Verificati", value: counts.verified_total, accent: "text-emerald-400" },
        { key: "pending", label: "In attesa", value: counts.pending_total, accent: "text-amber-300" },
        { key: "suspended", label: "Sospesi", value: counts.suspended_total, accent: "text-red-400" },
    ];

    return (
        <div className="space-y-5" data-testid="admin-privati-panel">
            {/* KPI Status Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {kpiCards.map((card) => {
                    const active = statusFilter === card.key;
                    return (
                        <button
                            key={card.key}
                            type="button"
                            onClick={() => setStatusFilter(card.key)}
                            data-testid={`admin-privati-kpi-${card.key}`}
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

            {/* Filter & Search Bar + Create + Bulk Import Buttons */}
            <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div>
                        <h2 className="font-display font-bold text-lg text-white flex items-center gap-2">
                            <Users className="h-5 w-5 text-brand" />
                            Gestione Utenti Privati
                        </h2>
                        <p className="text-xs text-slate-400 mt-0.5">
                            Crea, importa in massa (CSV/JSON), verifica o sospendi gli account privati su Neon. I nuovi privati partono sempre come{" "}
                            <strong className="text-slate-200">Non verificato</strong> e <strong className="text-emerald-400">Attivo</strong>.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setImportOpen((prev) => !prev)}
                            data-testid="admin-privati-bulk-toggle"
                            className={`rounded-xl text-xs gap-1.5 ${
                                importOpen
                                    ? "border-brand bg-brand/15 text-brand"
                                    : "border-white/15 text-slate-200 hover:bg-white/10"
                            }`}
                        >
                            <Upload className="h-3.5 w-3.5" />
                            {importOpen ? "Chiudi Import Massivo" : "Import Massivo CSV / JSON"}
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => loadPrivati(search, statusFilter)}
                            className="text-xs text-slate-300 hover:text-white gap-1.5"
                        >
                            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Aggiorna
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            onClick={openCreateModal}
                            data-testid="admin-privato-create-button"
                            className="rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold gap-1.5 shadow-lg shadow-orange-500/20"
                        >
                            <Plus className="h-4 w-4" /> Nuovo Privato
                        </Button>
                    </div>
                </div>

                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        loadPrivati(search, statusFilter);
                    }}
                    className="grid grid-cols-1 md:grid-cols-12 gap-3"
                >
                    <label className="md:col-span-7 flex items-center gap-2.5 px-3 py-2 rounded-xl bg-navy/80 border border-white/10">
                        <Search className="h-4 w-4 text-brand shrink-0" />
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Cerca per nome, cognome, email, città, provincia o indirizzo…"
                            data-testid="admin-privati-search"
                            className="border-0 bg-transparent h-auto p-0 focus-visible:ring-0 text-white placeholder:text-slate-500"
                        />
                    </label>
                    <div className="md:col-span-3">
                        <Select value={statusFilter} onValueChange={setStatusFilter}>
                            <SelectTrigger
                                data-testid="admin-privati-status-select"
                                className="bg-navy/80 border-white/10 text-white"
                            >
                                <SelectValue placeholder="Tutti gli stati" />
                            </SelectTrigger>
                            <SelectContent className="bg-navy-800 border-white/15 text-white">
                                <SelectItem value="all">Tutti gli stati</SelectItem>
                                <SelectItem value="verified">Solo verificati</SelectItem>
                                <SelectItem value="pending">Non verificati (in attesa)</SelectItem>
                                <SelectItem value="suspended">Sospesi / disattivati</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <Button
                        type="submit"
                        data-testid="admin-privati-filter-submit"
                        className="md:col-span-2 rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold"
                    >
                        Filtra
                    </Button>
                </form>
            </div>

            {/* Bulk Import CSV/JSON Section */}
            {importOpen && (
                <form
                    onSubmit={handleBulkImportSubmit}
                    data-testid="admin-privati-bulk-form"
                    className="rounded-3xl border border-brand/30 bg-navy-700/70 p-5 sm:p-6 space-y-4"
                >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <h3 className="font-display font-bold text-base text-white flex items-center gap-2">
                                <FileUp className="h-4 w-4 text-brand" />
                                Import Massivo Utenti Privati (CSV / JSON)
                            </h3>
                            <p className="text-xs text-slate-400 mt-0.5">
                                Colonne supportate: <code>nome</code>, <code>cognome</code>, <code>email</code> (obbligatoria),{" "}
                                <code>telefono</code>, <code>citta</code>, <code>provincia</code>, <code>cap</code>,{" "}
                                <code>indirizzo</code>, <code>note_admin</code>. Default automatici:{" "}
                                <code>verificato = false</code>, <code>attivo = true</code>, <code>suspended = false</code>.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                    setImportFormat("json");
                                    setImportRawData(PRIVATI_JSON_SAMPLE);
                                    setImportPreviewVisible(true);
                                    setImportResult(null);
                                }}
                                data-testid="admin-privati-sample-json"
                                className="rounded-xl border-white/15 text-slate-200 hover:bg-white/10 text-xs gap-1.5"
                            >
                                <FileJson className="h-3.5 w-3.5 text-brand" /> Carica Esempio JSON
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                    setImportFormat("csv");
                                    setImportRawData(PRIVATI_CSV_SAMPLE);
                                    setImportPreviewVisible(true);
                                    setImportResult(null);
                                }}
                                data-testid="admin-privati-sample-csv"
                                className="rounded-xl border-white/15 text-slate-200 hover:bg-white/10 text-xs gap-1.5"
                            >
                                <FileSpreadsheet className="h-3.5 w-3.5 text-brand" /> Carica Esempio CSV
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                    downloadTextFile("template-privati.csv", PRIVATI_CSV_SAMPLE, "text/csv;charset=utf-8")
                                }
                                className="rounded-xl text-slate-300 hover:text-white hover:bg-white/10 text-xs gap-1"
                            >
                                <Download className="h-3.5 w-3.5" /> CSV
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                    downloadTextFile("template-privati.json", PRIVATI_JSON_SAMPLE, "application/json")
                                }
                                className="rounded-xl text-slate-300 hover:text-white hover:bg-white/10 text-xs gap-1"
                            >
                                <Download className="h-3.5 w-3.5" /> JSON
                            </Button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">Formato file / testo</Label>
                            <Select value={importFormat} onValueChange={setImportFormat}>
                                <SelectTrigger className="bg-navy/80 border-white/10 text-white text-xs">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="bg-navy-800 border-white/15 text-white">
                                    <SelectItem value="auto">Riconoscimento automatico</SelectItem>
                                    <SelectItem value="json">JSON array</SelectItem>
                                    <SelectItem value="csv">CSV (virgola / punto e virgola)</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">Gestione email duplicate</Label>
                            <Select value={importMode} onValueChange={setImportMode}>
                                <SelectTrigger
                                    data-testid="admin-privati-import-mode"
                                    className="bg-navy/80 border-white/10 text-white text-xs"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="bg-navy-800 border-white/15 text-white">
                                    <SelectItem value="upsert">Aggiorna dati anagrafici esistenti (Upsert)</SelectItem>
                                    <SelectItem value="skip">Salta email già registrate (Skip)</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">Oppure seleziona file .csv / .json</Label>
                            <input
                                ref={importFileRef}
                                type="file"
                                accept=".csv,.json,.txt"
                                onChange={handleBulkFileSelect}
                                data-testid="admin-privati-bulk-file-input"
                                className="block w-full text-xs text-slate-300 file:mr-2.5 file:rounded-xl file:border file:border-brand/40 file:bg-brand/15 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand hover:file:bg-brand/25 cursor-pointer"
                            />
                            {importFileName && (
                                <p className="text-[11px] text-emerald-400 truncate">File: {importFileName}</p>
                            )}
                        </div>
                    </div>

                    <Textarea
                        rows={6}
                        value={importRawData}
                        onChange={(e) => {
                            setImportRawData(e.target.value);
                            setImportResult(null);
                        }}
                        placeholder={`Incolla qui un array JSON o righe CSV con intestazione:\nnome,cognome,email,telefono,citta,provincia,cap,indirizzo`}
                        data-testid="admin-privati-bulk-textarea"
                        className="bg-navy/80 border-white/10 text-white font-mono text-xs"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setImportPreviewVisible((v) => !v)}
                                disabled={!importRawData.trim()}
                                data-testid="admin-privati-preview-button"
                                className="rounded-xl border-white/15 text-slate-200 hover:bg-white/10 text-xs gap-1.5"
                            >
                                <Eye className="h-3.5 w-3.5 text-brand" />
                                {importPreviewVisible ? "Nascondi Anteprima" : "Anteprima righe"}
                            </Button>
                            {importRawData.trim() && !parsedBulk.error && (
                                <span className="text-xs text-slate-300">
                                    Rilevate <strong className="text-white">{parsedBulk.rows.length}</strong> righe (
                                    <span className="text-emerald-400">
                                        {parsedBulk.rows.filter((r) => r._valid).length} valide
                                    </span>
                                    {parsedBulk.rows.some((r) => !r._valid) && (
                                        <>
                                            {" / "}
                                            <span className="text-red-400">
                                                {parsedBulk.rows.filter((r) => !r._valid).length} con errori
                                            </span>
                                        </>
                                    )}
                                    )
                                </span>
                            )}
                            {parsedBulk.error && importRawData.trim() && (
                                <span className="text-xs text-amber-300">{parsedBulk.error}</span>
                            )}
                        </div>

                        <Button
                            type="submit"
                            disabled={importBusy || !importRawData.trim()}
                            data-testid="admin-privati-bulk-submit"
                            className="rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold gap-1.5 text-xs px-5"
                        >
                            {importBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <Upload className="h-3.5 w-3.5" />
                            )}
                            {importBusy ? "Salvataggio su Neon…" : "Importa Privati su Neon"}
                        </Button>
                    </div>

                    {/* Preview Table */}
                    {importPreviewVisible && parsedBulk.rows.length > 0 && (
                        <div
                            className="rounded-2xl border border-white/10 bg-navy/80 overflow-x-auto"
                            data-testid="admin-privati-preview-table"
                        >
                            <table className="w-full text-left text-xs">
                                <thead className="border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400">
                                    <tr>
                                        <th className="px-3 py-2">#</th>
                                        <th className="px-3 py-2">Nome e Cognome</th>
                                        <th className="px-3 py-2">Email</th>
                                        <th className="px-3 py-2">Città / Prov</th>
                                        <th className="px-3 py-2">Stato iniziale</th>
                                        <th className="px-3 py-2">Validazione</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5 text-slate-200">
                                    {parsedBulk.rows.slice(0, 20).map((r) => (
                                        <tr key={r._row} className={r._valid ? "" : "bg-red-500/5"}>
                                            <td className="px-3 py-2 text-slate-400">{r._row}</td>
                                            <td className="px-3 py-2 font-medium text-white">
                                                {r.full_name || "—"}
                                            </td>
                                            <td className="px-3 py-2 font-mono text-[11px]">{r.email || "—"}</td>
                                            <td className="px-3 py-2 text-slate-300">
                                                {[r.citta, r.provincia].filter(Boolean).join(" · ") || "—"}
                                            </td>
                                            <td className="px-3 py-2">
                                                <span className="inline-block rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300 mr-1">
                                                    Non verificato
                                                </span>
                                                <span className="inline-block rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                                                    Attivo
                                                </span>
                                            </td>
                                            <td className="px-3 py-2">
                                                {r._valid ? (
                                                    <span className="text-emerald-400 font-medium">Pronto</span>
                                                ) : (
                                                    <span className="text-red-400">{r._error}</span>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            {parsedBulk.rows.length > 20 && (
                                <p className="px-3 py-2 text-[11px] text-slate-400 border-t border-white/10">
                                    Anteprima limitata alle prime 20 righe su {parsedBulk.rows.length}.
                                </p>
                            )}
                        </div>
                    )}

                    {/* Import Results */}
                    {importResult && (
                        <div
                            data-testid="admin-privati-import-result"
                            className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs space-y-1.5"
                        >
                            <p className="font-semibold text-emerald-300 flex items-center gap-1.5">
                                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                                Importazione completata: {importResult.imported} nuovi · {importResult.updated} aggiornati ·{" "}
                                {importResult.skipped} saltati
                            </p>
                            {Array.isArray(importResult.errors) && importResult.errors.length > 0 && (
                                <div className="mt-2 space-y-1 text-amber-200">
                                    {importResult.errors.slice(0, 8).map((errItem, idx) => (
                                        <p key={idx} className="flex items-center gap-1.5">
                                            <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                                            Riga {errItem.row} ({errItem.email || "email mancante"}): {errItem.error}
                                        </p>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </form>
            )}

            {/* Privati List Table */}
            <div className="rounded-3xl border border-white/10 bg-navy-700/60 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between text-xs text-slate-400">
                    <span>
                        {loading
                            ? "Caricamento utenti privati…"
                            : `${items.length} visualizzati su ${total.toLocaleString("it-IT")} risultati`}
                    </span>
                </div>

                {!loading && items.length === 0 ? (
                    <div className="p-10 text-center text-sm text-slate-400" data-testid="admin-privati-empty">
                        Nessun utente privato trovato con i filtri selezionati.
                    </div>
                ) : (
                    <div className="divide-y divide-white/10">
                        {items.map((privato) => {
                            const isVerified = Boolean(privato.verified ?? privato.verificato);
                            const isSuspended =
                                Boolean(privato.suspended) || privato.attivo === false || privato.active === false;
                            const isBusy = actionBusyId === privato.id;
                            const isConfirmDelete = confirmDeleteId === privato.id;
                            const isDeleting = deletingId === privato.id;
                            const displayName =
                                privato.full_name ||
                                [privato.nome, privato.cognome].filter(Boolean).join(" ") ||
                                privato.name ||
                                privato.email;
                            const locationSummary = [privato.citta, privato.provincia ? `(${privato.provincia})` : "", privato.cap]
                                .filter(Boolean)
                                .join(" ");

                            return (
                                <div
                                    key={privato.id}
                                    data-testid={`admin-privato-row-${privato.id}`}
                                    className="p-4 sm:p-5 hover:bg-white/[0.02] transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                                >
                                    <div className="space-y-1.5 min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h3 className="font-display font-bold text-white text-base truncate">
                                                {displayName}
                                            </h3>
                                            {isVerified ? (
                                                <span
                                                    data-testid={`privato-badge-verified-${privato.id}`}
                                                    className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300"
                                                >
                                                    <ShieldCheck className="h-3 w-3" /> Verificato
                                                </span>
                                            ) : (
                                                <span
                                                    data-testid={`privato-badge-pending-${privato.id}`}
                                                    className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300"
                                                >
                                                    <ShieldAlert className="h-3 w-3" /> In attesa
                                                </span>
                                            )}

                                            {isSuspended ? (
                                                <span
                                                    data-testid={`privato-badge-suspended-${privato.id}`}
                                                    className="inline-flex items-center gap-1 rounded-full bg-red-500/15 border border-red-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-red-300"
                                                >
                                                    <PauseCircle className="h-3 w-3" /> Sospeso
                                                </span>
                                            ) : (
                                                <span
                                                    data-testid={`privato-badge-active-${privato.id}`}
                                                    className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400"
                                                >
                                                    Attivo
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                                            <span className="inline-flex items-center gap-1.5 text-slate-200">
                                                <Mail className="h-3.5 w-3.5 text-brand shrink-0" />
                                                {privato.email}
                                            </span>
                                            {privato.telefono && (
                                                <span className="inline-flex items-center gap-1">
                                                    <Phone className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                                                    {privato.telefono}
                                                </span>
                                            )}
                                            {(locationSummary || privato.indirizzo) && (
                                                <span className="inline-flex items-center gap-1">
                                                    <MapPin className="h-3.5 w-3.5 text-brand shrink-0" />
                                                    {[locationSummary, privato.indirizzo].filter(Boolean).join(" · ")}
                                                </span>
                                            )}
                                        </div>

                                        {privato.note_admin && (
                                            <p className="text-[11px] text-slate-400 italic truncate max-w-2xl">
                                                Note admin: {privato.note_admin}
                                            </p>
                                        )}
                                    </div>

                                    {/* Quick actions */}
                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={isBusy}
                                            onClick={() =>
                                                handleQuickUpdate(
                                                    privato,
                                                    { verified: !isVerified, verificato: !isVerified },
                                                    !isVerified
                                                        ? `Utente "${displayName}" verificato.`
                                                        : `Verifica revocata per "${displayName}".`
                                                )
                                            }
                                            data-testid={`privato-toggle-verify-${privato.id}`}
                                            className={`rounded-xl text-xs gap-1.5 ${
                                                isVerified
                                                    ? "border-amber-500/40 text-amber-300 hover:bg-amber-500/15"
                                                    : "border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/15"
                                            }`}
                                        >
                                            {isBusy ? (
                                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                                <UserCheck className="h-3.5 w-3.5" />
                                            )}
                                            {isVerified ? "Revoca verifica" : "Verifica"}
                                        </Button>

                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={isBusy}
                                            onClick={() =>
                                                handleQuickUpdate(
                                                    privato,
                                                    {
                                                        suspended: !isSuspended,
                                                        attivo: isSuspended,
                                                        active: isSuspended,
                                                    },
                                                    isSuspended
                                                        ? `Utente "${displayName}" riattivato.`
                                                        : `Utente "${displayName}" sospeso.`
                                                )
                                            }
                                            data-testid={`privato-toggle-suspend-${privato.id}`}
                                            className={`rounded-xl text-xs gap-1.5 ${
                                                isSuspended
                                                    ? "border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/15"
                                                    : "border-red-500/40 text-red-300 hover:bg-red-500/15"
                                            }`}
                                        >
                                            {isSuspended ? (
                                                <PlayCircle className="h-3.5 w-3.5" />
                                            ) : (
                                                <PauseCircle className="h-3.5 w-3.5" />
                                            )}
                                            {isSuspended ? "Riattiva" : "Sospendi"}
                                        </Button>

                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={isSuspended}
                                            onClick={() => handleOpenReviewLink(privato)}
                                            data-testid={`privato-review-link-${privato.id}`}
                                            title={
                                                isSuspended
                                                    ? "Riattiva l'utente prima di generare un link recensione"
                                                    : !privato.telefono
                                                    ? "Genera e invia link recensione via email (nessun telefono)"
                                                    : "Genera link diretto per recensire CasaLavoroPRO"
                                            }
                                            className="rounded-xl border-brand/40 text-brand hover:bg-brand/15 text-xs gap-1.5"
                                        >
                                            <Link2 className="h-3.5 w-3.5" /> Link recensione
                                        </Button>

                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() => openEditModal(privato)}
                                            data-testid={`privato-edit-${privato.id}`}
                                            className="rounded-xl border-white/15 text-slate-200 hover:bg-white/10 text-xs gap-1.5"
                                        >
                                            <Pencil className="h-3.5 w-3.5" /> Modifica
                                        </Button>

                                        {isConfirmDelete ? (
                                            <div className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 px-2.5 py-1">
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    disabled={isDeleting}
                                                    onClick={() => handleDeletePrivato(privato.id)}
                                                    data-testid={`privato-delete-confirm-${privato.id}`}
                                                    className="h-7 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs px-2.5"
                                                >
                                                    {isDeleting ? "…" : "Conferma"}
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() => setConfirmDeleteId(null)}
                                                    className="h-7 rounded-lg text-slate-300 hover:text-white text-xs px-2"
                                                >
                                                    Annulla
                                                </Button>
                                            </div>
                                        ) : (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                onClick={() => setConfirmDeleteId(privato.id)}
                                                data-testid={`privato-delete-${privato.id}`}
                                                className="rounded-xl text-red-400 hover:text-red-300 hover:bg-red-500/10 text-xs gap-1"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" /> Elimina
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Modal Nuovo / Modifica Privato */}
            {formModal && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
                    data-testid="admin-privato-modal"
                >
                    <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl border border-white/15 bg-navy-800 p-6 sm:p-8 shadow-2xl">
                        <div className="flex items-start justify-between gap-4 mb-5">
                            <div>
                                <h3 className="font-display font-bold text-xl text-white flex items-center gap-2">
                                    <Users className="h-5 w-5 text-brand" />
                                    {formModal.mode === "create" ? "Nuovo Utente Privato" : "Modifica Utente Privato"}
                                </h3>
                                <p className="text-xs text-slate-400 mt-0.5">
                                    {formModal.mode === "create"
                                        ? "Il nuovo privato viene salvato su Neon con stato iniziale Non verificato e Attivo."
                                        : "Aggiorna anagrafica, verifica e stato account su Neon DB."}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setFormModal(null)}
                                className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <form onSubmit={handleSaveModal} className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <Label htmlFor="priv-nome" className="text-slate-300">Nome *</Label>
                                    <Input
                                        id="priv-nome"
                                        required
                                        value={formModal.nome}
                                        onChange={(e) => setFormModal((p) => ({ ...p, nome: e.target.value }))}
                                        placeholder="Es. Marco"
                                        data-testid="privato-form-nome"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="priv-cognome" className="text-slate-300">Cognome</Label>
                                    <Input
                                        id="priv-cognome"
                                        value={formModal.cognome}
                                        onChange={(e) => setFormModal((p) => ({ ...p, cognome: e.target.value }))}
                                        placeholder="Es. Rossi"
                                        data-testid="privato-form-cognome"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="priv-email" className="text-slate-300">Email *</Label>
                                    <Input
                                        id="priv-email"
                                        type="email"
                                        required
                                        value={formModal.email}
                                        onChange={(e) => setFormModal((p) => ({ ...p, email: e.target.value }))}
                                        placeholder="cliente@email.it"
                                        data-testid="privato-form-email"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="priv-telefono" className="text-slate-300">Telefono</Label>
                                    <Input
                                        id="priv-telefono"
                                        value={formModal.telefono}
                                        onChange={(e) => setFormModal((p) => ({ ...p, telefono: e.target.value }))}
                                        placeholder="+39 333 …"
                                        data-testid="privato-form-telefono"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="priv-citta" className="text-slate-300">Città</Label>
                                    <Input
                                        id="priv-citta"
                                        value={formModal.citta}
                                        onChange={(e) => setFormModal((p) => ({ ...p, citta: e.target.value }))}
                                        placeholder="Es. Milano"
                                        data-testid="privato-form-citta"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="priv-provincia" className="text-slate-300">Provincia</Label>
                                        <Input
                                            id="priv-provincia"
                                            maxLength={10}
                                            value={formModal.provincia}
                                            onChange={(e) =>
                                                setFormModal((p) => ({ ...p, provincia: e.target.value.toUpperCase() }))
                                            }
                                            placeholder="MI"
                                            data-testid="privato-form-provincia"
                                            className="bg-navy/80 border-white/10 text-white uppercase"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="priv-cap" className="text-slate-300">CAP</Label>
                                        <Input
                                            id="priv-cap"
                                            value={formModal.cap}
                                            onChange={(e) => setFormModal((p) => ({ ...p, cap: e.target.value }))}
                                            placeholder="20121"
                                            data-testid="privato-form-cap"
                                            className="bg-navy/80 border-white/10 text-white"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="priv-indirizzo" className="text-slate-300">Indirizzo</Label>
                                <Input
                                    id="priv-indirizzo"
                                    value={formModal.indirizzo}
                                    onChange={(e) => setFormModal((p) => ({ ...p, indirizzo: e.target.value }))}
                                    placeholder="Via Roma 10"
                                    data-testid="privato-form-indirizzo"
                                    className="bg-navy/80 border-white/10 text-white"
                                />
                            </div>

                            {formModal.mode === "create" && (
                                <div className="space-y-1.5">
                                    <Label htmlFor="priv-password" className="text-slate-300">
                                        Password iniziale (opzionale, min 6 caratteri)
                                    </Label>
                                    <Input
                                        id="priv-password"
                                        type="password"
                                        value={formModal.password}
                                        onChange={(e) => setFormModal((p) => ({ ...p, password: e.target.value }))}
                                        placeholder="Lascia vuoto per generare un profilo senza password attiva"
                                        data-testid="privato-form-password"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                            )}

                            <div className="space-y-1.5">
                                <Label htmlFor="priv-note" className="text-slate-300">Note Admin</Label>
                                <Textarea
                                    id="priv-note"
                                    rows={3}
                                    value={formModal.note_admin}
                                    onChange={(e) => setFormModal((p) => ({ ...p, note_admin: e.target.value }))}
                                    placeholder="Annotazioni interne riservate agli amministratori…"
                                    data-testid="privato-form-note"
                                    className="bg-navy/80 border-white/10 text-white"
                                />
                            </div>

                            {formModal.mode === "create" ? (
                                <div className="rounded-2xl border border-white/10 bg-navy/60 px-4 py-3 text-xs text-slate-300 flex flex-wrap items-center gap-2">
                                    <span>Stato iniziale garantito:</span>
                                    <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-semibold text-amber-300">
                                        Non verificato
                                    </span>
                                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-400">
                                        Attivo
                                    </span>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                    <label className="flex items-center justify-between rounded-2xl border border-white/10 bg-navy/60 px-4 py-3 cursor-pointer">
                                        <div>
                                            <p className="text-xs font-semibold text-white">Utente Verificato</p>
                                            <p className="text-[11px] text-slate-400">Mostra badge su richieste e recensioni</p>
                                        </div>
                                        <input
                                            type="checkbox"
                                            checked={Boolean(formModal.verified)}
                                            onChange={(e) =>
                                                setFormModal((p) => ({ ...p, verified: e.target.checked }))
                                            }
                                            data-testid="privato-form-verified"
                                            className="h-4 w-4 accent-emerald-500"
                                        />
                                    </label>
                                    <label className="flex items-center justify-between rounded-2xl border border-white/10 bg-navy/60 px-4 py-3 cursor-pointer">
                                        <div>
                                            <p className="text-xs font-semibold text-white">Account Sospeso</p>
                                            <p className="text-[11px] text-slate-400">Blocca accesso e nuove azioni</p>
                                        </div>
                                        <input
                                            type="checkbox"
                                            checked={Boolean(formModal.suspended)}
                                            onChange={(e) =>
                                                setFormModal((p) => ({ ...p, suspended: e.target.checked }))
                                            }
                                            data-testid="privato-form-suspended"
                                            className="h-4 w-4 accent-red-500"
                                        />
                                    </label>
                                </div>
                            )}

                            <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-white/10">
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
                                    data-testid="privato-form-submit"
                                    className="rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold px-6"
                                >
                                    {saving
                                        ? "Salvataggio…"
                                        : formModal.mode === "create"
                                          ? "Crea Utente Privato"
                                          : "Salva Modifiche"}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {reviewLinkModal && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Link recensione piattaforma"
                    onKeyDown={(e) => {
                        if (e.key === "Escape") {
                            e.stopPropagation();
                            handleCloseReviewLinkModal();
                        }
                    }}
                    data-testid="privato-review-link-modal"
                >
                    <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-white/15 bg-navy-700 p-6 shadow-2xl space-y-5">
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-brand">
                                    <Link2 className="h-3.5 w-3.5" /> Link recensione piattaforma
                                </div>
                                <h3 className="mt-1 font-display font-bold text-lg text-white">
                                    {reviewLinkModal.full_name ||
                                        [reviewLinkModal.nome, reviewLinkModal.cognome].filter(Boolean).join(" ") ||
                                        reviewLinkModal.name ||
                                        reviewLinkModal.email}
                                </h3>
                                <p className="mt-1 text-xs text-slate-400">
                                    Link diretto senza login per scrivere una recensione su CasaLavoroPRO (visibile in home page).
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={handleCloseReviewLinkModal}
                                aria-label="Chiudi modale"
                                className="rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        {reviewLinkLoading ? (
                            <div className="py-10 text-center">
                                <Loader2 className="h-7 w-7 animate-spin text-brand mx-auto" />
                                <p className="mt-3 text-xs text-slate-300">Generazione link in corso…</p>
                            </div>
                        ) : reviewLinkError ? (
                            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-200 space-y-3">
                                <p>{reviewLinkError}</p>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() => handleOpenReviewLink(reviewLinkModal)}
                                        className="rounded-xl border-red-400/40 text-red-200 hover:bg-red-500/20 text-xs gap-1.5 focus-visible:ring-2 focus-visible:ring-brand"
                                    >
                                        <RefreshCw className="h-3.5 w-3.5" /> Riprova
                                    </Button>
                                    <Button
                                        asChild
                                        size="sm"
                                        variant="outline"
                                        className="rounded-xl border-white/15 text-slate-100 hover:border-brand/50 hover:text-brand text-xs gap-1.5"
                                    >
                                        <a
                                            href={composedReviewWaUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            data-testid="privato-review-link-whatsapp-fallback"
                                        >
                                            <MessageCircle className="h-3.5 w-3.5 text-brand" />
                                            WhatsApp (link piattaforma)
                                        </a>
                                    </Button>
                                </div>
                            </div>
                        ) : reviewLinkData ? (
                            <div className="space-y-4">
                                {!hasRecipientPhone && recipientEmail && (
                                    <div className="flex items-start gap-2 rounded-xl border border-brand/30 bg-brand/10 px-3 py-2.5 text-xs text-slate-100">
                                        <Mail className="h-4 w-4 text-brand shrink-0 mt-0.5" />
                                        <span>
                                            Nessun numero di telefono registrato: puoi inviare il link direttamente via email a{" "}
                                            <strong className="text-white">{recipientEmail}</strong>.
                                        </span>
                                    </div>
                                )}

                                <div>
                                    <Label
                                        htmlFor="privato-review-wa-template"
                                        className="text-xs text-slate-200 font-semibold mb-1.5 block"
                                    >
                                        Messaggio di invito recensione (email / WhatsApp)
                                    </Label>
                                    <Textarea
                                        id="privato-review-wa-template"
                                        rows={3}
                                        value={reviewWaTemplate}
                                        onChange={(e) => handleReviewWaTemplateChange(e.target.value)}
                                        placeholder="Usa le variabili {nome} e {link} (es. Ciao {nome}, lascia una recensione su CasaLavoroPRO: {link})"
                                        data-testid="privato-review-wa-template"
                                        className="rounded-xl bg-navy border-white/15 text-xs text-white placeholder:text-slate-500 resize-y focus-visible:ring-2 focus-visible:ring-brand"
                                    />
                                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                                        <span>
                                            Variabili supportate: <code className="text-slate-200">{"{nome}"}</code>,{" "}
                                            <code className="text-slate-200">{"{link}"}</code> (se vuoto usa il default).
                                        </span>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            onClick={handleResetReviewWaTemplate}
                                            data-testid="privato-review-wa-reset"
                                            className="h-7 px-2 rounded-lg text-[11px] text-slate-300 hover:text-white hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-brand"
                                        >
                                            Ripristina default
                                        </Button>
                                    </div>
                                </div>

                                <div
                                    className="rounded-2xl border border-white/10 bg-navy/70 p-3 space-y-1.5"
                                    aria-live="polite"
                                    data-testid="privato-review-wa-preview"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                            Anteprima finale
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => handleCopyReviewText(composedReviewWaMessage, "Messaggio")}
                                            className="text-[11px] font-medium text-brand hover:underline inline-flex items-center gap-1 rounded px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                                        >
                                            <Copy className="h-3 w-3" /> Copia testo
                                        </button>
                                    </div>
                                    <p className="text-xs text-slate-200 whitespace-pre-wrap break-all leading-relaxed">
                                        {composedReviewWaMessage}
                                    </p>
                                </div>

                                <div>
                                    <Label
                                        htmlFor="privato-review-link-url"
                                        className="text-xs text-slate-300 mb-1.5 block"
                                    >
                                        Link diretto
                                    </Label>
                                    <div className="flex gap-2">
                                        <Input
                                            id="privato-review-link-url"
                                            readOnly
                                            value={reviewLinkData.review_url || ""}
                                            data-testid="privato-review-link-url"
                                            className="rounded-xl bg-navy border-white/15 text-xs text-slate-200 font-mono focus-visible:ring-2 focus-visible:ring-brand"
                                        />
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={() => handleCopyReviewText(reviewLinkData.review_url, "Link")}
                                            data-testid="privato-review-link-copy"
                                            className="rounded-xl bg-brand hover:bg-brand-dark text-white text-xs gap-1.5 shrink-0 focus-visible:ring-2 focus-visible:ring-brand"
                                        >
                                            <Copy className="h-3.5 w-3.5" /> Copia link
                                        </Button>
                                    </div>
                                    <p className="mt-1.5 text-[11px] text-slate-400">
                                        Valido per {reviewLinkData.expires_in_days || 30} giorni (utilizzo singolo).
                                    </p>
                                </div>

                                {reviewEmailSentTo && (
                                    <div
                                        className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200"
                                        data-testid="privato-review-email-sent"
                                    >
                                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                                        <span>
                                            Email inviata correttamente a <strong>{reviewEmailSentTo}</strong>.
                                        </span>
                                    </div>
                                )}

                                {reviewEmailError && (
                                    <div
                                        className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-200"
                                        data-testid="privato-review-email-error"
                                    >
                                        {reviewEmailError}{" "}
                                        <span className="text-red-100/80">
                                            Puoi comunque usare &quot;Apri client email&quot; o &quot;Copia testo&quot;.
                                        </span>
                                    </div>
                                )}

                                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                                    {recipientEmail && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            disabled={reviewEmailSending}
                                            onClick={handleSendReviewEmail}
                                            data-testid="privato-review-link-send-email"
                                            className={
                                                !hasRecipientPhone
                                                    ? "rounded-xl bg-brand hover:bg-brand-dark text-white text-xs gap-1.5 focus-visible:ring-2 focus-visible:ring-brand"
                                                    : "rounded-xl border border-brand/40 bg-brand/15 hover:bg-brand/25 text-brand text-xs gap-1.5 focus-visible:ring-2 focus-visible:ring-brand"
                                            }
                                        >
                                            {reviewEmailSending ? (
                                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                                <Send className="h-3.5 w-3.5" />
                                            )}
                                            {reviewEmailSending ? "Invio in corso..." : "Invia via email"}
                                        </Button>
                                    )}

                                    {getSafeShareHref(composedReviewMailtoUrl, ["mailto:"]) && (
                                        <Button
                                            asChild
                                            size="sm"
                                            variant="outline"
                                            className="rounded-xl border-white/15 text-slate-200 hover:bg-white/10 text-xs gap-1.5 focus-visible:ring-2 focus-visible:ring-brand"
                                        >
                                            <a
                                                href={getSafeShareHref(composedReviewMailtoUrl, ["mailto:"])}
                                                data-testid="privato-review-link-mailto"
                                            >
                                                <Mail className="h-3.5 w-3.5" /> Apri client email
                                            </a>
                                        </Button>
                                    )}

                                    {getSafeShareHref(composedReviewWaUrl, ["https:", "http:"]) && (
                                        <Button
                                            asChild
                                            size="sm"
                                            variant={hasRecipientPhone ? "default" : "outline"}
                                            className={
                                                hasRecipientPhone
                                                    ? "rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs gap-1.5 focus-visible:ring-2 focus-visible:ring-emerald-400"
                                                    : "rounded-xl border-white/15 text-slate-300 hover:bg-white/10 text-xs gap-1.5 focus-visible:ring-2 focus-visible:ring-brand"
                                            }
                                        >
                                            <a
                                                href={getSafeShareHref(composedReviewWaUrl, ["https:", "http:"])}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                data-testid="privato-review-link-whatsapp"
                                            >
                                                <MessageCircle className="h-3.5 w-3.5" />
                                                {hasRecipientPhone ? "Apri WhatsApp" : "WhatsApp (senza n.)"}
                                            </a>
                                        </Button>
                                    )}

                                    {getSafeShareHref(reviewLinkData.review_url, ["https:", "http:"]) && (
                                        <Button
                                            asChild
                                            size="sm"
                                            variant="ghost"
                                            className="rounded-xl text-slate-300 hover:text-white text-xs gap-1.5 focus-visible:ring-2 focus-visible:ring-brand"
                                        >
                                            <a
                                                href={getSafeShareHref(reviewLinkData.review_url, ["https:", "http:"])}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                            >
                                                <ExternalLink className="h-3.5 w-3.5" /> Apri link
                                            </a>
                                        </Button>
                                    )}

                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => handleOpenReviewLink(reviewLinkModal)}
                                        className="rounded-xl text-slate-400 hover:text-white text-xs gap-1 ml-auto focus-visible:ring-2 focus-visible:ring-brand"
                                    >
                                        <RefreshCw className="h-3.5 w-3.5" /> Rigenera
                                    </Button>
                                </div>
                            </div>
                        ) : null}
                    </div>
                </div>
            )}
        </div>
    );
}
