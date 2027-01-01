import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
    Ban,
    CheckCircle2,
    Copy,
    ExternalLink,
    Link2,
    Loader2,
    MessageCircle,
    RefreshCw,
    RotateCcw,
    Sparkles,
    X,
} from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { buildCompanyReviewPageUrl } from "@/lib/serviceCategories";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const STATUS_LABELS = {
    active: { label: "Attivo", cls: "border-emerald-400/35 bg-emerald-500/15 text-emerald-300" },
    used: { label: "Usato", cls: "border-sky-400/35 bg-sky-500/15 text-sky-300" },
    expired: { label: "Scaduto", cls: "border-amber-400/35 bg-amber-500/15 text-amber-300" },
    revoked: { label: "Revocato", cls: "border-red-400/35 bg-red-500/15 text-red-300" },
};

const CANONICAL_SITE_ORIGIN = "https://casalavoropro.com";
const LINK_PLACEHOLDER_TOKEN = "{link}";
const SAMPLE_REVIEW_URL = `${CANONICAL_SITE_ORIGIN}/recensione/esempio-token`;

function stripPreviewOrigin(raw) {
    return String(raw || "").replace(/https?:\/\/[a-z0-9.-]*pages\.dev/gi, CANONICAL_SITE_ORIGIN);
}

function getSafeExternalUrl(raw) {
    const cleaned = String(raw || "").trim();
    if (!cleaned) return "";
    try {
        const parsed = new URL(cleaned);
        if (parsed.protocol === "https:" || parsed.protocol === "http:") {
            return parsed.toString();
        }
        return "";
    } catch {
        return "";
    }
}

function buildDefaultInviteMessage({ locale, companyName, recipientName }) {
    const azienda = String(companyName || "la nostra azienda").trim();
    const nome = String(recipientName || "").trim();
    const greetingSuffix = nome ? ` ${nome}` : "";

    switch (locale) {
        case "es":
            return `Hola${greetingSuffix}, gracias por confiar en ${azienda}. Puedes dejarnos una breve resena directamente en este enlace (sin registro):\n${LINK_PLACEHOLDER_TOKEN}\n\nGracias por tu tiempo.`;
        case "en":
            return `Hello${greetingSuffix}, thank you for choosing ${azienda}. You can leave a short review directly at this link (no sign-up required):\n${LINK_PLACEHOLDER_TOKEN}\n\nThank you for your time.`;
        case "pt":
            return `Ola${greetingSuffix}, obrigado por escolher ${azienda}. Pode deixar uma breve avaliacao diretamente neste link (sem registo):\n${LINK_PLACEHOLDER_TOKEN}\n\nObrigado pelo seu tempo.`;
        case "fr":
            return `Bonjour${greetingSuffix}, merci d'avoir choisi ${azienda}. Vous pouvez nous laisser un court avis directement via ce lien (sans inscription):\n${LINK_PLACEHOLDER_TOKEN}\n\nMerci pour votre temps.`;
        case "de":
            return `Hallo${greetingSuffix}, vielen Dank, dass Sie sich fuer ${azienda} entschieden haben. Sie koennen uns direkt ueber diesen Link eine kurze Bewertung hinterlassen (ohne Anmeldung):\n${LINK_PLACEHOLDER_TOKEN}\n\nVielen Dank fuer Ihre Zeit.`;
        case "it":
        default:
            return `Ciao${greetingSuffix}, grazie per aver scelto ${azienda}. Puoi lasciarci una breve recensione direttamente da questo link (senza registrazione):\n${LINK_PLACEHOLDER_TOKEN}\n\nGrazie per il tuo tempo.`;
    }
}

