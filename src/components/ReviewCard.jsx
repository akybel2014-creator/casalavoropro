import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Flag, MoreVertical, Share2, ShieldCheck, ThumbsUp } from "lucide-react";
import { getCanonicalOrigin } from "@/lib/api";
import { Stars } from "@/components/StarRating";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

function initialsFor(name) {
    const parts = String(name || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (parts.length === 0) return "CL";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatRelativePeriod(isoStr) {
    if (!isoStr) return "";
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "";
    const diffMs = Date.now() - d.getTime();
    if (diffMs < 0) return "Oggi";
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return "Oggi";
    if (diffDays === 1) return "Ieri";
    if (diffDays < 7) return `${diffDays} giorni fa`;
    const weeks = Math.floor(diffDays / 7);
    if (diffDays < 30) return weeks === 1 ? "1 settimana fa" : `${weeks} settimane fa`;
    const months = Math.floor(diffDays / 30);
    if (diffDays < 365) return months === 1 ? "1 mese fa" : `${months} mesi fa`;
    const years = Math.floor(diffDays / 365);
    return years === 1 ? "1 anno fa" : `${years} anni fa`;
}

const GOOGLE_META_RE =
    /(?:local\s+guide|contribut[oi]|\bgoogle\b|\bfot[oa]\b|\bphotos?\b|\b\d+\s+recension[ei]\b|\b\d+\s+reviews?\b)/i;

function isGoogleImportedReview(review) {
    if (!review || review.is_platform_review) return false;
    if (review.richiesta_id || review.client_id) return false;
    const src = String(review.source || "").trim().toLowerCase();
    if (src === "google" || src.startsWith("google_")) return true;
    if (src) return false;
    const meta = String(review.author_meta || "").trim();
    if (/whatsapp|casalavoropro|link diretto/i.test(meta)) return false;
    return GOOGLE_META_RE.test(meta);
}

function formatAbbreviatedAuthorName(name) {
    const clean = String(name || "").trim();
    if (!clean) return "Cliente";
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0];
    const first = parts[0];
    const last = parts[parts.length - 1].replace(/\.+$/, "");
    if (!last) return first;
    return `${first} ${last[0].toUpperCase()}.`;
}

function GoogleGIcon({ className = "h-3 w-3" }) {
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
            <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            />
            <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
        </svg>
    );
}

