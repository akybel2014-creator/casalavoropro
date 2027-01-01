import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
    ArrowLeft,
    CheckCircle2,
    Loader2,
    MapPin,
    MessageSquareText,
    ShieldCheck,
    Star,
    Tag,
} from "lucide-react";
import { api } from "@/lib/api";
import { useLanguage } from "@/context/LanguageContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const SAFE_CLIENT_RASTER_DATA_URL_RE = /^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_CLIENT_STORAGE_KEY_RE = /^[A-Za-z0-9][A-Za-z0-9._\-/]*\.(?:webp|png|jpe?g|gif|avif|svg)$/i;
const FALLBACK_GRADIENTS = [
    "from-orange-500 to-amber-400",
    "from-blue-500 to-cyan-400",
    "from-violet-500 to-fuchsia-400",
    "from-emerald-500 to-teal-400",
    "from-rose-500 to-orange-400",
];

function normalizeClientLogoUrl(raw) {
    const val = String(raw || "").trim();
    if (!val) return null;
    if (val.startsWith("data:")) {
        return SAFE_CLIENT_RASTER_DATA_URL_RE.test(val) ? val : null;
    }
    if (val.startsWith("/")) {
        if (val.startsWith("//") || val.includes("..")) return null;
        return val;
    }
    if (/^https?:\/\//i.test(val)) {
        try {
            const parsed = new URL(val);
            if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
            return parsed.toString();
        } catch {
            return null;
        }
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(val)) return null;
    if (!val.includes("..") && SAFE_CLIENT_STORAGE_KEY_RE.test(val)) {
        return `/api/files/${val}`;
    }
    return null;
}

function resolveCompanyLogoCandidate(company) {
    if (!company || typeof company !== "object") return null;
    const candidates = [
        company.logo,
        company.logo_url,
        company.logoUrl,
        company.image_url,
        company.avatar_url,
    ];
    const firstFoto = Array.isArray(company.foto) ? company.foto[0] : null;
    if (firstFoto && typeof firstFoto === "object") {
        candidates.push(firstFoto.path, firstFoto.url);
    } else if (typeof firstFoto === "string") {
        candidates.push(firstFoto);
    }
    for (const c of candidates) {
        const safe = normalizeClientLogoUrl(c);
        if (safe) return safe;
    }
    return null;
}

function CompanyLogoBadge({ company, verifiedLabel }) {
    const logoUrl = resolveCompanyLogoCandidate(company);
    const [imgFailed, setImgFailed] = useState(false);

    useEffect(() => {
        setImgFailed(false);
    }, [logoUrl]);

    const name = String(company?.nome || "").trim();
    const initials = (name || "CL")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0])
        .join("")
        .toUpperCase();
    const gradIdx = name.length % FALLBACK_GRADIENTS.length;

    const showImage = Boolean(logoUrl) && !imgFailed;

    return (
        <span className="relative inline-flex shrink-0" data-testid="recensione-company-logo">
            {showImage ? (
                <span className="inline-flex h-16 w-16 sm:h-[72px] sm:w-[72px] items-center justify-center rounded-2xl bg-white p-2 shadow-sm ring-1 ring-white/20 overflow-hidden">
                    <img
                        src={logoUrl}
                        alt={name ? `Logo ${name}` : "Logo azienda"}
                        title={name || undefined}
                        onError={() => setImgFailed(true)}
                        className="h-full w-full object-contain"
                    />
                </span>
            ) : (
                <span
                    aria-label={name ? `Iniziali ${name}` : "Azienda"}
                    className={`inline-flex h-16 w-16 sm:h-[72px] sm:w-[72px] items-center justify-center rounded-2xl bg-gradient-to-br ${FALLBACK_GRADIENTS[gradIdx]} font-display font-black text-xl text-navy shadow-sm`}
                >
                    {initials}
                </span>
            )}
            {company?.is_verified && (
                <span
                    title={verifiedLabel}
                    className="absolute -bottom-1 -right-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 border-2 border-navy-700 shadow-md"
                >
                    <ShieldCheck className="h-3 w-3 text-white" />
                </span>
            )}
        </span>
    );
}