function composeInviteMessage(templateText, reviewUrl) {
    const cleanUrl = stripPreviewOrigin(reviewUrl).trim();
    const rawTemplate = stripPreviewOrigin(templateText).trim();
    if (!rawTemplate) return cleanUrl;
    if (!cleanUrl) return rawTemplate;
    if (/\{\{\s*link\s*\}\}|\{\s*link\s*\}/i.test(rawTemplate)) {
        return rawTemplate.replace(/\{\{\s*link\s*\}\}|\{\s*link\s*\}/gi, cleanUrl);
    }
    if (rawTemplate.includes(cleanUrl)) {
        return rawTemplate;
    }
    return `${rawTemplate}\n\n${cleanUrl}`;
}

function extractWhatsAppBase(phoneRaw, serverWhatsappUrl) {
    const cleanedServer = stripPreviewOrigin(serverWhatsappUrl);
    if (cleanedServer.includes("wa.me/")) {
        const prefix = cleanedServer.split("?")[0];
        if (prefix && prefix !== "https://wa.me/") {
            return prefix;
        }
    }
    const digits = String(phoneRaw || "").replace(/\D+/g, "");
    if (!digits) return "https://wa.me/";
    const normalized = digits.length === 10 && digits.startsWith("3") ? `39${digits}` : digits;
    return `https://wa.me/${normalized}`;
}

function normalizeInviteShareResult(data) {
    if (!data || typeof data !== "object") return data;
    const reviewUrl = stripPreviewOrigin(data.review_url);
    const whatsappMessage = stripPreviewOrigin(data.whatsapp_message);
    const encoded = encodeURIComponent(whatsappMessage);
    const waBase = extractWhatsAppBase("", data.whatsapp_url);
    return {
        ...data,
        review_url: reviewUrl,
        whatsapp_message: whatsappMessage,
        whatsapp_url: `${waBase}?text=${encoded}`,
        whatsapp_share_any_url: `https://wa.me/?text=${encoded}`,
    };
}

