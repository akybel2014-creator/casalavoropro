import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, Building2, CheckCircle2, Loader2, LogIn, ShieldCheck, Star } from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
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
    const location = useLocation();
    const { user, loading: authLoading } = useAuth();

    const token = String(searchParams.get("token") || "").trim();
    const ruoloParam = String(searchParams.get("ruolo") || "").trim().toLowerCase();
    const tipoParam = String(searchParams.get("tipo") || "").trim().toLowerCase();
    const isAliasPath = location.pathname.includes("recensisci-casalavoropro");
    const isCompanyPlatformMode =
        !token && (ruoloParam === "azienda" || tipoParam === "azienda" || isAliasPath);

    const [loading, setLoading] = useState(!isCompanyPlatformMode);
    const [inviteInfo, setInviteInfo] = useState(null);
    const [unavailableReason, setUnavailableReason] = useState("");
    const [unavailableMessage, setUnavailableMessage] = useState("");

    const [rating, setRating] = useState(0);
    const [hoverRating, setHoverRating] = useState(0);
    const [comment, setComment] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    useEffect(() => {
        if (isCompanyPlatformMode) {
            setLoading(false);
            setUnavailableReason("");
            setUnavailableMessage("");
            return undefined;
        }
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
    }, [token, isCompanyPlatformMode]);

    const userRoleRaw = String(user?.role || "").trim().toLowerCase();
    const isLoggedCompany = userRoleRaw === "azienda" || userRoleRaw === "company";
    const activeStars = hoverRating || rating;
    const trimmedLength = comment.trim().length;
    const returnTarget = `${location.pathname}${location.search || "?ruolo=azienda"}`;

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
            if (isCompanyPlatformMode) {
                await api.post("/platform-reviews", {
                    rating,
                    comment: cleanComment,
                });
            } else {
                await api.post(`/platform-review-invites/${encodeURIComponent(token)}`, {
                    rating,
                    comment: cleanComment,
                });
            }
            setSubmitted(true);
            toast.success("Grazie! La tua recensione è stata inviata ed è in attesa di approvazione.");
        } catch (err) {
            const status = err?.response?.status;
            const detail = formatApiError(err);
            toast.error(detail);
            if (!isCompanyPlatformMode) {
                if (status === 409) {
                    setUnavailableReason("used");
                    setUnavailableMessage(detail);
                    setInviteInfo(null);
                } else if (status === 410) {
                    setUnavailableReason("expired");
                    setUnavailableMessage(detail);
                    setInviteInfo(null);
                }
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

    const isWaitingAuth = isCompanyPlatformMode && authLoading;
    const needsLoginForCompanyMode = isCompanyPlatformMode && !authLoading && !user;
    const showForm = isCompanyPlatformMode ? Boolean(user) : Boolean(!unavailableReason && inviteInfo);

    return (
        <div
            className="bg-navy min-h-screen pt-28 sm:pt-32 pb-20 px-4"
            data-testid="recensione-piattaforma-page"
        >
            <div className="mx-auto max-w-xl">
                {loading || isWaitingAuth ? (
                    <div
                        className="rounded-3xl border border-white/10 bg-navy-700/80 p-10 text-center"
                        data-testid="platform-review-invite-loading"
                    >
                        <Loader2 className="h-8 w-8 animate-spin text-brand mx-auto" />
                        <p className="mt-4 text-sm text-slate-300">Verifica in corso…</p>
                    </div>
                ) : submitted ? (
                    <div
                        className="rounded-3xl border border-brand/35 bg-navy-700/85 p-8 sm:p-10 text-center"
                        data-testid="platform-review-invite-success"
                    >
                        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand/15 border border-brand/35">
                            <CheckCircle2 className="h-7 w-7 text-brand" />
                        </div>
                        <h1 className="mt-5 font-display font-black text-2xl sm:text-3xl text-white">
                            Grazie per la tua recensione
                        </h1>
                        <p className="mt-3 text-sm text-slate-300 leading-relaxed">
                            La tua opinione su CasaLavoroPRO è stata inviata correttamente e sarà visibile nella home page dopo l&apos;approvazione.
                        </p>
                        <div className="mt-7 flex flex-wrap justify-center gap-3">
                            {isCompanyPlatformMode && isLoggedCompany && (
                                <Button
                                    asChild
                                    variant="outline"
                                    className="rounded-xl border-white/15 bg-navy-800/80 text-slate-200 hover:border-brand/50 hover:text-brand px-5"
                                >
                                    <Link to="/dashboard">Area Azienda</Link>
                                </Button>
                            )}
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
                ) : needsLoginForCompanyMode ? (
                    <div
                        className="rounded-3xl border border-white/10 bg-navy-700/85 p-7 sm:p-9 shadow-2xl text-center"
                        data-testid="platform-review-company-login-prompt"
                    >
                        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand/15 border border-brand/35">
                            <Building2 className="h-7 w-7 text-brand" />
                        </div>
                        <p className="mt-4 text-xs font-semibold text-brand uppercase tracking-[0.16em]">
                            Recensione piattaforma · Aziende
                        </p>
                        <h1 className="mt-2 font-display font-black text-2xl sm:text-3xl text-white">
                            Racconta la tua esperienza con CasaLavoroPRO
                        </h1>
                        <p className="mt-3 text-sm text-slate-300 leading-relaxed max-w-md mx-auto">
                            Questa pagina è dedicata alle aziende e agli artigiani per recensire la piattaforma CasaLavoroPRO (diversa dal link clienti per le schede azienda). Accedi con il tuo account aziendale per collegare automaticamente il nome della tua attività.
                        </p>
                        <div className="mt-7 flex flex-col sm:flex-row justify-center gap-3">
                            <Button
                                asChild
                                className="rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold px-6"
                            >
                                <Link to="/login" state={{ from: returnTarget }}>
                                    <LogIn className="h-4 w-4 mr-1.5" /> Accedi come Azienda
                                </Link>
                            </Button>
                            <Button
                                asChild
                                variant="outline"
                                className="rounded-xl border-white/15 bg-navy-800/80 text-slate-200 hover:border-brand/50 hover:text-brand px-5"
                            >
                                <Link to="/registrati?type=company">Registra la tua azienda</Link>
                            </Button>
                        </div>
                    </div>
                ) : !showForm ? (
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
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-brand uppercase tracking-[0.16em]">
                            {isCompanyPlatformMode ? (
                                <Building2 className="h-4 w-4" />
                            ) : (
                                <ShieldCheck className="h-4 w-4" />
                            )}
                            <span>
                                {isCompanyPlatformMode
                                    ? "Recensione CasaLavoroPRO · Aziende"
                                    : "Recensione diretta su CasaLavoroPRO"}
                            </span>
                        </div>
                        <h1 className="mt-2.5 font-display font-black text-2xl sm:text-3xl text-white">
                            Come ti sei trovato con la piattaforma?
                        </h1>
                        {isCompanyPlatformMode ? (
                            <div className="mt-2.5 space-y-2">
                                <p className="text-sm text-slate-300 leading-relaxed">
                                    Ciao <strong className="text-white">{user?.name || user?.email}</strong>, la tua recensione riguarda la piattaforma CasaLavoroPRO e comparirà con l&apos;etichetta{" "}
                                    <span
                                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                            isLoggedCompany
                                                ? "border-brand/40 bg-brand/15 text-brand"
                                                : "border-white/15 bg-white/5 text-slate-200"
                                        }`}
                                    >
                                        {isLoggedCompany ? "Azienda" : "Privato iscritto"}
                                    </span>{" "}
                                    dopo l&apos;approvazione.
                                </p>
                                {!isLoggedCompany && (
                                    <p className="rounded-xl border border-white/10 bg-navy/70 px-3 py-2 text-xs text-slate-300">
                                        Sei connesso con un account privato: per pubblicare la recensione come <strong className="text-brand">Azienda</strong>, accedi con il tuo profilo aziendale.
                                    </p>
                                )}
                            </div>
                        ) : (
                            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                                Ciao {inviteInfo.display_name}, la tua opinione comparirà come{" "}
                                <strong className="text-white">{inviteInfo.author_label || "Privato iscritto"}</strong>{" "}
                                nella sezione recensioni della home page.
                            </p>
                        )}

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
                                                  ? "text-brand"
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
                                    "Invia recensione"
                                )}
                            </Button>
                        </form>
                    </div>
                )}
            </div>
        </div>
    );
}
