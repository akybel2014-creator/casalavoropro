import { useEffect, useState } from "react";
import { MapPin, Quote, ShieldCheck, Star } from "lucide-react";
import { api } from "@/lib/api";
import { Stars } from "@/components/StarRating";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

function initialsFor(name) {
    const parts = String(name || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (parts.length === 0) return "CL";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatReviewDate(isoStr) {
    if (!isoStr) return "";
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("it-IT", { day: "2-digit", month: "short", year: "numeric" });
}

export default function CompanyReviewsSection({
    id = "recensioni",
    eyebrow = "Recensioni verificate",
    title = "Cosa dicono i clienti di CasaLavoroPRO",
    subtitle = "Opinioni reali di privati e imprese che hanno utilizzato la piattaforma per lavori in casa, preventivi e noleggio attrezzature.",
    maxItems = 6,
    variant = "default",
    category = "",
    className = "",
}) {
    const [items, setItems] = useState([]);
    const [total, setTotal] = useState(0);
    const [averageRating, setAverageRating] = useState(0);
    const [loading, setLoading] = useState(true);
    const [showAll, setShowAll] = useState(false);

    useEffect(() => {
        let alive = true;
        setLoading(true);
        const params = new URLSearchParams();
        params.set("limit", "24");
        if (category) params.set("category", category);

        api.get(`/company-reviews?${params.toString()}`)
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
    }, [category]);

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
                            <Stars value={averageRating > 0 ? Math.round(averageRating) : 5} className="h-4 w-4" />
                            <p className="mt-1 text-xs text-slate-300 flex items-center gap-1.5">
                                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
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
                            Le recensioni dei clienti appariranno qui
                        </p>
                        <p className="mt-1 text-xs sm:text-sm text-slate-400">
                            Al momento non ci sono recensioni attive da mostrare.
                        </p>
                    </div>
                ) : (
                    <>
                        <div
                            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6"
                            data-testid="company-reviews-grid"
                        >
                            {visibleItems.map((rev) => (
                                <article
                                    key={rev.id}
                                    data-testid={`company-review-card-${rev.id}`}
                                    className="flex flex-col justify-between rounded-2xl border border-white/10 bg-navy-700/60 p-6 hover:border-brand/40 transition-colors"
                                >
                                    <div>
                                        <div className="flex items-center justify-between gap-2 mb-4">
                                            <div className="flex items-center gap-2">
                                                <Stars value={rev.rating} className="h-4 w-4" />
                                                <span className="text-xs font-bold text-brand-amber">
                                                    {rev.rating}.0
                                                </span>
                                            </div>
                                            {rev.created_at && (
                                                <time
                                                    dateTime={rev.created_at}
                                                    className="text-[11px] text-slate-500"
                                                >
                                                    {formatReviewDate(rev.created_at)}
                                                </time>
                                            )}
                                        </div>

                                        <div className="relative">
                                            <Quote
                                                className="h-5 w-5 text-brand/30 mb-2"
                                                aria-hidden="true"
                                            />
                                            <p className="text-sm text-slate-200 leading-relaxed">
                                                {rev.comment}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="h-10 w-10 shrink-0 rounded-full bg-brand/15 border border-brand/30 flex items-center justify-center font-display font-bold text-xs text-brand">
                                                {initialsFor(rev.author_name)}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="font-display font-bold text-sm text-white truncate">
                                                    {rev.author_name}
                                                </p>
                                                {rev.location && (
                                                    <p className="text-xs text-slate-400 flex items-center gap-1 truncate">
                                                        <MapPin className="h-3 w-3 text-brand shrink-0" />
                                                        <span className="truncate">{rev.location}</span>
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        {rev.service_category && (
                                            <span className="shrink-0 rounded-full bg-white/5 border border-white/10 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                                                {rev.service_category}
                                            </span>
                                        )}
                                    </div>
                                </article>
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
