import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
    Wrench,
    Zap,
    Hammer,
    Paintbrush,
    Trees,
    DoorOpen,
    Layers,
    Droplets,
    Truck,
    FileCheck2,
    GraduationCap,
    ArrowUpRight,
} from "lucide-react";
import { api, extractApiList } from "@/lib/api";
import {
    SERVICE_CATEGORY_CATALOG,
    SERVICE_CATEGORIES,
    resolveCanonicalCategory,
} from "@/lib/serviceCategories";
import { useServiceCategories } from "@/lib/useCategories";
import { useLanguage } from "@/context/LanguageContext";

export { SERVICE_CATEGORIES };

const CATEGORY_ICONS = {
    "edilizia-muratura": Hammer,
    "idraulica-termoidraulica": Wrench,
    "elettricita-fotovoltaico": Zap,
    "pittura-cartongesso-finiture": Paintbrush,
    "serramenti-infissi-fabbro": DoorOpen,
    "pavimenti-rivestimenti": Layers,
    "giardinaggio-esterni": Trees,
    "pulizie-sanificazioni-sgomberi": Droplets,
    "traslochi-trasporti": Truck,
    "tecnici-pratiche-edilizie": FileCheck2,
    "corsi-di-formazione": GraduationCap,
};

export const CATEGORIES = SERVICE_CATEGORY_CATALOG.map((c) => ({
    name: c.name,
    icon: CATEGORY_ICONS[c.id] || Wrench,
    id: `category-card-${c.id}`,
    subcategories: c.subcategories,
}));

// Normalizza i nomi categoria (minuscolo, senza accenti) per allineare card e dati reali.
const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

