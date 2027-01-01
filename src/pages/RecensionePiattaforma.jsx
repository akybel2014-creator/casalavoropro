import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Loader2, ShieldCheck, Star } from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const STAR_LABELS = {
    1: "Scarso",
    2: "Discreto",
    3: "Buono",
    4: "Molto buono",
    5: "Eccellente",
};

export default function RecensionePiattaforma() {
    const [searchParams] = useSearchParams();
    const token = String(searchParams.get("token") || "").trim();

    const [loading, setLoading] = useState(true);
    const [inviteInfo, setInviteInfo] = useState(null);
    const [unavailableReason, setUnavailableReason] = useState("");
    const [unavailableMessage, setUnavailableMessage] = useState("");

    const [rating, setRating] = useState(0);
    const [hoverRating, setHoverRating] = useState(0);
    const [comment, setComment] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    useEffect(() => {
        let alive = true;
        if (!token) {
            setLoading(false);
            setUnavailableReason("invalid");
            setUnavailableMessage("Link di recensione mancante o non valido.");
            return undefined;
        }
        setLoading(true);
        setUnavailableReason("");
        setUnavailableMessage("");
        api.get(`/platform-review-invites/${encodeURIComponent(token)}`)
            .then(({ data }) => {
                if (!alive) return;
                if (data?.valid) {
                    setInviteInfo(data);
                } else {
                    setUnavailableReason(String(data?.reason || "invalid"));
                    setUnavailableMessage(String(data?.detail || "Link di recensione non valido o scaduto."));
                }
            })
            .catch((err) => {
                if (!alive) return;
                const data = err?.response?.data;
                setUnavailableReason(String(data?.reason || "invalid"));
                setUnavailableMessage(String(data?.detail || formatApiError(err)));
            })
            .finally(() => {
                if (alive) setLoading(false);
            });
        return () => {
            alive = false;
        };
    }, [token]);

    const activeStars = hoverRating || rating;
    const trimmedLength = comment.trim().length;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (rating < 1 || rating > 5) {
            toast.error("Seleziona una valutazione da 1 a 5 stelle.");
            return;
        }
        const cleanComment = comment.trim();
        if (cleanComment.length < 5) {
            toast.error("Scrivi almeno 5 caratteri nel commento.");
            return;
        }
        if (cleanComment.length > 1500) {
            toast.error("Il commento può contenere al massimo 1500 caratteri.");
            return;
        }
        setSubmitting(true);
        try {
            await api.post(`/platform-review-invites/${encodeURIComponent(token)}`, {
                rating,
                comment: cleanComment,
            });
            setSubmitted(true);
            toast.success("Grazie! La tua recensione è stata inviata ed è in attesa di approvazione.");
        } catch (err) {
            const status = err?.response?.status;
            const detail = formatApiError(err);
            toast.error(detail);
            if (status === 409) {
                setUnavailableReason("used");
                setUnavailableMessage(detail);
                setInviteInfo(null);
            } else if (status === 410) {
                setUnavailableReason("expired");
                setUnavailableMessage(detail);
                setInviteInfo(null);
            }
        } finally {
            setSubmitting(false);
        }
    };

    const unavailableTitle =
        unavailableReason === "used"
            ? "Recensione già inviata"
            : unavailableReason === "expired"
              ? "Link scaduto"
              : "Link non disponibile";

    return (
        <div
            className="bg-navy min-h-screen pt-28 sm:pt-32 pb-20 px-4"
            data-testid="recensione-piattaforma-page"
        >
            <div className="mx-auto max-w-xl">
                {loading ? (
                    <div
                        className="rounded-3xl border border-white/10 bg-navy-700/80 p-10 text-center"
                        data-testid="platform-review-invite-loading"
                    >
                        <Loader2 className="h-8 w-8 animate-spin text-brand mx-auto" />
                        <p className="mt-4 text-sm text-slate-300">Verifica del link in corso…</p>
                    </div>
                ) : submitted ? (
                    <div
                        className="rounded-3xl border border-emerald-500/30 bg-navy-700/85 p-8 sm:p-10 text-center"
                        data-testid="platform-review-invite-success"
                    >
                        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 border border-emerald-500/30">
                            <CheckCircle2 className="h-7 w-7 text-emerald-400" />
                        </div>
                        <h1 className="mt-5 font-display font-black text-2xl sm:text-3xl text-white">
                            Grazie per la tua recensione
                        </h1>
                        <p className="mt-3 text-sm text-slate-300 leading-relaxed">
                            La tua opinione su CasaLavoroPRO è stata inviata correttamente e sarà visibile nella home page dopo l&apos;approvazione.
                        </p>
                        <div className="mt-7 flex justify-center">
                            <Button
                                asChild
                                className="rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold px-6"
                            >
                                <Link to="/">
                                    <ArrowLeft className="h-4 w-4 mr-1.5" /> Torna alla home
                                </Link>
                            </Button>
                        </div>
                    </div>
                ) : unavailableReason || !inviteInfo ? (
                    <div
                        className="rounded-3xl border border-white/10 bg-navy-700/85 p-8 sm:p-10 text-center"
                        data-testid="platform-review-invite-unavailable"
                    >
                        <h1 className="font-display font-black text-2xl text-white">
                            {unavailableTitle}
                        </h1>
                        <p className="mt-3 text-sm text-slate-300 leading-relaxed">
                            {unavailableMessage || "Questo link di recensione non è valido o è scaduto."}
                        </p>
                        <div className="mt-7 flex justify-center">
                            <Button
                                asChild
                                variant="outline"
                                className="rounded-xl border-white/15 text-slate-200 hover:bg-white/10"
                            >
                                <Link to="/">
                                    <ArrowLeft className="h-4 w-4 mr-1.5" /> Torna alla home
                                </Link>
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div
                        className="rounded-3xl border border-white/10 bg-navy-700/85 p-6 sm:p-8 shadow-2xl"
                        data-testid="platform-review-invite-form-card"
                    >
                        <div className="flex items-center gap-2 text-xs font-semibold text-brand uppercase tracking-[0.16em]">
                            <ShieldCheck className="h-4 w-4" />
                            Recensione diretta su CasaLavoroPRO
                        </div>
                        <h1 className="mt-2.5 font-display font-black text-2xl sm:text-3xl text-white">
                            Come ti sei trovato con la piattaforma?
                        </h1>
                        <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                            Ciao {inviteInfo.display_name}, la tua opinione comparirà come{" "}
                            <strong className="text-white">{inviteInfo.author_label || "Privato iscritto"}</strong>{" "}
                            nella sezione recensioni della home page.
                        </p>

                        <form
                            onSubmit={handleSubmit}
                            className="mt-6 space-y-5"
                            data-testid="platform-review-invite-form"
                        >
                            <div>
                                <label className="block text-sm font-semibold text-slate-200 mb-2">
                                    Valutazione *
                                </label>
                                <div className="flex items-center gap-2">
                                    {[1, 2, 3, 4, 5].map((starVal) => {
                                        const filled = starVal <= activeStars;
                                        return (
                                            <button
                                                key={starVal}
                                                type="button"
                                                aria-label={`${starVal} stelle`}
                                                onMouseEnter={() => setHoverRating(starVal)}
                                                onMouseLeave={() => setHoverRating(0)}
                                                onClick={() => setRating(starVal)}
                                                data-testid={`platform-review-star-${starVal}`}
                                                className="p-1 rounded-lg transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-brand/60"
                                            >
                                                <Star
                                                    className={`h-8 w-8 transition-colors ${
                                                        filled
                                                            ? "text-brand fill-current"
                                                            : "text-slate-600 hover:text-slate-400"
                                                    }`}
                                                />
                                            </button>
                                        );
                                    })}
                                    {activeStars > 0 && (
                                        <span className="ml-2 text-sm font-medium text-slate-300">
                                            {STAR_LABELS[activeStars]}
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <label
                                        htmlFor="platform-review-comment"
                                        className="text-sm font-semibold text-slate-200"
                                    >
                                        La tua recensione *
                                    </label>
                                    <span
                                        className={`text-xs ${
                                            trimmedLength > 1500
                                                ? "text-red-400"
                                                : trimmedLength >= 5
                                                  ? "text-emerald-400"
                                                  : "text-slate-500"
                                        }`}
                                    >
                                        {trimmedLength}/1500
                                    </span>
                                </div>
                                <Textarea
                                    id="platform-review-comment"
                                    value={comment}
                                    onChange={(e) => setComment(e.target.value)}
                                    maxLength={1500}
                                    rows={5}
                                    placeholder="Racconta in poche righe la tua esperienza con CasaLavoroPRO (minimo 5 caratteri)..."
                                    data-testid="platform-review-comment-input"
                                    className="rounded-xl bg-navy border-white/15 text-white placeholder:text-slate-500 focus:border-brand resize-y"
                                />
                            </div>

                            <Button
                                type="submit"
                                disabled={submitting}
                                data-testid="platform-review-submit-button"
                                className="w-full h-11 rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold text-sm"
                            >
                                {submitting ? (
                                    <span className="inline-flex items-center gap-2">
                                        <Loader2 className="h-4 w-4 animate-spin" /> Invio in corso…
                                    </span>
                                ) : (
                                    "Pubblica recensione"
                                )}
                            </Button>
                        </form>
                    </div>
                )}
            </div>
        </div>
    );
}