const COPY = {
    it: {
        backHome: "Torna alla home",
        backCompany: "Vai alla scheda azienda",
        loadingTitle: "Caricamento invito in corso…",
        loadingSub: "Un attimo, stiamo preparando il modulo di valutazione.",
        invalidEyebrow: "Invito non disponibile",
        invalidTitle: "Link di recensione non valido o scaduto",
        invalidGeneric:
            "Questo link potrebbe essere già stato utilizzato, disattivato oppure scaduto. Puoi tornare alla home di CasaLavoroPRO.",
        usedTitle: "Valutazione già inviata",
        usedBody: "Questo link di recensione è già stato utilizzato. Grazie per aver condiviso la tua esperienza.",
        expiredTitle: "Link di recensione scaduto",
        expiredBody: "Il periodo di validità di questo link è terminato. Richiedi eventualmente un nuovo invito all'azienda.",
        revokedTitle: "Link non più attivo",
        revokedBody: "Questo invito non è più attivo. Puoi tornare alla home di CasaLavoroPRO.",
        eyebrow: "Valutazione rapida · senza registrazione",
        subtitle: "Bastano pochi secondi per lasciare la tua valutazione a stelle. Il commento è facoltativo.",
        ratingLabel: "La tua valutazione (1–5 stelle) *",
        ratingHint: "Seleziona da 1 a 5 stelle",
        ratingValue: (n) => `${n} / 5 stelle`,
        starAria: (n) => `${n} ${n === 1 ? "stella" : "stelle"}`,
        nameLabel: "Nome o riferimento",
        optional: "facoltativo",
        namePlaceholder: "Es. Marco",
        commentLabel: "Commento sulla tua esperienza",
        commentPlaceholder: "Se vuoi, scrivi una breve nota sul lavoro svolto o sul servizio…",
        submit: "Invia valutazione",
        submitting: "Invio in corso…",
        needRating: "Seleziona una valutazione da 1 a 5 stelle prima di inviare.",
        submitError: "Non è stato possibile salvare la valutazione in questo momento. Riprova tra poco.",
        successEyebrow: "Grazie per il tuo feedback",
        successTitle: (nome) => `Valutazione inviata per ${nome}`,
        successBody: (n) =>
            `La tua valutazione (${n}/5 stelle) è stata inviata correttamente su CasaLavoroPRO ed è in attesa di approvazione prima della pubblicazione.`,
        verified: "Verificata",
        noLoginNote: "Nessun account richiesto. I tuoi dati di accesso non vengono mai richiesti.",
        selfReviewTitle: "Autorecensione non consentita",
        selfReviewBody:
            "Non puoi lasciare una recensione alla tua stessa azienda. Usa un account cliente oppure condividi questo link con un tuo cliente.",
    },
    es: {
        backHome: "Volver al inicio",
        backCompany: "Ver ficha de la empresa",
        loadingTitle: "Cargando invitación…",
        loadingSub: "Un momento, estamos preparando el formulario de valoración.",
        invalidEyebrow: "Invitación no disponible",
        invalidTitle: "Enlace de reseña no válido o caducado",
        invalidGeneric:
            "Es posible que este enlace ya se haya utilizado, se haya desactivado o haya caducado.",
        usedTitle: "Valoración ya enviada",
        usedBody: "Este enlace ya se ha utilizado. Gracias por compartir tu experiencia.",
        expiredTitle: "Enlace de reseña caducado",
        expiredBody: "Este enlace ha caducado. Puedes solicitar una nueva invitación si lo necesitas.",
        revokedTitle: "Enlace desactivado",
        revokedBody: "Esta invitación ya no está activa. Puedes volver al inicio de CasaLavoroPRO.",
        eyebrow: "Valoración rápida · sin registro",
        subtitle: "Solo tarda unos segundos dejar tu puntuación. El comentario es opcional.",
        ratingLabel: "Tu valoración (1–5 estrellas) *",
        ratingHint: "Selecciona de 1 a 5 estrellas",
        ratingValue: (n) => `${n} / 5 estrellas`,
        starAria: (n) => `${n} ${n === 1 ? "estrella" : "estrellas"}`,
        nameLabel: "Nombre o referencia",
        optional: "opcional",
        namePlaceholder: "Ej. Carlos",
        commentLabel: "Comentario sobre tu experiencia",
        commentPlaceholder: "Si quieres, añade una breve nota sobre el servicio…",
        submit: "Enviar valoración",
        submitting: "Enviando…",
        needRating: "Selecciona una valoración de 1 a 5 estrellas antes de enviar.",
        submitError: "No se pudo guardar la valoración ahora mismo. Inténtalo de nuevo en unos instantes.",
        successEyebrow: "Gracias por tu opinión",
        successTitle: (nome) => `Valoración enviada para ${nome}`,
        successBody: (n) =>
            `Tu valoración (${n}/5 estrellas) se ha enviado correctamente en CasaLavoroPRO y está pendiente de aprobación antes de publicarse.`,
        verified: "Verificada",
        noLoginNote: "No necesitas registrarte ni iniciar sesión.",
        selfReviewTitle: "No puedes valorarte a ti mismo",
        selfReviewBody:
            "No puedes dejar una reseña a tu propia empresa. Usa una cuenta de cliente o comparte este enlace con un cliente.",
    },
    en: {
        backHome: "Back to home",
        backCompany: "View company profile",
        loadingTitle: "Loading your invite…",
        loadingSub: "One moment, we are preparing the rating form.",
        invalidEyebrow: "Invite unavailable",
        invalidTitle: "Review link invalid or expired",
        invalidGeneric: "This link may have already been used, deactivated, or expired.",
        usedTitle: "Rating already submitted",
        usedBody: "This review link has already been used. Thank you for sharing your feedback.",
        expiredTitle: "Review link expired",
        expiredBody: "This link has expired. Feel free to request a fresh invite from the company.",
        revokedTitle: "Link no longer active",
        revokedBody: "This review invite is no longer active. You can return to CasaLavoroPRO home.",
        eyebrow: "Quick rating · no sign-up required",
        subtitle: "Leave a star rating in seconds. Adding a comment is completely optional.",
        ratingLabel: "Your rating (1–5 stars) *",
        ratingHint: "Select 1 to 5 stars",
        ratingValue: (n) => `${n} / 5 stars`,
        starAria: (n) => `${n} ${n === 1 ? "star" : "stars"}`,
        nameLabel: "Name or reference",
        optional: "optional",
        namePlaceholder: "e.g. Alex",
        commentLabel: "Comment about your experience",
        commentPlaceholder: "Optionally write a short note about the service…",
        submit: "Submit rating",
        submitting: "Submitting…",
        needRating: "Please select a rating from 1 to 5 stars before submitting.",
        submitError: "We could not save your rating right now. Please try again shortly.",
        successEyebrow: "Thank you for your feedback",
        successTitle: (nome) => `Rating submitted for ${nome}`,
        successBody: (n) =>
            `Your rating (${n}/5 stars) has been submitted on CasaLavoroPRO and is pending approval before being published.`,
        verified: "Verified",
        noLoginNote: "No account or login required.",
        selfReviewTitle: "Self-review not allowed",
        selfReviewBody:
            "You cannot leave a review for your own company. Use a customer account or share this link with a client.",
    },
    pt: {
        backHome: "Voltar ao início",
        backCompany: "Ver perfil da empresa",
        loadingTitle: "A carregar convite…",
        loadingSub: "Um momento, estamos a preparar o formulário de avaliação.",
        invalidEyebrow: "Convite indisponível",
        invalidTitle: "Link de avaliação inválido ou expirado",
        invalidGeneric: "Este link pode já ter sido utilizado, desativado ou expirado.",
        usedTitle: "Avaliação já enviada",
        usedBody: "Este link já foi utilizado. Obrigado por partilhar a sua experiência.",
        expiredTitle: "Link de avaliação expirado",
        expiredBody: "Este link expirou. Pode pedir um novo convite à empresa se necessário.",
        revokedTitle: "Link desativado",
        revokedBody: "Este convite já não está ativo. Pode voltar ao início do CasaLavoroPRO.",
        eyebrow: "Avaliação rápida · sem registo",
        subtitle: "Demora apenas alguns segundos a deixar a sua pontuação. O comentário é opcional.",
        ratingLabel: "A sua avaliação (1–5 estrelas) *",
        ratingHint: "Selecione de 1 a 5 estrelas",
        ratingValue: (n) => `${n} / 5 estrelas`,
        starAria: (n) => `${n} ${n === 1 ? "estrela" : "estrelas"}`,
        nameLabel: "Nome ou referência",
        optional: "opcional",
        namePlaceholder: "Ex. João",
        commentLabel: "Comentário sobre a experiência",
        commentPlaceholder: "Se quiser, escreva uma breve nota sobre o serviço…",
        submit: "Enviar avaliação",
        submitting: "A enviar…",
        needRating: "Selecione uma avaliação de 1 a 5 estrelas antes de enviar.",
        submitError: "Não foi possível guardar a avaliação agora. Tente novamente em breve.",
        successEyebrow: "Obrigado pela sua opinião",
        successTitle: (nome) => `Avaliação enviada para ${nome}`,
        successBody: (n) =>
            `A sua avaliação (${n}/5 estrelas) foi enviada corretamente no CasaLavoroPRO e aguarda aprovação antes de ser publicada.`,
        verified: "Verificada",
        noLoginNote: "Não é necessário criar conta nem iniciar sessão.",
        selfReviewTitle: "Autoavaliação não permitida",
        selfReviewBody:
            "Não pode deixar uma avaliação na sua própria empresa. Use uma conta de cliente ou partilhe este link com um cliente.",
    },
    fr: {
        backHome: "Retour à l'accueil",
        backCompany: "Voir la fiche entreprise",
        loadingTitle: "Chargement de l'invitation…",
        loadingSub: "Un instant, nous préparons le formulaire d'évaluation.",
        invalidEyebrow: "Invitation indisponible",
        invalidTitle: "Lien d'avis invalide ou expiré",
        invalidGeneric: "Ce lien a peut-être déjà été utilisé, désactivé ou a expiré.",
        usedTitle: "Avis déjà envoyé",
        usedBody: "Ce lien a déjà été utilisé. Merci d'avoir partagé votre expérience.",
        expiredTitle: "Lien d'avis expiré",
        expiredBody: "Ce lien a expiré. Vous pouvez demander une nouvelle invitation si besoin.",
        revokedTitle: "Lien désactivé",
        revokedBody: "Cette invitation n'est plus active. Vous pouvez revenir à l'accueil CasaLavoroPRO.",
        eyebrow: "Évaluation rapide · sans inscription",
        subtitle: "Quelques secondes suffisent pour laisser une note. Le commentaire est facultatif.",
        ratingLabel: "Votre note (1–5 étoiles) *",
        ratingHint: "Sélectionnez de 1 à 5 étoiles",
        ratingValue: (n) => `${n} / 5 étoiles`,
        starAria: (n) => `${n} ${n === 1 ? "étoile" : "étoiles"}`,
        nameLabel: "Nom ou référence",
        optional: "facultatif",
        namePlaceholder: "Ex. Marc",
        commentLabel: "Commentaire sur votre expérience",
        commentPlaceholder: "Ajoutez si vous le souhaitez une courte note sur le service…",
        submit: "Envoyer l'avis",
        submitting: "Envoi en cours…",
        needRating: "Sélectionnez une note de 1 à 5 étoiles avant d'envoyer.",
        submitError: "Impossible d'enregistrer votre avis pour le moment. Réessayez bientôt.",
        successEyebrow: "Merci pour votre retour",
        successTitle: (nome) => `Avis envoyé pour ${nome}`,
        successBody: (n) =>
            `Votre note (${n}/5 étoiles) a bien été envoyée sur CasaLavoroPRO et est en attente de validation avant publication.`,
        verified: "Vérifiée",
        noLoginNote: "Aucun compte ni connexion requis.",
        selfReviewTitle: "Auto-évaluation non autorisée",
        selfReviewBody:
            "Vous ne pouvez pas laisser d'avis sur votre propre entreprise. Utilisez un compte client ou partagez ce lien avec un client.",
    },
    de: {
        backHome: "Zur Startseite",
        backCompany: "Zum Unternehmensprofil",
        loadingTitle: "Einladung wird geladen…",
        loadingSub: "Einen Moment, wir bereiten das Bewertungsformular vor.",
        invalidEyebrow: "Einladung nicht verfügbar",
        invalidTitle: "Bewertungslink ungültig oder abgelaufen",
        invalidGeneric:
            "Dieser Link wurde möglicherweise bereits verwendet, deaktiviert oder ist abgelaufen.",
        usedTitle: "Bewertung bereits gesendet",
        usedBody: "Dieser Bewertungslink wurde bereits genutzt. Vielen Dank für Ihr Feedback.",
        expiredTitle: "Bewertungslink abgelaufen",
        expiredBody: "Dieser Link ist abgelaufen. Fordern Sie bei Bedarf eine neue Einladung an.",
        revokedTitle: "Link nicht mehr aktiv",
        revokedBody: "Diese Einladung ist nicht mehr aktiv. Sie können zur Startseite zurückkehren.",
        eyebrow: "Schnellbewertung · ohne Registrierung",
        subtitle: "In wenigen Sekunden Sterne vergeben. Ein Kommentar ist freiwillig.",
        ratingLabel: "Ihre Bewertung (1–5 Sterne) *",
        ratingHint: "Bitte 1 bis 5 Sterne wählen",
        ratingValue: (n) => `${n} / 5 Sterne`,
        starAria: (n) => `${n} ${n === 1 ? "Stern" : "Sterne"}`,
        nameLabel: "Name oder Referenz",
        optional: "optional",
        namePlaceholder: "z. B. Thomas",
        commentLabel: "Kommentar zu Ihrer Erfahrung",
        commentPlaceholder: "Optional eine kurze Notiz zur ausgeführten Leistung…",
        submit: "Bewertung absenden",
        submitting: "Wird gesendet…",
        needRating: "Bitte wählen Sie vor dem Absenden 1 bis 5 Sterne aus.",
        submitError: "Die Bewertung konnte momentan nicht gespeichert werden. Bitte versuchen Sie es gleich erneut.",
        successEyebrow: "Vielen Dank für Ihr Feedback",
        successTitle: (nome) => `Bewertung für ${nome} gesendet`,
        successBody: (n) =>
            `Ihre Bewertung (${n}/5 Sterne) wurde erfolgreich auf CasaLavoroPRO eingereicht und wartet vor der Veröffentlichung auf Freigabe.`,
        verified: "Verifiziert",
        noLoginNote: "Kein Konto und keine Anmeldung erforderlich.",
        selfReviewTitle: "Eigenbewertung nicht erlaubt",
        selfReviewBody:
            "Sie können Ihr eigenes Unternehmen nicht selbst bewerten. Nutzen Sie ein Kundenkonto oder teilen Sie diesen Link mit einem Kunden.",
    },
};