export default function CategoryGrid() {
    const { t, localizePath } = useLanguage();
    const { categories: liveCategories } = useServiceCategories();
    const [counts, setCounts] = useState({});
    const [altriCount, setAltriCount] = useState(0);
    const [totalCount, setTotalCount] = useState(0);

    const displayedCategories = (() => {
        const list = [...CATEGORIES];
        const seen = new Set(CATEGORIES.map((c) => norm(c.name)));
        for (const rawName of liveCategories || []) {
            const clean = String(rawName || "").trim();
            if (!clean) continue;
            const key = norm(clean);
            if (seen.has(key)) continue;
            seen.add(key);
            const slug = key.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
            list.push({
                name: clean,
                icon: Wrench,
                id: `category-card-${slug || key}`,
                subcategories: [],
            });
        }
        return list;
    })();

    const loadCounts = useCallback(async () => {
        const lookup = {};
        for (const cat of CATEGORIES) {
            lookup[norm(cat.name)] = 0;
        }
        try {
            const { data } = await api.get("/aziende/categorie-count");
            const sourceMap =
                data?.card_counts && typeof data.card_counts === "object" && Object.keys(data.card_counts).length > 0
                    ? data.card_counts
                    : data?.counts || {};
            let otherCount = 0;
            Object.entries(sourceMap).forEach(([k, v]) => {
                const nVal = Number(v || 0);
                const canonical = resolveCanonicalCategory(k) || k;
                const key = norm(canonical);
                if (Object.prototype.hasOwnProperty.call(lookup, key)) {
                    lookup[key] = (lookup[key] || 0) + nVal;
                } else {
                    lookup[key] = (lookup[key] || 0) + nVal;
                    otherCount += nVal;
                }
            });
            setCounts(lookup);
            setAltriCount(otherCount);
            setTotalCount(Number(data?.totale || 0));
            return;
        } catch (err) {
            console.error("Errore caricamento conteggi categorie, uso fallback /aziende:", err);
        }

        try {
            const { data } = await api.get("/aziende?limit=200");
            const rows = extractApiList(data);
            let otherCount = 0;
            for (const row of rows) {
                const cats = Array.isArray(row?.categorie) && row.categorie.length > 0 ? row.categorie : ["Altri Servizi"];
                const seen = new Set();
                for (const rawCat of cats) {
                    const canonical = resolveCanonicalCategory(rawCat);
                    const key = norm(canonical);
                    if (key && Object.prototype.hasOwnProperty.call(lookup, key)) {
                        if (!seen.has(key)) {
                            seen.add(key);
                            lookup[key] = (lookup[key] || 0) + 1;
                        }
                    } else if (!seen.has("__altri__")) {
                        seen.add("__altri__");
                        otherCount += 1;
                    }
                }
            }
            setCounts(lookup);
            setAltriCount(otherCount);
            setTotalCount(rows.length);
        } catch {
            /* silenzioso */
        }
    }, []);

    useEffect(() => {
        loadCounts();

        // Eventi locali finestra (stesso tab al submit registrazione azienda con reattività ottimistica immediata)
        const handleNewAziendaEvent = (e) => {
            const az = e?.detail;
            if (az) {
                const cats = Array.isArray(az.categorie) && az.categorie.length > 0 ? az.categorie : [];
                setCounts((prev) => {
                    const next = { ...prev };
                    const matched = new Set();
                    for (const rawCat of cats) {
                        const canonical = resolveCanonicalCategory(rawCat);
                        if (canonical) matched.add(norm(canonical));
                    }
                    for (const target of matched) {
                        next[target] = (next[target] || 0) + 1;
                    }
                    return next;
                });
            }
            loadCounts();
        };

        window.addEventListener("azienda-registered", handleNewAziendaEvent);
        window.addEventListener("aziende-updated", handleNewAziendaEvent);

        // Canale broadcast cross-tab
        let bc = null;
        try {
            bc = new BroadcastChannel("casalavoropro_realtime");
            bc.onmessage = (msg) => {
                if (msg.data?.type === "AZIENDA_REGISTERED" && msg.data?.payload) {
                    handleNewAziendaEvent({ detail: msg.data.payload });
                } else if (msg.data?.type === "AZIENDE_UPDATED") {
                    loadCounts();
                }
            };
        } catch { /* ignora */ }

        return () => {
            window.removeEventListener("azienda-registered", handleNewAziendaEvent);
            window.removeEventListener("aziende-updated", handleNewAziendaEvent);
            if (bc) bc.close();
        };
    }, [loadCounts]);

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
                    <Link to={localizePath("/nuova-richiesta")} className="text-sm font-semibold text-brand hover:text-white transition-colors inline-flex items-center gap-1.5">
                        {t.categoryGrid.requestQuote} <ArrowUpRight className="h-4 w-4" />
                    </Link>
                </div>

                <div className="mt-10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-5">
                    {displayedCategories.map((c, i) => {
                        const n = counts[norm(c.name)] || 0;
                        const label = `${n} ${n === 1 ? t.categoryGrid.companySingular : t.categoryGrid.companyPlural}`;
                        const displayName = t.categories.service[c.name] || c.name;
                        return (
                        <motion.div
                            key={c.name}
                            initial={{ opacity: 0, y: 28 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true, amount: 0.15 }}
                            transition={{ duration: 0.55, delay: (i % 5) * 0.06 }}
                        >
                            <Link
                                to={localizePath(`/nuova-richiesta?categoria=${encodeURIComponent(c.name)}`)}
                                data-testid={c.id}
                                className="group flex flex-col items-start h-full rounded-2xl border border-white/10 bg-navy-700/60 p-5 hover:-translate-y-1.5 hover:border-brand/50 hover:shadow-xl hover:shadow-brand/10 transition-all duration-300"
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

                {(totalCount > 0 || altriCount > 0) && (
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
                        <Link
                            to={localizePath("/aziende")}
                            className="font-semibold text-brand hover:text-white transition-colors inline-flex items-center gap-1"
                        >
                            {t.categoryGrid.browseAll} <ArrowUpRight className="h-4 w-4" />
                        </Link>
                    </div>
                )}
            </div>
        </section>
    );
}
