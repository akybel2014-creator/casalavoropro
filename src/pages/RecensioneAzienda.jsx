import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
    AlertTriangle,
    ArrowLeft,
    CheckCircle2,
    Loader2,
    LogIn,
    MapPin,
    ShieldCheck,
    Star,
    UserPlus,
} from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AziendaAvatar } from "@/components/AziendaUi";

export default function RecensioneAzienda() {
    const [searchParams] = useSearchParams();
    const aziendaIdParam = String(
        searchParams.get("azienda") || searchParams.get("aziendaId") || searchParams.get("azienda_id") || ""
    ).trim();
    const { user } = useAuth();

    const [checking, setChecking] = useState(true);
    const [verifiedCompany, setVerifiedCompany] = useState(null);
    const [verifyError, setVerifyError] = useState("");

    const [rating, setRating] = useState(null);
    const [authorName, setAuthorName] = useState("");
    const [serviceCategory, setServiceCategory] = useState("");
    const [location, setLocation] = useState("");
    const [comment, setComment] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [submittedReview, setSubmittedReview] = useState(null);

    const authorInputRef = useRef(null);
    const commentInputRef = useRef(null);

    useEffect(() => {
        if (user?.name && !authorName) {
            setAuthorName(String(user.name).trim());
        }
    }, [user, authorName]);

    useEffect(() => {
        let alive = true;
        setChecking(true);
        setVerifiedCompany(null);
        setVerifyError("");
        setSubmittedReview(null);

        if (!aziendaIdParam) {
            setChecking(false);
            setVerifyError("Link recensione incompleto: nessuna azienda registrata è stata specificata.");
            return () => {
                alive = false;
            };
        }

        api.get(`/recensioni/verifica-azienda?azienda_id=${encodeURIComponent(aziendaIdParam)}`)
            .then(({ data }) => {
                if (!alive) return;
                if (data?.registered && data?.azienda?.id) {
                    setVerifiedCompany(data.azienda);
                } else {
                    setVerifyError(
                        data?.detail ||
                            "Questa azienda non risulta registrata o attiva su CasaLavoroPRO. Solo le aziende iscritte possono ricevere recensioni."
                    );
                }
            })
            .catch((err) => {
                if (!alive) return;
                setVerifyError(
                    formatApiError(err) ||
                        "Impossibile verificare l'iscrizione dell'azienda. Solo le aziende registrate possono ricevere recensioni."
                );
            })
            .finally(() => {
                if (alive) setChecking(false);
            });

        return () => {
            alive = false;
        };
    }, [aziendaIdParam]);

    useEffect(() => {
        if (!checking && verifiedCompany && !submittedReview) {
            const timer = setTimeout(() => {
                if (user?.name && commentInputRef.current) {
                    commentInputRef.current.focus();
                } else if (authorInputRef.current) {
                    authorInputRef.current.focus();
                }
            }, 120);
            return () => clearTimeout(timer);
        }
        return undefined;
    }, [checking, verifiedCompany, submittedReview, user]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!verifiedCompany?.id) return;
        if (!rating || rating < 1 || rating > 5) {
            toast.error("Seleziona una valutazione da 1 a 5 stelle prima di inviare.");
            return;
        }
        const cleanAuthor = authorName.trim();
        if (cleanAuthor.length < 2) {
            toast.error("Inserisci il tuo nome (minimo 2 caratteri).");
            authorInputRef.current?.focus();
            return;
        }
        const cleanComment = comment.trim();
        if (cleanComment.length < 5) {
            toast.error("Scrivi almeno 5 caratteri per descrivere la tua esperienza.");
            commentInputRef.current?.focus();
            return;
        }

        setSubmitting(true);
        try {
            const { data } = await api.post(`/aziende/${encodeURIComponent(verifiedCompany.id)}/recensioni`, {
                author_name: cleanAuthor,
                rating,
                comment: cleanComment,
                service_category: serviceCategory.trim() || undefined,
                location: location.trim() || undefined,
            });
            setSubmittedReview(data?.item || { author_name: cleanAuthor, rating, comment: cleanComment });
            toast.success("Recensione pubblicata con successo.");
        } catch (err) {
            toast.error(formatApiError(err));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="bg-navy min-h-screen pt-28 sm:pt-32 pb-20" data-testid="recensione-azienda-page">
            <div className="max-w-2xl mx-auto px-4 sm:px-6">
                <Link
                    to={verifiedCompany?.id ? `/aziende/${encodeURIComponent(verifiedCompany.id)}` : "/"}
                    className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-brand transition-colors"
                >
                    <ArrowLeft className="h-4 w-4" />
                    {verifiedCompany?.id ? "Torna alla scheda azienda" : "Torna alla home"}
                </Link>

                {checking ? (
                    <div
                        className="mt-6 rounded-3xl border border-white/10 bg-navy-700/70 p-8 text-center"
                        data-testid="recensione-verifica-loading"
                    >
                        <Loader2 className="h-8 w-8 text-brand animate-spin mx-auto" />
                        <p className="mt-4 font-display font-bold text-lg text-white">
                            Verifica azienda su CasaLavoroPRO…
                        </p>
                        <p className="mt-1 text-sm text-slate-400">
                            Controlliamo che il profilo sia regolarmente registrato e attivo.
                        </p>
                    </div>
                ) : !verifiedCompany ? (
                    <div
                        className="mt-6 rounded-3xl border border-brand/35 bg-navy-700/80 p-6 sm:p-8"
                        data-testid="recensione-azienda-non-registrata"
                    >
                        <div className="flex items-start gap-4">
                            <div className="h-11 w-11 shrink-0 rounded-2xl bg-brand/15 border border-brand/30 flex items-center justify-center">
                                <AlertTriangle className="h-5 w-5 text-brand" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs uppercase tracking-[0.2em] font-semibold text-brand">
                                    Verifica richiesta
                                </p>
                                <h1 className="mt-1 font-display font-black text-xl sm:text-2xl text-white">
                                    Azienda non registrata o non attiva
                                </h1>
                                <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                                    {verifyError ||
                                        "Solo le aziende e gli artigiani registrati su CasaLavoroPRO possono ricevere recensioni tramite link diretto."}
                                </p>
                            </div>
                        </div>

                        <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center gap-3">
                            <Link to="/registrati?type=company">
                                <Button className="rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold gap-2">
                                    <UserPlus className="h-4 w-4" />
                                    Registra la tua azienda
                                </Button>
                            </Link>
                            <Link to="/login">
                                <Button
                                    variant="outline"
                                    className="rounded-xl border-white/15 bg-navy-800 text-slate-200 hover:border-brand/50 hover:text-brand gap-2"
                                >
                                    <LogIn className="h-4 w-4" />
                                    Accedi
                                </Button>
                            </Link>
                            <Link to="/" className="text-sm text-slate-400 hover:text-white ml-auto">
                                Torna alla home
                            </Link>
                        </div>
                    </div>
                ) : submittedReview ? (
                    <div
                        className="mt-6 rounded-3xl border border-brand/35 bg-navy-700/80 p-6 sm:p-8"
                        data-testid="recensione-azienda-success"
                    >
                        <div className="flex items-start gap-4">
                            <div className="h-11 w-11 shrink-0 rounded-2xl bg-brand/15 border border-brand/30 flex items-center justify-center">
                                <CheckCircle2 className="h-6 w-6 text-brand" />
                            </div>
                            <div>
                                <p className="text-xs uppercase tracking-[0.2em] font-semibold text-brand">
                                    Grazie per il tuo feedback
                                </p>
                                <h1 className="mt-1 font-display font-black text-2xl text-white">
                                    Recensione pubblicata per {verifiedCompany.nome}
                                </h1>
                                <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                                    La tua valutazione ({submittedReview.rating}/5 stelle) è ora visibile sulla scheda pubblica dell'azienda.
                                </p>
                            </div>
                        </div>
                        <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center gap-3">
                            <Link to={`/aziende/${encodeURIComponent(verifiedCompany.id)}`}>
                                <Button className="rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold">
                                    Vai alla scheda azienda
                                </Button>
                            </Link>
                            <Link to="/">
                                <Button
                                    variant="outline"
                                    className="rounded-xl border-white/15 bg-navy-800 text-slate-200 hover:border-brand/50 hover:text-brand"
                                >
                                    Torna alla home
                                </Button>
                            </Link>
                        </div>
                    </div>
                ) : (
                    <div
                        className="mt-6 rounded-3xl border border-white/10 bg-navy-700/75 p-6 sm:p-8"
                        data-testid="recensione-azienda-form-card"
                    >
                        <div className="flex items-center gap-4 pb-5 border-b border-white/10">
                            <AziendaAvatar a={verifiedCompany} size="md" />
                            <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <h1 className="font-display font-black text-xl sm:text-2xl text-white truncate">
                                        {verifiedCompany.nome}
                                    </h1>
                                    {verifiedCompany.is_verified && (
                                        <span className="inline-flex items-center gap-1 rounded-md border border-brand/35 bg-brand/15 px-2 py-0.5 text-[11px] font-semibold text-brand">
                                            <ShieldCheck className="h-3.5 w-3.5" /> Verificata
                                        </span>
                                    )}
                                </div>
                                {Array.isArray(verifiedCompany.zone) && verifiedCompany.zone.length > 0 && (
                                    <p className="mt-1 text-xs text-slate-400 flex items-center gap-1">
                                        <MapPin className="h-3.5 w-3.5 text-brand shrink-0" />
                                        {verifiedCompany.zone.slice(0, 3).join(", ")}
                                    </p>
                                )}
                            </div>
                        </div>

                        <form onSubmit={handleSubmit} className="mt-6 space-y-5" data-testid="recensione-azienda-form">
                            <div>
                                <p className="text-xs uppercase tracking-[0.18em] font-semibold text-brand">
                                    Lascia una recensione
                                </p>
                                <p className="mt-1 text-sm text-slate-300">
                                    Racconta la tua esperienza con questa azienda su CasaLavoroPRO.
                                </p>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-300 mb-2">
                                    Valutazione da 1 a 5 stelle *
                                </label>
                                <div className="flex flex-wrap items-center gap-2">
                                    {[1, 2, 3, 4, 5].map((starVal) => {
                                        const active = rating !== null && starVal <= rating;
                                        return (
                                            <button
                                                key={starVal}
                                                type="button"
                                                onClick={() => setRating(starVal)}
                                                aria-label={`${starVal} ${starVal === 1 ? "stella" : "stelle"}`}
                                                data-testid={`recensione-star-${starVal}`}
                                                className={`inline-flex items-center justify-center h-10 w-10 rounded-xl border transition-colors ${
                                                    active
                                                        ? "border-brand bg-brand/20 text-brand"
                                                        : "border-white/15 bg-navy/70 text-slate-500 hover:border-brand/50 hover:text-brand"
                                                }`}
                                            >
                                                <Star className={`h-5 w-5 ${active ? "fill-current" : ""}`} />
                                            </button>
                                        );
                                    })}
                                    <span className="ml-2 text-xs font-semibold text-slate-300" data-testid="recensione-star-label">
                                        {rating ? `${rating} / 5 stelle` : "Seleziona il punteggio"}
                                    </span>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label htmlFor="rev-author" className="block text-xs font-semibold text-slate-300 mb-1.5">
                                        Il tuo nome *
                                    </label>
                                    <Input
                                        id="rev-author"
                                        ref={authorInputRef}
                                        value={authorName}
                                        onChange={(e) => setAuthorName(e.target.value)}
                                        placeholder="Es. Marco Bianchi"
                                        data-testid="recensione-author-input"
                                        className="bg-navy border-white/15 text-white placeholder:text-slate-500"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="rev-location" className="block text-xs font-semibold text-slate-300 mb-1.5">
                                        Città o zona <span className="text-slate-500 font-normal">(facoltativo)</span>
                                    </label>
                                    <Input
                                        id="rev-location"
                                        value={location}
                                        onChange={(e) => setLocation(e.target.value)}
                                        placeholder="Es. Vicenza"
                                        data-testid="recensione-location-input"
                                        className="bg-navy border-white/15 text-white placeholder:text-slate-500"
                                    />
                                </div>
                            </div>

                            <div>
                                <label htmlFor="rev-service" className="block text-xs font-semibold text-slate-300 mb-1.5">
                                    Lavoro o servizio svolto <span className="text-slate-500 font-normal">(facoltativo)</span>
                                </label>
                                <Input
                                    id="rev-service"
                                    value={serviceCategory}
                                    onChange={(e) => setServiceCategory(e.target.value)}
                                    placeholder="Es. Ristrutturazione bagno, noleggio miniescavatore"
                                    data-testid="recensione-service-input"
                                    className="bg-navy border-white/15 text-white placeholder:text-slate-500"
                                />
                            </div>

                            <div>
                                <label htmlFor="rev-comment" className="block text-xs font-semibold text-slate-300 mb-1.5">
                                    La tua recensione *
                                </label>
                                <Textarea
                                    id="rev-comment"
                                    ref={commentInputRef}
                                    rows={4}
                                    value={comment}
                                    onChange={(e) => setComment(e.target.value)}
                                    placeholder="Descrivi puntualità, qualità del lavoro, trasparenza del preventivo o noleggio..."
                                    data-testid="recensione-comment-input"
                                    className="bg-navy border-white/15 text-white placeholder:text-slate-500"
                                />
                            </div>

                            <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
                                <Link to={`/aziende/${encodeURIComponent(verifiedCompany.id)}`}>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        className="rounded-xl text-slate-300 hover:text-white"
                                    >
                                        Annulla
                                    </Button>
                                </Link>
                                <Button
                                    type="submit"
                                    disabled={submitting}
                                    data-testid="recensione-submit-button"
                                    className="rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold px-6"
                                >
                                    {submitting ? (
                                        <>
                                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                            Invio in corso…
                                        </>
                                    ) : (
                                        "Pubblica recensione"
                                    )}
                                </Button>
                            </div>
                        </form>
                    </div>
                )}
            </div>
        </div>
    );
}
