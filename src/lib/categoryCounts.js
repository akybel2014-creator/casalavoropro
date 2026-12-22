import { useCallback, useEffect, useState } from "react";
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
} from "lucide-react";
import { api, extractApiList } from "@/lib/api";
import {
    SERVICE_CATEGORY_CATALOG,
    resolveCanonicalCategory,
} from "@/lib/serviceCategories";
import { CATEGORIES_UPDATED_EVENT } from "@/lib/useCategories";

export const CATEGORY_ICONS = {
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

// Normalizza i nomi categoria (minuscolo, senza accenti, spazi compatti) per allineare card e dati reali.
export const normCategoryKey = (s) =>
    String(s || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ")
        .trim();

const toPositiveInt = (v) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.floor(n);
};

export function buildDisplayedCategoryList(liveCategories) {
    const list = [...CATEGORIES];
    const seen = new Set(CATEGORIES.map((c) => normCategoryKey(c.name)));
    for (const rawName of liveCategories || []) {
        const clean = String(rawName || "").replace(/\s+/g, " ").trim();
        if (!clean) continue;
        const key = normCategoryKey(clean);
        if (!key || seen.has(key)) continue;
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
}

export function normalizeCategoryCountMaps(data, liveCategories) {
    const cardLookup = {};
    const rawLookup = {};
    const staticKeys = new Set();
    const displayedKeys = new Set();

    for (const cat of CATEGORIES) {
        const key = normCategoryKey(cat.name);
        staticKeys.add(key);
        displayedKeys.add(key);
    }
    for (const rawName of liveCategories || []) {
        const key = normCategoryKey(rawName);
        if (key) displayedKeys.add(key);
    }

    const hasCardCounts =
        data?.card_counts && typeof data.card_counts === "object" && Object.keys(data.card_counts).length > 0;
    const rawSource = data?.counts && typeof data.counts === "object" ? data.counts : {};
    const cardSource = hasCardCounts ? data.card_counts : rawSource;

    // Conserva solo conteggi strettamente > 0 così nessuna categoria a zero rientra via normalizzazione o fallback.
    Object.entries(rawSource).forEach(([k, v]) => {
        const nVal = toPositiveInt(v);
        if (nVal <= 0) return;
        const key = normCategoryKey(k);
        if (!key) return;
        rawLookup[key] = (rawLookup[key] || 0) + nVal;
    });

    let otherCount = 0;
    Object.entries(cardSource).forEach(([k, v]) => {
        const nVal = toPositiveInt(v);
        if (nVal <= 0) return;
        const directKey = normCategoryKey(k);
        if (!directKey) return;

        if (displayedKeys.has(directKey)) {
            cardLookup[directKey] = (cardLookup[directKey] || 0) + nVal;
            return;
        }

        const canonical = resolveCanonicalCategory(k);
        const canonicalKey = normCategoryKey(canonical);
        if (canonicalKey && staticKeys.has(canonicalKey)) {
            cardLookup[canonicalKey] = (cardLookup[canonicalKey] || 0) + nVal;
        } else {
            cardLookup[directKey] = (cardLookup[directKey] || 0) + nVal;
            otherCount += nVal;
        }
    });

    // Fallback verso `counts` (case/trim-insensitive) solo quando il conteggio è > 0.
    for (const [key, rawVal] of Object.entries(rawLookup)) {
        if (rawVal <= 0) continue;
        if (displayedKeys.has(key) && (cardLookup[key] || 0) <= 0) {
            cardLookup[key] = rawVal;
        }
    }

    return {
        counts: cardLookup,
        rawCounts: rawLookup,
        altriCount: otherCount,
        totalCount: toPositiveInt(data?.totale),
    };
}

export function buildFallbackCountsFromAziende(rows, liveCategories) {
    const cardLookup = {};
    const rawLookup = {};
    const staticKeys = new Set();
    const displayedKeys = new Set();

    for (const cat of CATEGORIES) {
        const key = normCategoryKey(cat.name);
        staticKeys.add(key);
        displayedKeys.add(key);
    }
    for (const rawName of liveCategories || []) {
        const key = normCategoryKey(rawName);
        if (key) displayedKeys.add(key);
    }

    let otherCount = 0;
    for (const row of rows || []) {
        const cats = Array.isArray(row?.categorie) && row.categorie.length > 0 ? row.categorie : ["Altri Servizi"];
        const seenRaw = new Set();
        const seenCard = new Set();
        for (const rawCat of cats) {
            const directKey = normCategoryKey(rawCat);
            if (directKey && !seenRaw.has(directKey)) {
                seenRaw.add(directKey);
                rawLookup[directKey] = (rawLookup[directKey] || 0) + 1;
            }
            if (directKey && displayedKeys.has(directKey)) {
                if (!seenCard.has(directKey)) {
                    seenCard.add(directKey);
                    cardLookup[directKey] = (cardLookup[directKey] || 0) + 1;
                }
                continue;
            }
            const canonical = resolveCanonicalCategory(rawCat);
            const canonicalKey = normCategoryKey(canonical);
            if (canonicalKey && staticKeys.has(canonicalKey)) {
                if (!seenCard.has(canonicalKey)) {
                    seenCard.add(canonicalKey);
                    cardLookup[canonicalKey] = (cardLookup[canonicalKey] || 0) + 1;
                }
            } else if (!seenCard.has("__altri__")) {
                seenCard.add("__altri__");
                otherCount += 1;
            }
        }
    }

    return {
        counts: cardLookup,
        rawCounts: rawLookup,
        altriCount: otherCount,
        totalCount: (rows || []).length,
    };
}

export function resolveCategoryCount(name, cardCounts, rawCounts) {
    const key = normCategoryKey(name);
    if (!key) return 0;
    const cardVal = toPositiveInt(cardCounts?.[key]);
    if (cardVal > 0) return cardVal;
    const rawVal = toPositiveInt(rawCounts?.[key]);
    return rawVal > 0 ? rawVal : 0;
}

export function filterAndSortCategories(
    categoryList,
    cardCounts,
    rawCounts,
    { includeEmpty = false } = {}
) {
    const enriched = (categoryList || []).map((item) => ({
        ...item,
        count: resolveCategoryCount(item?.name, cardCounts, rawCounts),
    }));

    const filtered = includeEmpty ? enriched : enriched.filter((item) => item.count > 0);

    return filtered.sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return String(a.name || "").localeCompare(String(b.name || ""), "it", { sensitivity: "base" });
    });
}

