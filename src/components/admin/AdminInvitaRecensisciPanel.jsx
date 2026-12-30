import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, Copy, MessageCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const REGISTER_URL = "https://casalavoropro.com/registrati";
const FALLBACK_REVIEW_URL = "https://casalavoropro.com/#recensioni";

const DEFAULT_MESSAGE_TEMPLATE = `Ciao{NOME}, sto facendo crescere CasaLavoroPRO, il portale gratuito per artigiani, imprese e privati.
Se vuoi darmi una mano concreta ti bastano due minuti:
1. Registrati gratis sul sito: {LINK_REGISTRAZIONE}
2. Lasciami una recensione (va bene anche solo il voto con le stelle, senza scrivere un romanzo): {LINK_RECENSIONE}

Ogni nuova iscrizione e ogni stella aiutano tantissimo a far conoscere la piattaforma. Grazie davvero.`;

function normalizeWhatsAppDigits(raw) {
    let digits = String(raw || "").replace(/\D+/g, "");
    if (!digits) return "";
    if (digits.startsWith("00")) {
        digits = digits.slice(2);
    }
    if (!digits.startsWith("39") && (digits.length === 9 || digits.length === 10)) {
        digits = `39${digits}`;
    }
    return digits;
}

function normalizeReviewLink(raw) {
    const cleaned = String(raw || "").trim();
    if (!cleaned) return FALLBACK_REVIEW_URL;
    if (cleaned.startsWith("/")) {
        return `https://casalavoropro.com${cleaned}`;
    }
    return cleaned;
}

function buildFinalMessage({ template, recipientName, reviewUrl }) {
    const cleanName = String(recipientName || "").trim();
    const greetingSuffix = cleanName ? ` ${cleanName}` : "";
    const resolvedReviewUrl = normalizeReviewLink(reviewUrl);
    return String(template || "")
        .replace(/\{NOME\}/gi, greetingSuffix)
        .replace(/\{LINK_REGISTRAZIONE\}/gi, REGISTER_URL)
        .replace(/\{LINK_RECENSIONE\}/gi, resolvedReviewUrl)
        .trim();
}