function resolveNeutralErrorCopy(copy, reason) {
    if (reason === "already_used") {
        return { title: copy.usedTitle, body: copy.usedBody };
    }
    if (reason === "expired") {
        return { title: copy.expiredTitle, body: copy.expiredBody };
    }
    if (reason === "revoked") {
        return { title: copy.revokedTitle, body: copy.revokedBody };
    }
    if (reason === "self_review") {
        return { title: copy.selfReviewTitle, body: copy.selfReviewBody };
    }
    return { title: copy.invalidTitle, body: copy.invalidGeneric };
}

function sanitizePublicErrorMessage(rawMessage, fallback) {
    const msg = String(rawMessage || "").trim();
    if (!msg) return fallback;
    if (/endpoint\s+api\s+non\s+trovato|404|not\s+found|route/i.test(msg)) {
        return fallback;
    }
    return msg;
}

export default function RecensioneAzienda() {
    const { token: tokenParam } = useParams();
    const [searchParams] = useSearchParams();
    const { lang, localizePath } = useLanguage();
    const copy = COPY[lang] || COPY.it;

    const cleanToken = String(tokenParam || searchParams.get("token") || "").trim();
    const legacyAziendaId = String(
        searchParams.get("azienda") || searchParams.get("aziendaId") || searchParams.get("azienda_id") || ""
    ).trim();
    const isTokenFlow = Boolean(cleanToken);

    const [checking, setChecking] = useState(true);
    const [company, setCompany] = useState(null);
    const [errorState, setErrorState] = useState(null); // { title, body }

    const [rating, setRating] = useState(null);
    const [hoverRating, setHoverRating] = useState(0);
    const [authorName, setAuthorName] = useState("");
    const [comment, setComment] = useState("");
    const [websiteTrap, setWebsiteTrap] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [submittedReview, setSubmittedReview] = useState(null);

    const commentRef = useRef(null);

    useEffect(() => {
        let alive = true;
        setChecking(true);
        setCompany(null);
        setErrorState(null);
        setSubmittedReview(null);

        if (isTokenFlow) {
            api.get(`/review-invites/${encodeURIComponent(cleanToken)}`)
                .then(({ data }) => {
                    if (!alive) return;
                    if (data?.valid && data?.azienda?.id) {
                        if (data?.is_self_review || data?.reason === "self_review") {
                            setErrorState({
                                title: copy.selfReviewTitle,
                                body: String(data?.detail || copy.selfReviewBody),
                            });
                            setCompany(null);
                            return;
                        }
                        setCompany(data.azienda);
                        if (data?.invite?.recipient_name) {
                            setAuthorName((prev) => prev || String(data.invite.recipient_name));
                        }
                    } else {
                        setErrorState(resolveNeutralErrorCopy(copy, data?.reason));
                    }
                })
                .catch((err) => {
                    if (!alive) return;
                    const reason = err?.response?.data?.reason;
                    setErrorState(resolveNeutralErrorCopy(copy, reason));
                })
                .finally(() => {
                    if (alive) setChecking(false);
                });
        } else if (legacyAziendaId) {
            api.get(`/recensioni/verifica-azienda?azienda_id=${encodeURIComponent(legacyAziendaId)}`)
                .then(({ data }) => {
                    if (!alive) return;
                    if (data?.registered && data?.azienda?.id) {
                        if (data?.is_self_review || data?.reason === "self_review") {
                            setErrorState({
                                title: copy.selfReviewTitle,
                                body: String(data?.detail || copy.selfReviewBody),
                            });
                            setCompany(null);
                            return;
                        }
                        setCompany(data.azienda);
                    } else {
                        setErrorState({
                            title: copy.invalidTitle,
                            body: copy.invalidGeneric,
                        });
                    }
                })
                .catch(() => {
                    if (!alive) return;
                    setErrorState({
                        title: copy.invalidTitle,
                        body: copy.invalidGeneric,
                    });
                })
                .finally(() => {
                    if (alive) setChecking(false);
                });
        } else {
            setChecking(false);
            setErrorState({
                title: copy.invalidTitle,
                body: copy.invalidGeneric,
            });
        }

        return () => {
            alive = false;
        };
    }, [cleanToken, legacyAziendaId, isTokenFlow]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!company?.id) return;
        if (!rating || rating < 1 || rating > 5) {
            toast.error(copy.needRating);
            return;
        }

        setSubmitting(true);
        try {
            if (isTokenFlow) {
                const { data } = await api.post(`/review-invites/${encodeURIComponent(cleanToken)}`, {
                    rating,
                    comment: comment.trim(),
                    author_name: authorName.trim(),
                    website: websiteTrap,
                });
                setSubmittedReview(
                    data?.item || {
                        rating,
                        comment: comment.trim(),
                        author_name: authorName.trim(),
                    }
                );
            } else {
                const fallbackAuthor = authorName.trim() || "Cliente";
                const fallbackComment = comment.trim() || `Valutazione ${rating}/5 stelle.`;
                const { data } = await api.post(`/aziende/${encodeURIComponent(company.id)}/recensioni`, {
                    author_name: fallbackAuthor,
                    rating,
                    comment: fallbackComment,
                });
                setSubmittedReview(
                    data?.item || {
                        rating,
                        comment: comment.trim(),
                        author_name: fallbackAuthor,
                    }
                );
            }
        } catch (err) {
            const status = err?.response?.status;
            const reason = err?.response?.data?.reason;
            if (reason === "self_review" || status === 403) {
                const msg = sanitizePublicErrorMessage(err?.response?.data?.detail, copy.selfReviewBody);
                setErrorState({ title: copy.selfReviewTitle, body: msg });
                setCompany(null);
                toast.error(msg);
            } else if (status === 410 || status === 404 || reason === "already_used" || reason === "expired" || reason === "revoked") {
                setErrorState(resolveNeutralErrorCopy(copy, reason));
                setCompany(null);
            } else {
                toast.error(sanitizePublicErrorMessage(err?.response?.data?.detail, copy.submitError));
            }
        } finally {
            setSubmitting(false);
        }
    };

    const categoriesLabel = Array.isArray(company?.categorie)
        ? company.categorie.filter(Boolean).slice(0, 2).join(" · ")
        : "";
    const zonesLabel = Array.isArray(company?.zone)
        ? company.zone.filter(Boolean).slice(0, 3).join(", ")
        : "";

    const activeStarValue = hoverRating || rating || 0;

    return (
        <div className="bg-navy min-h-screen pt-28 sm:pt-32 pb-20" data-testid="recensione-azienda-page">
            <div className="max-w-xl mx-auto px-4 sm:px-6">
                {checking ? (
                    <div
                        className="rounded-3xl border border-white/10 bg-navy-700/70 p-8 sm:p-10 text-center"
                        data-testid="recensione-verifica-loading"
                    >
                        <Loader2 className="h-8 w-8 text-brand animate-spin mx-auto" />
                        <p className="mt-4 font-display font-bold text-lg text-white">
                            {copy.loadingTitle}
                        </p>
                        <p className="mt-1.5 text-sm text-slate-400">
                            {copy.loadingSub}
                        </p>
                    </div>
                ) : !company ? (
                    <div
                        className="rounded-3xl border border-white/10 bg-navy-700/80 p-6 sm:p-8 text-center"
                        data-testid="recensione-invite-unavailable"
                    >
                        <div className="mx-auto h-12 w-12 rounded-2xl bg-brand/15 border border-brand/30 flex items-center justify-center">
                            <MessageSquareText className="h-5 w-5 text-brand" />
                        </div>
                        <p className="mt-4 text-xs uppercase tracking-[0.2em] font-semibold text-brand">
                            {copy.invalidEyebrow}
                        </p>
                        <h1 className="mt-2 font-display font-black text-xl sm:text-2xl text-white">
                            {errorState?.title || copy.invalidTitle}
                        </h1>
                        <p className="mt-2.5 text-sm text-slate-300 leading-relaxed max-w-md mx-auto">
                            {errorState?.body || copy.invalidGeneric}
                        </p>
                        <div className="mt-7">
                            <Link to={localizePath("/")}>
                                <Button
                                    data-testid="recensione-back-home-button"
                                    className="rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold px-6 gap-2"
                                >
                                    <ArrowLeft className="h-4 w-4" />
                                    {copy.backHome}
                                </Button>
                            </Link>
                        </div>
                    </div>
                ) : submittedReview ? (
                    <div
                        className="rounded-3xl border border-brand/35 bg-navy-700/80 p-6 sm:p-8 text-center"
                        data-testid="recensione-azienda-success"
                    >
                        <div className="mx-auto h-14 w-14 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center">
                            <CheckCircle2 className="h-7 w-7 text-emerald-400" />
                        </div>
                        <p className="mt-4 text-xs uppercase tracking-[0.2em] font-semibold text-emerald-300">
                            {copy.successEyebrow}
                        </p>
                        <h1 className="mt-2 font-display font-black text-2xl text-white">
                            {copy.successTitle(company.nome)}
                        </h1>
                        <div className="mt-4 inline-flex items-center gap-1 rounded-2xl border border-brand/30 bg-brand/10 px-4 py-2">
                            {[1, 2, 3, 4, 5].map((n) => (
                                <Star
                                    key={n}
                                    className={`h-5 w-5 ${
                                        n <= Number(submittedReview.rating || 0)
                                            ? "text-brand fill-current"
                                            : "text-slate-600"
                                    }`}
                                />
                            ))}
                        </div>
                        <p className="mt-3 text-sm text-slate-300 leading-relaxed max-w-md mx-auto">
                            {copy.successBody(submittedReview.rating)}
                        </p>
                        {submittedReview.comment && (
                            <p className="mt-3 rounded-2xl border border-white/10 bg-navy/60 px-4 py-3 text-sm text-slate-200 italic max-w-md mx-auto">
                                "{submittedReview.comment}"
                            </p>
                        )}
                        <div className="mt-7 pt-5 border-t border-white/10 flex flex-wrap items-center justify-center gap-3">
                            <Link to={localizePath(`/aziende/${encodeURIComponent(company.id)}`)}>
                                <Button className="rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold">
                                    {copy.backCompany}
                                </Button>
                            </Link>
                            <Link to={localizePath("/")}>
                                <Button
                                    variant="outline"
                                    className="rounded-xl border-white/15 bg-navy-800 text-slate-200 hover:border-brand/50 hover:text-brand"
                                >
                                    {copy.backHome}
                                </Button>
                            </Link>
                        </div>
                    </div>
                ) : (
                    <div
                        className="rounded-3xl border border-white/10 bg-navy-700/80 p-6 sm:p-8 shadow-2xl"
                        data-testid="recensione-azienda-form-card"
                    >
                        {/* Intestazione essenziale azienda */}
                        <div className="flex items-center gap-4 pb-5 border-b border-white/10">
                            <CompanyLogoBadge company={company} verifiedLabel={copy.verified} />
                            <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <h1 className="font-display font-black text-xl sm:text-2xl text-white break-words">
                                        {company.nome}
                                    </h1>
                                    {company.is_verified && (
                                        <span className="inline-flex items-center gap-1 rounded-md border border-brand/35 bg-brand/15 px-2 py-0.5 text-[11px] font-semibold text-brand">
                                            <ShieldCheck className="h-3.5 w-3.5" /> {copy.verified}
                                        </span>
                                    )}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                                    {categoriesLabel && (
                                        <span className="inline-flex items-center gap-1">
                                            <Tag className="h-3.5 w-3.5 text-brand shrink-0" />
                                            {categoriesLabel}
                                        </span>
                                    )}
                                    {zonesLabel && (
                                        <span className="inline-flex items-center gap-1">
                                            <MapPin className="h-3.5 w-3.5 text-brand shrink-0" />
                                            {zonesLabel}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>

                        <form onSubmit={handleSubmit} className="mt-6 space-y-5" data-testid="recensione-azienda-form">
                            <div>
                                <p className="text-[11px] uppercase tracking-[0.18em] font-semibold text-brand">
                                    {copy.eyebrow}
                                </p>
                                <p className="mt-1 text-sm text-slate-300">
                                    {copy.subtitle}
                                </p>
                            </div>

                            {/* Honeypot invisibile anti-bot */}
                            <input
                                type="text"
                                name="website"
                                value={websiteTrap}
                                onChange={(e) => setWebsiteTrap(e.target.value)}
                                tabIndex={-1}
                                autoComplete="off"
                                aria-hidden="true"
                                className="hidden"
                            />

                            {/* Selettore stelle (1-5 obbligatorio) */}
                            <div>
                                <label className="block text-xs font-semibold text-slate-200 mb-2.5">
                                    {copy.ratingLabel}
                                </label>
                                <div
                                    className="flex flex-wrap items-center gap-2"
                                    onMouseLeave={() => setHoverRating(0)}
                                >
                                    {[1, 2, 3, 4, 5].map((starVal) => {
                                        const active = starVal <= activeStarValue;
                                        return (
                                            <button
                                                key={starVal}
                                                type="button"
                                                onClick={() => setRating(starVal)}
                                                onMouseEnter={() => setHoverRating(starVal)}
                                                aria-label={copy.starAria(starVal)}
                                                aria-pressed={rating === starVal}
                                                data-testid={`recensione-star-${starVal}`}
                                                className={`inline-flex items-center justify-center h-12 w-12 rounded-2xl border transition-all active:scale-95 ${
                                                    active
                                                        ? "border-brand bg-brand/20 text-brand shadow-lg shadow-orange-500/15"
                                                        : "border-white/15 bg-navy/70 text-slate-500 hover:border-brand/50 hover:text-brand"
                                                }`}
                                            >
                                                <Star className={`h-6 w-6 ${active ? "fill-current" : ""}`} />
                                            </button>
                                        );
                                    })}
                                    <span
                                        className="ml-1 text-xs font-semibold text-slate-300"
                                        data-testid="recensione-star-label"
                                    >
                                        {rating ? copy.ratingValue(rating) : copy.ratingHint}
                                    </span>
                                </div>
                            </div>

                            {/* Commento opzionale */}
                            <div>
                                <label htmlFor="rev-comment" className="block text-xs font-semibold text-slate-200 mb-1.5">
                                    {copy.commentLabel}{" "}
                                    <span className="text-slate-500 font-normal">({copy.optional})</span>
                                </label>
                                <Textarea
                                    id="rev-comment"
                                    ref={commentRef}
                                    rows={3}
                                    maxLength={1800}
                                    value={comment}
                                    onChange={(e) => setComment(e.target.value)}
                                    placeholder={copy.commentPlaceholder}
                                    data-testid="recensione-comment-input"
                                    className="bg-navy border-white/15 text-white placeholder:text-slate-500"
                                />
                            </div>

                            {/* Nome / riferimento opzionale */}
                            <div>
                                <label htmlFor="rev-author" className="block text-xs font-semibold text-slate-200 mb-1.5">
                                    {copy.nameLabel}{" "}
                                    <span className="text-slate-500 font-normal">({copy.optional})</span>
                                </label>
                                <Input
                                    id="rev-author"
                                    maxLength={80}
                                    value={authorName}
                                    onChange={(e) => setAuthorName(e.target.value)}
                                    placeholder={copy.namePlaceholder}
                                    data-testid="recensione-author-input"
                                    className="bg-navy border-white/15 text-white placeholder:text-slate-500"
                                />
                            </div>

                            <Button
                                type="submit"
                                disabled={submitting || !rating}
                                data-testid="recensione-submit-button"
                                className="w-full h-11 rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold shadow-lg shadow-orange-500/20"
                            >
                                {submitting ? (
                                    <>
                                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                        {copy.submitting}
                                    </>
                                ) : (
                                    copy.submit
                                )}
                            </Button>

                            <p className="text-center text-[11px] text-slate-500">
                                {copy.noLoginNote}
                            </p>
                        </form>
                    </div>
                )}
            </div>
        </div>
    );
}
