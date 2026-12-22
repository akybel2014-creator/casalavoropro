import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, Search, Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { useServiceCategories } from "@/lib/useCategories";
import {
    buildDisplayedCategoryList,
    filterAndSortCategories,
    normCategoryKey,
    useCategoryCounts,
} from "@/lib/categoryCounts";

export default function Categorie() {
    const { t, localizePath } = useLanguage();
    const { user } = useAuth();
    const isAdmin = user?.role === "admin";
    const [search, setSearch] = useState("");
    const [showEmptyAdmin, setShowEmptyAdmin] = useState(false);

    const { categories: liveCategories } = useServiceCategories();
    const { counts, rawCounts, totalCount, loaded } = useCategoryCounts(liveCategories);

    const allCategories = useMemo(
        () => buildDisplayedCategoryList(liveCategories),
        [liveCategories]
    );

    const activeCategoriesCount = useMemo(
        () => filterAndSortCategories(allCategories, counts, rawCounts, { includeEmpty: false }).length,
        [allCategories, counts, rawCounts]
    );

    const emptyCategoriesCount = Math.max(0, allCategories.length - activeCategoriesCount);

    const visibleCategories = useMemo(() => {
        const list = filterAndSortCategories(allCategories, counts, rawCounts, {
            includeEmpty: isAdmin && showEmptyAdmin,
        });
        const q = normCategoryKey(search);
        if (!q) return list;
        return list.filter((c) => {
            const displayName = t.categories.service[c.name] || c.name;
            if (normCategoryKey(c.name).includes(q)) return true;
            if (normCategoryKey(displayName).includes(q)) return true;
            return (c.subcategories || []).some((sub) => normCategoryKey(sub).includes(q));
        });
    }, [allCategories, counts, rawCounts, isAdmin, showEmptyAdmin, search, t.categories.service]);

    return (
        <div className="bg-navy min-h-screen">
            <section className="relative z-10 border-b border-white/10 bg-navy-600/30 pt-28 sm:pt-32 pb-10">
                <div className="absolute inset-0 grid-pattern opacity-50 pointer-events-none" aria-hidden="true" />
                <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <Link
                        to={localizePath("/")}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-brand transition-colors"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Home
                    </Link>

                    <div className="mt-4 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
                        <div>
                            <p className="text-xs uppercase tracking-[0.24em] font-semibold text-brand">
                                {t.categoryGrid.eyebrow}
                            </p>
                            <h1 className="mt-2 font-display font-black tracking-tight text-3xl sm:text-4xl text-white">
                                {t.directory.allCategories}
                            </h1>
                            <p className="mt-2 text-sm text-slate-400">
                                {loaded ? (
                                    <>
                                        <span className="font-semibold text-white">{activeCategoriesCount}</span>{" "}
                                        {activeCategoriesCount === 1 ? "categoria attiva" : "categorie attive"}
                                        {totalCount > 0 && (
                                            <>
                                                {" "}· <span className="font-semibold text-white">{totalCount}</span>{" "}
                                                {totalCount === 1
                                                    ? t.categoryGrid.activeCompanySingular
                                                    : t.categoryGrid.activeCompanyPlural}
                                            </>
                                        )}
                                    </>
                                ) : (
                                    t.directory.loading
                                )}
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-4">
                            <Link
                                to={localizePath("/aziende")}
                                className="text-sm font-semibold text-slate-200 hover:text-brand transition-colors inline-flex items-center gap-1.5"
                            >
                                {t.categoryGrid.browseAll} <ArrowUpRight className="h-4 w-4" />
                            </Link>
                            <Link
                                to={localizePath("/nuova-richiesta")}
                                className="text-sm font-semibold text-brand hover:text-white transition-colors inline-flex items-center gap-1.5"
                            >
                                {t.categoryGrid.requestQuote} <ArrowUpRight className="h-4 w-4" />
                            </Link>
                        </div>
                    </div>

                    <div className="mt-6 flex flex-col sm:flex-row sm:items-center gap-3">
                        <label className="flex-1 max-w-md flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-navy/80 border border-white/10">
                            <Search className="h-4 w-4 text-brand shrink-0" />
                            <Input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder={t.directory.searchPlaceholder}
                                data-testid="categories-search-input"
                                className="border-0 bg-transparent h-auto p-0 focus-visible:ring-0 text-white placeholder:text-slate-500"
                            />
                        </label>

                        {isAdmin && (
                            <button
                                type="button"
                                onClick={() => setShowEmptyAdmin((prev) => !prev)}
                                data-testid="categories-show-empty-toggle"
                                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors ${
                                    showEmptyAdmin
                                        ? "border-brand bg-brand/15 text-brand"
                                        : "border-white/15 bg-navy/80 text-slate-300 hover:border-white/30 hover:text-white"
                                }`}
                            >
                                {showEmptyAdmin ? (
                                    <EyeOff className="h-3.5 w-3.5" />
                                ) : (
                                    <Eye className="h-3.5 w-3.5" />
                                )}
                                {showEmptyAdmin
                                    ? "Nascondi categorie vuote"
                                    : `Mostra categorie vuote (${emptyCategoriesCount})`}
                            </button>
                        )}
                    </div>
                </div>
            </section>

            <section className="py-10 sm:py-14">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    {!loaded && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-5" aria-hidden="true">
                            {Array.from({ length: 10 }).map((_, idx) => (
                                <div
                                    key={idx}
                                    className="h-[156px] rounded-2xl border border-white/10 bg-navy-700/40 animate-pulse"
                                />
                            ))}
                        </div>
                    )}

                    {loaded && visibleCategories.length === 0 && (
                        <div
                            className="rounded-2xl border border-white/10 bg-navy-700/60 p-10 text-center"
                            data-testid="categories-empty"
                        >
                            <p className="font-display font-bold text-white text-lg">
                                Nessuna categoria trovata
                            </p>
                            <p className="mt-1 text-sm text-slate-400">
                                {search
                                    ? "Prova con un altro termine di ricerca."
                                    : "Al momento non ci sono categorie con aziende attive."}
                            </p>
                        </div>
                    )}

                    {loaded && visibleCategories.length > 0 && (
                        <div
                            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-5"
                            data-testid="categories-page-grid"
                        >
                            {visibleCategories.map((c) => {
                                const n = c.count;
                                const isEmpty = n <= 0;
                                const label = `${n} ${n === 1 ? t.categoryGrid.companySingular : t.categoryGrid.companyPlural}`;
                                const displayName = t.categories.service[c.name] || c.name;
                                return (
                                    <Link
                                        key={c.name}
                                        to={localizePath(`/aziende?categoria=${encodeURIComponent(c.name)}`)}
                                        data-testid={`${c.id}-page`}
                                        className={`group flex flex-col items-start h-full rounded-2xl border p-5 transition-all duration-300 ${
                                            isEmpty
                                                ? "border-dashed border-white/15 bg-navy-700/30 opacity-70 hover:opacity-100 hover:border-white/30"
                                                : "border-white/10 bg-navy-700/60 hover:-translate-y-1.5 hover:border-brand/50 hover:shadow-xl hover:shadow-brand/10"
                                        }`}
                                    >
                                        <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand/15 text-brand group-hover:bg-brand group-hover:text-navy transition-all duration-300">
                                            <c.icon className="h-5 w-5" />
                                        </span>
                                        <h2 className="mt-4 font-display font-bold text-white text-sm sm:text-base leading-snug">
                                            {displayName}
                                        </h2>
                                        {c.subcategories.length > 0 && (
                                            <p className="mt-1 text-[11px] text-slate-400/90 line-clamp-1">
                                                {c.subcategories.slice(0, 2).join(", ")}
                                            </p>
                                        )}
                                        <p
                                            className={`mt-auto pt-2 text-xs font-medium ${
                                                isEmpty ? "text-slate-500" : "text-slate-400"
                                            }`}
                                            data-testid={`${c.id}-page-count`}
                                        >
                                            {label}
                                        </p>
                                    </Link>
                                );
                            })}
                        </div>
                    )}
                </div>
            </section>
        </div>
    );
}