export function useCategoryCounts(liveCategories) {
    const [counts, setCounts] = useState({});
    const [rawCounts, setRawCounts] = useState({});
    const [altriCount, setAltriCount] = useState(0);
    const [totalCount, setTotalCount] = useState(0);
    const [loaded, setLoaded] = useState(false);

    const loadCounts = useCallback(async ({ force = false } = {}) => {
        try {
            const url = force ? `/aziende/categorie-count?_t=${Date.now()}` : "/aziende/categorie-count";
            const reqCfg = force ? { headers: { "Cache-Control": "no-cache" } } : undefined;
            const { data } = await api.get(url, reqCfg);
            const normalized = normalizeCategoryCountMaps(data, liveCategories);
            setCounts(normalized.counts);
            setRawCounts(normalized.rawCounts);
            setAltriCount(normalized.altriCount);
            setTotalCount(normalized.totalCount);
            setLoaded(true);
            return;
        } catch (err) {
            console.error("Errore caricamento conteggi categorie, uso fallback /aziende:", err);
        }

        try {
            const { data } = await api.get("/aziende?limit=200");
            const rows = extractApiList(data);
            const fallback = buildFallbackCountsFromAziende(rows, liveCategories);
            setCounts(fallback.counts);
            setRawCounts(fallback.rawCounts);
            setAltriCount(fallback.altriCount);
            setTotalCount(fallback.totalCount);
        } catch {
            /* silenzioso */
        } finally {
            setLoaded(true);
        }
    }, [liveCategories]);

    useEffect(() => {
        loadCounts();

        const handleNewAziendaEvent = (e) => {
            const az = e?.detail;
            const shouldOptimistic = e?.type === "azienda-registered";
            if (shouldOptimistic && az) {
                const cats = Array.isArray(az.categorie) && az.categorie.length > 0 ? az.categorie : [];
                const liveKeySet = new Set((liveCategories || []).map((name) => normCategoryKey(name)).filter(Boolean));
                setCounts((prev) => {
                    const next = { ...prev };
                    const matched = new Set();
                    for (const rawCat of cats) {
                        const directKey = normCategoryKey(rawCat);
                        if (directKey && liveKeySet.has(directKey)) {
                            matched.add(directKey);
                            continue;
                        }
                        const canonical = resolveCanonicalCategory(rawCat);
                        if (canonical) matched.add(normCategoryKey(canonical));
                    }
                    for (const target of matched) {
                        next[target] = (next[target] || 0) + 1;
                    }
                    return next;
                });
                setRawCounts((prev) => {
                    const next = { ...prev };
                    const seen = new Set();
                    for (const rawCat of cats) {
                        const k = normCategoryKey(rawCat);
                        if (k && !seen.has(k)) {
                            seen.add(k);
                            next[k] = (next[k] || 0) + 1;
                        }
                    }
                    return next;
                });
            }
            loadCounts({ force: true });
        };

        const handleCategoriesUpdated = () => {
            loadCounts({ force: true });
        };

        window.addEventListener("azienda-registered", handleNewAziendaEvent);
        window.addEventListener("aziende-updated", handleNewAziendaEvent);
        window.addEventListener(CATEGORIES_UPDATED_EVENT, handleCategoriesUpdated);

        let bc = null;
        try {
            bc = new BroadcastChannel("casalavoropro_realtime");
            bc.onmessage = (msg) => {
                if (msg.data?.type === "AZIENDA_REGISTERED" && msg.data?.payload) {
                    handleNewAziendaEvent({ type: "azienda-registered", detail: msg.data.payload });
                } else if (msg.data?.type === "AZIENDE_UPDATED" || msg.data?.type === "CATEGORIES_UPDATED") {
                    loadCounts({ force: true });
                }
            };
        } catch {
            /* ignora */
        }

        return () => {
            window.removeEventListener("azienda-registered", handleNewAziendaEvent);
            window.removeEventListener("aziende-updated", handleNewAziendaEvent);
            window.removeEventListener(CATEGORIES_UPDATED_EVENT, handleCategoriesUpdated);
            if (bc) bc.close();
        };
    }, [loadCounts, liveCategories]);

    return {
        counts,
        rawCounts,
        altriCount,
        totalCount,
        loaded,
        refreshCounts: loadCounts,
    };
}
