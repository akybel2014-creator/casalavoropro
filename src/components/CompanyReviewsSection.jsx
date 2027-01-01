import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Link2, MessageCircle, ShieldCheck, Star } from "lucide-react";
import { api } from "@/lib/api";
import {
    buildPlatformReviewPageUrl,
    buildPlatformReviewShareWhatsAppUrl,
} from "@/lib/serviceCategories";
import { Stars } from "@/components/StarRating";
import ReviewCard from "@/components/ReviewCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export default function CompanyReviewsSection({
    id = "recensioni",
    eyebrow = "RECENSIONI VERIFICATE",
    title = "Cosa dice chi usa CasaLavoroPRO",
    subtitle = "Opinioni reali di aziende e privati che lavorano ogni giorno con la piattaforma.",
    maxItems = 6,
    variant = "default",
    category = "",
    aziendaId = "",
    scrollableReviews = false,
    className = "",
}) {
    const [items, setItems] = useState([]);
    const [total, setTotal] = useState(0);
    const [averageRating, setAverageRating] = useState(0);
    const [loading, setLoading] = useState(true);
    const [showAll, setShowAll] = useState(false);

    const isCompanyScoped = Boolean(aziendaId);
    const platformReviewUrl = buildPlatformReviewPageUrl();
    const platformWhatsAppUrl = buildPlatformReviewShareWhatsAppUrl();

    const handleCopyPlatformReviewLink = async () => {
        try {
            await navigator.clipboard.writeText(platformReviewUrl);
            toast.success("Link recensione CasaLavoroPRO copiato negli appunti.");
        } catch {
            toast.info(`Link recensione CasaLavoroPRO: ${platformReviewUrl}`);
        }
    };

    const handleOpenPlatformReviewForm = () => {
        const el = document.getElementById("recensione-piattaforma");
        if (el) {
            window.dispatchEvent(new CustomEvent("open-platform-review-form"));
            el.scrollIntoView({ behavior: "smooth", block: "center" });
            return;
        }
        window.location.assign(platformReviewUrl);
    };

    useEffect(() => {
        let alive = true;
        setLoading(true);
        const params = new URLSearchParams();
        params.set("limit", "24");
        if (isCompanyScoped) {
            if (category) params.set("category", category);
            params.set("azienda_id", aziendaId);
        }
        params.set("_t", String(Date.now()));

        const endpoint = isCompanyScoped
            ? `/company-reviews?${params.toString()}`
            : `/platform-reviews?${params.toString()}`;

        api.get(endpoint)
            .then(({ data }) => {
                if (!alive) return;
                const list = Array.isArray(data?.items) ? data.items : [];
                const totalCount = Number(data?.total ?? list.length);
                const avg =
                    data?.average_rating !== undefined && data?.average_rating !== null
                        ? Number(data.average_rating)
                        : list.length > 0
                          ? Math.round((list.reduce((s, r) => s + Number(r.rating || 0), 0) / list.length) * 10) / 10
                          : 0;
                setItems(list);
                setTotal(totalCount);
                setAverageRating(avg);
            })
            .catch(() => {
                if (!alive) return;
                setItems([]);
                setTotal(0);
                setAverageRating(0);
            })
            .finally(() => {
                if (alive) setLoading(false);
            });

        return () => {
            alive = false;
        };
    }, [category, aziendaId, isCompanyScoped]);

    const visibleItems = showAll ? items : items.slice(0, maxItems);
    const isCompact = variant === "compact";

    return (
        <section
            id={id}
            data-testid="company-reviews-section"
            className={`${isCompact ? "py-12 sm:py-16" : "py-16 sm:py-24"} border-t border-white/5 bg-navy-600/20 ${className}`}
        >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                {/* Header + Media voti e conteggio totale */}
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
                    <div className="max-w-2xl">
                        <p className="text-xs uppercase tracking-[0.24em] font-semibold text-brand">{eyebrow}</p>
                        <h2 className="mt-2 font-display font-black tracking-tight text-2xl sm:text-3xl lg:text-4xl text-white">
                            {title}
                        </h2>
                        <p className="mt-3 text-sm sm:text-base text-slate-400 leading-relaxed">{subtitle}</p>
                        {!isCompanyScoped && (
                            <div
                                className="mt-4 flex flex-wrap items-center gap-2"
                                data-testid="platform-reviews-share-bar"
                            >
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={handleOpenPlatformReviewForm}
                                    data-testid="platform-reviews-open-form"
                                    className="rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-semibold h-9 px-3.5"
                                >
                                    Recensisci CasaLavoroPRO
                                </Button>
                                <a
                                    href={platformWhatsAppUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    data-testid="platform-reviews-whatsapp-share"
                                    title="Condividi su WhatsApp il link per recensire CasaLavoroPRO"
                                    className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-navy-700 px-3 h-9 text-xs font-medium text-slate-200 hover:border-brand/50 hover:text-brand hover:bg-brand/10 transition-colors gap-1.5"
                                >
                                    <MessageCircle className="h-3.5 w-3.5 text-brand" />
                                    WhatsApp
                                </a>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={handleCopyPlatformReviewLink}
                                    data-testid="platform-reviews-copy-link"
                                    title="Copia il link al modulo recensioni di CasaLavoroPRO"
                                    className="rounded-xl border-brand/40 bg-brand/15 text-brand hover:bg-brand/25 hover:border-brand/60 text-xs font-semibold h-9 px-3 gap-1.5"
                                >
                                    <Link2 className="h-3.5 w-3.5" />
                                    Link recensione
                                </Button>
                            </div>
                        )}
                    </div>

                    <div
                        data-testid="company-reviews-summary"
                        className="shrink-0 rounded-2xl border border-white/10 bg-navy-700/75 px-5 py-4 flex items-center gap-4"
                    >
                        <div className="flex items-baseline gap-1">
                            <span className="font-display font-black text-3xl sm:text-4xl text-white">
                                {averageRating > 0 ? averageRating.toFixed(1) : "—"}
                            </span>
                            <span className="text-xs font-semibold text-slate-400">/ 5</span>
                        </div>
                        <div className="h-9 w-px bg-white/10" aria-hidden="true" />
                        <div>
                            <Stars value={averageRating > 0 ? Math.round(averageRating) : 0} className="h-4 w-4" />
                            <p className="mt-1 text-xs text-slate-300 flex items-center gap-1.5">
                                <ShieldCheck className="h-3.5 w-3.5 text-brand shrink-0" />
                                {total > 0 ? (
                                    <span>
                                        Su <strong className="text-white">{total}</strong>{" "}
                                        {total === 1 ? "recensione verificata" : "recensioni verificate"}
                                    </span>
                                ) : (
                                    <span>Nessuna recensione pubblicata</span>
                                )}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Contenuto recensioni */}
                {loading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
                        {[0, 1, 2].map((idx) => (
                            <div key={idx} className="rounded-2xl border border-white/10 bg-navy-700/60 p-6 space-y-4">
                                <Skeleton className="h-4 w-28 bg-white/10" />
                                <Skeleton className="h-16 w-full bg-white/5" />
                                <div className="flex items-center gap-3 pt-2">
                                    <Skeleton className="h-10 w-10 rounded-full bg-white/10" />
                                    <div className="space-y-1.5">
                                        <Skeleton className="h-3.5 w-28 bg-white/10" />
                                        <Skeleton className="h-3 w-20 bg-white/5" />
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : items.length === 0 ? (
                    <div
                        data-testid="company-reviews-empty"
                        className="rounded-2xl border border-white/10 bg-navy-700/50 p-8 text-center max-w-2xl mx-auto"
                    >
                        <Star className="h-8 w-8 text-brand mx-auto mb-3 opacity-80" />
                        <p className="font-display font-bold text-white text-base">
                            {isCompanyScoped
                                ? "Le recensioni dei clienti appariranno qui"
                                : "Le opinioni su CasaLavoroPRO appariranno qui"}
                        </p>
                        <p className="mt-1 text-xs sm:text-sm text-slate-400">
                            {isCompanyScoped
                                ? "Al momento non ci sono recensioni attive da mostrare."
                                : "Al momento non ci sono ancora recensioni sulla piattaforma da mostrare."}
                        </p>
                    </div>
                ) : (
                    <>
                        <div
                            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6"
                            data-testid={isCompanyScoped ? "company-reviews-grid" : "platform-reviews-section-grid"}
                        >
                            {visibleItems.map((rev) => (
                                <ReviewCard
                                    key={rev.id}
                                    review={
                                        isCompanyScoped
                                            ? rev
                                            : {
                                                  ...rev,
                                                  author_meta: rev.author_meta || rev.author_label || "",
                                                  is_platform_review: true,
                                              }
                                    }
                                    showCompanyName={false}
                                    scrollableComment={scrollableReviews}
                                    testIdPrefix={isCompanyScoped ? "company-review-card" : "platform-review-section-card"}
                                />
                            ))}
                        </div>

                        {items.length > maxItems && (
                            <div className="mt-8 flex justify-center">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setShowAll((prev) => !prev)}
                                    className="rounded-full border-white/20 text-white hover:bg-white/10 px-6 text-xs font-semibold"
                                >
                                    {showAll
                                        ? "Mostra meno recensioni"
                                        : `Mostra tutte le recensioni (${items.length})`}
                                </Button>
                            </div>
                        )}
                    </>
                )}
            </div>
        </section>
    );
}