export default function ReviewCard({
    review,
    showCompanyName = false,
    scrollableComment = false,
    className = "",
    testIdPrefix = "company-review-card",
}) {
    const [liked, setLiked] = useState(false);
    const [reported, setReported] = useState(false);
    const [avatarError, setAvatarError] = useState(false);

    const isGoogleReview = isGoogleImportedReview(review);
    const rawAuthorName = review.author_name || review.client_name || "Cliente";
    const authorName = isGoogleReview ? formatAbbreviatedAuthorName(rawAuthorName) : rawAuthorName;
    const avatarUrl =
        !isGoogleReview && !avatarError && review.avatar_url ? String(review.avatar_url).trim() : "";
    const rawRating = Number(review.rating ?? review.voto);
    const rating = Number.isFinite(rawRating) && rawRating >= 1 ? Math.min(5, Math.max(1, Math.round(rawRating))) : 0;
    const comment = review.comment || review.commento || "";
    const positiva = review.positiva || "";
    const servizi = review.service_category || review.servizi || "";
    const relativeDate = review.period_label || formatRelativePeriod(review.created_at);

    let secondaryText = review.author_meta ? String(review.author_meta).trim() : "";
    if (isGoogleReview) {
        secondaryText = secondaryText
            .split(/\s*·\s*/)
            .filter((part) => part && !/cliente\s+verificato|verificat[ao]\s+casalavoropro/i.test(part))
            .join(" · ");
        if (!secondaryText && review.location) {
            secondaryText = String(review.location).trim();
        } else if (
            secondaryText &&
            review.location &&
            !secondaryText.toLowerCase().includes(String(review.location).toLowerCase())
        ) {
            secondaryText = `${secondaryText} · ${review.location}`;
        }
    } else if (!secondaryText) {
        const defaultBadge = review.client_verified === false ? "Cliente" : "Cliente verificato";
        const secondaryParts = [
            review.author_badge || defaultBadge,
            review.reviews_count_label || "1 recensione",
        ];
        if (review.location) {
            secondaryParts.push(review.location);
        }
        secondaryText = secondaryParts.join(" · ");
    } else if (review.location && !secondaryText.toLowerCase().includes(String(review.location).toLowerCase())) {
        secondaryText = `${secondaryText} · ${review.location}`;
    }

    const shareUrl =
        typeof window !== "undefined"
            ? !review.is_platform_review && review.azienda_id
                ? `${getCanonicalOrigin()}/aziende/${encodeURIComponent(review.azienda_id)}`
                : `${getCanonicalOrigin()}${window.location.pathname}${window.location.search}`
            : "";

    const handleShare = async () => {
        const title = review.azienda_nome
            ? `Recensione per ${review.azienda_nome}`
            : `Recensione di ${authorName}`;
        const text = `${title} (${rating}/5): "${comment}"`;
        try {
            if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
                await navigator.share({ title, text, url: shareUrl });
                return;
            }
            if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(`${text} ${shareUrl}`.trim());
                toast.success("Recensione copiata negli appunti.");
                return;
            }
            toast.success("Pronto per la condivisione.");
        } catch {
            // Ignora annullamento share dialog nativo
        }
    };

    const handleReport = () => {
        setReported(true);
        toast.success("Recensione segnalata per verifica.");
    };

    return (
        <article
            data-testid={`${testIdPrefix}-${review.id}`}
            className={`flex flex-col justify-between rounded-2xl border border-white/10 bg-navy-700/60 p-5 sm:p-6 hover:border-brand/40 transition-colors ${className}`}
        >
            <div>
                {/* Header recensione: avatar/iniziali (niente foto su Google), nome autore, info secondarie e menu ⋮ */}
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        {avatarUrl ? (
                            <img
                                src={avatarUrl}
                                alt={authorName}
                                onError={() => setAvatarError(true)}
                                className="h-10 w-10 shrink-0 rounded-full object-cover border border-brand/30 bg-navy-800"
                            />
                        ) : (
                            <div className="h-10 w-10 shrink-0 rounded-full bg-brand/15 border border-brand/30 flex items-center justify-center font-display font-bold text-xs text-brand">
                                {initialsFor(rawAuthorName)}
                            </div>
                        )}
                        <div className="min-w-0">
                            <p className="font-display font-bold text-sm text-white truncate flex items-center gap-1.5">
                                <span className="truncate">{authorName}</span>
                                {!isGoogleReview && review.client_verified === true && (
                                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" title="Cliente verificato" />
                                )}
                            </p>
                            {review.is_platform_review && (
                                <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                                    <span
                                        data-testid={`platform-review-role-badge-${review.id}`}
                                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                                            (review.platform_role_label ||
                                                (String(review.user_role || "").trim().toLowerCase() === "azienda" ||
                                                String(review.user_role || "").trim().toLowerCase() === "company"
                                                    ? "Azienda"
                                                    : "Privato iscritto")) === "Azienda"
                                                ? "border-brand/40 bg-brand/15 text-brand"
                                                : "border-white/15 bg-white/5 text-slate-200"
                                        }`}
                                    >
                                        {review.platform_role_label ||
                                            (String(review.user_role || "").trim().toLowerCase() === "azienda" ||
                                            String(review.user_role || "").trim().toLowerCase() === "company"
                                                ? "Azienda"
                                                : "Privato iscritto")}
                                    </span>
                                    {secondaryText &&
                                        secondaryText !==
                                            (review.platform_role_label ||
                                                (String(review.user_role || "").trim().toLowerCase() === "azienda" ||
                                                String(review.user_role || "").trim().toLowerCase() === "company"
                                                    ? "Azienda"
                                                    : "Privato iscritto")) && (
                                            <span className="truncate">{secondaryText}</span>
                                        )}
                                </p>
                            )}
                            {!review.is_platform_review && secondaryText && (
                                <p className="text-xs text-slate-400 truncate">
                                    {secondaryText}
                                </p>
                            )}
                            {showCompanyName && review.azienda_nome && (
                                <p className="mt-0.5 text-[11px] text-brand truncate">
                                    {review.azienda_id ? (
                                        <Link
                                            to={`/aziende/${encodeURIComponent(review.azienda_id)}`}
                                            className="hover:underline"
                                        >
                                            {review.azienda_nome}
                                        </Link>
                                    ) : (
                                        review.azienda_nome
                                    )}
                                </p>
                            )}
                        </div>
                    </div>

                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button
                                type="button"
                                aria-label="Opzioni recensione"
                                data-testid={`review-menu-trigger-${review.id}`}
                                className="h-8 w-8 shrink-0 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors focus:outline-none"
                            >
                                <MoreVertical className="h-4 w-4" />
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                            align="end"
                            className="bg-navy-800 border-white/15 text-slate-200 min-w-[190px]"
                        >
                            <DropdownMenuItem
                                onClick={handleShare}
                                data-testid={`review-menu-share-${review.id}`}
                                className="cursor-pointer focus:bg-white/10 focus:text-white"
                            >
                                <Share2 className="h-4 w-4 text-brand" />
                                Condividi recensione
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                onClick={handleReport}
                                data-testid={`review-menu-report-${review.id}`}
                                className="cursor-pointer focus:bg-white/10 focus:text-white"
                            >
                                <Flag className="h-4 w-4 text-amber-400" />
                                Segnala recensione
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>

                {/* Riga stelle (1-5) + data/periodo relativo + badge discreto Da Google */}
                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                    <Stars value={rating} className="h-4 w-4" />
                    {relativeDate && (
                        <time
                            dateTime={review.created_at}
                            className="text-xs text-slate-400"
                        >
                            {relativeDate}
                        </time>
                    )}
                    {isGoogleReview && (
                        <span
                            aria-label="Da Google"
                            title="Da Google"
                            data-testid={`review-google-badge-${review.id}`}
                            className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-slate-300"
                        >
                            <GoogleGIcon className="h-3 w-3 shrink-0" />
                            <span>Da Google</span>
                        </span>
                    )}
                </div>

                {/* Corpo testo recensione + blocchi opzionali (scrollabile se abilitato in homepage) */}
                <div
                    className={
                        scrollableComment
                            ? "mt-3 max-h-[150px] sm:max-h-[200px] overflow-y-auto pr-2 review-scroll"
                            : ""
                    }
                    data-testid={scrollableComment ? `review-scroll-body-${review.id}` : undefined}
                >
                    <p className={`${scrollableComment ? "" : "mt-3 "}text-sm text-slate-200 leading-relaxed whitespace-pre-line`}>
                        {comment}
                    </p>

                    {(positiva || servizi) && (
                        <div className="mt-4 space-y-2 border-l-2 border-brand/40 pl-3 text-xs">
                            {positiva && (
                                <div>
                                    <p className="font-semibold text-white">Positiva</p>
                                    <p className="text-slate-300">{positiva}</p>
                                </div>
                            )}
                            {servizi && (
                                <div>
                                    <p className="font-semibold text-white">Servizi</p>
                                    <p className="text-slate-300">{servizi}</p>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Footer in basso con "Mi piace" e "Condividi" */}
            <div className="mt-5 pt-3 border-t border-white/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-4">
                    <button
                        type="button"
                        onClick={() => setLiked((prev) => !prev)}
                        data-testid={`review-like-button-${review.id}`}
                        className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors ${
                            liked ? "text-brand" : "text-slate-400 hover:text-white"
                        }`}
                    >
                        <ThumbsUp className={`h-3.5 w-3.5 ${liked ? "fill-current" : ""}`} />
                        <span>{liked ? "Mi piace (1)" : "Mi piace"}</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleShare}
                        data-testid={`review-share-button-${review.id}`}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
                    >
                        <Share2 className="h-3.5 w-3.5" />
                        <span>Condividi</span>
                    </button>
                </div>
                {reported && (
                    <span className="text-[11px] text-amber-300">Segnalata</span>
                )}
            </div>
        </article>
    );
}
