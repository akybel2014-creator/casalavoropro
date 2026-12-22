import { useMemo } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { SERVICE_CATEGORIES } from "@/lib/serviceCategories";
import { useServiceCategories } from "@/lib/useCategories";
import {
    CATEGORIES,
    buildDisplayedCategoryList,
    filterAndSortCategories,
    useCategoryCounts,
} from "@/lib/categoryCounts";
import { useLanguage } from "@/context/LanguageContext";

export { SERVICE_CATEGORIES, CATEGORIES };

const HOME_VISIBLE_LIMIT = 5;

export default function CategoryGrid() {
    const { t, localizePath } = useLanguage();
    const { categories: liveCategories } = useServiceCategories();
    const { counts, rawCounts, altriCount, totalCount, loaded } = useCategoryCounts(liveCategories);

    const allCategories = useMemo(
        () => buildDisplayedCategoryList(liveCategories),
        [liveCategories]
    );

    const rankedCategories = useMemo(
        () => filterAndSortCategories(allCategories, counts, rawCounts, { includeEmpty: false }),
        [allCategories, counts, rawCounts]
    );

    const topCategories = rankedCategories.slice(0, HOME_VISIBLE_LIMIT);
    const hasMoreCategories = rankedCategories.length > HOME_VISIBLE_LIMIT;

    return (
        <section id="categorie" className="relative bg-navy py-16 sm:py-24 lg:py-32">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
                    <motion.div
                        initial={{ opacity: 0, y: 24 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, amount: 0.15 }}
                        transition={{ duration: 0.6 }}
                    >
                        <p className="text-xs uppercase tracking-[0.24em] font-semibold text-brand">{t.categoryGrid.eyebrow}</p>
                        <h2 className="mt-3 font-display font-black tracking-tight text-2xl sm:text-3xl lg:text-4xl text-white">
                            {t.categoryGrid.title}
                        </h2>
                    </motion.div>
                    <div className="flex flex-wrap items-center gap-4">
                        <Link
                            to={localizePath("/categorie")}
                            data-testid="home-all-categories-link"
                            className="text-sm font-semibold text-slate-200 hover:text-brand transition-colors inline-flex items-center gap-1.5"
                        >
                            {t.directory.allCategories} <ArrowUpRight className="h-4 w-4" />
                        </Link>
                        <Link
                            to={localizePath("/nuova-richiesta")}
                            className="text-sm font-semibold text-brand hover:text-white transition-colors inline-flex items-center gap-1.5"
                        >
                            {t.categoryGrid.requestQuote} <ArrowUpRight className="h-4 w-4" />
                        </Link>
                    </div>
                </div>

                {!loaded && (
                    <div
                        className="mt-10 flex overflow-x-auto gap-4 pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 lg:grid lg:grid-cols-5 lg:gap-5 lg:overflow-visible lg:pb-0"
                        aria-hidden="true"
                    >
                        {Array.from({ length: HOME_VISIBLE_LIMIT }).map((_, idx) => (
                            <div
                                key={idx}
                                className="min-w-[210px] sm:min-w-[220px] lg:min-w-0 shrink-0 h-[156px] rounded-2xl border border-white/10 bg-navy-700/40 animate-pulse"
                            />
                        ))}
                    </div>
                )}

                {loaded && topCategories.length > 0 && (
                    <div className="mt-10 flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 lg:grid lg:grid-cols-5 lg:gap-5 lg:overflow-visible lg:pb-0">
                        {topCategories.map((c, i) => {
                            const n = c.count;
                            const label = `${n} ${n === 1 ? t.categoryGrid.companySingular : t.categoryGrid.companyPlural}`;
                            const displayName = t.categories.service[c.name] || c.name;
                            return (
                                <motion.div
                                    key={c.name}
                                    initial={{ opacity: 0, y: 28 }}
                                    whileInView={{ opacity: 1, y: 0 }}
                                    viewport={{ once: true, amount: 0.15 }}
                                    transition={{ duration: 0.55, delay: i * 0.06 }}
                                    className="min-w-[210px] sm:min-w-[220px] snap-start lg:min-w-0 shrink-0 flex"
                                >
                                    <Link
                                        to={localizePath(`/nuova-richiesta?categoria=${encodeURIComponent(c.name)}`)}
                                        data-testid={c.id}
                                        className="group flex flex-col items-start w-full h-full rounded-2xl border border-white/10 bg-navy-700/60 p-5 hover:-translate-y-1.5 hover:border-brand/50 hover:shadow-xl hover:shadow-brand/10 transition-all duration-300"
                                    >
                                        <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand/15 text-brand group-hover:bg-brand group-hover:text-navy transition-all duration-300">
                                            <c.icon className="h-5 w-5" />
                                        </span>
                                        <h3 className="mt-4 font-display font-bold text-white text-sm sm:text-base leading-snug">{displayName}</h3>
                                        {c.subcategories.length > 0 && (
                                            <p className="mt-1 text-[11px] text-slate-400/90 line-clamp-1">{c.subcategories.slice(0, 2).join(", ")}</p>
                                        )}
                                        <p className="mt-auto pt-2 text-xs text-slate-400 font-medium" data-testid={`${c.id}-count`}>{label}</p>
                                    </Link>
                                </motion.div>
                            );
                        })}
                    </div>
                )}

                {(totalCount > 0 || altriCount > 0 || hasMoreCategories) && (
                    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-navy-700/40 px-5 py-3.5 text-sm">
                        <p className="text-slate-300">
                            <span className="font-semibold text-white">{totalCount}</span>{" "}
                            {totalCount === 1 ? t.categoryGrid.activeCompanySingular : t.categoryGrid.activeCompanyPlural}
                            {altriCount > 0 && (
                                <span className="text-slate-400">
                                    {" "}{t.categoryGrid.otherCategoriesPrefix} {altriCount} {t.categoryGrid.otherCategoriesSuffix}
                                </span>
                            )}
                        </p>
                        <div className="flex flex-wrap items-center gap-4">
                            <Link
                                to={localizePath("/categorie")}
                                data-testid="home-categories-cta"
                                className="font-semibold text-slate-200 hover:text-brand transition-colors inline-flex items-center gap-1"
                            >
                                {t.directory.allCategories}
                                {rankedCategories.length > 0 && (
                                    <span className="text-slate-400 font-medium">({rankedCategories.length})</span>
                                )}
                                <ArrowUpRight className="h-4 w-4" />
                            </Link>
                            <Link
                                to={localizePath("/aziende")}
                                className="font-semibold text-brand hover:text-white transition-colors inline-flex items-center gap-1"
                            >
                                {t.categoryGrid.browseAll} <ArrowUpRight className="h-4 w-4" />
                            </Link>
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}
