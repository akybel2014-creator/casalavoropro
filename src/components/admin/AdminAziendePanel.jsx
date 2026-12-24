import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
    AlertTriangle,
    Building2,
    Camera,
    CheckCircle2,
    ClipboardPaste,
    Compass,
    Copy,
    Eye,
    EyeOff,
    ImagePlus,
    KeyRound,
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
    Siren,
    Sparkles,
    Star,
    Trash2,
    X,
} from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { compressImageWithMeta } from "@/lib/img";
import { parseCompanyText } from "@/lib/companyParser";
import { parseBulkReviewsText } from "@/lib/reviewParser";
import { normalizeCatalogDuplicateKey } from "@/lib/smartCatalogParser";
import { AziendaAvatar } from "@/components/AziendaUi";
import {
    DEFAULT_ANNUNCI_META,
    SERVICE_CATEGORIES,
    buildReviewRequestMailtoUrl,
    buildReviewRequestWhatsAppUrl,
    getSubcategoriesForList,
    hasCorsiCategorySelected,
    isCorsiCategory,
    mergeAnnunciMeta,
    resolveProductCategoryNode,
} from "@/lib/serviceCategories";
import { createServiceCategory, useServiceCategories } from "@/lib/useCategories";
import { buildWhatsAppConfirmationLink, buildWhatsAppConfirmationMessage } from "@/lib/whatsappConfirmation";
import CorsiFormazioneSelector from "@/components/CorsiFormazioneSelector";
import LocationPicker from "@/components/LocationPicker";
import AziendaNoleggioSection, { revokeNoleggioDraftPreviews } from "@/components/admin/AziendaNoleggioSection";
import AziendaProdottiSection, { revokeProdottoDraftPreviews } from "@/components/admin/AziendaProdottiSection";
import AdminReviewInviteModal from "@/components/admin/AdminReviewInviteModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

function notifyNoleggioUpdated() {
    if (typeof window === "undefined") return;
    try {
        window.dispatchEvent(new CustomEvent("clpro:noleggio-updated"));
        if (typeof window.BroadcastChannel === "function") {
            const ch = new window.BroadcastChannel("clpro_noleggio_updates");
            ch.postMessage({ type: "noleggio-updated", at: Date.now() });
            ch.close();
        }
    } catch {
        // fallback silenzioso
    }
}

function notifyAziendeUpdated(payload = null, { created = false } = {}) {
    if (typeof window === "undefined") return;
    try {
        window.dispatchEvent(new CustomEvent("aziende-updated", { detail: payload }));
        if (created) {
            window.dispatchEvent(new CustomEvent("azienda-registered", { detail: payload }));
        }
    } catch {
        // fallback silenzioso
    }
    try {
        if (typeof window.BroadcastChannel === "function") {
            const ch = new window.BroadcastChannel("casalavoropro_realtime");
            ch.postMessage({
                type: created ? "AZIENDA_REGISTERED" : "AZIENDE_UPDATED",
                payload,
                at: Date.now(),
            });
            ch.close();
        }
    } catch {
        // fallback silenzioso
    }
}

