import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
    AlertCircle,
    Building2,
    Check,
    CheckCircle2,
    Copy,
    ExternalLink,
    Eye,
    EyeOff,
    FileUp,
    Link2,
    Loader2,
    MapPin,
    Package,
    Pencil,
    Phone,
    Plus,
    RotateCcw,
    Save,
    Store,
    Tag,
    Trash2,
    Truck,
    Upload,
    X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, formatApiError } from "@/lib/api";
import { annuncioImg, prezzoLabel, FILES_BASE, resolveFotoPath } from "@/components/AnnuncioCard";
import { PrezzoIva, PrezzoIvaLine } from "@/components/PrezzoIva";
import { prepareWorkPhotoFile } from "@/lib/img";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { getTranslation } from "@/lib/i18n";
import {
    DEFAULT_ANNUNCI_META,
    getAnnunciSubcategoriesFor,
    getCascadeLevelsForCategory,
    mergeAnnunciMeta,
    resolveAnnuncioCategory,
    resolveProductCategoryNode,
} from "@/lib/serviceCategories";

const inputCls =
    "bg-[#070B14] border-white/10 text-[#F8FAFC] placeholder:text-slate-500 focus-visible:ring-2 focus-visible:ring-[#FF6A00]";
const MAX = 10;
const LEVEL_NONE_VALUE = "__none__";
const EMPTY = {
    titolo: "",
    descrizione: "",
    categoria: "",
    sottocategoria: "",
    categoria_slug: "",
    zona: "",
    prezzo: "",
    iva_inclusa: true,
    condizione: "usato",
    stato: "Buono",
    quantita: 1,
    consegna: "ritiro",
    telefono: "",
};
const EMPTY_SHOP = {
    nome: "",
    slug: "",
    bio: "",
    logo_url: "",
    citta: "",
    provincia: "",
    tipo_venditore: "privato",
    telefono: "",
    email_contatto: "",
    attivo: true,
    ritiro_mano: true,
    spedizione: false,
    ragione_sociale: "",
    azienda_id: "",
};

function slugifyShopPreview(raw) {
    return String(raw || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60);
}

