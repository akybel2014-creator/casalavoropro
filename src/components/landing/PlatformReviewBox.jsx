import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Loader2, Lock, LogIn, MessageSquarePlus, ShieldCheck, Star, UserPlus } from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export default function PlatformReviewBox() {
    const { user, loading: authLoading } = useAuth();
    const [searchParams] = useSearchParams();
    const boxRef = useRef(null);
    const [total, setTotal] = useState(0);
    const [averageRating, setAverageRating] = useState(0);

    const [formOpen, setFormOpen] = useState(false);
    const [rating, setRating] = useState(null);
    const [comment, setComment] = useState("");
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        let alive = true;
        api.get("/platform-reviews?limit=6")
            .then(({ data }) => {
                if (!alive) return;
                setTotal(Number(data?.total ?? 0));
                setAverageRating(Number(data?.average_rating ?? 0));
            })
            .catch(() => {
                if (!alive) return;
                setTotal(0);
                setAverageRating(0);
            });
        return () => {
            alive = false;
        };
    }, []);

    const isRegisteredMember = Boolean(
        user && ["privato", "azienda", "company", "admin"].includes(String(user.role || "").toLowerCase())
    );

    useEffect(() => {
        const wantsPlatformReview =
            searchParams.get("recensione-piattaforma") === "1" ||
            (typeof window !== "undefined" && window.location.hash === "#recensione-piattaforma");
        if (wantsPlatformReview) {
            if (isRegisteredMember) setFormOpen(true);
            setTimeout(() => {
                boxRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
            }, 150);
        }
    }, [searchParams, isRegisteredMember]);

    useEffect(() => {
        const handleOpenPlatformForm = () => {
            if (isRegisteredMember) setFormOpen(true);
            boxRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        };
        window.addEventListener("open-platform-review-form", handleOpenPlatformForm);
        return () => window.removeEventListener("open-platform-review-form", handleOpenPlatformForm);
    }, [isRegisteredMember]);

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
            id="recensione-piattaforma"
            ref={boxRef}
            className="mt-10 sm:mt-12 scroll-mt-24 rounded-2xl border border-white/10 bg-navy-700/70 backdrop-blur-xl p-5 sm:p-6"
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
        </div>
    );
}