export default function AdminInvitaRecensisciPanel() {
    const [recipientName, setRecipientName] = useState("");
    const [whatsappPhone, setWhatsappPhone] = useState("");
    const [inviteMode, setInviteMode] = useState("site");
    const [reviewLinkInput, setReviewLinkInput] = useState("");
    const [messageTemplate, setMessageTemplate] = useState(DEFAULT_MESSAGE_TEMPLATE);
    const [copied, setCopied] = useState(false);
    const copiedTimerRef = useRef(null);

    useEffect(() => () => {
        if (copiedTimerRef.current) {
            clearTimeout(copiedTimerRef.current);
        }
    }, []);

    const normalizedPhone = useMemo(
        () => normalizeWhatsAppDigits(whatsappPhone),
        [whatsappPhone]
    );

    const effectiveReviewLink = useMemo(
        () => normalizeReviewLink(reviewLinkInput),
        [reviewLinkInput]
    );

    const finalMessage = useMemo(
        () =>
            buildFinalMessage({
                template: messageTemplate,
                recipientName,
                reviewUrl: reviewLinkInput,
            }),
        [messageTemplate, recipientName, reviewLinkInput]
    );

    const whatsappHref = useMemo(() => {
        const encoded = encodeURIComponent(finalMessage);
        if (normalizedPhone) {
            return `https://wa.me/${normalizedPhone}?text=${encoded}`;
        }
        return `https://wa.me/?text=${encoded}`;
    }, [normalizedPhone, finalMessage]);

    const handleResetTemplate = () => {
        setMessageTemplate(DEFAULT_MESSAGE_TEMPLATE);
    };

    const handleCopyMessage = async () => {
        if (!finalMessage) {
            toast.error("Il messaggio è vuoto.");
            return;
        }
        try {
            await navigator.clipboard.writeText(finalMessage);
            setCopied(true);
            toast.success("Messaggio copiato negli appunti.");
            if (copiedTimerRef.current) {
                clearTimeout(copiedTimerRef.current);
            }
            copiedTimerRef.current = setTimeout(() => {
                setCopied(false);
            }, 2000);
        } catch {
            toast.error("Impossibile copiare automaticamente: seleziona il testo e copialo.");
        }
    };

    return (
        <div
            className="rounded-3xl border border-white/10 bg-navy-700/60 p-6 sm:p-8 space-y-6"
            data-testid="admin-invita-recensisci-panel"
        >
            <div>
                <h2 className="font-display font-bold text-lg text-white">
                    Invita e Recensisci
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                    Prepara rapidamente un invito personalizzato per far conoscere CasaLavoroPRO e raccogliere una recensione via WhatsApp o copia rapida.
                </p>
            </div>

            {/* 1. Destinatario e tipo di invito */}
            <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="ir-name" className="text-slate-300 text-xs">
                            Nome (opzionale)
                        </Label>
                        <Input
                            id="ir-name"
                            value={recipientName}
                            onChange={(e) => setRecipientName(e.target.value)}
                            placeholder="Es. Marco"
                            maxLength={80}
                            data-testid="admin-invita-name-input"
                            className="bg-navy border-white/15 text-white text-sm"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="ir-phone" className="text-slate-300 text-xs">
                            Numero WhatsApp (opzionale)
                        </Label>
                        <Input
                            id="ir-phone"
                            value={whatsappPhone}
                            onChange={(e) => setWhatsappPhone(e.target.value)}
                            placeholder="Es. +39 333 1234567"
                            data-testid="admin-invita-phone-input"
                            className="bg-navy border-white/15 text-white text-sm"
                        />
                        {normalizedPhone && (
                            <p className="text-[11px] text-slate-400">
                                Numero normalizzato per WhatsApp:{" "}
                                <span className="font-mono text-slate-200">{normalizedPhone}</span>
                            </p>
                        )}
                    </div>
                </div>

                <div className="space-y-2">
                    <Label className="text-slate-300 text-xs">Tipo di invito</Label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                            type="button"
                            onClick={() => setInviteMode("site")}
                            data-testid="admin-invita-mode-site"
                            className={`rounded-xl border px-4 py-2.5 text-left text-xs sm:text-sm font-semibold transition-colors ${
                                inviteMode === "site"
                                    ? "border-brand bg-brand/15 text-white"
                                    : "border-white/10 bg-navy/70 text-slate-300 hover:border-white/25 hover:text-white"
                            }`}
                        >
                            Solo registrazione + recensione (link sito)
                        </button>
                        <button
                            type="button"
                            onClick={() => setInviteMode("direct")}
                            data-testid="admin-invita-mode-direct"
                            className={`rounded-xl border px-4 py-2.5 text-left text-xs sm:text-sm font-semibold transition-colors ${
                                inviteMode === "direct"
                                    ? "border-brand bg-brand/15 text-white"
                                    : "border-white/10 bg-navy/70 text-slate-300 hover:border-white/25 hover:text-white"
                            }`}
                        >
                            Link recensione diretto (/recensione/:token)
                        </button>
                    </div>
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor="ir-review-link" className="text-slate-300 text-xs">
                        {inviteMode === "direct"
                            ? "Link recensione diretto (/recensione/:token)"
                            : "Link recensione (opzionale, predefinito sezione recensioni in home)"}
                    </Label>
                    <Input
                        id="ir-review-link"
                        value={reviewLinkInput}
                        onChange={(e) => setReviewLinkInput(e.target.value)}
                        placeholder={
                            inviteMode === "direct"
                                ? "https://casalavoropro.com/recensione/..."
                                : FALLBACK_REVIEW_URL
                        }
                        data-testid="admin-invita-review-link-input"
                        className="bg-navy border-white/15 text-white font-mono text-xs sm:text-sm"
                    />
                    <p className="text-[11px] text-slate-400">
                        Se lasciato vuoto verrà usato automaticamente{" "}
                        <span className="font-mono text-slate-300">{FALLBACK_REVIEW_URL}</span>.
                        {inviteMode === "direct"
                            ? " Puoi generare un nuovo link /recensione/:token dalla scheda Aziende."
                            : ` Link registrazione usato: ${REGISTER_URL}.`}
                    </p>
                </div>
            </div>

            {/* 2. Messaggio predefinito modificabile */}
            <div className="space-y-2 pt-2 border-t border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label htmlFor="ir-template" className="text-slate-300 text-xs font-semibold">
                        Messaggio predefinito modificabile
                    </Label>
                    <button
                        type="button"
                        onClick={handleResetTemplate}
                        data-testid="admin-invita-reset-template"
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-brand transition-colors"
                    >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Ripristina predefinito
                    </button>
                </div>
                <Textarea
                    id="ir-template"
                    rows={7}
                    value={messageTemplate}
                    onChange={(e) => setMessageTemplate(e.target.value)}
                    data-testid="admin-invita-template-input"
                    className="bg-navy border-white/15 text-slate-100 text-sm leading-relaxed"
                />
                <p className="text-[11px] text-slate-400">
                    Segnaposti disponibili:{" "}
                    <span className="font-mono text-slate-200">{"{NOME}"}</span>,{" "}
                    <span className="font-mono text-slate-200">{"{LINK_REGISTRAZIONE}"}</span>,{" "}
                    <span className="font-mono text-slate-200">{"{LINK_RECENSIONE}"}</span>{" "}
                    (link attuale:{" "}
                    <span className="font-mono text-slate-300 break-all">{effectiveReviewLink}</span>).
                </p>
            </div>

            {/* 3. Anteprima in tempo reale */}
            <div
                className="rounded-2xl border border-white/10 bg-navy/80 p-4 sm:p-5 space-y-2.5"
                data-testid="admin-invita-preview-box"
            >
                <p className="text-[11px] uppercase tracking-wider font-semibold text-brand">
                    Anteprima messaggio pronto
                </p>
                <p
                    className="text-sm text-slate-100 whitespace-pre-wrap break-words leading-relaxed"
                    data-testid="admin-invita-preview-text"
                >
                    {finalMessage}
                </p>
            </div>

            {/* 4. Azioni rapide */}
            <div className="flex flex-wrap items-center gap-3">
                <Button
                    type="button"
                    onClick={handleCopyMessage}
                    disabled={!finalMessage}
                    data-testid="admin-invita-copy-button"
                    className="rounded-xl bg-navy border border-white/15 text-white hover:border-brand/60 hover:text-brand font-semibold h-10 px-5 gap-2"
                >
                    {copied ? (
                        <Check className="h-4 w-4 text-emerald-400" />
                    ) : (
                        <Copy className="h-4 w-4" />
                    )}
                    {copied ? "Copiato" : "Copia messaggio"}
                </Button>

                <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="admin-invita-whatsapp-button"
                    className="inline-flex items-center justify-center rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold text-sm h-10 px-5 gap-2 transition-colors"
                >
                    <MessageCircle className="h-4 w-4" />
                    Apri su WhatsApp
                </a>
            </div>
        </div>
    );
}