function normalizeOptionalAziendaIdClient(raw) {
    const str = String(raw || "").trim();
    if (!str) return { ok: true, value: "" };
    let candidate = str;
    const match = str.match(/\/aziende?\/([a-zA-Z0-9_-]{3,80})(?:[/?#]|$)/i);
    if (match?.[1]) {
        candidate = match[1];
    } else if (/[:/\s?#]/.test(str)) {
        return { ok: false, value: "" };
    }
    if (!/^[a-zA-Z0-9_-]{3,80}$/.test(candidate)) {
        return { ok: false, value: "" };
    }
    return { ok: true, value: candidate };
}
const rid = () => Math.random().toString(36).slice(2);

function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Impossibile leggere il file selezionato."));
        reader.readAsDataURL(file);
    });
}

export function ShopSetupCard({ user, shop, onShopSaved, sm }) {
    const { localizePath } = useLanguage();
    const [form, setForm] = useState(EMPTY_SHOP);
    const [saving, setSaving] = useState(false);
    const [logoBusy, setLogoBusy] = useState(false);
    const [copiedLink, setCopiedLink] = useState(false);
    const [myAzienda, setMyAzienda] = useState(null);

    useEffect(() => {
        if (shop) {
            setForm({
                nome: shop.nome || "",
                slug: shop.slug || "",
                bio: shop.bio || "",
                logo_url: shop.logo_url || "",
                citta: shop.citta || "",
                provincia: shop.provincia || "",
                tipo_venditore: shop.tipo_venditore === "artigiano" ? "artigiano" : "privato",
                telefono: shop.telefono || "",
                email_contatto: shop.email_contatto || user?.email || "",
                attivo: shop.attivo !== false,
                ritiro_mano: shop.ritiro_mano !== false,
                spedizione: Boolean(shop.spedizione),
                ragione_sociale: shop.ragione_sociale || "",
                azienda_id: shop.azienda_id || "",
            });
        } else {
            setForm({
                ...EMPTY_SHOP,
                nome: user?.name || "",
                email_contatto: user?.email || "",
                attivo: true,
                ritiro_mano: true,
                spedizione: false,
            });
        }
    }, [shop, user?.email, user?.name]);

    useEffect(() => {
        if (user?.role !== "azienda") {
            setMyAzienda(null);
            return;
        }
        let alive = true;
        api.get("/aziende/mine")
            .then(({ data }) => {
                if (!alive) return;
                if (data?.id && !String(data.id).startsWith("profilo-")) {
                    setMyAzienda({
                        id: String(data.id),
                        nome: String(data.nome || "").trim(),
                    });
                }
            })
            .catch(() => {});
        return () => {
            alive = false;
        };
    }, [user?.role]);

    const setField = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

    const handleLogoSelect = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        setLogoBusy(true);
        try {
            const prepared = await prepareWorkPhotoFile(file);
            const dataUrl = await fileToDataUrl(prepared.file);
            setField("logo_url", dataUrl);
        } catch (err) {
            toast.error(err?.message || sm.logoInvalidError);
        } finally {
            setLogoBusy(false);
        }
    };

    const handleCopyPublicLink = async () => {
        if (!shop?.slug) return;
        const path = localizePath(`/negozio/${encodeURIComponent(shop.slug)}`);
        const fullUrl = typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
        try {
            if (navigator?.clipboard?.writeText) {
                await navigator.clipboard.writeText(fullUrl);
            } else {
                const ta = document.createElement("textarea");
                ta.value = fullUrl;
                ta.setAttribute("readonly", "");
                ta.style.position = "absolute";
                ta.style.left = "-9999px";
                document.body.appendChild(ta);
                ta.select();
                document.execCommand("copy");
                document.body.removeChild(ta);
            }
            setCopiedLink(true);
            toast.success("Link vetrina copiato.");
            setTimeout(() => setCopiedLink(false), 1800);
        } catch {
            toast.error("Impossibile copiare automaticamente il link.");
        }
    };

    const handleSave = async (e) => {
        e?.preventDefault();
        if (form.nome.trim().length < 2) {
            toast.error(sm.shopNameError);
            return;
        }
        const azCheck = normalizeOptionalAziendaIdClient(form.azienda_id);
        if (form.tipo_venditore === "artigiano" && !azCheck.ok) {
            toast.error("Inserisci un ID o un link /aziende/... valido per la scheda aziendale.");
            return;
        }
        setSaving(true);
        try {
            const { data } = await api.put("/negozio/me", {
                nome: form.nome.trim(),
                bio: form.bio.trim(),
                logo_url: form.logo_url || null,
                citta: form.citta.trim(),
                provincia: form.provincia.trim().toUpperCase(),
                tipo_venditore: form.tipo_venditore,
                telefono: form.telefono.trim(),
                email_contatto: form.email_contatto.trim(),
                attivo: Boolean(form.attivo),
                ritiro_mano: Boolean(form.ritiro_mano),
                spedizione: Boolean(form.spedizione),
                ragione_sociale: form.ragione_sociale.trim(),
                azienda_id: azCheck.value,
            });
            const savedShop = data?.negozio || null;
            onShopSaved?.(savedShop);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("clpro:negozio-updated", { detail: { negozio: savedShop } }));
            }
            toast.success(sm.shopSavedToast);
        } catch (err) {
            toast.error(formatApiError(err));
        } finally {
            setSaving(false);
        }
    };

    const resolvedLogo = form.logo_url
        ? form.logo_url.startsWith("data:")
            ? form.logo_url
            : resolveFotoPath(form.logo_url)
        : null;
    const initial = String(form.nome || user?.name || "N").trim().charAt(0).toUpperCase() || "N";
    const isArtisan = form.tipo_venditore === "artigiano";
    const savedSlug = shop?.slug ? String(shop.slug) : "";
    const previewSlug = savedSlug || slugifyShopPreview(form.nome) || "tuo-negozio";
    const publicRoutePath = savedSlug ? localizePath(`/negozio/${encodeURIComponent(savedSlug)}`) : "";
    const displayRelativeUrl = localizePath(`/negozio/${previewSlug}`);
    const isShopLive = Boolean(savedSlug && shop?.attivo !== false && form.attivo);

    return (
        <form
            onSubmit={handleSave}
            data-testid="my-shop-card"
            className="rounded-3xl border border-white/10 bg-[#101726] p-5 sm:p-6 text-[#F8FAFC] shadow-xl space-y-5"
        >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-start gap-3">
                    <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF6A00]/15 text-[#FF6A00]">
                        <Store className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-display text-lg sm:text-xl font-bold text-[#F8FAFC]">
                                {sm.myShopTitle}
                            </h2>
                            <span
                                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                                    isArtisan
                                        ? "border-[#10B981]/30 bg-[#10B981]/15 text-[#10B981]"
                                        : "border-white/15 bg-white/5 text-slate-200"
                                }`}
                            >
                                {isArtisan ? "Artigiano / Azienda" : sm.vendorPrivate}
                            </span>
                            <span
                                data-testid="shop-status-badge"
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                                    form.attivo
                                        ? "border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]"
                                        : "border-amber-400/35 bg-amber-500/10 text-amber-300"
                                }`}
                            >
                                {form.attivo ? (
                                    <Eye className="h-3 w-3" aria-hidden="true" />
                                ) : (
                                    <EyeOff className="h-3 w-3" aria-hidden="true" />
                                )}
                                {form.attivo ? "Attiva" : "In pausa"}
                            </span>
                        </div>
                        <p className="mt-0.5 text-xs sm:text-sm text-slate-400">{sm.myShopSubtitle}</p>
                    </div>
                </div>
            </div>

            {/* Anteprima link pubblico */}
            <div
                data-testid="shop-link-preview-bar"
                className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-white/10 bg-[#070B14] px-4 py-3"
            >
                <div className="min-w-0 flex-1 flex items-center gap-2.5">
                    <Link2 className="h-4 w-4 text-[#FF6A00] shrink-0" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                        <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
                            Link pubblico vetrina
                        </p>
                        <p className="truncate font-mono text-xs sm:text-sm text-[#F8FAFC]" title={displayRelativeUrl}>
                            {displayRelativeUrl}
                        </p>
                    </div>
                </div>

                {savedSlug ? (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleCopyPublicLink}
                            data-testid="shop-copy-link-btn"
                            className="h-9 rounded-xl border-white/15 bg-white/5 text-xs font-semibold text-[#F8FAFC] hover:border-[#FF6A00]/60 hover:bg-white/10 hover:text-white gap-1.5"
                        >
                            {copiedLink ? (
                                <>
                                    <Check className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
                                    Copiato
                                </>
                            ) : (
                                <>
                                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                    Copia link
                                </>
                            )}
                        </Button>

                        {isShopLive ? (
                            <Link
                                to={publicRoutePath}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-testid="shop-public-preview-link"
                                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#10B981]/40 bg-[#10B981]/10 px-3.5 text-xs font-semibold text-[#10B981] transition-colors hover:bg-[#10B981]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00]"
                            >
                                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                Apri vetrina
                            </Link>
                        ) : (
                            <span
                                data-testid="shop-paused-hint"
                                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 text-xs font-medium text-amber-200"
                            >
                                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                                {!form.attivo
                                    ? "Salva come Attiva per aprire"
                                    : "Vetrina in pausa (salva)"}
                            </span>
                        )}
                    </div>
                ) : (
                    <span className="text-xs text-slate-400 shrink-0">{sm.previewHint}</span>
                )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Logo uploader */}
                <div className="lg:col-span-3 flex sm:flex-col items-center sm:items-start gap-4">
                    <div className="relative h-20 w-20 sm:h-24 sm:w-24 shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-[#070B14] flex items-center justify-center">
                        {logoBusy ? (
                            <Loader2 className="h-6 w-6 animate-spin text-[#FF6A00]" aria-hidden="true" />
                        ) : resolvedLogo ? (
                            <img src={resolvedLogo} alt={form.nome || sm.myShopTitle} className="h-full w-full object-cover" />
                        ) : (
                            <span
                                aria-hidden="true"
                                className="font-display text-3xl font-black text-[#FF6A00]"
                            >
                                {initial}
                            </span>
                        )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <label
                            tabIndex={0}
                            onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    e.currentTarget.querySelector("input")?.click();
                                }
                            }}
                            data-testid="shop-logo-upload"
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-[#F8FAFC] transition-colors hover:border-[#FF6A00]/60 hover:text-[#FF6A00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00]"
                        >
                            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                            {resolvedLogo ? sm.changeLogo : sm.uploadLogo}
                            <input type="file" accept="image/*" hidden onChange={handleLogoSelect} disabled={logoBusy || saving} />
                        </label>
                        {resolvedLogo && (
                            <button
                                type="button"
                                data-testid="shop-logo-remove"
                                onClick={() => setField("logo_url", "")}
                                className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#070B14] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-red-400/40 hover:text-red-300 hover:bg-red-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00]"
                            >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                                Rimuovi logo
                            </button>
                        )}
                    </div>
                </div>

                {/* Form fields */}
                <div className="lg:col-span-9 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5 sm:col-span-1">
                        <Label htmlFor="shop-name" className="text-slate-300 text-xs">{sm.shopNameLabel}</Label>
                        <Input
                            id="shop-name"
                            data-testid="shop-name-input"
                            value={form.nome}
                            onChange={(e) => setField("nome", e.target.value)}
                            placeholder={sm.shopNamePlaceholder}
                            className={inputCls}
                            maxLength={80}
                        />
                    </div>

                    <div className="space-y-1.5">
                        <Label className="text-slate-300 text-xs">{sm.vendorTypeLabel}</Label>
                        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={sm.vendorTypeLabel}>
                            {[
                                { value: "privato", label: sm.vendorPrivate },
                                { value: "artigiano", label: "Artigiano / Azienda" },
                            ].map((opt) => {
                                const active = form.tipo_venditore === opt.value;
                                return (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        role="radio"
                                        aria-checked={active}
                                        data-testid={`shop-type-${opt.value}`}
                                        onClick={() => setField("tipo_venditore", opt.value)}
                                        className={`h-10 rounded-xl border px-2 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00] ${
                                            active
                                                ? opt.value === "artigiano"
                                                    ? "border-[#10B981] bg-[#10B981]/15 text-[#10B981]"
                                                    : "border-[#FF6A00] bg-[#FF6A00]/15 text-[#FF6A00]"
                                                : "border-white/10 bg-[#070B14] text-slate-300 hover:border-white/25"
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {isArtisan && (
                        <div
                            data-testid="shop-artisan-extra-fields"
                            className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3.5 rounded-2xl border border-[#10B981]/25 bg-[#070B14]/70 p-4"
                        >
                            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
                                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#10B981]">
                                    <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    Dati aziendali facoltativi
                                </p>
                                {myAzienda && (
                                    <button
                                        type="button"
                                        data-testid="shop-link-my-company-btn"
                                        onClick={() => {
                                            setForm((prev) => ({
                                                ...prev,
                                                ragione_sociale: prev.ragione_sociale || myAzienda.nome,
                                                azienda_id: myAzienda.id,
                                            }));
                                        }}
                                        className="text-xs font-semibold text-[#FF6A00] hover:text-white underline underline-offset-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00] rounded"
                                    >
                                        Collega la mia scheda
                                    </button>
                                )}
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="shop-ragione-sociale" className="text-slate-300 text-xs">
                                    Ragione sociale (facoltativa)
                                </Label>
                                <Input
                                    id="shop-ragione-sociale"
                                    data-testid="shop-ragione-sociale-input"
                                    value={form.ragione_sociale}
                                    onChange={(e) => setField("ragione_sociale", e.target.value)}
                                    placeholder="Es. Edilizia Rossi S.r.l."
                                    className={inputCls}
                                    maxLength={120}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="shop-azienda-id" className="text-slate-300 text-xs">
                                    Collegamento scheda aziendale (facoltativo)
                                </Label>
                                <Input
                                    id="shop-azienda-id"
                                    data-testid="shop-azienda-id-input"
                                    value={form.azienda_id}
                                    onChange={(e) => setField("azienda_id", e.target.value)}
                                    placeholder="ID o link /aziende/..."
                                    className={inputCls}
                                    maxLength={180}
                                />
                            </div>
                        </div>
                    )}

                    {/* Stato visibilità vetrina */}
                    <div className="space-y-1.5">
                        <Label className="text-slate-300 text-xs">Visibilità vetrina</Label>
                        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Visibilità vetrina">
                            {[
                                { value: true, label: "Attiva", icon: Eye },
                                { value: false, label: "In pausa", icon: EyeOff },
                            ].map((opt) => {
                                const active = Boolean(form.attivo) === opt.value;
                                const OptIcon = opt.icon;
                                return (
                                    <button
                                        key={String(opt.value)}
                                        type="button"
                                        role="radio"
                                        aria-checked={active}
                                        data-testid={`shop-visibility-${opt.value ? "attiva" : "pausa"}`}
                                        onClick={() => setField("attivo", opt.value)}
                                        className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00] ${
                                            active
                                                ? opt.value
                                                    ? "border-[#10B981] bg-[#10B981]/15 text-[#10B981]"
                                                    : "border-amber-400/60 bg-amber-500/15 text-amber-200"
                                                : "border-white/10 bg-[#070B14] text-slate-300 hover:border-white/25"
                                        }`}
                                    >
                                        <OptIcon className="h-3.5 w-3.5" aria-hidden="true" />
                                        {opt.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Modalità consegna rapide */}
                    <div className="space-y-1.5">
                        <Label className="text-slate-300 text-xs">Modalità consegna</Label>
                        <div className="grid grid-cols-2 gap-2">
                            <label
                                data-testid="shop-delivery-ritiro"
                                className={`flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold transition-colors focus-within:ring-2 focus-within:ring-[#FF6A00] ${
                                    form.ritiro_mano
                                        ? "border-[#FF6A00] bg-[#FF6A00]/15 text-[#FF6A00]"
                                        : "border-white/10 bg-[#070B14] text-slate-300 hover:border-white/25"
                                }`}
                            >
                                <input
                                    type="checkbox"
                                    checked={Boolean(form.ritiro_mano)}
                                    onChange={(e) => setField("ritiro_mano", e.target.checked)}
                                    className="sr-only"
                                />
                                {form.ritiro_mano && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                                Ritiro a mano
                            </label>

                            <label
                                data-testid="shop-delivery-spedizione"
                                className={`flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold transition-colors focus-within:ring-2 focus-within:ring-[#FF6A00] ${
                                    form.spedizione
                                        ? "border-[#FF6A00] bg-[#FF6A00]/15 text-[#FF6A00]"
                                        : "border-white/10 bg-[#070B14] text-slate-300 hover:border-white/25"
                                }`}
                            >
                                <input
                                    type="checkbox"
                                    checked={Boolean(form.spedizione)}
                                    onChange={(e) => setField("spedizione", e.target.checked)}
                                    className="sr-only"
                                />
                                {form.spedizione ? (
                                    <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                ) : (
                                    <Truck className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                                )}
                                Spedizione
                            </label>
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="shop-city" className="text-slate-300 text-xs">{sm.cityLabel}</Label>
                        <Input
                            id="shop-city"
                            data-testid="shop-city-input"
                            value={form.citta}
                            onChange={(e) => setField("citta", e.target.value)}
                            placeholder={sm.cityPlaceholder}
                            className={inputCls}
                            maxLength={80}
                        />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="shop-province" className="text-slate-300 text-xs">{sm.provinceLabel}</Label>
                        <Input
                            id="shop-province"
                            data-testid="shop-province-input"
                            value={form.provincia}
                            onChange={(e) => setField("provincia", e.target.value.toUpperCase())}
                            placeholder={sm.provincePlaceholder}
                            className={inputCls}
                            maxLength={10}
                        />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="shop-phone" className="text-slate-300 text-xs">{sm.phoneLabel}</Label>
                        <Input
                            id="shop-phone"
                            value={form.telefono}
                            onChange={(e) => setField("telefono", e.target.value)}
                            placeholder="+39 333 1234567"
                            className={inputCls}
                            maxLength={40}
                        />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="shop-email" className="text-slate-300 text-xs">{sm.emailLabel}</Label>
                        <Input
                            id="shop-email"
                            type="email"
                            value={form.email_contatto}
                            onChange={(e) => setField("email_contatto", e.target.value)}
                            placeholder="nome@email.it"
                            className={inputCls}
                            maxLength={120}
                        />
                    </div>

                    <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="shop-bio" className="text-slate-300 text-xs">{sm.bioLabel}</Label>
                        <Textarea
                            id="shop-bio"
                            data-testid="shop-bio-input"
                            rows={2}
                            value={form.bio}
                            onChange={(e) => setField("bio", e.target.value)}
                            placeholder={sm.bioPlaceholder}
                            className={inputCls}
                            maxLength={1000}
                        />
                    </div>

                    <div className="sm:col-span-2 flex justify-end pt-1">
                        <Button
                            type="submit"
                            disabled={saving || logoBusy}
                            data-testid="shop-save-button"
                            className="rounded-xl bg-[#FF6A00] hover:bg-[#e55f00] text-white font-semibold px-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101726]"
                        >
                            {saving ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4 mr-1.5" aria-hidden="true" />}
                            {saving ? sm.savingShop : sm.saveShop}
                        </Button>
                    </div>
                </div>
            </div>
        </form>
    );
}

function VendiDialog({ meta, record, shop, sm, onSaved, trigger }) {
    const edit = !!record;
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [f, setF] = useState(EMPTY);
    const [foto, setFoto] = useState([]);
    const [staged, setStaged] = useState([]);
    const [urlInput, setUrlInput] = useState("");
    const [currentId, setCurrentId] = useState(null);
    const [customSubMode, setCustomSubMode] = useState(false);

    useEffect(() => {
        if (open) {
            if (record) {
                const resolvedCat = resolveAnnuncioCategory(record.categoria);
                const resolvedNode = resolveProductCategoryNode(
                    meta,
                    resolvedCat,
                    record.sottocategoria || "",
                    record.categoria_slug || ""
                );
                const finalCat = resolvedNode ? resolvedNode.root_nome : resolvedCat || "";
                const finalSub = resolvedNode && resolvedNode.sub_path ? resolvedNode.sub_path : record.sottocategoria || "";
                const finalSlug = resolvedNode ? resolvedNode.slug : record.categoria_slug || "";
                const subList = getAnnunciSubcategoriesFor(finalCat, meta?.sottocategorie);
                const isNew =
                    String(record.condizione || "").toLowerCase() === "nuovo" ||
                    String(record.tipo || "").toLowerCase() === "nuovo" ||
                    String(record.stato || "").toLowerCase() === "nuovo";
                setF({
                    titolo: record.titolo || "",
                    descrizione: record.descrizione || "",
                    categoria: finalCat,
                    sottocategoria: finalSub,
                    categoria_slug: finalSlug,
                    zona: record.zona || "",
                    prezzo: record.prezzo ?? "",
                    iva_inclusa: record.iva_inclusa !== undefined ? Boolean(record.iva_inclusa) : true,
                    condizione: isNew ? "nuovo" : "usato",
                    stato: record.stato || (isNew ? "Nuovo" : "Buono"),
                    quantita: Number(record.quantita) >= 1 ? Number(record.quantita) : 1,
                    consegna: ["ritiro", "spedizione", "entrambi"].includes(record.consegna) ? record.consegna : "ritiro",
                    telefono: record.azienda_telefono || shop?.telefono || "",
                });
                setCustomSubMode(Boolean(finalSub) && !resolvedNode && !subList.includes(finalSub));
                setFoto(Array.isArray(record.foto) ? record.foto : []);
                setCurrentId(record.id);
            } else {
                const defaultZone = [shop?.citta, shop?.provincia].filter(Boolean).join(" ").trim();
                setF({
                    ...EMPTY,
                    zona: defaultZone,
                    telefono: shop?.telefono || "",
                });
                setFoto([]);
                setCurrentId(null);
                setCustomSubMode(false);
            }
            setStaged([]);
            setUrlInput("");
        }
    }, [open, record, meta, shop?.citta, shop?.provincia, shop?.telefono]);

    const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
    const effectiveMeta = meta || DEFAULT_ANNUNCI_META;
    const sottocats = getAnnunciSubcategoriesFor(f.categoria, effectiveMeta?.sottocategorie);
    const cascade = getCascadeLevelsForCategory(effectiveMeta, f.categoria, f.sottocategoria, f.categoria_slug);
    const safeFoto = Array.isArray(foto) ? foto : [];
    const safeStaged = Array.isArray(staged) ? staged : [];
    const total = safeFoto.length + safeStaged.length;

    const handleCategoryChange = (v) => {
        setCustomSubMode(false);
        const rootNode = resolveProductCategoryNode(effectiveMeta, v);
        const nextSlug = rootNode && rootNode.depth === 1 ? rootNode.slug : "";
        setF((p) => ({ ...p, categoria: v, sottocategoria: "", categoria_slug: nextSlug }));
    };

    const handleCascadeLevelSelect = (levelIdx, val) => {
        if (val === "__custom__") {
            setCustomSubMode(true);
            setF((p) => ({ ...p, sottocategoria: "", categoria_slug: "" }));
            return;
        }
        setCustomSubMode(false);
        if (val === LEVEL_NONE_VALUE) {
            const parentNode = levelIdx > 0 ? cascade.selectedNodes[levelIdx - 1] : cascade.rootNode;
            setF((p) => ({ ...p, sottocategoria: parentNode?.sub_path || "", categoria_slug: parentNode?.slug || "" }));
            return;
        }
        const level = cascade.levels[levelIdx];
        const chosen = level?.options?.find((opt) => opt.slug === val);
        if (!chosen) return;
        setF((p) => ({ ...p, sottocategoria: chosen.sub_path || chosen.nome, categoria_slug: chosen.slug }));
    };

    const uploadFilesNow = async (id, files) => {
        setUploading(true);
        try {
            const fd = new FormData();
            let validCount = 0;
            for (const rawFile of files) {
                const prepared = await prepareWorkPhotoFile(rawFile);
                fd.append("files", prepared.file, prepared.name);
                validCount++;
            }
            if (validCount === 0) return;
            const { data } = await api.post(`/annunci/${id}/foto`, fd);
            setFoto(Array.isArray(data?.foto) ? data.foto : []);
            onSaved?.();
            toast.success("Foto caricate.");
        } catch (err) {
            toast.error(err?.response ? formatApiError(err) : err?.message || "Errore caricamento foto.");
        } finally {
            setUploading(false);
        }
    };

    const uploadUrlsNow = async (id, urls) => {
        setUploading(true);
        try {
            const { data } = await api.post(`/annunci/${id}/foto-url`, { urls });
            setFoto(Array.isArray(data?.foto) ? data.foto : []);
            onSaved?.();
            const n = data.aggiunte || 0;
            const errs = (data.errori || []).length;
            n
                ? toast.success(`${n} foto aggiunte${errs ? ` · ${errs} ignorate` : ""}.`)
                : toast.error(`Nessuna foto aggiunta${errs ? ` · ${errs} errori` : ""}.`);
        } catch (err) {
            toast.error(formatApiError(err));
        } finally {
            setUploading(false);
        }
    };

    const parseUrls = (raw) =>
        (raw || "")
            .split(/[\r\n,;]+/)
            .map((u) => String(u).trim().replace(/^["']|["']$/g, ""))
            .filter((u) => /^https?:\/\//i.test(u));

    const onFiles = async (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = "";
        if (!files.length) return;
        if (currentId) return uploadFilesNow(currentId, files);
        const room = MAX - total;
        if (room <= 0) return toast.error(`Massimo ${MAX} foto.`);
        setUploading(true);
        try {
            const nextStaged = [];
            for (const rawFile of files.slice(0, room)) {
                const prepared = await prepareWorkPhotoFile(rawFile);
                nextStaged.push({
                    id: rid(),
                    kind: "file",
                    file: prepared.file,
                    preview: URL.createObjectURL(prepared.file),
                });
            }
            setStaged((prev) => [...prev, ...nextStaged]);
        } catch (err) {
            toast.error(err?.message || "Formato foto non valido (JPG, PNG, WebP).");
        } finally {
            setUploading(false);
        }
    };

    const onAddUrls = () => {
        const urls = parseUrls(urlInput);
        if (!urls.length) return toast.error("Nessun URL valido (usa http/https).");
        if (currentId) {
            uploadUrlsNow(currentId, urls);
            setUrlInput("");
            return;
        }
        const room = MAX - total;
        if (room <= 0) return toast.error(`Massimo ${MAX} foto.`);
        setStaged((prev) => [...prev, ...urls.slice(0, room).map((u) => ({ id: rid(), kind: "url", url: u, preview: u }))]);
        setUrlInput("");
    };

    const onCsv = (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            const urls = parseUrls(String(reader.result || ""));
            if (!urls.length) return toast.error("Nessun URL valido nel CSV.");
            if (currentId) return uploadUrlsNow(currentId, urls);
            const room = MAX - total;
            if (room <= 0) return toast.error(`Massimo ${MAX} foto.`);
            setStaged((prev) => [...prev, ...urls.slice(0, room).map((u) => ({ id: rid(), kind: "url", url: u, preview: u }))]);
        };
        reader.onerror = () => toast.error("Impossibile leggere il CSV.");
        reader.readAsText(file);
    };

    const removeStaged = (id) => setStaged((prev) => prev.filter((s) => s.id !== id));

    const delFoto = async (fid) => {
        try {
            const { data } = await api.delete(`/annunci/${currentId}/foto/${fid}`);
            setFoto(Array.isArray(data?.foto) ? data.foto : []);
            onSaved?.();
        } catch (err) {
            toast.error(formatApiError(err));
        }
    };

    const uploadStaged = async (id) => {
        const files = staged.filter((s) => s.kind === "file").map((s) => s.file);
        const urls = staged.filter((s) => s.kind === "url").map((s) => s.url);
        if (files.length) {
            const fd = new FormData();
            files.forEach((file) => fd.append("files", file));
            await api.post(`/annunci/${id}/foto`, fd);
        }
        if (urls.length) await api.post(`/annunci/${id}/foto-url`, { urls });
        setStaged([]);
    };

    const submit = async () => {
        if (f.titolo.trim().length < 3) return toast.error("Inserisci un titolo (min 3 caratteri).");
        if (f.descrizione.trim().length < 10) return toast.error("La descrizione deve avere almeno 10 caratteri.");
        if (!f.categoria) return toast.error("Scegli una categoria.");
        if (f.zona.trim().length < 2) return toast.error("Inserisci la zona.");
        if (!(Number(f.prezzo) > 0)) return toast.error("Inserisci un prezzo valido.");
        if (f.telefono.trim().length < 5) return toast.error("Inserisci un numero di telefono per i contatti.");
        setBusy(true);
        try {
            const qty = Math.max(1, Math.min(9999, Math.floor(Number(f.quantita) || 1)));
            const payload = {
                titolo: f.titolo.trim(),
                descrizione: f.descrizione.trim(),
                categoria: f.categoria,
                sottocategoria: f.sottocategoria || null,
                categoria_slug: String(f.categoria_slug || "").trim() || null,
                zona: f.zona.trim(),
                prezzo: Number(f.prezzo),
                iva_inclusa: Boolean(f.iva_inclusa),
                condizione: f.condizione === "nuovo" ? "nuovo" : "usato",
                stato: f.condizione === "nuovo" ? "Nuovo" : f.stato,
                quantita: qty,
                consegna: f.consegna,
                telefono: f.telefono.trim(),
            };
            if (currentId) {
                await api.put(`/annunci/${currentId}`, payload);
                let photoErrMsg = "";
                if (staged.length) {
                    try {
                        await uploadStaged(currentId);
                    } catch (photoErr) {
                        photoErrMsg = formatApiError(photoErr);
                    }
                }
                photoErrMsg
                    ? toast.error(`Annuncio aggiornato, ma errore foto: ${photoErrMsg}`)
                    : toast.success("Annuncio aggiornato.");
                await onSaved?.();
                setOpen(false);
            } else {
                const { data } = await api.post("/annunci/privato", payload);
                let photoErrMsg = "";
                const stagedCount = staged.length;
                if (stagedCount && data?.id) {
                    try {
                        await uploadStaged(data.id);
                    } catch (photoErr) {
                        photoErrMsg = formatApiError(photoErr);
                    }
                }
                photoErrMsg
                    ? toast.error(`Prodotto salvato, ma errore foto: ${photoErrMsg}`)
                    : toast.success(`Prodotto pubblicato!${stagedCount ? ` ${stagedCount} foto caricate.` : ""}`);
                await onSaved?.(data);
                setOpen(false);
            }
        } catch (e) {
            toast.error(formatApiError(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>{trigger}</DialogTrigger>
            <DialogContent className="bg-[#101726] border-white/10 text-[#F8FAFC] max-w-lg max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="font-display font-black text-xl">
                        {edit ? sm.editProduct : sm.newProduct}
                    </DialogTitle>
                    <DialogDescription className="text-slate-400 text-sm">
                        {sm.productsSubtitle}
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-3 mt-2">
                    <div className="space-y-1.5">
                        <Label className="text-slate-300 text-xs">Titolo</Label>
                        <Input data-testid="vendi-titolo" value={f.titolo} onChange={(e) => set("titolo", e.target.value)} placeholder="Es. Tagliaerba a benzina" className={inputCls} />
                    </div>
                    <div className="space-y-1.5">
                        <Label className="text-slate-300 text-xs">Descrizione</Label>
                        <Textarea data-testid="vendi-descrizione" rows={3} value={f.descrizione} onChange={(e) => set("descrizione", e.target.value)} placeholder="Condizioni, misure, accessori inclusi…" className={inputCls} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">Categoria</Label>
                            <Select value={f.categoria} onValueChange={handleCategoryChange}>
                                <SelectTrigger data-testid="vendi-categoria" className={inputCls}><SelectValue placeholder="Scegli" /></SelectTrigger>
                                <SelectContent className="bg-[#101726] border-white/10 text-[#F8FAFC]">
                                    {(Array.isArray(effectiveMeta?.categorie) ? effectiveMeta.categorie : []).map((c) => (
                                        <SelectItem key={c} value={c}>{c}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">Sottocategoria</Label>
                            {cascade.isTreeRoot && cascade.levels[0] && !customSubMode ? (
                                <Select
                                    key={`${f.categoria || "none"}-lvl0`}
                                    value={cascade.levels[0]?.selectedNode?.slug || undefined}
                                    onValueChange={(v) => handleCascadeLevelSelect(0, v)}
                                    disabled={!f.categoria}
                                >
                                    <SelectTrigger data-testid="vendi-sottocategoria" className={inputCls}><SelectValue placeholder="Facoltativa" /></SelectTrigger>
                                    <SelectContent className="bg-[#101726] border-white/10 text-[#F8FAFC]">
                                        <SelectItem value={LEVEL_NONE_VALUE}>Tutte / Nessuna</SelectItem>
                                        {cascade.levels[0].options.map((opt) => (
                                            <SelectItem key={opt.slug} value={opt.slug}>{opt.nome}</SelectItem>
                                        ))}
                                        <SelectItem value="__custom__">Altra / Personalizzata…</SelectItem>
                                    </SelectContent>
                                </Select>
                            ) : (
                                <>
                                    <Select
                                        key={f.categoria || "none"}
                                        value={customSubMode ? "__custom__" : sottocats.includes(f.sottocategoria) ? f.sottocategoria : undefined}
                                        onValueChange={(v) => {
                                            if (v === "__custom__") {
                                                setCustomSubMode(true);
                                                setF((p) => ({ ...p, sottocategoria: "", categoria_slug: "" }));
                                            } else {
                                                setCustomSubMode(false);
                                                const node = resolveProductCategoryNode(effectiveMeta, f.categoria, v);
                                                setF((p) => ({ ...p, sottocategoria: v, categoria_slug: node?.slug || "" }));
                                            }
                                        }}
                                        disabled={!f.categoria}
                                    >
                                        <SelectTrigger data-testid="vendi-sottocategoria" className={inputCls}><SelectValue placeholder={f.categoria ? "Facoltativa" : "Scegli categoria"} /></SelectTrigger>
                                        <SelectContent className="bg-[#101726] border-white/10 text-[#F8FAFC]">
                                            {sottocats.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                                            <SelectItem value="__custom__">Altra / Personalizzata…</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    {customSubMode && (
                                        <Input
                                            value={f.sottocategoria}
                                            onChange={(e) => setF((p) => ({ ...p, sottocategoria: e.target.value, categoria_slug: "" }))}
                                            placeholder="Inserisci sottocategoria"
                                            className={`${inputCls} mt-2`}
                                        />
                                    )}
                                </>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">{sm.conditionField}</Label>
                            <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={sm.conditionField}>
                                {[
                                    { v: "nuovo", l: sm.conditionNew },
                                    { v: "usato", l: sm.conditionUsed },
                                ].map((opt) => (
                                    <button
                                        key={opt.v}
                                        type="button"
                                        role="radio"
                                        aria-checked={f.condizione === opt.v}
                                        data-testid={`vendi-condizione-${opt.v}`}
                                        onClick={() =>
                                            setF((p) => ({
                                                ...p,
                                                condizione: opt.v,
                                                stato: opt.v === "nuovo" ? "Nuovo" : p.stato === "Nuovo" ? "Buono" : p.stato,
                                            }))
                                        }
                                        className={`h-10 rounded-lg border text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00] ${
                                            f.condizione === opt.v
                                                ? opt.v === "nuovo"
                                                    ? "border-[#10B981] bg-[#10B981]/15 text-[#10B981]"
                                                    : "border-[#FF6A00] bg-[#FF6A00]/15 text-[#FF6A00]"
                                                : "border-white/10 bg-[#070B14] text-slate-300"
                                        }`}
                                    >
                                        {opt.l}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">{sm.quantityField}</Label>
                            <Input
                                data-testid="vendi-quantita"
                                type="number"
                                min="1"
                                max="9999"
                                value={f.quantita}
                                onChange={(e) => set("quantita", e.target.value)}
                                className={inputCls}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">{sm.deliveryField}</Label>
                            <Select value={f.consegna} onValueChange={(v) => set("consegna", v)}>
                                <SelectTrigger data-testid="vendi-consegna" className={inputCls}><SelectValue /></SelectTrigger>
                                <SelectContent className="bg-[#101726] border-white/10 text-[#F8FAFC]">
                                    <SelectItem value="ritiro">{sm.deliveryPickup}</SelectItem>
                                    <SelectItem value="spedizione">{sm.deliveryShipping}</SelectItem>
                                    <SelectItem value="entrambi">{sm.deliveryBoth}</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">Prezzo (€)</Label>
                            <Input data-testid="vendi-prezzo" type="number" min="1" value={f.prezzo} onChange={(e) => set("prezzo", e.target.value)} placeholder="180" className={inputCls} />
                        </div>
                    </div>

                    <PrezzoIva
                        prezzo={f.prezzo}
                        ivaInclusa={Boolean(f.iva_inclusa)}
                        onChangeIvaInclusa={(val) => set("iva_inclusa", val)}
                        compact
                        testIdPrefix="vendi-prezzo-iva"
                    />

                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">Zona</Label>
                            <Input data-testid="vendi-zona" value={f.zona} onChange={(e) => set("zona", e.target.value)} placeholder="Es. Bologna" className={inputCls} />
                        </div>
                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs flex items-center gap-1">
                                <Phone className="h-3 w-3 text-[#FF6A00]" aria-hidden="true" /> Telefono
                            </Label>
                            <Input data-testid="vendi-telefono" value={f.telefono} onChange={(e) => set("telefono", e.target.value)} placeholder="+39 333 1234567" className={inputCls} />
                        </div>
                    </div>

                    {f.condizione === "usato" && (
                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">Stato usato</Label>
                            <Select value={f.stato} onValueChange={(v) => set("stato", v)}>
                                <SelectTrigger data-testid="vendi-stato" className={inputCls}><SelectValue /></SelectTrigger>
                                <SelectContent className="bg-[#101726] border-white/10 text-[#F8FAFC]">
                                    {(Array.isArray(effectiveMeta?.stati_usato) ? effectiveMeta.stati_usato : []).map((s) => (
                                        <SelectItem key={s} value={s}>{s}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}

                    {/* Foto */}
                    <div className="space-y-3 rounded-xl border border-white/10 bg-[#070B14]/60 p-3" data-testid="vendi-foto-section">
                        <Label className="text-slate-300 text-xs">Foto (max {MAX}) — {total}/{MAX}</Label>
                        <div className="flex flex-wrap gap-2">
                            {safeFoto.map((p) => (
                                <div key={p.id} className="relative">
                                    <img src={resolveFotoPath(p.path) || `${FILES_BASE}${p.path}`} alt="" className="h-16 w-16 rounded-lg object-contain bg-[#070B14] p-0.5 border border-white/10" />
                                    <button type="button" onClick={() => delFoto(p.id)} aria-label={sm.delete} data-testid={`vendi-foto-del-${p.id}`}
                                        className="absolute -top-2 -right-2 h-5 w-5 rounded-full bg-[#FF6A00] hover:bg-[#e55f00] text-white flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00]">
                                        <X className="h-3 w-3" />
                                    </button>
                                </div>
                            ))}
                            {safeStaged.map((s) => (
                                <div key={s.id} className="relative">
                                    <img src={s.preview} alt="" className="h-16 w-16 rounded-lg object-contain bg-[#070B14] p-0.5 border border-[#FF6A00]/40" />
                                    <button type="button" onClick={() => removeStaged(s.id)} aria-label={sm.removeLogo} data-testid={`vendi-staged-del-${s.id}`}
                                        className="absolute -top-2 -right-2 h-5 w-5 rounded-full bg-[#FF6A00] hover:bg-[#e55f00] text-white flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00]">
                                        <X className="h-3 w-3" />
                                    </button>
                                </div>
                            ))}
                            {total < MAX && (
                                <label
                                    tabIndex={0}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter" || e.key === " ") {
                                            e.preventDefault();
                                            e.currentTarget.querySelector("input")?.click();
                                        }
                                    }}
                                    className="h-16 w-16 rounded-lg border border-dashed border-white/20 flex items-center justify-center cursor-pointer hover:border-[#FF6A00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00]"
                                    data-testid="vendi-foto-upload"
                                >
                                    {uploading ? <Loader2 className="h-5 w-5 animate-spin text-[#FF6A00]" /> : <Upload className="h-5 w-5 text-slate-400" />}
                                    <input type="file" accept="image/*" multiple hidden onChange={onFiles} disabled={uploading} />
                                </label>
                            )}
                        </div>
                        <div className="space-y-1.5 border-t border-white/10 pt-3">
                            <Label className="text-slate-300 text-xs flex items-center gap-1.5">
                                <Link2 className="h-3.5 w-3.5 text-[#FF6A00]" aria-hidden="true" /> URL foto (uno per riga o virgola)
                            </Label>
                            <Textarea data-testid="vendi-foto-url-input" value={urlInput} onChange={(e) => setUrlInput(e.target.value)} rows={2} placeholder={"https://.../foto1.jpg\nhttps://.../foto2.jpg"} className={inputCls} disabled={uploading || total >= MAX} />
                            <div className="flex flex-wrap items-center gap-2">
                                <Button type="button" size="sm" onClick={onAddUrls} disabled={uploading || !urlInput.trim() || total >= MAX}
                                    data-testid="vendi-foto-url-add" className="rounded-xl bg-[#FF6A00] hover:bg-[#e55f00] text-white font-semibold">
                                    {uploading ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Link2 className="h-4 w-4 mr-1" />} Aggiungi URL
                                </Button>
                                <label className={`inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-300 cursor-pointer hover:border-[#FF6A00] hover:text-white ${(uploading || total >= MAX) ? "opacity-50 pointer-events-none" : ""}`} data-testid="vendi-foto-csv-upload">
                                    <FileUp className="h-4 w-4" /> CSV
                                    <input type="file" accept=".csv,text/csv,text/plain" hidden onChange={onCsv} disabled={uploading || total >= MAX} />
                                </label>
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                        <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl border-white/20 text-white hover:bg-white/10">
                            Chiudi
                        </Button>
                        <Button type="button" onClick={submit} disabled={busy || uploading} data-testid="vendi-submit"
                            className="rounded-xl bg-[#FF6A00] hover:bg-[#e55f00] text-white font-semibold">
                            {busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}
                            {currentId ? "Salva modifiche" : "Pubblica prodotto"}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

export function VenditePrivato() {
    const { user, loading: authLoading } = useAuth();
    const { t } = useLanguage();
    const sm = t?.shopManager ?? getTranslation("it").shopManager;

    const [shop, setShop] = useState(null);
    const [items, setItems] = useState(null);
    const [loading, setLoading] = useState(false);
    const [loadError, setLoadError] = useState("");
    const [meta, setMeta] = useState(DEFAULT_ANNUNCI_META);

    const load = useCallback(async () => {
        if (authLoading) return;
        if (!user?.id) {
            setItems([]);
            setShop(null);
            setLoadError("");
            setLoading(false);
            return;
        }
        setLoading(true);
        setLoadError("");
        const [mRes, rRes, sRes] = await Promise.allSettled([
            api.get("/annunci/meta"),
            api.get("/annunci/mine", { params: { _t: Date.now() } }),
            api.get("/negozio/me", { params: { _t: Date.now() } }),
        ]);
        if (mRes.status === "fulfilled" && mRes.value?.data && typeof mRes.value.data === "object") {
            setMeta(mergeAnnunciMeta(mRes.value.data));
        } else {
            setMeta(DEFAULT_ANNUNCI_META);
        }
        if (sRes.status === "fulfilled") {
            setShop(sRes.value?.data?.negozio || null);
        }
        if (rRes.status === "fulfilled") {
            const payload = rRes.value?.data;
            const list = Array.isArray(payload) ? payload : Array.isArray(payload?.items) ? payload.items : null;
            if (list) {
                setItems(list);
                setLoadError("");
            } else {
                setLoadError("Risposta non valida dal server nel caricamento dei tuoi annunci.");
            }
        } else {
            const msg = formatApiError(rRes.reason);
            setLoadError(msg);
            if (rRes.reason?.response?.status !== 401) {
                toast.error(msg);
            }
        }
        setLoading(false);
    }, [authLoading, user?.id]);

    useEffect(() => {
        load();
    }, [load]);

    const elimina = async (id) => {
        try {
            await api.delete(`/annunci/${id}`);
            setItems((prev) => (Array.isArray(prev) ? prev : []).filter((x) => x.id !== id));
            toast.success("Annuncio eliminato.");
        } catch (e) {
            toast.error(formatApiError(e));
        }
    };

    const toggleVenduto = async (a) => {
        try {
            const { data } = await api.put(`/annunci/${a.id}`, { venduto: !a.venduto });
            setItems((prev) => (Array.isArray(prev) ? prev : []).map((x) => (x.id === a.id ? data : x)));
            toast.success(data.venduto ? "Segnato come venduto." : "Rimesso in vendita.");
        } catch (e) {
            toast.error(formatApiError(e));
        }
    };

    const toggleAttivo = async (a) => {
        const nextActive = a.attivo === false;
        try {
            const { data } = await api.put(`/annunci/${a.id}`, { attivo: nextActive });
            setItems((prev) => (Array.isArray(prev) ? prev : []).map((x) => (x.id === a.id ? data : x)));
            toast.success(nextActive ? sm.statusPublished : sm.statusHidden);
        } catch (e) {
            toast.error(formatApiError(e));
        }
    };

    const safeItems = Array.isArray(items) ? items : [];

    const deliveryLabelFor = (mode) => {
        if (mode === "spedizione") return sm.deliveryShipping;
        if (mode === "entrambi") return sm.deliveryBoth;
        return sm.deliveryPickup;
    };

    return (
        <div className="space-y-6" data-testid="dashboard-vendite">
            <ShopSetupCard user={user} shop={shop} onShopSaved={setShop} sm={sm} />

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                    <h3 className="font-display text-lg font-bold text-[#F8FAFC]">{sm.productsTitle}</h3>
                    <p className="text-sm text-slate-400">{sm.productsSubtitle}</p>
                </div>
                <VendiDialog
                    meta={meta}
                    shop={shop}
                    sm={sm}
                    onSaved={load}
                    trigger={
                        <Button
                            data-testid="vendi-nuovo-button"
                            className="w-full sm:w-auto justify-center rounded-xl bg-[#FF6A00] hover:bg-[#e55f00] text-white font-semibold shrink-0"
                        >
                            <Plus className="h-4 w-4 mr-1.5" /> {sm.newProduct}
                        </Button>
                    }
                />
            </div>

            {loadError && (
                <div className="rounded-2xl border border-[#FF6A00]/40 bg-[#FF6A00]/10 p-4 flex flex-wrap items-center justify-between gap-3" data-testid="dashboard-vendite-error">
                    <div className="flex items-start gap-2.5 text-sm text-slate-200">
                        <AlertCircle className="h-5 w-5 text-[#FF6A00] shrink-0 mt-0.5" />
                        <div>
                            <p className="font-semibold text-white">Impossibile caricare i tuoi annunci</p>
                            <p className="text-xs text-slate-300 mt-0.5">{loadError}</p>
                        </div>
                    </div>
                    <Button type="button" size="sm" variant="outline" onClick={load} className="rounded-xl border-[#FF6A00]/40 text-white hover:bg-[#FF6A00]/20">
                        Riprova
                    </Button>
                </div>
            )}

            {loading && items === null && !loadError && (
                <div className="rounded-3xl border border-white/10 bg-[#101726] p-10 text-center text-slate-400 text-sm flex items-center justify-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-[#FF6A00]" /> {t?.common?.loading || "Caricamento…"}
                </div>
            )}

            {!loading && !loadError && Array.isArray(items) && safeItems.length === 0 && (
                <div className="rounded-3xl border border-white/10 bg-[#101726] p-10 text-center" data-testid="dashboard-vendite-empty">
                    <Tag className="h-10 w-10 text-slate-500 mx-auto" />
                    <h3 className="mt-4 font-display font-bold text-white text-lg">{sm.emptyProductsTitle}</h3>
                    <p className="mt-1 text-sm text-slate-400">{sm.emptyProductsSubtitle}</p>
                </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
                {safeItems.map((a) => {
                    const isHidden = a.attivo === false || a.disponibile === false;
                    const isNew = String(a.condizione || "").toLowerCase() === "nuovo" || String(a.tipo || "").toLowerCase() === "nuovo";
                    return (
                        <div key={a.id} className="rounded-2xl border border-white/10 bg-[#101726] overflow-hidden flex flex-col" data-testid={`vendita-card-${a.id}`}>
                            <div className="relative h-40 w-full bg-[#070B14] flex items-center justify-center p-2">
                                <img src={annuncioImg(a)} alt={a.titolo} className={`max-h-full max-w-full object-contain ${a.venduto || isHidden ? "opacity-50" : ""}`} />
                                <span
                                    className={`absolute top-2 left-2 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                                        isNew
                                            ? "border-[#10B981]/30 bg-[#10B981]/15 text-[#10B981]"
                                            : "border-white/15 bg-[#070B14]/90 text-slate-200"
                                    }`}
                                >
                                    {isNew ? sm.conditionNew : sm.conditionUsed}
                                </span>
                                {a.venduto ? (
                                    <span data-testid={`vendita-venduto-badge-${a.id}`} className="absolute top-2 right-2 rounded-md bg-[#070B14]/90 border border-white/20 text-slate-200 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide shadow-lg">
                                        {sm.statusSold}
                                    </span>
                                ) : isHidden ? (
                                    <span data-testid={`vendita-nascosto-badge-${a.id}`} className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-md bg-[#070B14]/90 border border-white/15 text-slate-300 font-bold px-2.5 py-1 text-[10px] uppercase tracking-wide shadow-lg">
                                        <EyeOff className="h-3 w-3" /> {sm.statusHidden}
                                    </span>
                                ) : (
                                    <span data-testid={`vendita-pubblicato-badge-${a.id}`} className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-md bg-[#10B981] text-[#070B14] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide shadow-lg">
                                        <Eye className="h-3 w-3" /> {sm.statusPublished}
                                    </span>
                                )}
                            </div>
                            <div className="p-4 flex flex-col flex-1">
                                <h4 className="font-display font-bold text-[#F8FAFC]">{a.titolo}</h4>
                                <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
                                    <span className="flex items-center gap-1"><MapPin className="h-3 w-3 text-[#FF6A00]" /> {a.zona}</span>
                                    <span className="rounded-md bg-white/5 border border-white/10 px-2 py-0.5">{a.categoria}</span>
                                    <span className="inline-flex items-center gap-1 rounded-md bg-white/5 border border-white/10 px-2 py-0.5">
                                        <Package className="h-3 w-3 text-[#10B981]" /> {Number(a.quantita) || 1} {sm.pcsShort}
                                    </span>
                                    <span className="inline-flex items-center gap-1 rounded-md bg-white/5 border border-white/10 px-2 py-0.5">
                                        <Truck className="h-3 w-3 text-slate-300" /> {deliveryLabelFor(a.consegna)}
                                    </span>
                                </div>
                                <div className="mt-2.5">
                                    <p className="font-display font-black text-[#FF6A00] text-lg">{prezzoLabel(a)}</p>
                                    <PrezzoIvaLine
                                        prezzo={a.prezzo}
                                        ivaInclusa={a.iva_inclusa !== undefined ? Boolean(a.iva_inclusa) : true}
                                        testIdPrefix={`vendi-card-iva-${a.id}`}
                                    />
                                </div>
                                <div className="mt-auto pt-3 flex flex-wrap items-center gap-2">
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => toggleVenduto(a)}
                                        data-testid={`vendita-venduto-${a.id}`}
                                        className={`rounded-xl ${a.venduto ? "border-[#FF6A00]/40 text-[#FF6A00] hover:bg-[#FF6A00]/10" : "border-white/20 text-white hover:bg-white/10"}`}
                                    >
                                        {a.venduto ? <><RotateCcw className="h-3.5 w-3.5 mr-1" /> {sm.relist}</> : <><CheckCircle2 className="h-3.5 w-3.5 mr-1" /> {sm.markSold}</>}
                                    </Button>
                                    {!a.venduto && (
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() => toggleAttivo(a)}
                                            data-testid={`vendita-toggle-attivo-${a.id}`}
                                            className="rounded-xl border-white/20 text-slate-200 hover:bg-white/10"
                                        >
                                            {isHidden ? <><Eye className="h-3.5 w-3.5 mr-1" /> {sm.show}</> : <><EyeOff className="h-3.5 w-3.5 mr-1" /> {sm.hide}</>}
                                        </Button>
                                    )}
                                    <VendiDialog
                                        meta={meta}
                                        record={a}
                                        shop={shop}
                                        sm={sm}
                                        onSaved={load}
                                        trigger={
                                            <Button size="sm" variant="outline" data-testid={`vendita-edit-${a.id}`} className="rounded-xl border-white/20 text-white hover:bg-white/10">
                                                <Pencil className="h-3.5 w-3.5 mr-1" /> {sm.edit}
                                            </Button>
                                        }
                                    />
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => elimina(a.id)}
                                        data-testid={`vendita-delete-${a.id}`}
                                        className="rounded-xl border-white/20 text-slate-300 hover:text-white hover:bg-white/10"
                                    >
                                        <Trash2 className="h-3.5 w-3.5 mr-1" /> {sm.delete}
                                    </Button>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
