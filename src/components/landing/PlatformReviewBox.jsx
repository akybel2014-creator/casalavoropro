import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Loader2, Lock, LogIn, MessageSquarePlus, ShieldCheck, Star, UserPlus } from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { formatRelativePeriod } from "@/components/ReviewCard";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export default function PlatformReviewBox() {
    const { user, loading: authLoading } = useAuth();
    const [reviews, setReviews] = useState([]);
    const [total, setTotal] = useState(0);
    const [averageRating, setAverageRating] = useState(0);
    const [loadingReviews, setLoadingReviews] = useState(true);

    const [formOpen, setFormOpen] = useState(false);
    const [rating, setRating] = useState(null);
    const [comment, setComment] = useState("");
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        let alive = true;
        api.get("/platform-reviews?limit=6")
            .then(({ data }) => {
                if (!alive) return;
                setReviews(Array.isArray(data?.items) ? data.items : []);
                setTotal(Number(data?.total ?? 0));
                setAverageRating(Number(data?.average_rating ?? 0));
            })
            .catch(() => {
                if (!alive) return;
                setReviews([]);
                setTotal(0);
                setAverageRating(0);
            })
            .finally(() => {
                if (alive) setLoadingReviews(false);
            });
        return () => {
            alive = false;
        };
    }, []);

    const isRegisteredMember = Boolean(
        user && ["privato", "azienda", "company", "admin"].includes(String(user.role || "").toLowerCase())
    );

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!isRegisteredMember) {
            toast.error("Accedi o registrati per lasciare una recensione su CasaLavoroPRO.");
            return;
        }
        if (!rating || rating < 1 || rating > 5) {
            toast.error("Seleziona una valutazione da 1 a 5 stelle prima di pubblicare.");
            return;
        }
        const cleanComment = comment.trim();
        if (cleanComment.length < 5) {
            toast.error("Scrivi almeno 5 caratteri per la tua recensione.");
            return;
        }

        setSubmitting(true);
        try {
            const { data } = await api.post("/platform-reviews", {
                rating,
                comment: cleanComment,
            });
            if (data?.item) {
                setReviews((prev) => {
                    const nextList = [data.item, ...prev].slice(0, 6);
                    return nextList;
                });
                const nextTotal = total + 1;
                const nextAvg =
                    nextTotal > 0
                        ? Math.round(((averageRating * total + Number(data.item.rating || rating)) / nextTotal) * 10) / 10
                        : Number(data.item.rating || rating);
                setTotal(nextTotal);
                setAverageRating(nextAvg);
            }
            setRating(null);
            setComment("");
            setFormOpen(false);
            toast.success("Grazie! La tua recensione sulla piattaforma è stata pubblicata.");
        } catch (err) {
            toast.error(formatApiError(err));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div
            className="mt-10 sm:mt-12 rounded-2xl border border-white/10 bg-navy-700/70 backdrop-blur-xl p-5 sm:p-6"
            data-testid="hero-platform-review-box"
        >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                        <p className="text-[11px] uppercase tracking-[0.2em] font-semibold text-brand">
                            Recensioni su CasaLavoroPRO
                        </p>
                        {total > 0 && (
                            <span className="inline-flex items-center gap-1 text-xs text-slate-300">
                                <Star className="h-3.5 w-3.5 text-brand fill-current" />
                                <strong className="text-white">{averageRating.toFixed(1)}</strong>
                                <span className="text-slate-400">
                                    ({total} {total === 1 ? "opinione" : "opinioni"})
                                </span>
                            </span>
                        )}
                    </div>
                    <h2 className="mt-1 font-display font-bold text-lg sm:text-xl text-white">
                        Valuta la tua esperienza con la piattaforma
                    </h2>
                    <p className="mt-0.5 text-xs sm:text-sm text-slate-400">
                        Spazio dedicato alle opinioni di privati e artigiani registrati sull'utilizzo gratuito di CasaLavoroPRO.
                    </p>
                </div>

                {authLoading ? (
                    <div className="h-9 w-44 rounded-xl bg-white/5 animate-pulse shrink-0" />
                ) : isRegisteredMember ? (
                    <Button
                        type="button"
                        onClick={() => setFormOpen((prev) => !prev)}
                        data-testid="platform-review-toggle-button"
                        className="shrink-0 rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold text-xs sm:text-sm h-10 px-4 gap-2"
                    >
                        <MessageSquarePlus className="h-4 w-4" />
                        {formOpen ? "Chiudi modulo" : "Recensisci la piattaforma"}
                    </Button>
                ) : (
                    <div
                        className="flex flex-wrap items-center gap-2.5 shrink-0"
                        data-testid="platform-review-guest-cta"
                    >
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-300 mr-1">
                            <Lock className="h-3.5 w-3.5 text-brand shrink-0" />
                            Riservato agli iscritti
                        </span>
                        <Link to="/login">
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                data-testid="platform-review-login-button"
                                className="rounded-xl border-white/15 bg-navy/80 text-slate-200 hover:border-brand/50 hover:text-brand h-9 text-xs font-semibold gap-1.5"
                            >
                                <LogIn className="h-3.5 w-3.5" />
                                Accedi
                            </Button>
                        </Link>
                        <Link to="/registrati">
                            <Button
                                type="button"
                                size="sm"
                                data-testid="platform-review-register-button"
                                className="rounded-xl bg-brand hover:bg-brand-dark text-white h-9 text-xs font-semibold gap-1.5"
                            >
                                <UserPlus className="h-3.5 w-3.5" />
                                Registrati gratis
                            </Button>
                        </Link>
                    </div>
                )}
            </div>

            {isRegisteredMember && formOpen && (
                <form
                    onSubmit={handleSubmit}
                    data-testid="platform-review-form"
                    className="mt-5 pt-5 border-t border-white/10 space-y-4"
                >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-slate-300 mr-1">La tua valutazione:</span>
                            {[1, 2, 3, 4, 5].map((starVal) => {
                                const active = rating !== null && starVal <= rating;
                                return (
                                    <button
                                        key={starVal}
                                        type="button"
                                        onClick={() => setRating(starVal)}
                                        aria-label={`${starVal} ${starVal === 1 ? "stella" : "stelle"}`}
                                        data-testid={`platform-review-star-${starVal}`}
                                        className={`inline-flex items-center justify-center h-9 w-9 rounded-xl border transition-colors ${
                                            active
                                                ? "border-brand bg-brand/20 text-brand"
                                                : "border-white/15 bg-navy/80 text-slate-500 hover:border-brand/50 hover:text-brand"
                                        }`}
                                    >
                                        <Star className={`h-4 w-4 ${active ? "fill-current" : ""}`} />
                                    </button>
                                );
                            })}
                            <span className="text-xs font-medium text-slate-400 ml-1">
                                {rating ? `${rating}/5` : "Seleziona 1-5 stelle"}
                            </span>
                        </div>
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                            <ShieldCheck className="h-3.5 w-3.5 text-brand" />
                            Pubblicata come {user?.name || "utente iscritto"}
                        </span>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                        <Textarea
                            rows={2}
                            value={comment}
                            onChange={(e) => setComment(e.target.value)}
                            placeholder="Come ti trovi con CasaLavoroPRO? Condividi un'opinione breve e utile per la community..."
                            data-testid="platform-review-comment-input"
                            className="bg-navy border-white/15 text-white placeholder:text-slate-500 flex-1 min-h-[68px]"
                        />
                        <Button
                            type="submit"
                            disabled={submitting}
                            data-testid="platform-review-submit-button"
                            className="rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold h-10 px-5 shrink-0"
                        >
                            {submitting ? (
                                <>
                                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                    Invio…
                                </>
                            ) : (
                                "Pubblica"
                            )}
                        </Button>
                    </div>
                </form>
            )}

            {!loadingReviews && reviews.length > 0 && (
                <div
                    className="mt-5 pt-4 border-t border-white/10 grid grid-cols-1 md:grid-cols-3 gap-3.5"
                    data-testid="platform-reviews-list"
                >
                    {reviews.slice(0, 3).map((item) => (
                        <article
                            key={item.id}
                            data-testid={`platform-review-card-${item.id}`}
                            className="rounded-xl border border-white/10 bg-navy/75 p-4 flex flex-col justify-between gap-2.5"
                        >
                            <div>
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-0.5">
                                        {[1, 2, 3, 4, 5].map((s) => (
                                            <Star
                                                key={s}
                                                className={`h-3.5 w-3.5 ${
                                                    s <= Number(item.rating || 0)
                                                        ? "text-brand fill-current"
                                                        : "text-slate-600"
                                                }`}
                                            />
                                        ))}
                                    </div>
                                    <span className="text-[11px] text-slate-400">
                                        {formatRelativePeriod(item.created_at)}
                                    </span>
                                </div>
                                <p className="mt-2 text-xs sm:text-sm text-slate-200 leading-relaxed max-h-[110px] overflow-y-auto pr-1.5 review-scroll whitespace-pre-line">
                                    {item.comment}
                                </p>
                            </div>
                            <div className="pt-2 border-t border-white/5 flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-semibold text-white truncate">{item.author_name}</span>
                                <span className="text-brand shrink-0">{item.author_label}</span>
                            </div>
                        </article>
                    ))}
                </div>
            )}
        </div>
    );
}