export default function AdminReviewInviteModal({
    company,
    adminHeaders,
    onUnauthorized,
    onClose,
}) {
    const [locale, setLocale] = useState("it");
    const [recipientName, setRecipientName] = useState("");
    const [phone, setPhone] = useState("");
    const [expiresInDays, setExpiresInDays] = useState("30");
    const [maxUses, setMaxUses] = useState("1");
    const [consentVerified, setConsentVerified] = useState(true);
    const [customMessage, setCustomMessage] = useState("");
    const [hasCustomEdit, setHasCustomEdit] = useState(false);

    const [creating, setCreating] = useState(false);
    const [createdResult, setCreatedResult] = useState(null);

    const [invites, setInvites] = useState([]);
    const [loadingList, setLoadingList] = useState(false);
    const [listError, setListError] = useState("");
    const [revokingId, setRevokingId] = useState(null);

    const companyId = String(company?.id || "").trim();
    const companyName = String(company?.nome || "").trim();

    const loadInvites = useCallback(async () => {
        if (!companyId) return;
        setLoadingList(true);
        setListError("");
        try {
            const { data } = await api.get(
                `/admin/aziende/${encodeURIComponent(companyId)}/review-invites`,
                { headers: adminHeaders() }
            );
            setInvites(Array.isArray(data?.items) ? data.items : []);
        } catch (err) {
            if (err?.response?.status === 401 || err?.response?.status === 403) {
                await onUnauthorized?.(err);
            } else {
                setListError(formatApiError(err));
            }
        } finally {
            setLoadingList(false);
        }
    }, [companyId, adminHeaders, onUnauthorized]);

    useEffect(() => {
        setCreatedResult(null);
        setRecipientName("");
        setPhone(String(company?.whatsapp || company?.telefono || "").trim());
        setHasCustomEdit(false);
        setCustomMessage(
            buildDefaultInviteMessage({
                locale: "it",
                companyName: company?.nome || "",
                recipientName: "",
            })
        );
        loadInvites();
    }, [companyId]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (hasCustomEdit) return;
        setCustomMessage(
            buildDefaultInviteMessage({
                locale,
                companyName,
                recipientName,
            })
        );
    }, [locale, companyName, recipientName, hasCustomEdit]);

    const fallbackCompanyReviewUrl = useMemo(
        () => buildCompanyReviewPageUrl(companyId, CANONICAL_SITE_ORIGIN),
        [companyId]
    );
    const previewReviewUrl = createdResult?.review_url || fallbackCompanyReviewUrl || SAMPLE_REVIEW_URL;
    const composedPreviewMessage = useMemo(
        () => composeInviteMessage(customMessage, previewReviewUrl),
        [customMessage, previewReviewUrl]
    );
    const composedFinalMessage = useMemo(
        () => (createdResult?.review_url ? composeInviteMessage(customMessage, createdResult.review_url) : ""),
        [customMessage, createdResult?.review_url]
    );

    if (!company) return null;

    const handleResetDefaultMessage = () => {
        setHasCustomEdit(false);
        setCustomMessage(
            buildDefaultInviteMessage({
                locale,
                companyName,
                recipientName,
            })
        );
    };

    const handleCopy = async (text, label) => {
        try {
            await navigator.clipboard.writeText(String(text || ""));
            toast.success(`${label} copiato negli appunti.`);
        } catch {
            toast.error("Impossibile copiare automaticamente: seleziona il testo e copialo.");
        }
    };

    const handleGenerate = async (e) => {
        e.preventDefault();
        if (!consentVerified) {
            toast.error("Conferma il consenso verificato prima di generare il link.");
            return;
        }
        setCreating(true);
        try {
            const { data } = await api.post(
                `/admin/aziende/${encodeURIComponent(companyId)}/review-invites`,
                {
                    locale,
                    recipient_name: recipientName.trim() || undefined,
                    phone: phone.trim() || undefined,
                    expires_in_days: Number(expiresInDays),
                    max_uses: Number(maxUses),
                    consent_verified: true,
                },
                { headers: adminHeaders() }
            );
            setCreatedResult(normalizeInviteShareResult(data));
            toast.success("Link diretto di recensione generato.");
            await loadInvites();
        } catch (err) {
            if (err?.response?.status === 401 || err?.response?.status === 403) {
                await onUnauthorized?.(err);
            }
            toast.error(formatApiError(err));
        } finally {
            setCreating(false);
        }
    };

    const handleRevoke = async (inviteId) => {
        setRevokingId(inviteId);
        try {
            await api.delete(`/admin/review-invites/${encodeURIComponent(inviteId)}`, {
                headers: adminHeaders(),
            });
            toast.success("Invito disattivato.");
            await loadInvites();
        } catch (err) {
            if (err?.response?.status === 401 || err?.response?.status === 403) {
                await onUnauthorized?.(err);
            }
            toast.error(formatApiError(err));
        } finally {
            setRevokingId(null);
        }
    };

    const handleOpenWhatsAppWithFallback = async () => {
        const currentWaBase = extractWhatsAppBase(phone, createdResult?.whatsapp_url);
        const buildWaHref = (msgText, baseOverride) => {
            const safeBase = baseOverride || currentWaBase || "https://wa.me/";
            return `${safeBase}?text=${encodeURIComponent(msgText)}`;
        };

        if (createdResult?.review_url) {
            const directHref = buildWaHref(composedFinalMessage);
            const opened = window.open(directHref, "_blank", "noopener,noreferrer");
            if (!opened) {
                toast.info("Popup bloccato dal browser: usa il link \"Apri su WhatsApp\" qui sotto.");
            }
            return;
        }

        const draftFallbackHref = buildWaHref(composedPreviewMessage);
        const popup = window.open("about:blank", "_blank");
        if (popup) {
            try {
                popup.opener = null;
            } catch {
                // ignore cross-origin restriction
            }
        }

        let targetHref = draftFallbackHref;
        if (consentVerified && !creating) {
            setCreating(true);
            try {
                const { data } = await api.post(
                    `/admin/aziende/${encodeURIComponent(companyId)}/review-invites`,
                    {
                        locale,
                        recipient_name: recipientName.trim() || undefined,
                        phone: phone.trim() || undefined,
                        expires_in_days: Number(expiresInDays),
                        max_uses: Number(maxUses),
                        consent_verified: true,
                    },
                    { headers: adminHeaders() }
                );
                const normalized = normalizeInviteShareResult(data);
                setCreatedResult(normalized);
                const finalMsg = composeInviteMessage(customMessage, normalized.review_url);
                const generatedBase = extractWhatsAppBase(phone, normalized.whatsapp_url);
                targetHref = buildWaHref(finalMsg, generatedBase);
                toast.success("Link diretto generato: apertura WhatsApp…");
                loadInvites();
            } catch (err) {
                if (err?.response?.status === 401 || err?.response?.status === 403) {
                    await onUnauthorized?.(err);
                }
                toast.info("Apertura WhatsApp con link scheda azienda (token non ancora generato).");
            } finally {
                setCreating(false);
            }
        }

        if (popup && !popup.closed) {
            popup.location.href = targetHref;
        } else {
            const opened = window.open(targetHref, "_blank", "noopener,noreferrer");
            if (!opened) {
                toast.info("Popup bloccato dal browser: clicca di nuovo per aprire WhatsApp.", {
                    action: {
                        label: "Apri WhatsApp",
                        onClick: () => window.open(targetHref, "_blank", "noopener,noreferrer"),
                    },
                });
            }
        }
    };

    const safeReviewUrl = getSafeExternalUrl(createdResult?.review_url);
    const activeMessageForShare = createdResult?.review_url ? composedFinalMessage : composedPreviewMessage;
    const encodedActiveMessage = encodeURIComponent(activeMessageForShare);
    const waBase = extractWhatsAppBase(phone, createdResult?.whatsapp_url);
    const safeWhatsappUrl = getSafeExternalUrl(`${waBase}?text=${encodedActiveMessage}`);
    const safeWhatsappShareAnyUrl = getSafeExternalUrl(`https://wa.me/?text=${encodedActiveMessage}`);

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Genera link recensione WhatsApp"
            data-testid="admin-review-invite-modal"
        >
            <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl border border-white/15 bg-navy-800 shadow-2xl">
                <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-white/10 bg-navy-800/95 px-6 py-4 backdrop-blur">
                    <div className="min-w-0">
                        <h3 className="font-display font-bold text-lg text-white flex items-center gap-2 truncate">
                            <Link2 className="h-5 w-5 text-brand shrink-0" />
                            <span>Link recensione diretta WhatsApp</span>
                        </h3>
                        <p className="text-xs text-slate-400 truncate mt-0.5">
                            {company.nome} · Nessun login richiesto per il cliente
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Chiudi"
                        className="rounded-xl p-2 text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="p-6 space-y-6">
                    <div className="rounded-2xl border border-brand/35 bg-brand/10 px-4 py-3 text-xs text-slate-100 leading-relaxed">
                        <strong className="text-brand">Solo per clienti esterni:</strong> invia questo link al cliente che ha ricevuto il lavoro per recensire <strong>{company.nome}</strong>. Non aprirlo per inviare la recensione con l&apos;account dell&apos;azienda (altrimenti verrà bloccato con errore 403 autorecensione).
                    </div>
                    <form onSubmit={handleGenerate} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <Label htmlFor="ri-recipient" className="text-slate-300 text-xs">
                                    Nome / riferimento cliente (opzionale)
                                </Label>
                                <Input
                                    id="ri-recipient"
                                    value={recipientName}
                                    onChange={(e) => setRecipientName(e.target.value)}
                                    placeholder="Es. Marco"
                                    maxLength={80}
                                    className="bg-navy border-white/15 text-white text-sm"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="ri-phone" className="text-slate-300 text-xs">
                                    Numero WhatsApp destinatario (opzionale)
                                </Label>
                                <Input
                                    id="ri-phone"
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    placeholder="Es. +39 333 1234567"
                                    className="bg-navy border-white/15 text-white text-sm"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div className="space-y-1.5">
                                <Label className="text-slate-300 text-xs">Lingua link e testo</Label>
                                <Select value={locale} onValueChange={setLocale}>
                                    <SelectTrigger className="bg-navy border-white/15 text-white text-sm">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="bg-navy-800 border-white/15 text-white">
                                        <SelectItem value="it">Italiano (IT)</SelectItem>
                                        <SelectItem value="es">Español (ES)</SelectItem>
                                        <SelectItem value="en">English (EN)</SelectItem>
                                        <SelectItem value="pt">Português (PT)</SelectItem>
                                        <SelectItem value="fr">Français (FR)</SelectItem>
                                        <SelectItem value="de">Deutsch (DE)</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-slate-300 text-xs">Scadenza</Label>
                                <Select value={expiresInDays} onValueChange={setExpiresInDays}>
                                    <SelectTrigger className="bg-navy border-white/15 text-white text-sm">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="bg-navy-800 border-white/15 text-white">
                                        <SelectItem value="7">7 giorni</SelectItem>
                                        <SelectItem value="14">14 giorni</SelectItem>
                                        <SelectItem value="30">30 giorni</SelectItem>
                                        <SelectItem value="90">90 giorni</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-slate-300 text-xs">Utilizzi massimi</Label>
                                <Select value={maxUses} onValueChange={setMaxUses}>
                                    <SelectTrigger className="bg-navy border-white/15 text-white text-sm">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="bg-navy-800 border-white/15 text-white">
                                        <SelectItem value="1">1 (uso singolo)</SelectItem>
                                        <SelectItem value="3">3 utilizzi</SelectItem>
                                        <SelectItem value="5">5 utilizzi</SelectItem>
                                        <SelectItem value="10">10 utilizzi</SelectItem>
                                        <SelectItem value="25">25 utilizzi</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                                <Label htmlFor="ri-custom-message" className="text-slate-300 text-xs">
                                    Messaggio di invito personalizzato
                                </Label>
                                <button
                                    type="button"
                                    onClick={handleResetDefaultMessage}
                                    data-testid="admin-review-invite-reset-message"
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-brand transition-colors"
                                >
                                    <RotateCcw className="h-3 w-3" />
                                    Ripristina predefinito
                                </button>
                            </div>
                            <Textarea
                                id="ri-custom-message"
                                rows={4}
                                maxLength={1200}
                                value={customMessage}
                                onChange={(e) => {
                                    setHasCustomEdit(true);
                                    setCustomMessage(e.target.value);
                                }}
                                placeholder="Scrivi il messaggio per il cliente. Usa {link} dove vuoi inserire il link recensione."
                                data-testid="admin-review-invite-custom-message"
                                className="bg-navy border-white/15 text-slate-100 text-xs"
                            />
                            <p className="text-[11px] text-slate-400">
                                Usa <span className="font-mono text-slate-200">{LINK_PLACEHOLDER_TOKEN}</span> nel testo per posizionare il link <span className="font-mono text-slate-300">/recensione/:token</span>; se lo ometti viene aggiunto in fondo automaticamente.
                            </p>
                        </div>

                        {!createdResult && (
                            <div
                                className="rounded-2xl border border-white/10 bg-navy/60 p-3.5 space-y-2"
                                data-testid="admin-review-invite-draft-preview"
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                        Anteprima messaggio (con link di esempio)
                                    </span>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => handleCopy(composedPreviewMessage, "Messaggio di anteprima")}
                                        data-testid="admin-review-invite-copy-draft"
                                        className="h-7 px-2 text-[11px] text-slate-300 hover:text-white gap-1"
                                    >
                                        <Copy className="h-3 w-3" />
                                        Copia anteprima
                                    </Button>
                                </div>
                                <p className="text-xs text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                                    {composedPreviewMessage}
                                </p>
                            </div>
                        )}

                        <label className="flex items-start gap-2.5 rounded-2xl border border-white/10 bg-navy/60 px-3.5 py-2.5 text-xs text-slate-300 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={consentVerified}
                                onChange={(e) => setConsentVerified(e.target.checked)}
                                className="mt-0.5 accent-orange-500"
                            />
                            <span>
                                Confermo che l&apos;azienda è stata inserita con consenso e autorizza l&apos;invio di questo link diretto di recensione.
                            </span>
                        </label>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <Button
                                type="submit"
                                disabled={creating || !consentVerified}
                                data-testid="admin-review-invite-generate-button"
                                className="w-full h-10 rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold gap-2"
                            >
                                {creating ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <Sparkles className="h-4 w-4" />
                                )}
                                {creating ? "Generazione…" : "Genera link e messaggio"}
                            </Button>
                            <Button
                                type="button"
                                onClick={handleOpenWhatsAppWithFallback}
                                disabled={creating}
                                data-testid="admin-review-invite-whatsapp-primary"
                                className="w-full h-10 rounded-xl border border-white/15 bg-navy text-slate-100 hover:border-brand/50 hover:text-brand font-semibold gap-2"
                            >
                                <MessageCircle className="h-4 w-4 text-brand" />
                                Apri su WhatsApp
                            </Button>
                        </div>
                    </form>

                    {createdResult && (
                        <div
                            className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-4 space-y-3"
                            data-testid="admin-review-invite-result"
                        >
                            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                                <CheckCircle2 className="h-4 w-4 shrink-0" />
                                <span>Link pronto per l&apos;invio</span>
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-[11px] uppercase tracking-wider text-slate-300">
                                    Link diretto (no login)
                                </Label>
                                <Input
                                    readOnly
                                    value={createdResult.review_url || ""}
                                    data-testid="admin-review-invite-url"
                                    className="w-full bg-navy border-white/15 text-brand font-mono text-xs"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-[11px] uppercase tracking-wider text-slate-300">
                                    Anteprima messaggio completo con link
                                </Label>
                                <Textarea
                                    readOnly
                                    rows={4}
                                    value={composedFinalMessage}
                                    data-testid="admin-review-invite-message"
                                    className="bg-navy border-white/15 text-slate-100 text-xs"
                                />
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() => handleCopy(createdResult.review_url, "Link")}
                                        data-testid="admin-review-invite-copy-link"
                                        className="rounded-xl border-white/15 bg-navy-800 text-slate-200 hover:border-brand/50 hover:text-brand gap-1.5"
                                    >
                                        <Copy className="h-3.5 w-3.5" />
                                        Copia link
                                    </Button>
                                    {safeReviewUrl && (
                                        <a
                                            href={safeReviewUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            data-testid="admin-review-invite-open-test"
                                            className="inline-flex items-center justify-center rounded-xl border border-brand/40 bg-brand/15 hover:bg-brand/25 text-brand text-xs font-semibold px-3 h-8 gap-1.5 transition-colors"
                                        >
                                            <ExternalLink className="h-3.5 w-3.5" />
                                            Anteprima link (non inviare come azienda)
                                        </a>
                                    )}
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() => handleCopy(composedFinalMessage, "Messaggio")}
                                        data-testid="admin-review-invite-copy-message"
                                        className="rounded-xl border-white/15 bg-navy-800 text-slate-200 hover:border-emerald-400/50 hover:text-emerald-200 gap-1.5"
                                    >
                                        <Copy className="h-3.5 w-3.5 text-emerald-300" />
                                        Copia messaggio
                                    </Button>
                                    {safeWhatsappUrl && (
                                        <a
                                            href={safeWhatsappUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            data-testid="admin-review-invite-whatsapp-link"
                                            className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3.5 h-8 gap-1.5 transition-colors"
                                        >
                                            <MessageCircle className="h-3.5 w-3.5" />
                                            Apri su WhatsApp
                                        </a>
                                    )}
                                    {safeWhatsappShareAnyUrl &&
                                        safeWhatsappShareAnyUrl !== safeWhatsappUrl && (
                                            <a
                                                href={safeWhatsappShareAnyUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 text-xs font-semibold px-3 h-8 gap-1.5 transition-colors"
                                            >
                                                <MessageCircle className="h-3.5 w-3.5" />
                                                Scegli contatto
                                            </a>
                                        )}
                                </div>
                                <p className="text-[11px] text-slate-400 pt-0.5">
                                    Ogni modifica al campo messaggio qui sopra aggiorna subito questa anteprima, il pulsante Copia messaggio e il link WhatsApp. Per un test sicuro, apri il link senza inviare il modulo e poi clicca <span className="text-slate-200 font-medium">Revoca</span> in &ldquo;Inviti generati&rdquo;.
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Storico inviti per questa azienda */}
                    <div className="space-y-2.5 pt-2 border-t border-white/10">
                        <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                Inviti generati ({invites.length})
                            </h4>
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={loadInvites}
                                className="h-7 text-xs text-slate-300 hover:text-white gap-1"
                            >
                                <RefreshCw className={`h-3 w-3 ${loadingList ? "animate-spin" : ""}`} />
                                Aggiorna
                            </Button>
                        </div>

                        {listError && (
                            <div
                                className="rounded-xl border border-red-400/35 bg-red-500/10 px-3 py-2 text-xs text-red-200"
                                role="alert"
                                data-testid="admin-review-invite-list-error"
                            >
                                {listError}
                            </div>
                        )}

                        {loadingList && invites.length === 0 ? (
                            <p className="text-xs text-slate-500">Caricamento inviti…</p>
                        ) : invites.length === 0 && !listError ? (
                            <p className="text-xs text-slate-500">
                                Nessun link diretto ancora generato per questa azienda.
                            </p>
                        ) : invites.length > 0 ? (
                            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                                {invites.map((inv) => {
                                    const badge = STATUS_LABELS[inv.status] || STATUS_LABELS.expired;
                                    const isRevoked = inv.status === "revoked";
                                    return (
                                        <div
                                            key={inv.id}
                                            data-testid="admin-review-invite-row"
                                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-navy/60 px-3 py-2 text-xs"
                                        >
                                            <div className="min-w-0 space-y-0.5">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                                                        {badge.label}
                                                    </span>
                                                    <span className="font-mono text-slate-300">
                                                        …{inv.token_hint}
                                                    </span>
                                                    <span className="text-slate-400 uppercase text-[10px]">
                                                        {inv.locale}
                                                    </span>
                                                    {inv.recipient_name && (
                                                        <span className="text-white font-medium truncate">
                                                            {inv.recipient_name}
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-[11px] text-slate-500">
                                                    Usi: {inv.uses_count}/{inv.max_uses} · Scade:{" "}
                                                    {inv.expires_at
                                                        ? new Date(inv.expires_at).toLocaleDateString("it-IT")
                                                        : "—"}
                                                </p>
                                            </div>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                disabled={isRevoked || revokingId === inv.id}
                                                onClick={() => handleRevoke(inv.id)}
                                                data-testid="admin-review-invite-revoke"
                                                title={isRevoked ? "Invito già revocato" : "Invalida subito questo link"}
                                                className={
                                                    isRevoked
                                                        ? "h-7 px-2 text-[11px] text-slate-500 gap-1 cursor-not-allowed"
                                                        : "h-7 px-2 text-[11px] text-red-300 hover:text-red-200 hover:bg-red-500/15 gap-1"
                                                }
                                            >
                                                {revokingId === inv.id ? (
                                                    <Loader2 className="h-3 w-3 animate-spin" />
                                                ) : (
                                                    <Ban className="h-3 w-3" />
                                                )}
                                                {isRevoked ? "Revocato" : "Revoca"}
                                            </Button>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : null}
                    </div>
                </div>
            </div>
        </div>
    );
}