function reviewInitials(name) {
    const parts = String(name || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (parts.length === 0) return "CL";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function resolveWorkPhotoUrl(path) {
    const raw = String(path || "").trim();
    if (!raw) return "";
    if (raw.startsWith("http") || raw.startsWith("/") || raw.startsWith("data:")) return raw;
    return `/api/files/${raw}`;
}

function parseWorkPhotoUrls(rawText) {
    const raw = String(rawText || "").trim();
    if (!raw) return [];
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const urls = [];
    for (const line of lines) {
        if (line.startsWith("data:image/")) {
            urls.push(line);
            continue;
        }
        const tokens = line
            .split(/[|;]+|,\s*(?=https?:\/\/|\/|data:image\/)|\s+(?=https?:\/\/)/i)
            .map((t) => t.trim())
            .filter(Boolean);
        for (const t of tokens) {
            if (/^(https?:\/\/|\/|data:image\/)/i.test(t)) {
                urls.push(t);
            }
        }
    }
    return urls;
}

function normalizeWorkPhotos(list) {
    if (!Array.isArray(list)) return [];
    return list
        .map((item, idx) => {
            if (typeof item === "string") {
                const path = item.trim();
                if (!path) return null;
                return {
                    id: `work-${idx}-${Date.now()}`,
                    path,
                    filename: path.startsWith("data:image/") ? `lavoro-${idx + 1}.jpg` : path.split("/").pop() || `lavoro-${idx + 1}.jpg`,
                };
            }
            const path = String(item?.path || item?.url || item?.src || "").trim();
            if (!path) return null;
            return {
                id: String(item?.id || `work-${idx}-${Date.now()}`),
                path,
                filename: String(item?.filename || item?.name || `lavoro-${idx + 1}.jpg`),
            };
        })
        .filter(Boolean);
}

function formatImageBytes(bytes) {
    const n = Number(bytes || 0);
    if (!n || n <= 0) return "";
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function extractLatLngFromLocation(loc) {
    if (!loc) return null;
    let obj = loc;
    if (typeof obj === "string") {
        try {
            obj = JSON.parse(obj);
        } catch {
            return null;
        }
    }
    let lat = NaN;
    let lng = NaN;
    if (Array.isArray(obj) && obj.length >= 2) {
        lng = Number(obj[0]);
        lat = Number(obj[1]);
    } else if (obj && typeof obj === "object") {
        if (Array.isArray(obj.coordinates) && obj.coordinates.length >= 2) {
            lng = Number(obj.coordinates[0]);
            lat = Number(obj.coordinates[1]);
        } else {
            lat = Number(obj.lat ?? obj.latitude);
            lng = Number(obj.lng ?? obj.lon ?? obj.longitude);
        }
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return null;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    return { lat, lng };
}

function emptyCompanyForm() {
    return {
        mode: "create",
        id: "",
        nome: "",
        categorieText: "",
        sottocategorieText: "",
        zoneText: "",
        piva: "",
        telefono: "",
        whatsapp: "",
        email: "",
        pec: "",
        indirizzo: "",
        indirizzo_2: "",
        indirizzo_3: "",
        location: null,
        locationManual: false,
        sito: "",
        logo_url: "",
        foto: [],
        descrizione: "",
        verified: false,
        suspended: false,
        emergenze: false,
        plan: "free",
        is_public: false,
        create_account: true,
        send_welcome_email: false,
    };
}

const EXTRA_ADMIN_CATEGORIES = [
    "Installazione Fotovoltaico",
    "Pompe di Calore",
    "Caldaie e Climatizzazione",
    "Serramenti e Infissi",
    "Tende da Sole e Pergole",
    "Cartongesso",
    "Pavimenti e Rivestimenti",
    "Muratore",
    "Falegname",
    "Fabbro",
    "Spurghi",
    "Traslochi",
    "Disinfestazione",
    "Sicurezza e Allarmi",
    "Domotica",
    "Architetto / Interior Designer",
];

function normalizeCategoryLabel(val) {
    return String(val || "").trim().replace(/\s+/g, " ");
}

export default function AdminAziendePanel({
    authorized,
    adminHeaders,
    onUnauthorized,
    onCountsChanged,
    categoriesVersion = 0,
}) {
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
    const [pastedPreviewReviews, setPastedPreviewReviews] = useState([]);
    const [manualReviewOpen, setManualReviewOpen] = useState(false);
    const [manualReviewForm, setManualReviewForm] = useState({
        author_name: "",
        rating: null,
        comment: "",
        period_label: "",
        location: "",
        service_category: "",
        is_active: true,
    });
    const [editingReviewId, setEditingReviewId] = useState(null);
    const [editingReviewDraft, setEditingReviewDraft] = useState(null);
    const [avatarBusy, setAvatarBusy] = useState(false);
    const [addingReviewBusy, setAddingReviewBusy] = useState(false);
    const [reviewBusyId, setReviewBusyId] = useState(null);
    const [saving, setSaving] = useState(false);
    const [logoBusy, setLogoBusy] = useState(false);
    const [logoMeta, setLogoMeta] = useState(null);
    const [workPhotoUrlInput, setWorkPhotoUrlInput] = useState("");
    const [workPhotosBusy, setWorkPhotosBusy] = useState(false);
    const [reviewAvatarMeta, setReviewAvatarMeta] = useState(null);
    const [actionBusyId, setActionBusyId] = useState(null);
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [deletingId, setDeletingId] = useState(null);
    const logoInputRef = useRef(null);
    const workPhotosInputRef = useRef(null);
    const reviewAvatarInputRef = useRef(null);
    const itemAvatarInputRef = useRef(null);
    const [itemAvatarTargetId, setItemAvatarTargetId] = useState(null);
    const [dbCategories, setDbCategories] = useState([]);
    const [liveServiceCategories, setLiveServiceCategories] = useState(null);
    const {
        categories: apiCategories,
        source: apiCategoriesSource,
        refreshCategories: refreshApiCategories,
    } = useServiceCategories({ version: categoriesVersion, enabled: authorized });
    const [newCatOpen, setNewCatOpen] = useState(false);
    const [newCatName, setNewCatName] = useState("");
    const [newCatBusy, setNewCatBusy] = useState(false);

    const [panelTestEmailTo, setPanelTestEmailTo] = useState("");
    const [panelTestEmailBusy, setPanelTestEmailBusy] = useState(false);
    const [panelTestEmailResult, setPanelTestEmailResult] = useState(null);

    const [modalTestEmailTo, setModalTestEmailTo] = useState("");
    const [modalTestEmailBusy, setModalTestEmailBusy] = useState(false);
    const [modalTestEmailResult, setModalTestEmailResult] = useState(null);

    const [savedCredentials, setSavedCredentials] = useState(null);
    const [sendingWelcomeBusy, setSendingWelcomeBusy] = useState(false);
    const [sendingReviewEmailId, setSendingReviewEmailId] = useState(null);
    const [reviewInviteCompany, setReviewInviteCompany] = useState(null);

    const [annunciMeta, setAnnunciMeta] = useState(DEFAULT_ANNUNCI_META);
    const [noleggioExpanded, setNoleggioExpanded] = useState(false);
    const [noleggioDrafts, setNoleggioDrafts] = useState([]);
    const [existingNoleggio, setExistingNoleggio] = useState([]);
    const [existingNoleggioLoading, setExistingNoleggioLoading] = useState(false);
    const [existingNoleggioBusyId, setExistingNoleggioBusyId] = useState(null);
    const [prodottiExpanded, setProdottiExpanded] = useState(false);
    const [prodottiDrafts, setProdottiDrafts] = useState([]);
    const [existingProdotti, setExistingProdotti] = useState([]);
    const [existingProdottiLoading, setExistingProdottiLoading] = useState(false);
    const [existingProdottiBusyId, setExistingProdottiBusyId] = useState(null);
    const [geocodingBatchBusy, setGeocodingBatchBusy] = useState(false);
    const [geocodingModalBusy, setGeocodingModalBusy] = useState(false);
    const [geocodeBusyId, setGeocodeBusyId] = useState(null);
    const [quickFillText, setQuickFillText] = useState("");
    const [quickFillSummary, setQuickFillSummary] = useState([]);
    const [quickFillMissing, setQuickFillMissing] = useState([]);
    const [quickFillEmpty, setQuickFillEmpty] = useState(false);

    const allCategories = useMemo(() => {
        const seen = new Set();
        const items = [];
        const baseServiceCategories = Array.isArray(liveServiceCategories)
            ? liveServiceCategories
            : SERVICE_CATEGORIES;
        const sources = [
            ...apiCategories,
            ...baseServiceCategories,
            ...(Array.isArray(liveServiceCategories) ? [] : EXTRA_ADMIN_CATEGORIES),
            ...dbCategories,
            ...aziendeList.flatMap((az) => (Array.isArray(az?.categorie) ? az.categorie : [])),
        ];
        for (const cat of sources) {
            const clean = normalizeCategoryLabel(cat);
            if (!clean) continue;
            const key = clean.toLowerCase();
            if (!seen.has(key)) {
                seen.add(key);
                items.push(clean);
            }
        }
        items.sort((a, b) => a.localeCompare(b, "it", { sensitivity: "base" }));
        return items;
    }, [apiCategories, dbCategories, liveServiceCategories, aziendeList]);

    const selectedModalCategories = useMemo(
        () =>
            (formModal?.categorieText || "")
                .split(",")
                .map((s) => normalizeCategoryLabel(s))
                .filter(Boolean),
        [formModal?.categorieText]
    );

    const selectedModalSubcategories = useMemo(
        () =>
            (formModal?.sottocategorieText || "")
                .split(",")
                .map((s) => normalizeCategoryLabel(s))
                .filter(Boolean),
        [formModal?.sottocategorieText]
    );

    const modalHasCorsi = useMemo(
        () => hasCorsiCategorySelected(selectedModalCategories),
        [selectedModalCategories]
    );

    const availableModalSubcategories = useMemo(
        () => getSubcategoriesForList(selectedModalCategories.filter((c) => !isCorsiCategory(c))),
        [selectedModalCategories]
    );

    useEffect(() => {
        const parsed = parseBulkReviewsText(pastedReviewsText, pastedAvatarUrl.trim() || null);
        setPastedPreviewReviews((prev) =>
            parsed.map((item, idx) => {
                const existing = prev[idx];
                const sameItem =
                    existing &&
                    existing.author_name === item.author_name &&
                    existing.comment === item.comment;
                const manualRating =
                    sameItem && existing.rating_manual && existing.rating >= 1 && existing.rating <= 5
                        ? existing.rating
                        : item.rating;
                return {
                    ...item,
                    rating: manualRating,
                    rating_manual: Boolean(sameItem && existing.rating_manual),
                    is_active: Boolean(pastedReviewsActive),
                };
            })
        );
    }, [pastedReviewsText, pastedAvatarUrl, pastedReviewsActive]);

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

    useEffect(() => {
        if (!authorized) return;
        let cancelled = false;
        api.get("/categorie/meta")
            .then(({ data }) => {
                if (cancelled) return;
                if (data?.source === "neon" && Array.isArray(data?.categorie)) {
                    setLiveServiceCategories(data.categorie);
                } else {
                    setLiveServiceCategories(null);
                }
            })
            .catch(() => {
                if (!cancelled) setLiveServiceCategories(null);
            });
        api.get(`/aziende/categorie-count?_t=${Date.now()}`, {
            headers: { "Cache-Control": "no-cache" },
        })
            .then(({ data }) => {
                if (cancelled) return;
                const keys = data?.counts && typeof data.counts === "object" ? Object.keys(data.counts) : [];
                setDbCategories(keys);
            })
            .catch(() => {
                // Fallback silenzioso sulle categorie statiche del progetto
            });
        api.get("/annunci/meta")
            .then(({ data }) => {
                if (cancelled) return;
                if (data && typeof data === "object") {
                    setAnnunciMeta(mergeAnnunciMeta(data));
                }
            })
            .catch(() => {
                // Fallback silenzioso ai default statici
            });
        return () => {
            cancelled = true;
        };
    }, [authorized, categoriesVersion]);

    const resetPasteBox = () => {
        setPastedReviewsText("");
        setPastedAvatarUrl("");
        setReviewAvatarMeta(null);
        setPastedReviewsActive(true);
        setPastedPreviewReviews([]);
        setManualReviewOpen(false);
        setManualReviewForm({
            author_name: "",
            rating: null,
            comment: "",
            period_label: "",
            location: "",
            service_category: "",
            is_active: true,
        });
        setEditingReviewId(null);
        setEditingReviewDraft(null);
    };

    const closeFormModal = () => {
        revokeNoleggioDraftPreviews(noleggioDrafts);
        revokeProdottoDraftPreviews(prodottiDrafts);
        setNoleggioDrafts([]);
        setExistingNoleggio([]);
        setNoleggioExpanded(false);
        setProdottiDrafts([]);
        setExistingProdotti([]);
        setProdottiExpanded(false);
        setQuickFillText("");
        setQuickFillSummary([]);
        setQuickFillMissing([]);
        setQuickFillEmpty(false);
        setFormModal(null);
    };

    const loadNoleggioForCompany = useCallback(
        async (aziendaId) => {
            if (!aziendaId) return;
            setExistingNoleggioLoading(true);
            try {
                const { data } = await api.get(
                    `/admin/mercatino?tipo=noleggio&azienda_id=${encodeURIComponent(aziendaId)}&limit=100`,
                    { headers: adminHeaders() }
                );
                const list = Array.isArray(data?.items) ? data.items : [];
                setExistingNoleggio(list);
                if (list.length > 0) {
                    setNoleggioExpanded(true);
                }
            } catch (err) {
                if (err?.response?.status === 401 || err?.response?.status === 403) {
                    await onUnauthorized?.(err);
                }
            } finally {
                setExistingNoleggioLoading(false);
            }
        },
        [adminHeaders, onUnauthorized]
    );

    const loadProdottiForCompany = useCallback(
        async (aziendaId) => {
            if (!aziendaId) return;
            setExistingProdottiLoading(true);
            try {
                const { data } = await api.get(
                    `/admin/mercatino?tipo=vendita&azienda_id=${encodeURIComponent(aziendaId)}&limit=100`,
                    { headers: adminHeaders() }
                );
                const list = Array.isArray(data?.items) ? data.items : [];
                setExistingProdotti(list);
                if (list.length > 0) {
                    setProdottiExpanded(true);
                }
            } catch (err) {
                if (err?.response?.status === 401 || err?.response?.status === 403) {
                    await onUnauthorized?.(err);
                }
            } finally {
                setExistingProdottiLoading(false);
            }
        },
        [adminHeaders, onUnauthorized]
    );

    const handleToggleExistingNoleggio = async (item) => {
        if (!item?.id) return;
        const currentlyActive = item.attivo !== false && item.disponibile !== false;
        const nextActive = !currentlyActive;
        setExistingNoleggioBusyId(item.id);
        try {
            const { data } = await api.put(
                `/admin/mercatino/${encodeURIComponent(item.id)}`,
                { attivo: nextActive, disponibile: nextActive },
                { headers: adminHeaders() }
            );
            if (data?.item) {
                setExistingNoleggio((prev) => prev.map((x) => (x.id === item.id ? data.item : x)));
            }
            notifyNoleggioUpdated();
            toast.success(nextActive ? "Mezzo a noleggio attivato." : "Mezzo a noleggio sospeso.");
            await onCountsChanged?.();
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setExistingNoleggioBusyId(null);
        }
    };

    const handleDeleteExistingNoleggio = async (item) => {
        if (!item?.id) return;
        setExistingNoleggioBusyId(item.id);
        try {
            await api.delete(`/admin/mercatino/${encodeURIComponent(item.id)}`, {
                headers: adminHeaders(),
            });
            setExistingNoleggio((prev) => prev.filter((x) => x.id !== item.id));
            notifyNoleggioUpdated();
            toast.success("Mezzo a noleggio eliminato.");
            await onCountsChanged?.();
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setExistingNoleggioBusyId(null);
        }
    };

    const handleToggleExistingProdotto = async (item) => {
        if (!item?.id) return;
        const currentlyActive = item.attivo !== false && item.disponibile !== false;
        const nextActive = !currentlyActive;
        setExistingProdottiBusyId(item.id);
        try {
            const { data } = await api.put(
                `/admin/mercatino/${encodeURIComponent(item.id)}`,
                { attivo: nextActive, disponibile: nextActive },
                { headers: adminHeaders() }
            );
            if (data?.item) {
                setExistingProdotti((prev) => prev.map((x) => (x.id === item.id ? data.item : x)));
            }
            toast.success(nextActive ? "Prodotto attivato nel Marketplace." : "Prodotto sospeso.");
            await onCountsChanged?.();
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setExistingProdottiBusyId(null);
        }
    };

    const handleDeleteExistingProdotto = async (item) => {
        if (!item?.id) return;
        setExistingProdottiBusyId(item.id);
        try {
            await api.delete(`/admin/mercatino/${encodeURIComponent(item.id)}`, {
                headers: adminHeaders(),
            });
            setExistingProdotti((prev) => prev.filter((x) => x.id !== item.id));
            toast.success("Prodotto in vendita eliminato.");
            await onCountsChanged?.();
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setExistingProdottiBusyId(null);
        }
    };

    const openCreateModal = () => {
        revokeNoleggioDraftPreviews(noleggioDrafts);
        revokeProdottoDraftPreviews(prodottiDrafts);
        setFormModal(emptyCompanyForm());
        setCompanyReviews([]);
        setNoleggioDrafts([]);
        setExistingNoleggio([]);
        setNoleggioExpanded(false);
        setProdottiDrafts([]);
        setExistingProdotti([]);
        setProdottiExpanded(false);
        setLogoMeta(null);
        setWorkPhotoUrlInput("");
        setModalTestEmailTo("");
        setModalTestEmailResult(null);
        setQuickFillText("");
        setQuickFillSummary([]);
        setQuickFillMissing([]);
        setQuickFillEmpty(false);
        resetPasteBox();
        setReviewsLoading(false);
    };

    const handleExtractCompanyFromText = () => {
        const raw = String(quickFillText || "").trim();
        if (!raw) {
            setQuickFillSummary([]);
            setQuickFillMissing([]);
            setQuickFillEmpty(false);
            toast.error("Incolla prima il testo con i dati dell'azienda.");
            return;
        }
        if (!formModal) return;
        const parsed = parseCompanyText(raw, { availableCategories: allCategories });
        const filledLabels = [];
        const missingLabels = [];
        const prev = formModal;
        const next = { ...prev };

        if (parsed.nome) {
            next.nome = parsed.nome;
            filledLabels.push("Nome");
        }
        if (parsed.piva) {
            next.piva = parsed.piva;
            filledLabels.push("P.IVA");
        }
        if (parsed.telefono) {
            next.telefono = parsed.telefono;
            filledLabels.push("Telefono");
        }
        if (parsed.whatsapp) {
            next.whatsapp = parsed.whatsapp;
            filledLabels.push("WhatsApp");
        }
        if (parsed.email) {
            next.email = parsed.email;
            filledLabels.push("Email");
        }
        if (parsed.pec) {
            next.pec = parsed.pec;
            filledLabels.push("PEC");
        }
        if (parsed.sito) {
            next.sito = parsed.sito;
            filledLabels.push("Sito web");
        }
        if (parsed.indirizzo) {
            next.indirizzo = parsed.indirizzo;
            filledLabels.push("Indirizzo");
        }
        if (parsed.zone) {
            const existingZones = String(prev.zoneText || "")
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
            const existsLower = new Set(existingZones.map((s) => s.toLowerCase()));
            if (!existsLower.has(parsed.zone.toLowerCase())) {
                next.zoneText = [...existingZones, parsed.zone].join(", ");
            }
            filledLabels.push("Città");
        }
        if (parsed.cap) {
            filledLabels.push("CAP");
        }
        if (parsed.provincia) {
            filledLabels.push("Provincia");
        }
        if (Array.isArray(parsed.categorie) && parsed.categorie.length > 0) {
            const existingCats = String(prev.categorieText || "")
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
            const seenCats = new Set(existingCats.map((s) => s.toLowerCase()));
            const mergedCats = [...existingCats];
            for (const c of parsed.categorie) {
                if (!seenCats.has(c.toLowerCase())) {
                    seenCats.add(c.toLowerCase());
                    mergedCats.push(c);
                }
            }
            next.categorieText = mergedCats.join(", ");
            filledLabels.push("Categoria");
        }
        if (parsed.descrizione) {
            const curDesc = String(prev.descrizione || "").trim();
            if (!curDesc) {
                next.descrizione = parsed.descrizione;
            } else {
                const missingLines = parsed.descrizione
                    .split("\n")
                    .map((l) => l.trim())
                    .filter((l) => l && !curDesc.includes(l));
                if (missingLines.length > 0) {
                    next.descrizione = `${curDesc}\n${missingLines.join("\n")}`;
                }
            }
            if (parsed.orari) filledLabels.push("Orari");
            if (parsed.codice_fiscale && parsed.codice_fiscale !== parsed.piva) {
                filledLabels.push("C.F.");
            }
            if (parsed.maps_url || (parsed.social_urls && parsed.social_urls.length > 0)) {
                filledLabels.push("Link/Social");
            }
            if (
                !parsed.orari &&
                !(parsed.codice_fiscale && parsed.codice_fiscale !== parsed.piva) &&
                !parsed.maps_url &&
                (!parsed.social_urls || parsed.social_urls.length === 0)
            ) {
                filledLabels.push("Descrizione");
            }
        }

        // Elenco campi principali ancora vuoti da controllare manualmente
        const checks = [
            [next.nome, "Nome"],
            [next.piva, "P.IVA"],
            [next.categorieText, "Categoria"],
            [next.indirizzo, "Indirizzo"],
            [next.zoneText, "Città"],
            [next.telefono, "Telefono"],
            [next.whatsapp, "WhatsApp"],
            [next.email || next.pec, "Email/PEC"],
            [next.sito, "Sito web"],
            [next.descrizione, "Descrizione"],
        ];
        for (const [val, label] of checks) {
            if (!String(val || "").trim()) missingLabels.push(label);
        }

        setFormModal(next);

        if (parsed.email || parsed.pec) {
            setModalTestEmailTo((cur) => cur || parsed.email || parsed.pec || "");
        }

        const uniqueLabels = [...new Set(filledLabels)];
        const uniqueMissing = [...new Set(missingLabels)];
        setQuickFillSummary(uniqueLabels);
        setQuickFillMissing(uniqueMissing);
        setQuickFillEmpty(uniqueLabels.length === 0);
        if (uniqueLabels.length > 0) {
            toast.success(`Compilati ${uniqueLabels.length} campi dal testo.`);
        } else {
            toast.info("Nessun campo riconosciuto automaticamente nel testo incollato.");
        }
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
        revokeNoleggioDraftPreviews(noleggioDrafts);
        revokeProdottoDraftPreviews(prodottiDrafts);
        setFormModal({
            mode: "edit",
            id: company.id,
            nome: company.nome || "",
            categorieText: Array.isArray(company.categorie) ? company.categorie.join(", ") : "",
            sottocategorieText: Array.isArray(company.sottocategorie) ? company.sottocategorie.join(", ") : "",
            zoneText: Array.isArray(company.zone) ? company.zone.join(", ") : "",
            piva: company.piva || "",
            telefono: company.telefono || "",
            whatsapp: company.whatsapp || "",
            email: company.email || "",
            pec: company.pec || "",
            indirizzo: company.indirizzo || "",
            indirizzo_2: company.indirizzo_2 || "",
            indirizzo_3: company.indirizzo_3 || "",
            location: company.location || null,
            locationManual: false,
            sito: company.sito || "",
            logo_url: company.logo_url || company.logo || "",
            foto: normalizeWorkPhotos(company.foto),
            descrizione: company.descrizione || "",
            verified: Boolean(company.is_verified ?? company.verificato ?? company.verificata ?? company.verified),
            suspended: Boolean(company.suspended) || company.attivo === false,
            emergenze: Boolean(company.emergenze),
            plan: company.is_premium || company.plan === "pro" || company.piano === "pro" ? "pro" : "free",
            is_public: !company.created_by_admin,
            create_account: false,
            send_welcome_email: false,
        });
        setCompanyReviews([]);
        setNoleggioDrafts([]);
        setExistingNoleggio([]);
        setNoleggioExpanded(false);
        setProdottiDrafts([]);
        setExistingProdotti([]);
        setProdottiExpanded(false);
        setLogoMeta(null);
        setWorkPhotoUrlInput("");
        setModalTestEmailTo(company.email || company.pec || "");
        setModalTestEmailResult(null);
        resetPasteBox();
        loadReviewsForCompany(company.id);
        loadNoleggioForCompany(company.id);
        loadProdottiForCompany(company.id);
    };

    const applyCompressedLogoFile = async (file, successMsg) => {
        if (!file || !formModal) return;
        setLogoBusy(true);
        try {
            const res = await compressImageWithMeta(file, { kind: "logo", maxWidth: 400, maxHeight: 400, quality: 0.7 });
            setFormModal((prev) => (prev ? { ...prev, logo_url: res.dataUrl } : prev));
            setLogoMeta({
                width: res.width,
                height: res.height,
                sizeBytes: res.sizeBytes,
                hasTransparency: res.hasTransparency,
            });
            toast.success(successMsg);
        } catch (err) {
            toast.error(err?.message || "Errore durante il caricamento del logo.");
        } finally {
            setLogoBusy(false);
        }
    };

    const handleLogoUpload = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        await applyCompressedLogoFile(file, "Logo ridimensionato e compresso (max 400px WebP).");
    };

    const handleLogoClipboardPaste = async (e) => {
        const items = Array.from(e.clipboardData?.items || []);
        const imageItem = items.find((it) => it.type && it.type.startsWith("image/"));
        if (!imageItem) return;
        const file = imageItem.getAsFile();
        if (!file) return;
        e.preventDefault();
        await applyCompressedLogoFile(file, "Logo incollato, ridimensionato e compresso (max 400px WebP).");
    };

    const handleAddWorkPhotoUrls = () => {
        if (!formModal) return;
        const urls = parseWorkPhotoUrls(workPhotoUrlInput);
        if (urls.length === 0) {
            toast.error("Inserisci almeno un URL immagine valido (es. https://…).");
            return;
        }
        setFormModal((prev) => {
            if (!prev) return prev;
            const existingPaths = new Set((prev.foto || []).map((f) => f.path));
            const nextEntries = urls
                .filter((u) => !existingPaths.has(u))
                .map((u, idx) => ({
                    id: `url-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
                    path: u,
                    filename: u.startsWith("data:image/") ? `lavoro-${(prev.foto?.length || 0) + idx + 1}.jpg` : u.split("/").pop()?.split("?")[0] || `lavoro-${(prev.foto?.length || 0) + idx + 1}.jpg`,
                }));
            return { ...prev, foto: [...(prev.foto || []), ...nextEntries] };
        });
        setWorkPhotoUrlInput("");
        toast.success(
            `${urls.length} ${urls.length === 1 ? "foto aggiunta" : "foto aggiunte"} alla galleria.`
        );
    };

    const appendCompressedWorkPhotoFiles = async (files, successLabel) => {
        if (!files || files.length === 0 || !formModal) return;
        setWorkPhotosBusy(true);
        try {
            const added = [];
            for (let i = 0; i < files.length; i++) {
                const file = files[i];
                const res = await compressImageWithMeta(file, { kind: "photo", maxWidth: 800, maxHeight: 800, quality: 0.7 });
                added.push({
                    id: `file-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
                    path: res.dataUrl,
                    filename: file.name || `lavoro-${i + 1}.webp`,
                    _meta: {
                        width: res.width,
                        height: res.height,
                        sizeBytes: res.sizeBytes,
                    },
                });
            }
            setFormModal((prev) => (prev ? { ...prev, foto: [...(prev.foto || []), ...added] } : prev));
            toast.success(
                successLabel ||
                    `${added.length} ${added.length === 1 ? "foto ridimensionata e pronta" : "foto ridimensionate e pronte"} (max 800px WebP).`
            );
        } catch (err) {
            toast.error(err?.message || "Errore durante il caricamento delle foto.");
        } finally {
            setWorkPhotosBusy(false);
        }
    };

    const handleWorkPhotosUpload = async (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = "";
        await appendCompressedWorkPhotoFiles(files);
    };

    const handleWorkPhotosClipboardPaste = async (e) => {
        const items = Array.from(e.clipboardData?.items || []);
        const files = items
            .filter((it) => it.type && it.type.startsWith("image/"))
            .map((it) => it.getAsFile())
            .filter(Boolean);
        if (files.length === 0) return;
        const hasText = Boolean(e.clipboardData?.getData("text/plain")?.trim());
        if (!hasText) {
            e.preventDefault();
        }
        await appendCompressedWorkPhotoFiles(
            files,
            `${files.length} ${files.length === 1 ? "foto lavoro incollata e ridimensionata" : "foto lavori incollate e ridimensionate"} (max 800px WebP).`
        );
    };

    const handleRemoveWorkPhoto = (photoId) => {
        setFormModal((prev) =>
            prev ? { ...prev, foto: (prev.foto || []).filter((item) => item.id !== photoId) } : prev
        );
    };

    const toggleCategoryChip = (cat) => {
        if (!formModal) return;
        const cleanCat = normalizeCategoryLabel(cat);
        if (!cleanCat) return;
        const rawParts = formModal.categorieText
            .split(",")
            .map((s) => normalizeCategoryLabel(s))
            .filter(Boolean);
        const current = [];
        const seen = new Set();
        for (const item of rawParts) {
            const key = item.toLowerCase();
            if (!seen.has(key)) {
                seen.add(key);
                current.push(item);
            }
        }
        const exists = seen.has(cleanCat.toLowerCase());
        const next = exists
            ? current.filter((c) => c.toLowerCase() !== cleanCat.toLowerCase())
            : [...current, cleanCat];
        setFormModal((prev) => (prev ? { ...prev, categorieText: next.join(", ") } : prev));
    };

    const handleCreateInlineCategory = async () => {
        const clean = normalizeCategoryLabel(newCatName);
        if (!clean || clean.length < 2) {
            toast.error("Inserisci un nome di categoria valido (almeno 2 caratteri).");
            return;
        }
        setNewCatBusy(true);
        try {
            const res = await createServiceCategory(clean, adminHeaders());
            const savedName = normalizeCategoryLabel(res?.item?.nome || res?.nome || clean);
            setLiveServiceCategories((prev) => {
                const list = Array.isArray(prev) ? [...prev] : [...apiCategories];
                if (!list.some((c) => normalizeCategoryLabel(c).toLowerCase() === savedName.toLowerCase())) {
                    list.push(savedName);
                }
                return list.sort((a, b) => a.localeCompare(b, "it", { sensitivity: "base" }));
            });
            setFormModal((prev) => {
                if (!prev) return prev;
                const current = String(prev.categorieText || "")
                    .split(",")
                    .map((s) => normalizeCategoryLabel(s))
                    .filter(Boolean);
                if (!current.some((c) => c.toLowerCase() === savedName.toLowerCase())) {
                    current.push(savedName);
                }
                return { ...prev, categorieText: current.join(", ") };
            });
            setNewCatName("");
            setNewCatOpen(false);
            await refreshApiCategories({ force: true });
            toast.success(
                res?.created === false
                    ? `Categoria "${savedName}" già presente e selezionata.`
                    : `Categoria "${savedName}" salvata su Neon e selezionata.`
            );
        } catch (err) {
            if (err?.response?.status === 401 || err?.response?.status === 403) {
                await onUnauthorized?.(err);
            } else {
                toast.error(formatApiError(err));
            }
        } finally {
            setNewCatBusy(false);
        }
    };

    const toggleSubcategoryChip = (sub) => {
        if (!formModal) return;
        const cleanSub = normalizeCategoryLabel(sub);
        if (!cleanSub) return;
        const rawParts = (formModal.sottocategorieText || "")
            .split(",")
            .map((s) => normalizeCategoryLabel(s))
            .filter(Boolean);
        const current = [];
        const seen = new Set();
        for (const item of rawParts) {
            const key = item.toLowerCase();
            if (!seen.has(key)) {
                seen.add(key);
                current.push(item);
            }
        }
        const exists = seen.has(cleanSub.toLowerCase());
        const next = exists
            ? current.filter((c) => c.toLowerCase() !== cleanSub.toLowerCase())
            : [...current, cleanSub];
        setFormModal((prev) => (prev ? { ...prev, sottocategorieText: next.join(", ") } : prev));
    };

    const addModalCourse = (courseName) => {
        if (!formModal) return;
        const cleanCourse = normalizeCategoryLabel(courseName);
        if (!cleanCourse) return;
        const rawParts = (formModal.sottocategorieText || "")
            .split(",")
            .map((s) => normalizeCategoryLabel(s))
            .filter(Boolean);
        if (rawParts.some((item) => item.toLowerCase() === cleanCourse.toLowerCase())) return;
        setFormModal((prev) =>
            prev ? { ...prev, sottocategorieText: [...rawParts, cleanCourse].join(", ") } : prev
        );
    };

    const removeModalCourse = (courseName) => {
        if (!formModal) return;
        const cleanCourse = normalizeCategoryLabel(courseName);
        const rawParts = (formModal.sottocategorieText || "")
            .split(",")
            .map((s) => normalizeCategoryLabel(s))
            .filter(Boolean);
        const next = rawParts.filter((item) => item.toLowerCase() !== cleanCourse.toLowerCase());
        setFormModal((prev) => (prev ? { ...prev, sottocategorieText: next.join(", ") } : prev));
    };

    const compressAvatarFile = async (file) =>
        compressImageWithMeta(file, { kind: "logo", maxWidth: 400, maxHeight: 400, quality: 0.7 });

    const handleReviewAvatarUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setAvatarBusy(true);
        try {
            const res = await compressAvatarFile(file);
            setPastedAvatarUrl(res.dataUrl);
            setReviewAvatarMeta({
                width: res.width,
                height: res.height,
                sizeBytes: res.sizeBytes,
            });
            toast.success("Foto profilo ridimensionata e compressa (max 400px WebP).");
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
            const res = await compressAvatarFile(file);
            setPastedAvatarUrl(res.dataUrl);
            setReviewAvatarMeta({
                width: res.width,
                height: res.height,
                sizeBytes: res.sizeBytes,
            });
            toast.success("Immagine profilo incollata, ridimensionata e compressa (max 400px WebP).");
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
            const res = await compressAvatarFile(file);
            const dataUrl = res.dataUrl;
            if (formModal.mode === "create") {
                setCompanyReviews((prev) =>
                    prev.map((item) => (item.id === targetId ? { ...item, avatar_url: dataUrl } : item))
                );
                toast.success(`Foto profilo ridimensionata (${res.width}×${res.height}px) e associata.`);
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

    const handleUpdatePreviewReviewRating = (index, nextRating) => {
        setPastedPreviewReviews((prev) =>
            prev.map((item, idx) =>
                idx === index ? { ...item, rating: nextRating, rating_manual: true } : item
            )
        );
    };

    const handleRemovePreviewReview = (index) => {
        setPastedPreviewReviews((prev) => prev.filter((_, idx) => idx !== index));
    };

    const handleAddManualReview = async () => {
        if (!formModal) return;
        const authorName = String(manualReviewForm.author_name || "").trim();
        const comment = String(manualReviewForm.comment || "").trim();
        const ratingNum = Number(manualReviewForm.rating);
        if (authorName.length < 2) {
            toast.error("Inserisci il nome dell'autore (minimo 2 caratteri).");
            return;
        }
        if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
            toast.error("Seleziona la valutazione da 1 a 5 stelle prima di salvare.");
            return;
        }
        if (comment.length < 3) {
            toast.error("Inserisci il testo della recensione (minimo 3 caratteri).");
            return;
        }
        const payloadItem = {
            author_name: authorName,
            rating: ratingNum,
            comment,
            period_label: String(manualReviewForm.period_label || "").trim() || null,
            location: String(manualReviewForm.location || "").trim() || null,
            service_category: String(manualReviewForm.service_category || "").trim() || null,
            avatar_url: null,
            source: "google",
            is_active: Boolean(manualReviewForm.is_active),
        };

        if (formModal.mode === "create") {
            const stamped = {
                id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                ...payloadItem,
                created_at: new Date().toISOString(),
            };
            setCompanyReviews((prev) => [stamped, ...prev]);
            setManualReviewForm({
                author_name: "",
                rating: null,
                comment: "",
                period_label: "",
                location: "",
                service_category: "",
                is_active: true,
            });
            setManualReviewOpen(false);
            toast.success(`Recensione (${ratingNum}/5) aggiunta alla bozza.`);
            return;
        }

        setAddingReviewBusy(true);
        try {
            const { data } = await api.post(
                "/admin/company-reviews",
                {
                    ...payloadItem,
                    azienda_id: formModal.id,
                    azienda_nome: formModal.nome.trim() || undefined,
                },
                { headers: adminHeaders() }
            );
            if (data?.item) {
                setCompanyReviews((prev) => [data.item, ...prev]);
            }
            setManualReviewForm({
                author_name: "",
                rating: null,
                comment: "",
                period_label: "",
                location: "",
                service_category: "",
                is_active: true,
            });
            setManualReviewOpen(false);
            toast.success(`Recensione (${ratingNum}/5) salvata su Neon.`);
            await Promise.all([loadAziende(search, scope, statusFilter), onCountsChanged?.()]);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setAddingReviewBusy(false);
        }
    };

    const handleQuickImportPastedReviews = async () => {
        if (!formModal) return;
        if (!pastedReviewsText.trim() && pastedPreviewReviews.length === 0) {
            toast.error("Incolla almeno una recensione nel box prima di procedere.");
            return;
        }
        if (pastedPreviewReviews.length === 0) {
            toast.error("Non riesco a riconoscere autore e testo: controlla il testo incollato.");
            return;
        }
        const missingRatingIdx = pastedPreviewReviews.findIndex(
            (r) => !Number.isInteger(Number(r.rating)) || Number(r.rating) < 1 || Number(r.rating) > 5
        );
        if (missingRatingIdx !== -1) {
            toast.error(
                `Seleziona le stelle (1–5) per "${pastedPreviewReviews[missingRatingIdx].author_name}" prima di salvare.`
            );
            return;
        }

        if (formModal.mode === "create") {
            const stamped = pastedPreviewReviews.map(({ rating_manual: _rm, rating_detected: _rd, ...rev }, idx) => ({
                id: `draft-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
                ...rev,
                source: rev.source || "google",
                avatar_url: (rev.source || "google") === "google" ? null : rev.avatar_url || null,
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
            for (const { rating_manual: _rm, rating_detected: _rd, ...rev } of pastedPreviewReviews) {
                const revSource = rev.source || "google";
                const { data } = await api.post(
                    "/admin/company-reviews",
                    {
                        ...rev,
                        source: revSource,
                        avatar_url: revSource === "google" ? null : rev.avatar_url || null,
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

    const handleUpdateCompanyReviewRating = async (rev, nextRating) => {
        if (!formModal || !rev) return;
        const cleanRating = Math.min(5, Math.max(1, Math.round(Number(nextRating))));
        if (!Number.isInteger(cleanRating) || cleanRating < 1 || cleanRating > 5) return;
        if (formModal.mode === "create") {
            setCompanyReviews((prev) =>
                prev.map((item) => (item.id === rev.id ? { ...item, rating: cleanRating } : item))
            );
            if (editingReviewId === rev.id && editingReviewDraft) {
                setEditingReviewDraft((d) => (d ? { ...d, rating: cleanRating } : d));
            }
            return;
        }
        setReviewBusyId(rev.id);
        try {
            const { data } = await api.patch(
                `/admin/company-reviews/${encodeURIComponent(rev.id)}`,
                { rating: cleanRating },
                { headers: adminHeaders() }
            );
            if (data?.item) {
                setCompanyReviews((prev) => prev.map((item) => (item.id === rev.id ? data.item : item)));
            }
            if (editingReviewId === rev.id && editingReviewDraft) {
                setEditingReviewDraft((d) => (d ? { ...d, rating: cleanRating } : d));
            }
            toast.success(`Valutazione aggiornata a ${cleanRating}/5 stelle.`);
            await loadAziende(search, scope, statusFilter);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setReviewBusyId(null);
        }
    };

    const handleStartEditCompanyReview = (rev) => {
        setEditingReviewId(rev.id);
        setEditingReviewDraft({
            author_name: rev.author_name || "",
            rating: rev.rating ?? null,
            comment: rev.comment || "",
            period_label: rev.period_label || "",
            service_category: rev.service_category || "",
        });
    };

    const handleSaveEditCompanyReview = async (rev) => {
        if (!formModal || !editingReviewDraft) return;
        const author_name = String(editingReviewDraft.author_name || "").trim();
        const comment = String(editingReviewDraft.comment || "").trim();
        const rating = Number(editingReviewDraft.rating);
        if (author_name.length < 2) {
            toast.error("Il nome dell'autore è obbligatorio.");
            return;
        }
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
            toast.error("Seleziona una valutazione valida da 1 a 5 stelle.");
            return;
        }
        if (comment.length < 3) {
            toast.error("Il testo della recensione è obbligatorio.");
            return;
        }
        const updatePayload = {
            author_name,
            rating,
            comment,
            period_label: String(editingReviewDraft.period_label || "").trim() || null,
            service_category: String(editingReviewDraft.service_category || "").trim() || null,
        };
        if (formModal.mode === "create") {
            setCompanyReviews((prev) =>
                prev.map((item) => (item.id === rev.id ? { ...item, ...updatePayload } : item))
            );
            setEditingReviewId(null);
            setEditingReviewDraft(null);
            toast.success("Recensione aggiornata nella bozza.");
            return;
        }
        setReviewBusyId(rev.id);
        try {
            const { data } = await api.put(
                `/admin/company-reviews/${encodeURIComponent(rev.id)}`,
                updatePayload,
                { headers: adminHeaders() }
            );
            if (data?.item) {
                setCompanyReviews((prev) => prev.map((item) => (item.id === rev.id ? data.item : item)));
            }
            setEditingReviewId(null);
            setEditingReviewDraft(null);
            toast.success(`Recensione aggiornata su Neon (${rating}/5 stelle).`);
            await loadAziende(search, scope, statusFilter);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setReviewBusyId(null);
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
        if (!formModal.indirizzo.trim()) {
            toast.error("L'indirizzo principale / sede legale è obbligatorio.");
            return;
        }

        const hasPendingPaste = pastedReviewsText.trim().length > 0;
        if (hasPendingPaste && pastedPreviewReviews.length === 0) {
            toast.error(
                "Testo recensioni incollato non valido: verifica che includa nome autore e testo recensione oppure svuota il box."
            );
            return;
        }
        const missingRatingItem = pastedPreviewReviews.find(
            (r) => !Number.isInteger(Number(r.rating)) || Number(r.rating) < 1 || Number(r.rating) > 5
        );
        if (missingRatingItem) {
            toast.error(
                `Seleziona le stelle (1–5) per "${missingRatingItem.author_name}" nell'anteprima recensioni prima di salvare.`
            );
            return;
        }

        const pendingWorkUrls = parseWorkPhotoUrls(workPhotoUrlInput);
        const existingPhotoPaths = new Set((formModal.foto || []).map((f) => f.path));
        const mergedFoto = [
            ...(formModal.foto || []).map(({ id, path, filename }) => ({ id, path, filename })),
            ...pendingWorkUrls
                .filter((u) => !existingPhotoPaths.has(u))
                .map((u, idx) => ({
                    id: `url-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
                    path: u,
                    filename: u.startsWith("data:image/")
                        ? `lavoro-${(formModal.foto?.length || 0) + idx + 1}.jpg`
                        : u.split("/").pop()?.split("?")[0] || `lavoro-${(formModal.foto?.length || 0) + idx + 1}.jpg`,
                })),
        ];

        const cleanEmail = String(formModal.email || "").trim().toLowerCase();
        const cleanPec = String(formModal.pec || "").trim().toLowerCase();
        const basicEmailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (cleanEmail && !basicEmailRe.test(cleanEmail)) {
            toast.error("Formato Email ordinaria non valido.");
            return;
        }
        if (cleanPec && !basicEmailRe.test(cleanPec)) {
            toast.error("Formato Email PEC non valido.");
            return;
        }
        const wantsAccount = Boolean(formModal.create_account);
        const wantsWelcome = Boolean(formModal.send_welcome_email);
        const accountEmail = cleanEmail || cleanPec;
        if (wantsAccount && (!accountEmail || !basicEmailRe.test(accountEmail))) {
            toast.error("Inserisci almeno un'Email ordinaria o Email PEC valida per creare l'account.");
            return;
        }
        if (wantsWelcome && !wantsAccount) {
            toast.error("Attiva la generazione della password temporanea per inviare l'email di benvenuto.");
            return;
        }

        const seenCatalogKeys = new Set(
            [...(existingNoleggio || []), ...(existingProdotti || [])]
                .map((it) => normalizeCatalogDuplicateKey(it?.titolo))
                .filter(Boolean)
        );

        if (noleggioDrafts.length > 0) {
            let hasInvalidDraft = false;
            const validatedDrafts = noleggioDrafts.map((draft) => {
                const titoloOk = Boolean(String(draft.titolo || "").trim());
                const dupKey = normalizeCatalogDuplicateKey(draft.titolo);
                const isDup = Boolean(dupKey && seenCatalogKeys.has(dupKey));
                if (dupKey && !isDup) seenCatalogKeys.add(dupKey);
                const modalita =
                    draft.modalita_prezzo ||
                    (draft.chiedi_info ? "chiedi_info" : draft.unita_misura === "ora" ? "ora" : "giorno");
                const isChiediInfo = modalita === "chiedi_info";
                const prezzoNum = draft.prezzo === "" || draft.prezzo === null ? NaN : Number(draft.prezzo);
                const prezzoOk = isChiediInfo ? true : Number.isFinite(prezzoNum) && prezzoNum >= 0;
                if (!titoloOk) {
                    hasInvalidDraft = true;
                    return { ...draft, error: "Inserisci il titolo del mezzo a noleggio oppure rimuovi il blocco." };
                }
                if (isDup) {
                    hasInvalidDraft = true;
                    return { ...draft, error: "Titolo duplicato: esiste già un articolo uguale per questa azienda." };
                }
                if (!prezzoOk) {
                    hasInvalidDraft = true;
                    return { ...draft, error: "Inserisci un prezzo di noleggio valido (0 o superiore) oppure scegli Chiedi info." };
                }
                return { ...draft, error: "" };
            });
            setNoleggioDrafts(validatedDrafts);
            if (hasInvalidDraft) {
                setNoleggioExpanded(true);
                toast.error("Controlla i campi obbligatori o i duplicati nella sezione Noleggio mezzi.");
                return;
            }
        }

        if (prodottiDrafts.length > 0) {
            let hasInvalidProdDraft = false;
            const validatedProdDrafts = prodottiDrafts.map((draft) => {
                const titoloOk = Boolean(String(draft.titolo || "").trim());
                const dupKey = normalizeCatalogDuplicateKey(draft.titolo);
                const isDup = Boolean(dupKey && seenCatalogKeys.has(dupKey));
                if (dupKey && !isDup) seenCatalogKeys.add(dupKey);
                const modalita =
                    draft.modalita_prezzo === "chiedi_info" || Boolean(draft.chiedi_info) ? "chiedi_info" : "fisso";
                const isChiediInfo = modalita === "chiedi_info";
                const prezzoNum = draft.prezzo === "" || draft.prezzo === null ? NaN : Number(draft.prezzo);
                const prezzoOk = isChiediInfo ? true : Number.isFinite(prezzoNum) && prezzoNum >= 0;
                if (!titoloOk) {
                    hasInvalidProdDraft = true;
                    return { ...draft, error: "Inserisci il nome del prodotto oppure rimuovi il blocco." };
                }
                if (isDup) {
                    hasInvalidProdDraft = true;
                    return { ...draft, error: "Prodotto duplicato: esiste già un articolo uguale per questa azienda." };
                }
                if (!prezzoOk) {
                    hasInvalidProdDraft = true;
                    return { ...draft, error: "Inserisci un prezzo valido (0 o superiore) oppure scegli Trattativa / Chiedi info." };
                }
                return { ...draft, error: "" };
            });
            setProdottiDrafts(validatedProdDrafts);
            if (hasInvalidProdDraft) {
                setProdottiExpanded(true);
                toast.error("Controlla i campi obbligatori o i duplicati nella sezione Prodotti in vendita.");
                return;
            }
        }

        setSaving(true);
        try {
            const payload = {
                nome: formModal.nome.trim(),
                categorie: formModal.categorieText
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                sottocategorie: (formModal.sottocategorieText || "")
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
                email: cleanEmail,
                pec: cleanPec,
                indirizzo: formModal.indirizzo.trim(),
                indirizzo_2: formModal.indirizzo_2.trim(),
                indirizzo_3: formModal.indirizzo_3.trim(),
                sito: formModal.sito.trim(),
                logo_url: formModal.logo_url.trim() || null,
                foto: mergedFoto,
                descrizione: formModal.descrizione,
                verified: Boolean(formModal.verified),
                verificato: Boolean(formModal.verified),
                verificata: Boolean(formModal.verified),
                is_verified: Boolean(formModal.verified),
                verification_status: formModal.verified ? "verificata" : "pending",
                suspended: Boolean(formModal.suspended),
                attivo: !Boolean(formModal.suspended),
                emergenze: Boolean(formModal.emergenze),
                plan: formModal.plan === "pro" ? "pro" : "free",
                piano: formModal.plan === "pro" ? "pro" : "free",
                is_premium: formModal.plan === "pro",
                subscription_status: formModal.plan === "pro" ? "active" : "none",
            };
            const modalCoords = extractLatLngFromLocation(formModal.location);
            if (modalCoords && (formModal.mode === "create" || formModal.locationManual)) {
                payload.location = { type: "Point", coordinates: [modalCoords.lng, modalCoords.lat] };
                payload.lat = modalCoords.lat;
                payload.lng = modalCoords.lng;
            }

            const wasCreate = formModal.mode === "create";
            let responseData = null;
            let reviewsCountSaved = 0;
            if (wasCreate) {
                payload.is_public = Boolean(formModal.is_public);
                payload.create_account = wantsAccount;
                payload.send_welcome_email = wantsAccount && wantsWelcome;
                const reviewsToCreate = [
                    ...companyReviews.map(({ id: _draftId, ...rest }) => rest),
                    ...pastedPreviewReviews.map(({ rating_manual: _rm, rating_detected: _rd, ...rest }) => rest),
                ];
                if (reviewsToCreate.length > 0) {
                    payload.reviews = reviewsToCreate;
                }
                reviewsCountSaved = reviewsToCreate.length;
                const { data } = await api.post("/admin/aziende", payload, { headers: adminHeaders() });
                responseData = data;
            } else {
                payload.generate_credentials = wantsAccount;
                payload.send_welcome_email = wantsAccount && wantsWelcome;
                const { data } = await api.put(`/admin/aziende/${encodeURIComponent(formModal.id)}`, payload, {
                    headers: adminHeaders(),
                });
                responseData = data;
                for (const { rating_manual: _rm, rating_detected: _rd, ...rev } of pastedPreviewReviews) {
                    const revSource = rev.source || "google";
                    await api.post(
                        "/admin/company-reviews",
                        {
                            ...rev,
                            source: revSource,
                            avatar_url: revSource === "google" ? null : rev.avatar_url || null,
                            azienda_id: formModal.id,
                            azienda_nome: payload.nome,
                        },
                        { headers: adminHeaders() }
                    );
                }
                reviewsCountSaved = pastedPreviewReviews.length;
            }

            if (responseData?.credentials) {
                setSavedCredentials({
                    aziendaId: responseData?.item?.id || formModal.id,
                    aziendaNome: responseData?.item?.nome || payload.nome,
                    ...responseData.credentials,
                    welcome_email: responseData?.welcome_email || null,
                });
                if (responseData?.welcome_email?.requested) {
                    if (responseData.welcome_email.sent) {
                        toast.success(`Email di benvenuto inviata da info@mail.casalavoropro.com a ${responseData.credentials.email}.`);
                    } else {
                        toast.error(responseData.welcome_email.error || "Scheda salvata, ma invio email di benvenuto non riuscito.");
                    }
                }
            }

            const savedCompany = responseData?.item || {};
            const savedAziendaId = savedCompany?.id || formModal.id;
            const savedAziendaNome = savedCompany?.nome || payload.nome;
            const savedAziendaTelefono = savedCompany?.telefono || payload.telefono || "";
            const savedAziendaVerified =
                savedCompany?.verified !== undefined ? Boolean(savedCompany.verified) : Boolean(payload.verified);
            const fallbackZone = payload.zone[0] || "";

            let createdRentalCount = 0;
            const failedRentalDrafts = [];
            const succeededDrafts = [];

            if (noleggioDrafts.length > 0 && savedAziendaId) {
                for (const draft of noleggioDrafts) {
                    let uploadedFotoEntries = Array.isArray(draft.uploadedFotoCache) ? [...draft.uploadedFotoCache] : [];
                    try {
                        if (uploadedFotoEntries.length === 0 && Array.isArray(draft.pendingFiles) && draft.pendingFiles.length > 0) {
                            const fd = new FormData();
                            for (const pf of draft.pendingFiles) {
                                fd.append("files", pf.file, pf.name || "foto.jpg");
                            }
                            const uploadRes = await api.post(
                                `/admin/mercatino/upload-foto?azienda_id=${encodeURIComponent(savedAziendaId)}`,
                                fd,
                                { headers: adminHeaders() }
                            );
                            const serverFiles = Array.isArray(uploadRes?.data?.files) ? uploadRes.data.files : [];
                            uploadedFotoEntries = serverFiles.map((sf, idx) => ({
                                id: sf.id || `nol-up-${Date.now()}-${idx}`,
                                path: sf.path,
                                filename: sf.filename || `foto-${idx + 1}.jpg`,
                            }));
                        }

                        const urlFotoEntries = (draft.urlPhotos || []).map((u) => ({
                            id: u.id,
                            path: u.path,
                            filename: u.filename,
                        }));
                        const allFoto = [...uploadedFotoEntries, ...urlFotoEntries];
                        const immagineUrl = allFoto[0]?.path || null;
                        const resolvedNode = resolveProductCategoryNode(
                            annunciMeta,
                            draft.categoria,
                            draft.sottocategoria,
                            draft.categoria_slug
                        );
                        const comuneVal = String(draft.comune || fallbackZone || "").trim();
                        const modalita =
                            draft.modalita_prezzo ||
                            (draft.chiedi_info ? "chiedi_info" : draft.unita_misura === "ora" ? "ora" : "giorno");
                        const isChiediInfo = modalita === "chiedi_info";
                        const rawPrezzo = draft.prezzo !== "" && draft.prezzo !== null ? Number(draft.prezzo) : NaN;
                        const cleanWhatsapp = String(
                            draft.telefono_whatsapp || formModal.whatsapp || savedAziendaTelefono || ""
                        ).trim();
                        const cleanEmail = String(
                            draft.email_contatto || savedCompany?.email || payload.email || ""
                        ).trim();

                        await api.post(
                            "/admin/mercatino",
                            {
                                tipo: "noleggio",
                                azienda_id: savedAziendaId,
                                azienda_nome: savedAziendaNome,
                                azienda_telefono: savedAziendaTelefono,
                                telefono_whatsapp: cleanWhatsapp,
                                contatto_telefono: cleanWhatsapp,
                                email_contatto: cleanEmail,
                                azienda_verified: savedAziendaVerified,
                                titolo: String(draft.titolo || "").trim(),
                                descrizione: String(draft.descrizione || "").trim(),
                                categoria: resolvedNode?.root_nome || draft.categoria || "Movimentazione",
                                sottocategoria: resolvedNode?.sub_path || draft.sottocategoria || null,
                                categoria_slug: resolvedNode?.slug || draft.categoria_slug || null,
                                comune: comuneVal,
                                zona: comuneVal,
                                modalita_prezzo: modalita,
                                chiedi_info: isChiediInfo,
                                prezzo: isChiediInfo
                                    ? (Number.isFinite(rawPrezzo) && rawPrezzo > 0 ? rawPrezzo : null)
                                    : rawPrezzo,
                                iva_inclusa: Boolean(draft.iva_inclusa),
                                unita_misura: modalita === "ora" ? "ora" : "giorno",
                                cauzione: draft.cauzione !== "" && draft.cauzione !== null ? Number(draft.cauzione) : null,
                                immagine_url: immagineUrl,
                                foto: allFoto,
                                disponibile: true,
                                attivo: true,
                            },
                            { headers: adminHeaders() }
                        );
                        createdRentalCount += 1;
                        succeededDrafts.push(draft);
                    } catch (draftErr) {
                        await onUnauthorized?.(draftErr);
                        failedRentalDrafts.push({
                            ...draft,
                            uploadedFotoCache: uploadedFotoEntries,
                            error: formatApiError(draftErr),
                        });
                    }
                }
            }

            if (createdRentalCount > 0) {
                notifyNoleggioUpdated();
            }

            let createdProdottiCount = 0;
            const failedProdottiDrafts = [];
            const succeededProdottiDrafts = [];

            if (prodottiDrafts.length > 0 && savedAziendaId) {
                for (const draft of prodottiDrafts) {
                    let uploadedFotoEntries = Array.isArray(draft.uploadedFotoCache) ? [...draft.uploadedFotoCache] : [];
                    try {
                        if (uploadedFotoEntries.length === 0 && Array.isArray(draft.pendingFiles) && draft.pendingFiles.length > 0) {
                            const fd = new FormData();
                            for (const pf of draft.pendingFiles) {
                                fd.append("files", pf.file, pf.name || "foto.webp");
                            }
                            const uploadRes = await api.post(
                                `/admin/mercatino/upload-foto?azienda_id=${encodeURIComponent(savedAziendaId)}`,
                                fd,
                                { headers: adminHeaders() }
                            );
                            const serverFiles = Array.isArray(uploadRes?.data?.files) ? uploadRes.data.files : [];
                            uploadedFotoEntries = serverFiles.map((sf, idx) => ({
                                id: sf.id || `prod-up-${Date.now()}-${idx}`,
                                path: sf.path,
                                filename: sf.filename || `foto-${idx + 1}.webp`,
                            }));
                        }

                        const urlFotoEntries = (draft.urlPhotos || []).map((u) => ({
                            id: u.id,
                            path: u.path,
                            filename: u.filename,
                        }));
                        const allFoto = [...uploadedFotoEntries, ...urlFotoEntries];
                        const immagineUrl = allFoto[0]?.path || null;
                        const resolvedNode = resolveProductCategoryNode(
                            annunciMeta,
                            draft.categoria,
                            draft.sottocategoria,
                            draft.categoria_slug
                        );
                        const comuneVal = String(draft.comune || fallbackZone || "").trim();
                        const modalita =
                            draft.modalita_prezzo === "chiedi_info" || Boolean(draft.chiedi_info)
                                ? "chiedi_info"
                                : "fisso";
                        const isChiediInfo = modalita === "chiedi_info";
                        const rawPrezzo = draft.prezzo !== "" && draft.prezzo !== null ? Number(draft.prezzo) : NaN;
                        const cleanWhatsapp = String(
                            draft.telefono_whatsapp || formModal.whatsapp || savedAziendaTelefono || ""
                        ).trim();
                        const cleanEmail = String(
                            draft.email_contatto || savedCompany?.email || payload.email || ""
                        ).trim();
                        const resolvedTipo = draft.tipo === "usato" ? "usato" : "nuovo";

                        await api.post(
                            "/admin/mercatino",
                            {
                                tipo: resolvedTipo,
                                condizione: resolvedTipo,
                                stato: resolvedTipo === "nuovo" ? "Nuovo" : draft.stato || "Buono",
                                azienda_id: savedAziendaId,
                                azienda_nome: savedAziendaNome,
                                azienda_telefono: savedAziendaTelefono,
                                telefono_whatsapp: cleanWhatsapp,
                                contatto_telefono: cleanWhatsapp,
                                email_contatto: cleanEmail,
                                azienda_verified: savedAziendaVerified,
                                titolo: String(draft.titolo || "").trim(),
                                descrizione: String(draft.descrizione || "").trim(),
                                categoria: resolvedNode?.root_nome || draft.categoria || "Edilizia",
                                sottocategoria: resolvedNode?.sub_path || draft.sottocategoria || null,
                                categoria_slug: resolvedNode?.slug || draft.categoria_slug || null,
                                comune: comuneVal,
                                zona: comuneVal,
                                modalita_prezzo: modalita,
                                chiedi_info: isChiediInfo,
                                prezzo: isChiediInfo
                                    ? (Number.isFinite(rawPrezzo) && rawPrezzo > 0 ? rawPrezzo : null)
                                    : rawPrezzo,
                                iva_inclusa: Boolean(draft.iva_inclusa),
                                unita_misura: "fisso",
                                immagine_url: immagineUrl,
                                foto: allFoto,
                                disponibile: true,
                                attivo: true,
                            },
                            { headers: adminHeaders() }
                        );
                        createdProdottiCount += 1;
                        succeededProdottiDrafts.push(draft);
                    } catch (draftErr) {
                        await onUnauthorized?.(draftErr);
                        failedProdottiDrafts.push({
                            ...draft,
                            uploadedFotoCache: uploadedFotoEntries,
                            error: formatApiError(draftErr),
                        });
                    }
                }
            }

            if (failedRentalDrafts.length > 0 || failedProdottiDrafts.length > 0) {
                if (failedRentalDrafts.length > 0) {
                    revokeNoleggioDraftPreviews(succeededDrafts);
                    setNoleggioDrafts(failedRentalDrafts);
                    setNoleggioExpanded(true);
                } else if (succeededDrafts.length > 0) {
                    revokeNoleggioDraftPreviews(succeededDrafts);
                    setNoleggioDrafts([]);
                }
                if (failedProdottiDrafts.length > 0) {
                    revokeProdottoDraftPreviews(succeededProdottiDrafts);
                    setProdottiDrafts(failedProdottiDrafts);
                    setProdottiExpanded(true);
                } else if (succeededProdottiDrafts.length > 0) {
                    revokeProdottoDraftPreviews(succeededProdottiDrafts);
                    setProdottiDrafts([]);
                }
                setFormModal((prev) =>
                    prev
                        ? {
                              ...prev,
                              mode: "edit",
                              id: savedAziendaId,
                              create_account: false,
                              send_welcome_email: false,
                          }
                        : prev
                );
                notifyAziendeUpdated(responseData?.item || { ...payload, id: savedAziendaId }, { created: wasCreate });
                await Promise.all([
                    loadNoleggioForCompany(savedAziendaId),
                    loadProdottiForCompany(savedAziendaId),
                    loadAziende(search, scope, statusFilter),
                    onCountsChanged?.(),
                ]);
                toast.error(
                    `${wasCreate ? "Azienda salvata" : "Azienda aggiornata"}, ma alcune voci collegate (${failedRentalDrafts.length + failedProdottiDrafts.length}) non sono state salvate. Correggi e salva di nuovo.`
                );
                return;
            }

            const rentalSuffix =
                createdRentalCount > 0
                    ? ` e ${createdRentalCount} ${createdRentalCount === 1 ? "mezzo a noleggio" : "mezzi a noleggio"}`
                    : "";
            const prodottiSuffix =
                createdProdottiCount > 0
                    ? ` + ${createdProdottiCount} ${createdProdottiCount === 1 ? "prodotto in vendita" : "prodotti in vendita"}`
                    : "";
            const reviewsSuffix =
                reviewsCountSaved > 0
                    ? ` + ${reviewsCountSaved} ${reviewsCountSaved === 1 ? "recensione" : "recensioni"}`
                    : "";

            if (wasCreate) {
                toast.success(
                    createdRentalCount > 0 || createdProdottiCount > 0 || reviewsCountSaved > 0
                        ? `Nuova azienda${rentalSuffix}${prodottiSuffix}${reviewsSuffix} salvata su Neon.`
                        : "Nuova azienda inserita nel database Neon."
                );
            } else {
                toast.success(
                    createdRentalCount > 0 || createdProdottiCount > 0 || reviewsCountSaved > 0
                        ? `Profilo azienda aggiornato${rentalSuffix}${prodottiSuffix}${reviewsSuffix} su Neon.`
                        : "Profilo azienda aggiornato."
                );
            }

            closeFormModal();
            setCompanyReviews([]);
            setWorkPhotoUrlInput("");
            setModalTestEmailResult(null);
            resetPasteBox();
            notifyAziendeUpdated(responseData?.item || { ...payload, id: savedAziendaId }, { created: wasCreate });
            await Promise.all([loadAziende(search, scope, statusFilter), onCountsChanged?.()]);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setSaving(false);
        }
    };

    const handleSendTestEmail = async ({ targetEmail, companyName, setBusy, setResult }) => {
        const cleanTo = String(targetEmail || "").trim().toLowerCase();
        if (!cleanTo || !cleanTo.includes("@")) {
            const msg = "Inserisci un indirizzo email valido per inviare la prova.";
            setResult({ ok: false, message: msg });
            toast.error(msg);
            return;
        }
        setBusy(true);
        setResult(null);
        try {
            const { data } = await api.post(
                "/admin/test-email",
                { to: cleanTo, company_name: companyName || "" },
                { headers: adminHeaders() }
            );
            const msg = data?.message || `Email di prova inviata da info@mail.casalavoropro.com a ${cleanTo}.`;
            setResult({ ok: true, message: msg });
            toast.success(msg);
        } catch (err) {
            const msg = formatApiError(err) || "Errore durante l'invio dell'email di prova.";
            setResult({ ok: false, message: msg });
            toast.error(msg);
            await onUnauthorized?.(err);
        } finally {
            setBusy(false);
        }
    };

    const handleCopyText = async (value, label) => {
        try {
            await navigator.clipboard.writeText(String(value || ""));
            toast.success(`${label} copiata negli appunti.`);
        } catch {
            toast.error("Impossibile copiare automaticamente. Seleziona e copia il testo manualmente.");
        }
    };

    const handleCopyWhatsAppConfirmation = async (azienda) => {
        const waConfirmUrl = buildWhatsAppConfirmationLink(azienda);
        let textToCopy = "";
        if (waConfirmUrl) {
            const idx = waConfirmUrl.indexOf("?text=");
            if (idx !== -1) {
                try {
                    textToCopy = decodeURIComponent(waConfirmUrl.slice(idx + 6));
                } catch {
                    textToCopy = "";
                }
            }
        }
        if (!textToCopy) {
            textToCopy = buildWhatsAppConfirmationMessage(azienda);
        }
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(textToCopy);
            } else {
                const ta = document.createElement("textarea");
                ta.value = textToCopy;
                ta.style.position = "fixed";
                ta.style.opacity = "0";
                document.body.appendChild(ta);
                ta.select();
                document.execCommand("copy");
                document.body.removeChild(ta);
            }
            toast.success("Messaggio di conferma WhatsApp copiato.");
        } catch {
            toast.error("Impossibile copiare automaticamente il messaggio.");
        }
    };

    const handleSendWelcomeFromCard = async (regeneratePassword = false) => {
        if (!savedCredentials?.aziendaId) return;
        setSendingWelcomeBusy(true);
        try {
            const { data } = await api.post(
                `/admin/aziende/${encodeURIComponent(savedCredentials.aziendaId)}/send-welcome-email`,
                {
                    email: savedCredentials.email,
                    temporary_password: regeneratePassword ? undefined : savedCredentials.temporary_password,
                    regenerate_password: regeneratePassword,
                },
                { headers: adminHeaders() }
            );
            if (data?.credentials) {
                setSavedCredentials((prev) => ({
                    ...prev,
                    ...data.credentials,
                    welcome_email: data.welcome_email || null,
                }));
            }
            if (data?.welcome_email?.sent) {
                toast.success(`Email di benvenuto inviata da info@mail.casalavoropro.com a ${savedCredentials.email}.`);
            }
        } catch (err) {
            const errData = err?.response?.data;
            if (errData?.credentials) {
                setSavedCredentials((prev) => ({
                    ...prev,
                    ...errData.credentials,
                    welcome_email: errData.welcome_email || {
                        requested: true,
                        sent: false,
                        error: formatApiError(err),
                    },
                }));
            } else {
                setSavedCredentials((prev) =>
                    prev
                        ? {
                              ...prev,
                              welcome_email: {
                                  requested: true,
                                  sent: false,
                                  error: formatApiError(err),
                              },
                          }
                        : prev
                );
            }
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setSendingWelcomeBusy(false);
        }
    };

    const handleQuickUpdate = async (company, patch, successMsg) => {
        setActionBusyId(company.id);
        try {
            await api.put(`/admin/aziende/${encodeURIComponent(company.id)}`, patch, {
                headers: adminHeaders(),
            });
            notifyAziendeUpdated({ id: company.id, ...patch });
            toast.success(successMsg);
            await Promise.all([loadAziende(search, scope, statusFilter), onCountsChanged?.()]);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setActionBusyId(null);
        }
    };

    const handleSendReviewRequestEmail = async (company) => {
        if (!company?.id || sendingReviewEmailId) return;
        const targetEmail = String(company.email || company.pec || "").trim();
        if (!targetEmail || !targetEmail.includes("@")) {
            toast.error("Nessun indirizzo email o PEC presente per questa azienda.");
            return;
        }
        const mailtoFallback = buildReviewRequestMailtoUrl(company);
        setSendingReviewEmailId(company.id);
        try {
            const { data } = await api.post(
                `/admin/aziende/${encodeURIComponent(company.id)}/send-review-request`,
                { email: targetEmail },
                { headers: adminHeaders() }
            );
            toast.success(`Richiesta recensione inviata via email a ${data?.to || targetEmail}.`);
        } catch (err) {
            const resp = err?.response;
            if (resp?.status === 503 && resp?.data?.configured === false && mailtoFallback) {
                toast.success("Apertura del client email predefinito per inviare la richiesta recensione.");
                window.location.assign(mailtoFallback);
                return;
            }
            if (resp?.status === 401 || resp?.status === 403) {
                toast.error(formatApiError(err));
                await onUnauthorized?.(err);
                return;
            }
            if (mailtoFallback && resp?.status >= 500) {
                toast.success("Apertura client email alternativo per la richiesta recensione.");
                window.location.assign(mailtoFallback);
                return;
            }
            toast.error(formatApiError(err));
        } finally {
            setSendingReviewEmailId(null);
        }
    };

    const handleGeocodeSingleCompany = async (company) => {
        if (!company?.id || geocodeBusyId) return;
        setGeocodeBusyId(company.id);
        try {
            const { data } = await api.post(
                `/admin/aziende/${encodeURIComponent(company.id)}/geocode`,
                {},
                { headers: adminHeaders() }
            );
            const coords = data?.location?.coordinates;
            toast.success(
                Array.isArray(coords) && coords.length >= 2
                    ? `"${company.nome}" geolocalizzata sulla mappa (${Number(coords[1]).toFixed(4)}, ${Number(coords[0]).toFixed(4)}).`
                    : `"${company.nome}" aggiornata sulla mappa.`
            );
            await loadAziende(search, scope, statusFilter);
        } catch (err) {
            toast.error(formatApiError(err));
            await onUnauthorized?.(err);
        } finally {
            setGeocodeBusyId(null);
        }
    };

    const handleDeleteCompany = async (id) => {
        setDeletingId(id);
        try {
            await api.delete(`/admin/aziende/${encodeURIComponent(id)}`, {
                headers: adminHeaders(),
            });
            notifyAziendeUpdated({ id });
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

    const handleGeocodeMissingBatch = async () => {
        if (geocodingBatchBusy) return;
        setGeocodingBatchBusy(true);
        let totalUpdated = 0;
        let totalFailed = 0;
        let lastRemaining = 0;
        try {
            for (let pass = 0; pass < 30; pass++) {
                const { data } = await api.post(
                    "/admin/aziende/geocode-missing",
                    { limit: 10 },
                    { headers: adminHeaders() }
                );
                const updated = Number(data?.updated || 0);
                const failed = Number(data?.failed || 0);
                const processed = Number(data?.processed || 0);
                lastRemaining = Number(data?.remaining || 0);
                totalUpdated += updated;
                totalFailed += failed;
                if (processed === 0 || lastRemaining === 0 || updated === 0) break;
            }
            if (totalUpdated > 0) {
                toast.success(
                    `Geolocalizzate ${totalUpdated} aziend${totalUpdated === 1 ? "a" : "e"} sulla mappa${
                        lastRemaining > 0 ? ` (${lastRemaining} ancora senza coordinate)` : ""
                    }.`
                );
            } else if (totalFailed > 0) {
                toast.info(
                    `Nessuna nuova coordinata trovata (${totalFailed} indirizzi non riconosciuti: verifica città/indirizzo).`
                );
            } else {
                toast.success("Tutte le aziende hanno già le coordinate mappa impostate.");
            }
            await loadAziende(search, scope, statusFilter);
        } catch (err) {
            if (err?.response?.status === 401 || err?.response?.status === 403) {
                await onUnauthorized?.(err);
            } else {
                toast.error(formatApiError(err));
            }
        } finally {
            setGeocodingBatchBusy(false);
        }
    };

    const handlePreviewGeocodeModal = async () => {
        if (!formModal || geocodingModalBusy) return;
        const addr = String(formModal.indirizzo || "").trim();
        const zoneFirst = String(formModal.zoneText || "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)[0] || "";
        const queries = [];
        if (addr && zoneFirst && !addr.toLowerCase().includes(zoneFirst.toLowerCase())) {
            queries.push(`${addr}, ${zoneFirst}, Italia`);
        }
        if (addr) queries.push(`${addr}, Italia`);
        if (zoneFirst) queries.push(`${zoneFirst}, Italia`);
        if (queries.length === 0) {
            toast.error("Inserisci prima un indirizzo o una città/zona.");
            return;
        }
        setGeocodingModalBusy(true);
        try {
            let found = null;
            for (const q of queries) {
                const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
                    q
                )}&countrycodes=it&limit=1&accept-language=it`;
                const res = await fetch(url);
                if (!res.ok) continue;
                const data = await res.json();
                const first = Array.isArray(data) ? data[0] : null;
                const lat = Number(first?.lat);
                const lng = Number(first?.lon);
                if (Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0)) {
                    found = { type: "Point", coordinates: [lng, lat] };
                    break;
                }
            }
            if (found) {
                setFormModal((p) => (p ? { ...p, location: found, locationManual: true } : p));
                toast.success(
                    `Coordinate trovate: ${found.coordinates[1].toFixed(5)}, ${found.coordinates[0].toFixed(5)}`
                );
            } else {
                toast.error("Indirizzo non trovato su OpenStreetMap: usa il campo di ricerca posizione qui sotto.");
            }
        } catch {
            toast.error("Impossibile contattare OpenStreetMap ora: al salvataggio proveremo comunque dal server.");
        } finally {
            setGeocodingModalBusy(false);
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
                            variant="outline"
                            size="sm"
                            disabled={geocodingBatchBusy}
                            onClick={handleGeocodeMissingBatch}
                            data-testid="admin-aziende-geocode-missing-button"
                            className="rounded-xl border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/15 hover:text-emerald-200 text-xs gap-1.5"
                        >
                            {geocodingBatchBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <Compass className="h-3.5 w-3.5" />
                            )}
                            {geocodingBatchBusy ? "Geolocalizzazione…" : "Geolocalizza mancanti"}
                        </Button>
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

                {/* Verifica rapida invio email tramite Resend */}
                <div className="mt-4 pt-4 border-t border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-slate-300">
                        <Mail className="h-4 w-4 text-brand shrink-0" />
                        <span>
                            Verifica invio email da <strong className="text-white">info@mail.casalavoropro.com</strong> (Resend)
                        </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Input
                            type="email"
                            value={panelTestEmailTo}
                            onChange={(e) => setPanelTestEmailTo(e.target.value)}
                            placeholder="Inserisci email di test (es. tu@esempio.it)"
                            data-testid="admin-panel-test-email-input"
                            className="w-64 sm:w-72 h-9 bg-navy/80 border-white/10 text-white text-xs placeholder:text-slate-500"
                        />
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={panelTestEmailBusy}
                            onClick={() =>
                                handleSendTestEmail({
                                    targetEmail: panelTestEmailTo,
                                    setBusy: setPanelTestEmailBusy,
                                    setResult: setPanelTestEmailResult,
                                })
                            }
                            data-testid="admin-panel-test-email-button"
                            className="rounded-xl border-brand/50 text-brand hover:bg-brand/15 h-9 text-xs font-semibold gap-1.5"
                        >
                            <Send className="h-3.5 w-3.5" />
                            {panelTestEmailBusy ? "Invio in corso…" : "Email di prova"}
                        </Button>
                    </div>
                </div>
                {panelTestEmailResult && (
                    <div
                        data-testid="admin-panel-test-email-result"
                        className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs flex items-center gap-2 ${
                            panelTestEmailResult.ok
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                                : "border-red-500/30 bg-red-500/10 text-red-300"
                        }`}
                    >
                        {panelTestEmailResult.ok ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                        ) : (
                            <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                        )}
                        <span>{panelTestEmailResult.message}</span>
                    </div>
                )}
            </div>

            {/* Pannello credenziali temporanee appena generate */}
            {savedCredentials && (
                <div
                    className="rounded-3xl border border-brand/40 bg-navy-700/80 p-5 sm:p-6 space-y-4 shadow-xl"
                    data-testid="admin-generated-credentials"
                >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                            <div className="h-10 w-10 rounded-xl bg-brand/15 border border-brand/30 flex items-center justify-center text-brand shrink-0">
                                <KeyRound className="h-5 w-5" />
                            </div>
                            <div>
                                <h3 className="font-display font-bold text-base text-white">
                                    Credenziali temporanee generate per {savedCredentials.aziendaNome}
                                </h3>
                                <p className="text-xs text-slate-300 mt-0.5">
                                    Password salvata su Neon come hash sicuro con blocco cambio password al primo accesso (
                                    <code className="text-brand">deve_cambiare_password = true</code>).
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setSavedCredentials(null)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                            aria-label="Chiudi riepilogo credenziali"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div className="rounded-xl border border-white/10 bg-navy/70 p-3 space-y-1">
                            <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Email artigiano</p>
                            <p className="text-sm text-white font-medium break-all" data-testid="admin-credentials-email">
                                {savedCredentials.email}
                            </p>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-navy/70 p-3 space-y-1">
                            <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Link di login</p>
                            <p className="text-xs text-slate-200 break-all" data-testid="admin-credentials-login-url">
                                {savedCredentials.login_url}
                            </p>
                        </div>
                        <div className="rounded-xl border border-brand/35 bg-navy/90 p-3 space-y-1.5">
                            <p className="text-[11px] uppercase tracking-wider text-brand font-semibold">Password temporanea</p>
                            <div className="flex items-center justify-between gap-2">
                                <code
                                    className="text-sm font-mono font-bold text-white select-all"
                                    data-testid="admin-credentials-temp-password"
                                >
                                    {savedCredentials.temporary_password}
                                </code>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleCopyText(savedCredentials.temporary_password, "Password temporanea")}
                                    data-testid="admin-credentials-copy-password"
                                    className="rounded-lg border-white/15 text-slate-200 hover:bg-white/10 h-7 px-2 text-xs gap-1 shrink-0"
                                >
                                    <Copy className="h-3.5 w-3.5 text-brand" /> Copia
                                </Button>
                            </div>
                        </div>
                    </div>

                    {savedCredentials.welcome_email && (
                        <div
                            data-testid="admin-credentials-welcome-status"
                            className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-center gap-2 ${
                                savedCredentials.welcome_email.sent
                                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                                    : "border-red-500/30 bg-red-500/10 text-red-300"
                            }`}
                        >
                            {savedCredentials.welcome_email.sent ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                            ) : (
                                <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                            )}
                            <span>
                                {savedCredentials.welcome_email.sent
                                    ? `Email di benvenuto inviata da info@mail.casalavoropro.com a ${savedCredentials.email}.`
                                    : `Invio email di benvenuto non riuscito: ${savedCredentials.welcome_email.error || "verifica la configurazione Resend."}`}
                            </span>
                        </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2.5">
                        <Button
                            type="button"
                            size="sm"
                            disabled={sendingWelcomeBusy}
                            onClick={() => handleSendWelcomeFromCard(false)}
                            data-testid="admin-credentials-send-welcome"
                            className="rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold gap-1.5"
                        >
                            <Send className="h-3.5 w-3.5" />
                            {sendingWelcomeBusy
                                ? "Invio in corso…"
                                : savedCredentials.welcome_email?.sent
                                  ? "Reinvia email di benvenuto"
                                  : "Invia email di benvenuto"}
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                                handleCopyText(
                                    `Accesso CasaLavoroPRO\nLink: ${savedCredentials.login_url}\nEmail: ${savedCredentials.email}\nPassword temporanea: ${savedCredentials.temporary_password}`,
                                    "Credenziali complete"
                                )
                            }
                            data-testid="admin-credentials-copy-all"
                            className="rounded-xl border-white/15 text-slate-200 hover:bg-white/5 gap-1.5"
                        >
                            <Copy className="h-3.5 w-3.5 text-brand" /> Copia email, link e password
                        </Button>
                    </div>
                </div>
            )}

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
                                    const isGeocodeBusy = geocodeBusyId === az.id;
                                    const isSuspended = Boolean(az.suspended) || az.attivo === false;
                                    const isVerified = Boolean(az.is_verified ?? az.verificato ?? az.verificata ?? az.verified);
                                    const isProPlan = Boolean(az.is_premium || az.plan === "pro" || az.piano === "pro");
                                    const hasCoords = Boolean(extractLatLngFromLocation(az.location));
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
                                                        verified={isVerified && !isSuspended}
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
                                                {(az.zone?.length > 0 || az.indirizzo || az.indirizzo_2 || az.indirizzo_3) && (
                                                    <p className="mt-2 inline-flex items-start gap-1 text-xs text-slate-400">
                                                        <MapPin className="h-3.5 w-3.5 text-brand shrink-0 mt-0.5" />
                                                        <span>
                                                            {[az.indirizzo, az.indirizzo_2, az.indirizzo_3].filter(Boolean).join(" · ") ||
                                                                az.zone.join(", ")}
                                                        </span>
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
                                                {az.pec && (
                                                    <div className="flex items-center gap-1.5 break-all" data-testid={`admin-azienda-pec-${az.id}`}>
                                                        <span className="inline-flex items-center rounded border border-brand/40 bg-brand/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand shrink-0">
                                                            PEC
                                                        </span>
                                                        <span className="text-slate-200">{az.pec}</span>
                                                    </div>
                                                )}
                                                {!az.telefono && !az.email && !az.pec && (
                                                    <span className="text-slate-500">Nessun contatto</span>
                                                )}
                                            </td>

                                            <td className="py-4 px-4 min-w-[175px]">
                                                <div className="flex flex-col items-start gap-1.5">
                                                    {isVerified ? (
                                                        <span
                                                            data-testid={`admin-azienda-status-verified-${az.id}`}
                                                            className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400"
                                                        >
                                                            <ShieldCheck className="h-3 w-3" /> Verificata
                                                        </span>
                                                    ) : (
                                                        <span
                                                            data-testid={`admin-azienda-status-pending-${az.id}`}
                                                            className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300"
                                                        >
                                                            In attesa
                                                        </span>
                                                    )}

                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        {isProPlan ? (
                                                            <span
                                                                data-testid={`admin-azienda-status-pro-${az.id}`}
                                                                className="rounded-full bg-brand/20 border border-brand/40 px-2.5 py-0.5 text-[11px] font-bold text-brand uppercase"
                                                            >
                                                                PRO
                                                            </span>
                                                        ) : (
                                                            <span
                                                                data-testid={`admin-azienda-status-free-${az.id}`}
                                                                className="rounded-full bg-white/5 border border-white/15 px-2.5 py-0.5 text-[11px] font-medium text-slate-300"
                                                            >
                                                                Free
                                                            </span>
                                                        )}

                                                        {isSuspended ? (
                                                            <span
                                                                data-testid={`admin-azienda-status-suspended-${az.id}`}
                                                                className="inline-flex items-center gap-1 rounded-full bg-red-500/15 border border-red-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-red-400"
                                                            >
                                                                <ShieldAlert className="h-3 w-3" /> Sospesa
                                                            </span>
                                                        ) : (
                                                            <span
                                                                data-testid={`admin-azienda-status-active-${az.id}`}
                                                                className="rounded-full bg-cyan-500/15 border border-cyan-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300"
                                                            >
                                                                Attiva
                                                            </span>
                                                        )}
                                                    </div>

                                                    {hasCoords ? (
                                                        <span className="text-[11px] font-medium text-emerald-400" data-testid={`admin-azienda-pin-ok-${az.id}`}>
                                                            ● Su mappa
                                                        </span>
                                                    ) : (
                                                        <span className="text-[11px] font-medium text-amber-300" data-testid={`admin-azienda-pin-missing-${az.id}`}>
                                                            ○ Senza coordinate
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="py-4 px-4 text-right min-w-[260px]">
                                                <div className="flex flex-wrap items-center justify-end gap-1.5">
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        disabled={isBusy}
                                                        onClick={() =>
                                                            handleQuickUpdate(
                                                                az,
                                                                {
                                                                    verified: !isVerified,
                                                                    verificato: !isVerified,
                                                                    verificata: !isVerified,
                                                                    is_verified: !isVerified,
                                                                    verification_status: !isVerified ? "verificata" : "pending",
                                                                },
                                                                !isVerified
                                                                    ? `"${az.nome}" verificata.`
                                                                    : `Verifica revocata per "${az.nome}".`
                                                            )
                                                        }
                                                        data-testid={`admin-azienda-verify-${az.id}`}
                                                        className={`rounded-xl text-xs h-8 px-2.5 gap-1 ${
                                                            isVerified
                                                                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-amber-500/15 hover:text-amber-200 hover:border-amber-500/35"
                                                                : "bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border-emerald-500/30"
                                                        }`}
                                                    >
                                                        {isVerified ? (
                                                            <>
                                                                <ShieldAlert className="h-3.5 w-3.5" /> Revoca verifica
                                                            </>
                                                        ) : (
                                                            <>
                                                                <CheckCircle2 className="h-3.5 w-3.5" /> Verifica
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
                                                                az,
                                                                {
                                                                    plan: isProPlan ? "free" : "pro",
                                                                    piano: isProPlan ? "free" : "pro",
                                                                    is_premium: !isProPlan,
                                                                    subscription_status: isProPlan ? "none" : "active",
                                                                },
                                                                isProPlan
                                                                    ? `Piano PRO disattivato per "${az.nome}".`
                                                                    : `Piano PRO attivato per "${az.nome}".`
                                                            )
                                                        }
                                                        data-testid={`admin-azienda-pro-${az.id}`}
                                                        className={`rounded-xl text-xs h-8 px-2.5 gap-1 ${
                                                            isProPlan
                                                                ? "border-brand/50 bg-brand/15 text-brand hover:bg-white/10 hover:text-slate-200"
                                                                : "border-white/15 text-slate-200 hover:border-brand/50 hover:text-brand hover:bg-brand/10"
                                                        }`}
                                                    >
                                                        <Star className="h-3.5 w-3.5" />
                                                        {isProPlan ? "Disattiva PRO" : "Attiva PRO"}
                                                    </Button>

                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        disabled={isBusy}
                                                        onClick={() =>
                                                            handleQuickUpdate(
                                                                az,
                                                                { suspended: !isSuspended, attivo: isSuspended },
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
                                                        disabled={isBusy || isGeocodeBusy}
                                                        onClick={() => handleGeocodeSingleCompany(az)}
                                                        data-testid={`admin-azienda-geocode-${az.id}`}
                                                        className="rounded-xl border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/15 text-xs h-8 px-2.5 gap-1"
                                                    >
                                                        {isGeocodeBusy ? (
                                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                        ) : (
                                                            <Compass className="h-3.5 w-3.5" />
                                                        )}
                                                        {hasCoords ? "Aggiorna mappa" : "Geolocalizza"}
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

                                                    {(() => {
                                                        const waUrl = buildReviewRequestWhatsAppUrl(az);
                                                        const waConfirmUrl = buildWhatsAppConfirmationLink(az);
                                                        const hasEmail = Boolean((az.email || az.pec || "").trim().includes("@"));
                                                        const isEmailBusy = sendingReviewEmailId === az.id;
                                                        return (
                                                            <>
                                                                {waConfirmUrl ? (
                                                                    <a
                                                                        href={waConfirmUrl}
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        data-testid={`admin-azienda-whatsapp-confirm-${az.id}`}
                                                                        title={`Apri conferma WhatsApp dati scheda per ${az.nome}`}
                                                                        className="inline-flex items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-2.5 h-8 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 hover:border-emerald-400/60 transition-colors gap-1"
                                                                    >
                                                                        <MessageCircle className="h-3.5 w-3.5 text-emerald-300" />
                                                                        Apri conferma WhatsApp
                                                                    </a>
                                                                ) : (
                                                                    <Button
                                                                        type="button"
                                                                        size="sm"
                                                                        variant="outline"
                                                                        disabled
                                                                        data-testid={`admin-azienda-whatsapp-confirm-${az.id}`}
                                                                        title="Numero WhatsApp o telefono mancante o non valido"
                                                                        className="rounded-xl border-white/10 bg-navy-800/40 text-slate-500 text-xs h-8 px-2.5 gap-1 disabled:opacity-50"
                                                                    >
                                                                        <MessageCircle className="h-3.5 w-3.5" />
                                                                        Apri conferma WhatsApp
                                                                    </Button>
                                                                )}

                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="outline"
                                                                    onClick={() => handleCopyWhatsAppConfirmation(az)}
                                                                    data-testid={`admin-azienda-copy-confirm-${az.id}`}
                                                                    title="Copia messaggio di conferma dati aziendali"
                                                                    className="rounded-xl border-white/15 bg-navy-800 text-slate-200 hover:border-emerald-400/50 hover:text-emerald-200 hover:bg-emerald-500/10 text-xs h-8 px-2.5 gap-1"
                                                                >
                                                                    <Copy className="h-3.5 w-3.5 text-emerald-300" />
                                                                    Copia messaggio
                                                                </Button>

                                                                {waUrl ? (
                                                                    <a
                                                                        href={waUrl}
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        data-testid={`admin-azienda-whatsapp-review-${az.id}`}
                                                                        title={`Chiedi recensione su WhatsApp a ${az.nome}`}
                                                                        className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-navy-800 px-2.5 h-8 text-xs font-medium text-slate-200 hover:border-brand/50 hover:text-brand hover:bg-brand/10 transition-colors gap-1"
                                                                    >
                                                                        <MessageCircle className="h-3.5 w-3.5 text-brand" />
                                                                        WhatsApp
                                                                    </a>
                                                                ) : (
                                                                    <span
                                                                        title="Numero WhatsApp o telefono non presente"
                                                                        className="inline-flex items-center justify-center rounded-xl border border-white/10 bg-navy-800/40 px-2.5 h-8 text-xs text-slate-500 cursor-not-allowed gap-1"
                                                                    >
                                                                        <MessageCircle className="h-3.5 w-3.5" />
                                                                        WhatsApp
                                                                    </span>
                                                                )}

                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="outline"
                                                                    onClick={() => setReviewInviteCompany(az)}
                                                                    data-testid={`admin-azienda-review-invite-${az.id}`}
                                                                    title={`Genera link diretto recensione WhatsApp (no login) per ${az.nome}`}
                                                                    className="rounded-xl border-brand/40 bg-brand/15 text-brand hover:bg-brand/25 hover:border-brand/60 text-xs h-8 px-2.5 gap-1 font-semibold"
                                                                >
                                                                    <Link2 className="h-3.5 w-3.5" />
                                                                    Link recensione
                                                                </Button>

                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="outline"
                                                                    disabled={!hasEmail || isEmailBusy}
                                                                    onClick={() => handleSendReviewRequestEmail(az)}
                                                                    data-testid={`admin-azienda-email-review-${az.id}`}
                                                                    title={
                                                                        hasEmail
                                                                            ? `Invia richiesta recensione via email a ${az.email || az.pec}`
                                                                            : "Nessun indirizzo email o PEC disponibile"
                                                                    }
                                                                    className="rounded-xl border-white/15 bg-navy-800 text-slate-200 hover:border-brand/50 hover:text-brand hover:bg-brand/10 text-xs h-8 px-2.5 gap-1 disabled:opacity-45"
                                                                >
                                                                    {isEmailBusy ? (
                                                                        <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" />
                                                                    ) : (
                                                                        <Mail className="h-3.5 w-3.5 text-brand" />
                                                                    )}
                                                                    Email
                                                                </Button>
                                                            </>
                                                        );
                                                    })()}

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
                    role="dialog"
                    aria-modal="true"
                    aria-label={formModal.mode === "create" ? "Nuova Azienda" : "Modifica Profilo Azienda"}
                    onKeyDown={(e) => {
                        if (e.key === "Escape") {
                            e.stopPropagation();
                            closeFormModal();
                        }
                    }}
                    data-testid="admin-azienda-edit-modal"
                >
                    <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-white/15 bg-navy-800 p-6 sm:p-7 shadow-2xl">
                        <div className="flex items-center justify-between gap-3 mb-5">
                            <h2 className="font-display font-bold text-xl text-white">
                                {formModal.mode === "create" ? "Nuova Azienda" : "Modifica Profilo Azienda"}
                            </h2>
                            <button
                                type="button"
                                onClick={closeFormModal}
                                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                                aria-label="Chiudi"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSaveModal} className="space-y-4">
                            {formModal.mode === "create" && (
                                <div
                                    className="rounded-2xl border border-brand/30 bg-brand/5 p-4 space-y-3"
                                    data-testid="admin-azienda-autofill-section"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <Label
                                            htmlFor="admin-azienda-autofill-textarea"
                                            className="flex items-center gap-2 font-display font-bold text-sm text-white cursor-pointer"
                                        >
                                            <Sparkles className="h-4 w-4 text-brand shrink-0" />
                                            Compilazione automatica da testo
                                        </Label>
                                        <span className="text-[11px] text-slate-400">
                                            Ctrl+Invio per estrarre · Scheda Maps, firma email, WhatsApp o sito
                                        </span>
                                    </div>
                                    <Textarea
                                        id="admin-azienda-autofill-textarea"
                                        rows={4}
                                        value={quickFillText}
                                        onChange={(e) => setQuickFillText(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                                                e.preventDefault();
                                                handleExtractCompanyFromText();
                                            }
                                        }}
                                        placeholder={
                                            "Incolla qui i dati grezzi dell'azienda (es. Edilizia Rossi Srl\nVia Roma 12, 36100 Vicenza (VI)\nTel. 0444 123456 - Cell. 333 9876543\nEmail: info@edilrossi.it - www.edilrossi.it\nP.IVA 01234567890)"
                                        }
                                        data-testid="admin-azienda-autofill-textarea"
                                        className="bg-navy/85 border-white/15 text-white text-xs placeholder:text-slate-500 resize-y focus-visible:ring-2 focus-visible:ring-brand"
                                    />
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={handleExtractCompanyFromText}
                                            data-testid="admin-azienda-autofill-extract"
                                            className="rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-semibold gap-1.5 focus-visible:ring-2 focus-visible:ring-brand"
                                        >
                                            <Sparkles className="h-3.5 w-3.5" /> Estrai e compila
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={!quickFillText && quickFillSummary.length === 0 && !quickFillEmpty}
                                            onClick={() => {
                                                setQuickFillText("");
                                                setQuickFillSummary([]);
                                                setQuickFillMissing([]);
                                                setQuickFillEmpty(false);
                                            }}
                                            data-testid="admin-azienda-autofill-clear"
                                            className="rounded-xl border-white/15 text-slate-300 hover:bg-white/10 text-xs focus-visible:ring-2 focus-visible:ring-brand"
                                        >
                                            Svuota testo
                                        </Button>
                                    </div>
                                    {(quickFillSummary.length > 0 || quickFillEmpty) && (
                                        <div className="space-y-1 text-xs" aria-live="polite">
                                            {quickFillSummary.length > 0 && (
                                                <p
                                                    className="text-emerald-300 font-medium"
                                                    data-testid="admin-azienda-autofill-summary"
                                                >
                                                    Compilati: {quickFillSummary.join(", ")}
                                                </p>
                                            )}
                                            {quickFillMissing.length > 0 && (
                                                <p
                                                    className="text-amber-300/90"
                                                    data-testid="admin-azienda-autofill-missing"
                                                >
                                                    Da controllare: {quickFillMissing.join(", ")}
                                                </p>
                                            )}
                                            {quickFillEmpty && (
                                                <p className="text-amber-300">
                                                    Nessun dato riconosciuto automaticamente.
                                                </p>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Logo Upload + Preview */}
                            <div
                                onPaste={handleLogoClipboardPaste}
                                className="rounded-2xl border border-white/10 bg-navy/50 p-4 flex flex-col sm:flex-row sm:items-center gap-4"
                            >
                                <AziendaAvatar
                                    nome={formModal.nome || "AZ"}
                                    logo={formModal.logo_url}
                                    verified={formModal.verified && !formModal.suspended}
                                    size="h-16 w-16 text-lg"
                                />
                                <div className="flex-1 space-y-2">
                                    <Label className="text-slate-300 text-xs">Logo aziendale (URL, carica o incolla immagine)</Label>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Input
                                            value={formModal.logo_url}
                                            onChange={(e) => {
                                                setLogoMeta(null);
                                                setFormModal((p) => ({ ...p, logo_url: e.target.value }));
                                            }}
                                            placeholder="https://… oppure carica/incolla un file logo"
                                            className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-[200px] bg-navy/80 border-white/10 text-white text-xs"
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
                                                onClick={() => {
                                                    setLogoMeta(null);
                                                    setFormModal((p) => ({ ...p, logo_url: "" }));
                                                }}
                                                className="rounded-xl text-slate-400 hover:text-white text-xs"
                                            >
                                                Rimuovi
                                            </Button>
                                        )}
                                    </div>
                                    {logoMeta && (
                                        <p className="text-[11px] text-emerald-400" data-testid="admin-azienda-logo-resized-notice">
                                            Anteprima ridimensionata: {logoMeta.width}×{logoMeta.height}px
                                            {logoMeta.sizeBytes ? ` · ${formatImageBytes(logoMeta.sizeBytes)}` : ""} (pronta per il salvataggio)
                                        </p>
                                    )}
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
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <Label className="text-slate-300">
                                            Categorie (separate da virgola)
                                            {apiCategoriesSource === "neon" && (
                                                <span className="ml-2 text-[10px] font-medium text-emerald-400">
                                                    Live Neon ({apiCategories.length})
                                                </span>
                                            )}
                                        </Label>
                                        <button
                                            type="button"
                                            onClick={() => setNewCatOpen((v) => !v)}
                                            data-testid="admin-azienda-toggle-new-category"
                                            className="inline-flex items-center gap-1 rounded-lg border border-brand/40 bg-brand/10 px-2.5 py-1 text-[11px] font-semibold text-brand hover:bg-brand/20 transition-colors"
                                        >
                                            <Plus className="h-3 w-3" />
                                            Nuova categoria
                                        </button>
                                    </div>
                                    {newCatOpen && (
                                        <div
                                            className="flex flex-wrap items-center gap-2 rounded-xl border border-brand/30 bg-brand/5 p-2.5"
                                            data-testid="admin-azienda-new-category-box"
                                        >
                                            <Input
                                                value={newCatName}
                                                onChange={(e) => setNewCatName(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === "Enter") {
                                                        e.preventDefault();
                                                        handleCreateInlineCategory();
                                                    } else if (e.key === "Escape") {
                                                        setNewCatOpen(false);
                                                    }
                                                }}
                                                placeholder="Es. Domotica Avanzata, Piscine…"
                                                data-testid="admin-azienda-new-category-input"
                                                disabled={newCatBusy}
                                                className="flex-1 min-w-[180px] h-8 bg-navy/90 border-white/15 text-white text-xs"
                                            />
                                            <Button
                                                type="button"
                                                size="sm"
                                                disabled={newCatBusy || !newCatName.trim()}
                                                onClick={handleCreateInlineCategory}
                                                data-testid="admin-azienda-new-category-save"
                                                className="h-8 rounded-lg bg-brand hover:bg-brand-dark text-white text-xs font-semibold px-3"
                                            >
                                                {newCatBusy ? (
                                                    <>
                                                        <Loader2 className="h-3 w-3 mr-1 animate-spin" /> Salvataggio…
                                                    </>
                                                ) : (
                                                    "Salva e seleziona"
                                                )}
                                            </Button>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                disabled={newCatBusy}
                                                onClick={() => {
                                                    setNewCatOpen(false);
                                                    setNewCatName("");
                                                }}
                                                className="h-8 rounded-lg text-slate-400 hover:text-white text-xs px-2"
                                            >
                                                Annulla
                                            </Button>
                                        </div>
                                    )}
                                    <Input
                                        value={formModal.categorieText}
                                        onChange={(e) => setFormModal((p) => ({ ...p, categorieText: e.target.value }))}
                                        placeholder="Es. Edilizia, Idraulica, Ristrutturazioni"
                                        data-testid="admin-azienda-input-categorie"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                        {allCategories.map((cat) => {
                                            const selected = formModal.categorieText
                                                .split(",")
                                                .map((s) => normalizeCategoryLabel(s).toLowerCase())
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
                                <div className="space-y-1.5 sm:col-span-2">
                                    <Label className="text-slate-300">Sottocategorie / Specializzazioni (separate da virgola)</Label>
                                    <Input
                                        value={formModal.sottocategorieText || ""}
                                        onChange={(e) => setFormModal((p) => ({ ...p, sottocategorieText: e.target.value }))}
                                        placeholder="Es. Opere murarie e tramezzature, Sicurezza sul lavoro / D.Lgs. 81/08"
                                        data-testid="admin-azienda-input-sottocategorie"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                    {availableModalSubcategories.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 pt-1" data-testid="admin-azienda-subcategories-chips">
                                            {availableModalSubcategories.map((sub) => {
                                                const selected = (formModal.sottocategorieText || "")
                                                    .split(",")
                                                    .map((s) => normalizeCategoryLabel(s).toLowerCase())
                                                    .includes(sub.toLowerCase());
                                                return (
                                                    <button
                                                        key={sub}
                                                        type="button"
                                                        onClick={() => toggleSubcategoryChip(sub)}
                                                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium border transition-colors ${
                                                            selected
                                                                ? "bg-brand/20 border-brand text-white"
                                                                : "bg-white/5 border-white/10 text-slate-400 hover:text-white"
                                                        }`}
                                                    >
                                                        + {sub}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                    {modalHasCorsi && (
                                        <div className="pt-2">
                                            <CorsiFormazioneSelector
                                                selectedSubcategories={selectedModalSubcategories}
                                                onAddCourse={addModalCourse}
                                                onRemoveCourse={removeModalCourse}
                                                testIdPrefix="admin-azienda-corsi"
                                                allowCustom
                                                compact
                                            />
                                        </div>
                                    )}
                                </div>
                                <div className="space-y-1.5 sm:col-span-2">
                                    <Label className="text-slate-300">Città / Zone (separate da virgola)</Label>
                                    <Input
                                        value={formModal.zoneText}
                                        onChange={(e) => setFormModal((p) => ({ ...p, zoneText: e.target.value }))}
                                        placeholder="Es. Milano, Monza, Bergamo"
                                        data-testid="admin-azienda-input-zone"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                                <div className="space-y-1.5 sm:col-span-2">
                                    <Label className="text-slate-300">Indirizzo principale / Sede legale *</Label>
                                    <Input
                                        required
                                        value={formModal.indirizzo}
                                        onChange={(e) => setFormModal((p) => ({ ...p, indirizzo: e.target.value }))}
                                        placeholder="Via Roma 10, Milano"
                                        data-testid="admin-azienda-input-indirizzo"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-slate-300">Seconda sede / Operativa (opzionale)</Label>
                                    <Input
                                        value={formModal.indirizzo_2}
                                        onChange={(e) => setFormModal((p) => ({ ...p, indirizzo_2: e.target.value }))}
                                        placeholder="Via Milano 24, Monza"
                                        data-testid="admin-azienda-input-indirizzo-2"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-slate-300">Terza sede (opzionale)</Label>
                                    <Input
                                        value={formModal.indirizzo_3}
                                        onChange={(e) => setFormModal((p) => ({ ...p, indirizzo_3: e.target.value }))}
                                        placeholder="Corso Italia 5, Bergamo"
                                        data-testid="admin-azienda-input-indirizzo-3"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                                <div className="space-y-2 sm:col-span-2 rounded-2xl border border-white/10 bg-navy/50 p-3.5">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div>
                                            <Label className="text-slate-200 flex items-center gap-1.5">
                                                <Compass className="h-3.5 w-3.5 text-brand" />
                                                Posizione su mappa (Geocoding automatico)
                                            </Label>
                                            <p className="text-[11px] text-slate-400 mt-0.5">
                                                Se lasci vuoto, le coordinate vengono calcolate automaticamente al salvataggio da indirizzo e città.
                                            </p>
                                        </div>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={geocodingModalBusy}
                                            onClick={handlePreviewGeocodeModal}
                                            data-testid="admin-azienda-geocode-preview-button"
                                            className="rounded-xl border-brand/40 text-brand hover:bg-brand/15 text-xs h-8 gap-1.5"
                                        >
                                            {geocodingModalBusy ? (
                                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                                <MapPin className="h-3.5 w-3.5" />
                                            )}
                                            Calcola da indirizzo
                                        </Button>
                                    </div>
                                    <LocationPicker
                                        value={(() => {
                                            const pt = extractLatLngFromLocation(formModal.location);
                                            if (!pt) return null;
                                            return {
                                                lat: pt.lat,
                                                lng: pt.lng,
                                                label: `Pin attivo: ${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)}`,
                                            };
                                        })()}
                                        onChange={(nextGeo) => {
                                            if (!nextGeo) {
                                                setFormModal((p) =>
                                                    p ? { ...p, location: null, locationManual: false } : p
                                                );
                                                return;
                                            }
                                            setFormModal((p) =>
                                                p
                                                    ? {
                                                          ...p,
                                                          location: {
                                                              type: "Point",
                                                              coordinates: [nextGeo.lng, nextGeo.lat],
                                                          },
                                                          locationManual: true,
                                                      }
                                                    : p
                                            );
                                        }}
                                        testPrefix="admin-azienda-location"
                                        placeholder="Cerca manualmente un indirizzo preciso per spostare il pin (opzionale)"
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
                                    <Label className="text-slate-300">Sito web</Label>
                                    <Input
                                        value={formModal.sito}
                                        onChange={(e) => setFormModal((p) => ({ ...p, sito: e.target.value }))}
                                        placeholder="https://www.azienda.it"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-slate-300">
                                        Email (ordinaria)
                                    </Label>
                                    <Input
                                        type="email"
                                        value={formModal.email}
                                        onChange={(e) => {
                                            const nextEmail = e.target.value;
                                            setFormModal((p) => ({ ...p, email: nextEmail }));
                                            setModalTestEmailTo(nextEmail || formModal.pec || "");
                                        }}
                                        placeholder="info@azienda.it"
                                        data-testid="admin-azienda-input-email"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-slate-300 flex items-center gap-1.5">
                                        <span>Email PEC</span>
                                        <span className="rounded border border-brand/35 bg-brand/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand">
                                            PEC
                                        </span>
                                    </Label>
                                    <Input
                                        type="email"
                                        value={formModal.pec || ""}
                                        onChange={(e) => {
                                            const nextPec = e.target.value;
                                            setFormModal((p) => ({ ...p, pec: nextPec }));
                                            if (!formModal.email) {
                                                setModalTestEmailTo(nextPec);
                                            }
                                        }}
                                        placeholder="azienda@pec.it"
                                        data-testid="admin-azienda-input-pec"
                                        className="bg-navy/80 border-white/10 text-white"
                                    />
                                </div>
                            </div>

                            {formModal.create_account && (
                                <p className="text-[11px] text-slate-400">
                                    Per generare le credenziali di accesso è necessario indicare almeno un indirizzo tra Email (ordinaria) ed Email PEC.
                                </p>
                            )}

                            {/* Accesso artigiano, email di prova e password temporanea */}
                            <div
                                className="rounded-2xl border border-white/10 bg-navy/50 p-4 space-y-3"
                                data-testid="admin-azienda-auth-email-section"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <KeyRound className="h-4 w-4 text-brand" />
                                        <h3 className="font-display font-bold text-sm text-white">
                                            Accesso Artigiano &amp; Invio Email (Resend)
                                        </h3>
                                    </div>
                                    <span className="text-[11px] text-slate-400">
                                        Mittente: info@mail.casalavoropro.com
                                    </span>
                                </div>

                                <div className="space-y-2">
                                    <Label className="text-slate-300 text-xs">
                                        Verifica invio prima di salvare (email di prova da info@mail.casalavoropro.com)
                                    </Label>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Input
                                            type="email"
                                            value={modalTestEmailTo || formModal.email || formModal.pec || ""}
                                            onChange={(e) => setModalTestEmailTo(e.target.value)}
                                            placeholder="Email destinatario per test (es. info@azienda.it)"
                                            data-testid="admin-azienda-test-email-input"
                                            className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-[200px] h-9 bg-navy/80 border-white/10 text-white text-xs"
                                        />
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={modalTestEmailBusy}
                                            onClick={() =>
                                                handleSendTestEmail({
                                                    targetEmail: modalTestEmailTo || formModal.email || formModal.pec || "",
                                                    companyName: formModal.nome,
                                                    setBusy: setModalTestEmailBusy,
                                                    setResult: setModalTestEmailResult,
                                                })
                                            }
                                            data-testid="admin-azienda-test-email-button"
                                            className="rounded-xl border-brand/50 text-brand hover:bg-brand/15 h-9 text-xs font-semibold gap-1.5"
                                        >
                                            <Send className="h-3.5 w-3.5" />
                                            {modalTestEmailBusy ? "Invio…" : "Email di prova"}
                                        </Button>
                                    </div>
                                    {modalTestEmailResult && (
                                        <div
                                            data-testid="admin-azienda-test-email-result"
                                            className={`rounded-xl border px-3 py-2 text-xs flex items-center gap-2 ${
                                                modalTestEmailResult.ok
                                                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                                                    : "border-red-500/30 bg-red-500/10 text-red-300"
                                            }`}
                                        >
                                            {modalTestEmailResult.ok ? (
                                                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                                            ) : (
                                                <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                                            )}
                                            <span>{modalTestEmailResult.message}</span>
                                        </div>
                                    )}
                                </div>

                                <div className="pt-2 border-t border-white/10 space-y-2">
                                    <label className="flex items-start gap-2.5 text-xs text-slate-200 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(formModal.create_account)}
                                            onChange={(e) =>
                                                setFormModal((p) => ({
                                                    ...p,
                                                    create_account: e.target.checked,
                                                    send_welcome_email: e.target.checked ? p.send_welcome_email : false,
                                                }))
                                            }
                                            data-testid="admin-azienda-create-account-checkbox"
                                            className="mt-0.5 h-3.5 w-3.5 accent-[#FF5A1F]"
                                        />
                                        <span>
                                            {formModal.mode === "create"
                                                ? "Genera password temporanea su Neon e imposta il cambio password obbligatorio al primo accesso (deve_cambiare_password = true)."
                                                : "Genera una nuova password temporanea su Neon e imposta il cambio password obbligatorio al primo accesso (deve_cambiare_password = true)."}
                                        </span>
                                    </label>

                                    <label
                                        className={`flex items-start gap-2.5 text-xs ${
                                            formModal.create_account
                                                ? "text-slate-200 cursor-pointer"
                                                : "text-slate-500 cursor-not-allowed"
                                        }`}
                                    >
                                        <input
                                            type="checkbox"
                                            disabled={!formModal.create_account}
                                            checked={Boolean(formModal.create_account && formModal.send_welcome_email)}
                                            onChange={(e) =>
                                                setFormModal((p) => ({ ...p, send_welcome_email: e.target.checked }))
                                            }
                                            data-testid="admin-azienda-send-welcome-checkbox"
                                            className="mt-0.5 h-3.5 w-3.5 accent-[#FF5A1F]"
                                        />
                                        <span>
                                            Invia email di benvenuto da info@mail.casalavoropro.com al salvataggio (con link di login, email e password temporanea).
                                        </span>
                                    </label>

                                    {formModal.create_account && (
                                        <p className="text-[11px] text-slate-400">
                                            Dopo il salvataggio la password temporanea generata verrà mostrata a schermo per poterla copiare.
                                        </p>
                                    )}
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

                            {/* Foto dei lavori svolti (Galleria portfolio) */}
                            <div
                                onPaste={handleWorkPhotosClipboardPaste}
                                className="rounded-2xl border border-white/10 bg-navy/50 p-4 space-y-3"
                                data-testid="admin-azienda-work-photos-section"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <Camera className="h-4 w-4 text-brand" />
                                        <h3 className="font-display font-bold text-sm text-white">
                                            Foto dei lavori svolti ({formModal.foto?.length || 0})
                                        </h3>
                                    </div>
                                    <span className="text-[11px] text-slate-400">
                                        Galleria portfolio visibile nella scheda pubblica dell&apos;azienda
                                    </span>
                                </div>

                                <div className="space-y-2">
                                    <Textarea
                                        rows={2}
                                        value={workPhotoUrlInput}
                                        onChange={(e) => setWorkPhotoUrlInput(e.target.value)}
                                        placeholder="Incolla uno o più URL immagini (uno per riga o separati da virgola) oppure incolla un'immagine…"
                                        data-testid="admin-azienda-work-photos-url-input"
                                        className="bg-navy/80 border-white/10 text-white text-xs leading-relaxed"
                                    />
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={!workPhotoUrlInput.trim()}
                                            onClick={handleAddWorkPhotoUrls}
                                            data-testid="admin-azienda-work-photos-add-url"
                                            className="rounded-xl border-white/15 text-slate-200 hover:bg-white/5 gap-1.5 h-8 text-xs"
                                        >
                                            <Plus className="h-3.5 w-3.5 text-brand" /> Aggiungi URL
                                        </Button>
                                        <input
                                            ref={workPhotosInputRef}
                                            type="file"
                                            accept="image/*"
                                            multiple
                                            onChange={handleWorkPhotosUpload}
                                            className="hidden"
                                        />
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={workPhotosBusy}
                                            onClick={() => workPhotosInputRef.current?.click()}
                                            data-testid="admin-azienda-work-photos-upload"
                                            className="rounded-xl border-white/15 text-slate-200 hover:bg-white/5 gap-1.5 h-8 text-xs"
                                        >
                                            <ImagePlus className="h-3.5 w-3.5 text-brand" />
                                            {workPhotosBusy ? "Ridimensiono…" : "Carica file foto"}
                                        </Button>
                                    </div>
                                    {(formModal.foto || []).some((p) => p._meta) && (
                                        <p className="text-[11px] text-emerald-400" data-testid="admin-azienda-work-photos-resized-notice">
                                            Anteprima aggiornata: foto ridimensionate (max 800px WebP) e compresse, pronte per il salvataggio su Neon.
                                        </p>
                                    )}
                                </div>

                                {formModal.foto?.length > 0 && (
                                    <div
                                        className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1"
                                        data-testid="admin-azienda-work-photos-preview"
                                    >
                                        {formModal.foto.map((photo, idx) => (
                                            <div
                                                key={photo.id || idx}
                                                className="relative group rounded-xl overflow-hidden border border-white/10 bg-navy-800/70"
                                                data-testid={`admin-azienda-work-photo-item-${photo.id || idx}`}
                                            >
                                                <img
                                                    src={resolveWorkPhotoUrl(photo.path)}
                                                    alt={photo.filename || `Lavoro ${idx + 1}`}
                                                    className="w-full h-24 object-cover"
                                                />
                                                {photo._meta && (
                                                    <span className="absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] text-emerald-300">
                                                        {photo._meta.width}×{photo._meta.height}
                                                        {photo._meta.sizeBytes ? ` · ${formatImageBytes(photo._meta.sizeBytes)}` : ""}
                                                    </span>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveWorkPhoto(photo.id)}
                                                    data-testid={`admin-azienda-work-photo-remove-${photo.id || idx}`}
                                                    aria-label="Rimuovi foto lavoro"
                                                    title="Rimuovi foto"
                                                    className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-black/70 hover:bg-red-600 text-white flex items-center justify-center transition-colors"
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Gestione Recensioni Azienda su Neon (Singola + Copia e incolla rapido) */}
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
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-[11px] text-slate-400 hidden sm:inline">
                                            Salvate su Neon e visibili sul sito
                                        </span>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() => setManualReviewOpen((v) => !v)}
                                            data-testid="admin-azienda-manual-review-toggle"
                                            className="rounded-xl border-brand/40 text-brand hover:bg-brand/15 h-7 px-2.5 text-[11px] font-semibold gap-1"
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                            {manualReviewOpen ? "Chiudi form singola" : "Aggiungi singola (1–5★)"}
                                        </Button>
                                    </div>
                                </div>

                                <input
                                    ref={itemAvatarInputRef}
                                    type="file"
                                    accept="image/*"
                                    onChange={handleItemAvatarUpload}
                                    className="hidden"
                                />

                                {/* Form inserimento recensione singola con scelta esplicita 1-5 stelle */}
                                {manualReviewOpen && (
                                    <div
                                        className="rounded-xl border border-brand/30 bg-navy-800/80 p-3 space-y-2.5"
                                        data-testid="admin-azienda-manual-review-form"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="text-xs font-bold text-white">
                                                Nuova recensione singola
                                            </span>
                                            <div className="flex items-center gap-2">
                                                <span className="text-[11px] text-slate-300">Valutazione *:</span>
                                                <div className="inline-flex items-center gap-1" data-testid="admin-manual-review-stars">
                                                    {[1, 2, 3, 4, 5].map((starVal) => {
                                                        const active = Number(manualReviewForm.rating || 0) >= starVal;
                                                        return (
                                                            <button
                                                                key={starVal}
                                                                type="button"
                                                                onClick={() =>
                                                                    setManualReviewForm((p) => ({ ...p, rating: starVal }))
                                                                }
                                                                data-testid={`admin-manual-review-star-${starVal}`}
                                                                aria-label={`Seleziona ${starVal} stelle`}
                                                                className={`text-lg leading-none transition-transform hover:scale-110 ${
                                                                    active ? "text-amber-400" : "text-slate-600 hover:text-amber-400/70"
                                                                }`}
                                                            >
                                                                ★
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                                <span
                                                    className={`text-[11px] font-semibold ${
                                                        manualReviewForm.rating ? "text-amber-300" : "text-amber-400"
                                                    }`}
                                                >
                                                    {manualReviewForm.rating ? `${manualReviewForm.rating}/5` : "Scegli 1–5"}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                            <Input
                                                value={manualReviewForm.author_name}
                                                onChange={(e) =>
                                                    setManualReviewForm((p) => ({ ...p, author_name: e.target.value }))
                                                }
                                                placeholder="Nome autore / cliente *"
                                                data-testid="admin-manual-review-author"
                                                className="bg-navy/80 border-white/10 text-white h-8 text-xs"
                                            />
                                            <Input
                                                value={manualReviewForm.period_label}
                                                onChange={(e) =>
                                                    setManualReviewForm((p) => ({ ...p, period_label: e.target.value }))
                                                }
                                                placeholder="Periodo (es. 2 settimane fa)"
                                                data-testid="admin-manual-review-period"
                                                className="bg-navy/80 border-white/10 text-white h-8 text-xs"
                                            />
                                            <Input
                                                value={manualReviewForm.location}
                                                onChange={(e) =>
                                                    setManualReviewForm((p) => ({ ...p, location: e.target.value }))
                                                }
                                                placeholder="Località (es. Milano)"
                                                className="bg-navy/80 border-white/10 text-white h-8 text-xs"
                                            />
                                            <Input
                                                value={manualReviewForm.service_category}
                                                onChange={(e) =>
                                                    setManualReviewForm((p) => ({
                                                        ...p,
                                                        service_category: e.target.value,
                                                    }))
                                                }
                                                placeholder="Servizio / categoria (opzionale)"
                                                className="bg-navy/80 border-white/10 text-white h-8 text-xs"
                                            />
                                        </div>
                                        <Textarea
                                            rows={2}
                                            value={manualReviewForm.comment}
                                            onChange={(e) =>
                                                setManualReviewForm((p) => ({ ...p, comment: e.target.value }))
                                            }
                                            placeholder="Testo della recensione *"
                                            data-testid="admin-manual-review-comment"
                                            className="bg-navy/80 border-white/10 text-white text-xs"
                                        />
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={Boolean(manualReviewForm.is_active)}
                                                    onChange={(e) =>
                                                        setManualReviewForm((p) => ({
                                                            ...p,
                                                            is_active: e.target.checked,
                                                        }))
                                                    }
                                                    className="h-3.5 w-3.5 accent-[#FF5A1F]"
                                                />
                                                Visibile sul sito
                                            </label>
                                            <Button
                                                type="button"
                                                size="sm"
                                                disabled={addingReviewBusy}
                                                onClick={handleAddManualReview}
                                                data-testid="admin-manual-review-submit"
                                                className="rounded-xl bg-brand hover:bg-brand-dark text-white h-8 text-xs font-semibold px-3"
                                            >
                                                {addingReviewBusy
                                                    ? "Salvataggio…"
                                                    : formModal.mode === "create"
                                                      ? "Aggiungi alla bozza"
                                                      : "Salva recensione su Neon"}
                                            </Button>
                                        </div>
                                    </div>
                                )}

                                {/* Lista recensioni collegate con modifica stelle (1-5) e modifica testo */}
                                {reviewsLoading ? (
                                    <p className="text-xs text-slate-400">Caricamento recensioni…</p>
                                ) : companyReviews.length > 0 ? (
                                    <div className="space-y-2 max-h-72 overflow-y-auto pr-1" data-testid="admin-azienda-reviews-list">
                                        {companyReviews.map((rev) => {
                                            const busy = reviewBusyId === rev.id;
                                            const isEditingThis = editingReviewId === rev.id && editingReviewDraft;
                                            return (
                                                <div
                                                    key={rev.id}
                                                    data-testid={`admin-azienda-review-item-${rev.id}`}
                                                    className="rounded-xl border border-white/10 bg-navy-800/70 p-3 flex flex-col gap-2"
                                                >
                                                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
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
                                                                    {/* Selezione rapida 1-5 stelle salvata subito su Neon */}
                                                                    <div
                                                                        className="inline-flex items-center gap-0.5 rounded-lg border border-white/10 bg-navy/70 px-1.5 py-0.5"
                                                                        data-testid={`admin-review-rating-picker-${rev.id}`}
                                                                        title="Clicca una stella per aggiornare la valutazione (1–5)"
                                                                    >
                                                                        {[1, 2, 3, 4, 5].map((starVal) => (
                                                                            <button
                                                                                key={starVal}
                                                                                type="button"
                                                                                disabled={busy}
                                                                                onClick={() => handleUpdateCompanyReviewRating(rev, starVal)}
                                                                                data-testid={`admin-review-${rev.id}-star-${starVal}`}
                                                                                aria-label={`Imposta ${starVal} stelle per ${rev.author_name}`}
                                                                                className={`text-sm leading-none transition-transform hover:scale-110 ${
                                                                                    Number(rev.rating || 0) >= starVal
                                                                                        ? "text-amber-400"
                                                                                        : "text-slate-600 hover:text-amber-400/70"
                                                                                }`}
                                                                            >
                                                                                ★
                                                                            </button>
                                                                        ))}
                                                                        <span className="ml-1 text-[10px] font-bold text-amber-300">
                                                                            {rev.rating ?? "?"}/5
                                                                        </span>
                                                                    </div>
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
                                                                onClick={() =>
                                                                    isEditingThis
                                                                        ? (setEditingReviewId(null), setEditingReviewDraft(null))
                                                                        : handleStartEditCompanyReview(rev)
                                                                }
                                                                data-testid={`admin-review-edit-${rev.id}`}
                                                                title="Modifica stelle e dettagli recensione"
                                                                className="h-7 px-2 rounded-lg text-[11px] text-slate-300 hover:text-white hover:bg-white/10"
                                                            >
                                                                <Pencil className="h-3.5 w-3.5 text-brand" />
                                                            </Button>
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

                                                    {isEditingThis && (
                                                        <div
                                                            className="mt-1 pt-2.5 border-t border-white/10 space-y-2"
                                                            data-testid={`admin-review-edit-form-${rev.id}`}
                                                        >
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <Input
                                                                    value={editingReviewDraft.author_name}
                                                                    onChange={(e) =>
                                                                        setEditingReviewDraft((d) => ({
                                                                            ...d,
                                                                            author_name: e.target.value,
                                                                        }))
                                                                    }
                                                                    placeholder="Nome autore"
                                                                    className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-[160px] bg-navy/80 border-white/10 text-white h-8 text-xs"
                                                                />
                                                                <div className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-navy/80 px-2 h-8">
                                                                    {[1, 2, 3, 4, 5].map((starVal) => (
                                                                        <button
                                                                            key={starVal}
                                                                            type="button"
                                                                            onClick={() =>
                                                                                setEditingReviewDraft((d) => ({
                                                                                    ...d,
                                                                                    rating: starVal,
                                                                                }))
                                                                            }
                                                                            data-testid={`admin-review-edit-${rev.id}-star-${starVal}`}
                                                                            className={`text-base leading-none ${
                                                                                Number(editingReviewDraft.rating || 0) >= starVal
                                                                                    ? "text-amber-400"
                                                                                    : "text-slate-600"
                                                                            }`}
                                                                        >
                                                                            ★
                                                                        </button>
                                                                    ))}
                                                                    <span className="ml-1 text-[11px] font-bold text-amber-300">
                                                                        {editingReviewDraft.rating ?? "?"}/5
                                                                    </span>
                                                                </div>
                                                            </div>
                                                            <Textarea
                                                                rows={2}
                                                                value={editingReviewDraft.comment}
                                                                onChange={(e) =>
                                                                    setEditingReviewDraft((d) => ({
                                                                        ...d,
                                                                        comment: e.target.value,
                                                                    }))
                                                                }
                                                                placeholder="Testo recensione"
                                                                className="bg-navy/80 border-white/10 text-white text-xs"
                                                            />
                                                            <div className="flex justify-end gap-2">
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="ghost"
                                                                    onClick={() => {
                                                                        setEditingReviewId(null);
                                                                        setEditingReviewDraft(null);
                                                                    }}
                                                                    className="h-7 px-2.5 text-xs text-slate-400"
                                                                >
                                                                    Annulla
                                                                </Button>
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    disabled={busy}
                                                                    onClick={() => handleSaveEditCompanyReview(rev)}
                                                                    data-testid={`admin-review-edit-save-${rev.id}`}
                                                                    className="h-7 px-3 rounded-lg bg-brand hover:bg-brand-dark text-white text-xs font-semibold"
                                                                >
                                                                    Salva recensione
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    )}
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
                                            Copia e incolla recensioni da Google Maps (una o più in blocco)
                                        </Label>
                                        {pastedPreviewReviews.length > 0 && (
                                            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                                                <CheckCircle2 className="h-3 w-3" />
                                                {pastedPreviewReviews.length}{" "}
                                                {pastedPreviewReviews.length === 1 ? "recensione estratta" : "recensioni estratte"}
                                            </span>
                                        )}
                                    </div>

                                    <Textarea
                                        rows={5}
                                        value={pastedReviewsText}
                                        onChange={(e) => setPastedReviewsText(e.target.value)}
                                        onPaste={handleClipboardImagePaste}
                                        placeholder={`Incolla qui direttamente una o più recensioni copiate (es. da Google Maps):\n\nMario Rossi\nLocal Guide · 40 recensioni\n★★★★☆ 6 mesi fa\nPersonale qualificato e preciso.\n\n---\n\nAnna Bianchi\n3 stelle su 5 · 2 mesi fa\nBuon lavoro ma leggero ritardo.`}
                                        data-testid="admin-azienda-reviews-paste"
                                        className="bg-navy/80 border-white/10 text-white text-xs leading-relaxed"
                                    />

                                    {/* Foto profilo (avatar) associata: incolla immagine, carica file o URL */}
                                    <div
                                        onPaste={handleClipboardImagePaste}
                                        className="rounded-xl border border-white/10 bg-navy/70 p-2.5 space-y-1.5"
                                    >
                                        <div className="flex flex-wrap items-center gap-2.5">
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
                                                onChange={(e) => {
                                                    setReviewAvatarMeta(null);
                                                    setPastedAvatarUrl(e.target.value);
                                                }}
                                                placeholder="Foto profilo (opzionale): incolla immagine/URL oppure carica file"
                                                data-testid="admin-azienda-review-avatar-url"
                                                className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-[180px] bg-navy/80 border-white/10 text-white h-8 text-xs"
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
                                                    onClick={() => {
                                                        setReviewAvatarMeta(null);
                                                        setPastedAvatarUrl("");
                                                    }}
                                                    className="rounded-xl text-slate-400 hover:text-white h-8 text-xs px-2"
                                                >
                                                    Rimuovi
                                                </Button>
                                            )}
                                        </div>
                                        {reviewAvatarMeta && (
                                            <p className="text-[11px] text-emerald-400" data-testid="admin-azienda-review-avatar-resized-notice">
                                                Avatar ridimensionato: {reviewAvatarMeta.width}×{reviewAvatarMeta.height}px
                                                {reviewAvatarMeta.sizeBytes ? ` · ${formatImageBytes(reviewAvatarMeta.sizeBytes)}` : ""} (pronto per il salvataggio)
                                            </p>
                                        )}
                                    </div>

                                    {/* Anteprima estrazione automatica con stelle modificabili 1-5 e avviso se non rilevate */}
                                    {pastedPreviewReviews.length > 0 && (
                                        <div
                                            className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-2.5 space-y-2 max-h-64 overflow-y-auto"
                                            data-testid="admin-azienda-reviews-preview"
                                        >
                                            {pastedPreviewReviews.map((item, idx) => {
                                                const hasValidRating =
                                                    Number.isInteger(Number(item.rating)) &&
                                                    Number(item.rating) >= 1 &&
                                                    Number(item.rating) <= 5;
                                                return (
                                                    <div
                                                        key={`${item.author_name}-${idx}`}
                                                        data-testid={`admin-azienda-preview-review-${idx}`}
                                                        className={`flex items-start gap-2.5 text-xs border-b border-white/5 last:border-b-0 pb-2 last:pb-0 ${
                                                            !hasValidRating ? "rounded-lg bg-amber-500/10 p-2 border border-amber-500/30" : ""
                                                        }`}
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
                                                        <div className="min-w-0 flex-1 space-y-1">
                                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                                <div className="flex flex-wrap items-center gap-2">
                                                                    <span className="font-bold text-white">{item.author_name}</span>
                                                                    <div
                                                                        className="inline-flex items-center gap-0.5 rounded-lg border border-white/10 bg-navy/80 px-1.5 py-0.5"
                                                                        data-testid={`admin-preview-rating-picker-${idx}`}
                                                                    >
                                                                        {[1, 2, 3, 4, 5].map((starVal) => (
                                                                            <button
                                                                                key={starVal}
                                                                                type="button"
                                                                                onClick={() => handleUpdatePreviewReviewRating(idx, starVal)}
                                                                                data-testid={`admin-preview-${idx}-star-${starVal}`}
                                                                                aria-label={`Imposta ${starVal} stelle`}
                                                                                className={`text-sm leading-none transition-transform hover:scale-110 ${
                                                                                    Number(item.rating || 0) >= starVal
                                                                                        ? "text-amber-400"
                                                                                        : "text-slate-600 hover:text-amber-400/70"
                                                                                }`}
                                                                            >
                                                                                ★
                                                                            </button>
                                                                        ))}
                                                                        <span className="ml-1 text-[10px] font-bold text-amber-300">
                                                                            {hasValidRating ? `${item.rating}/5` : "—/5"}
                                                                        </span>
                                                                    </div>
                                                                    {item.period_label && (
                                                                        <span className="text-[11px] text-slate-400">{item.period_label}</span>
                                                                    )}
                                                                </div>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleRemovePreviewReview(idx)}
                                                                    title="Rimuovi dall'anteprima"
                                                                    className="text-slate-400 hover:text-red-400 p-0.5"
                                                                >
                                                                    <X className="h-3.5 w-3.5" />
                                                                </button>
                                                            </div>
                                                            {!hasValidRating && (
                                                                <p
                                                                    className="text-[11px] text-amber-300 font-semibold flex items-center gap-1"
                                                                    data-testid={`admin-preview-missing-rating-warning-${idx}`}
                                                                >
                                                                    <AlertTriangle className="h-3 w-3 shrink-0" />
                                                                    Stelle non rilevate nel testo: seleziona da 1 a 5 stelle prima di salvare.
                                                                </p>
                                                            )}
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
                                                );
                                            })}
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
                                            disabled={addingReviewBusy || pastedPreviewReviews.length === 0}
                                            onClick={handleQuickImportPastedReviews}
                                            data-testid="admin-azienda-review-add-button"
                                            className="rounded-xl border-brand/40 text-brand hover:bg-brand/15 h-8 text-xs font-semibold gap-1.5"
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                            {addingReviewBusy
                                                ? "Salvataggio su Neon…"
                                                : formModal.mode === "create"
                                                  ? `Estrai e aggiungi${pastedPreviewReviews.length ? ` (${pastedPreviewReviews.length})` : ""}`
                                                  : `Salva subito su Neon${pastedPreviewReviews.length ? ` (${pastedPreviewReviews.length})` : ""}`}
                                        </Button>
                                    </div>
                                </div>
                            </div>

                            {/* Noleggio mezzi (opzionale, collegato su mercatino con azienda_id) */}
                            <AziendaNoleggioSection
                                mode={formModal.mode}
                                expanded={noleggioExpanded}
                                onToggleExpanded={setNoleggioExpanded}
                                drafts={noleggioDrafts}
                                onDraftsChange={setNoleggioDrafts}
                                existingItems={existingNoleggio}
                                existingLoading={existingNoleggioLoading}
                                onToggleExistingItem={handleToggleExistingNoleggio}
                                onDeleteExistingItem={handleDeleteExistingNoleggio}
                                existingBusyId={existingNoleggioBusyId}
                                meta={annunciMeta}
                                defaultZone={formModal.zoneText}
                                defaultWhatsapp={formModal.whatsapp || formModal.telefono}
                                defaultEmail={formModal.email}
                            />

                            {/* Prodotti in vendita (opzionale, collegati su mercatino con azienda_id) */}
                            <AziendaProdottiSection
                                mode={formModal.mode}
                                expanded={prodottiExpanded}
                                onToggleExpanded={setProdottiExpanded}
                                drafts={prodottiDrafts}
                                onDraftsChange={setProdottiDrafts}
                                existingItems={existingProdotti}
                                existingLoading={existingProdottiLoading}
                                onToggleExistingItem={handleToggleExistingProdotto}
                                onDeleteExistingItem={handleDeleteExistingProdotto}
                                existingBusyId={existingProdottiBusyId}
                                meta={annunciMeta}
                                defaultZone={formModal.zoneText}
                                defaultWhatsapp={formModal.whatsapp || formModal.telefono}
                                defaultEmail={formModal.email}
                            />

                            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
                                {formModal.mode === "edit" && formModal.id ? (
                                    <div className="flex flex-wrap items-center gap-2">
                                        {(() => {
                                            const sourceCompany = aziendeList.find((item) => item.id === formModal.id) || {};
                                            const modalCompany = {
                                                ...sourceCompany,
                                                id: formModal.id,
                                                nome: formModal.nome,
                                                piva: formModal.piva,
                                                categorie: formModal.categorieText,
                                                sottocategorie: formModal.sottocategorieText,
                                                zone: formModal.zoneText,
                                                categorieText: formModal.categorieText,
                                                sottocategorieText: formModal.sottocategorieText,
                                                zoneText: formModal.zoneText,
                                                indirizzo: formModal.indirizzo,
                                                indirizzo_2: formModal.indirizzo_2,
                                                indirizzo_3: formModal.indirizzo_3,
                                                telefono: formModal.telefono,
                                                whatsapp: formModal.whatsapp,
                                                email: formModal.email,
                                                pec: formModal.pec,
                                                sito: formModal.sito,
                                                logo_url: formModal.logo_url,
                                                descrizione: formModal.descrizione,
                                            };
                                            const waUrl = buildReviewRequestWhatsAppUrl(modalCompany);
                                            const waConfirmUrl = buildWhatsAppConfirmationLink(modalCompany);
                                            const hasEmail = Boolean((formModal.email || formModal.pec || "").trim().includes("@"));
                                            const isEmailBusy = sendingReviewEmailId === formModal.id;
                                            return (
                                                <>
                                                    {waConfirmUrl ? (
                                                        <a
                                                            href={waConfirmUrl}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            data-testid="admin-modal-whatsapp-confirm"
                                                            className="inline-flex items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 h-9 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 hover:border-emerald-400/60 transition-colors gap-1.5"
                                                        >
                                                            <MessageCircle className="h-3.5 w-3.5 text-emerald-300" />
                                                            Apri conferma WhatsApp
                                                        </a>
                                                    ) : (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            disabled
                                                            data-testid="admin-modal-whatsapp-confirm"
                                                            title="Numero WhatsApp o telefono mancante o non valido"
                                                            className="rounded-xl border-white/10 bg-navy-800/40 text-slate-500 text-xs h-9 px-3 gap-1.5 disabled:opacity-50"
                                                        >
                                                            <MessageCircle className="h-3.5 w-3.5" />
                                                            Apri conferma WhatsApp
                                                        </Button>
                                                    )}
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => handleCopyWhatsAppConfirmation(modalCompany)}
                                                        data-testid="admin-modal-copy-confirm"
                                                        className="rounded-xl border-white/15 bg-navy-800 text-slate-200 hover:border-emerald-400/50 hover:text-emerald-200 hover:bg-emerald-500/10 text-xs h-9 px-3 gap-1.5"
                                                    >
                                                        <Copy className="h-3.5 w-3.5 text-emerald-300" />
                                                        Copia messaggio
                                                    </Button>
                                                    {waUrl && (
                                                        <a
                                                            href={waUrl}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            data-testid="admin-modal-whatsapp-review"
                                                            className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-navy-800 px-3 h-9 text-xs font-semibold text-slate-200 hover:border-brand/50 hover:text-brand hover:bg-brand/10 transition-colors gap-1.5"
                                                        >
                                                            <MessageCircle className="h-3.5 w-3.5 text-brand" />
                                                            Chiedi recensione WhatsApp
                                                        </a>
                                                    )}
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => setReviewInviteCompany(modalCompany)}
                                                        data-testid="admin-modal-review-invite"
                                                        className="rounded-xl border-brand/40 bg-brand/15 text-brand hover:bg-brand/25 hover:border-brand/60 text-xs h-9 px-3 gap-1.5 font-semibold"
                                                    >
                                                        <Link2 className="h-3.5 w-3.5" />
                                                        Genera link recensione
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        disabled={!hasEmail || isEmailBusy}
                                                        onClick={() => handleSendReviewRequestEmail(modalCompany)}
                                                        data-testid="admin-modal-email-review"
                                                        className="rounded-xl border-white/15 bg-navy-800 text-slate-200 hover:border-brand/50 hover:text-brand hover:bg-brand/10 text-xs h-9 px-3 gap-1.5 disabled:opacity-45"
                                                    >
                                                        {isEmailBusy ? (
                                                            <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" />
                                                        ) : (
                                                            <Mail className="h-3.5 w-3.5 text-brand" />
                                                        )}
                                                        Invia richiesta recensione Email
                                                    </Button>
                                                </>
                                            );
                                        })()}
                                    </div>
                                ) : (
                                    <div />
                                )}
                                <div className="flex items-center gap-3 ml-auto">
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        onClick={closeFormModal}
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
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {reviewInviteCompany && (
                <AdminReviewInviteModal
                    company={reviewInviteCompany}
                    adminHeaders={adminHeaders}
                    onUnauthorized={onUnauthorized}
                    onClose={() => setReviewInviteCompany(null)}
                />
            )}
        </div>
    );
}
