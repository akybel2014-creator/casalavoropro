import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { CANONICAL_SERVICE_GROUPS, SERVICE_CATEGORIES } from "@/lib/serviceCategories";

export const CATEGORIES_UPDATED_EVENT = "clpro:categories-updated";
const BROADCAST_CHANNEL_NAME = "casalavoropro_realtime";

function normalizeList(rawNames) {
    const seen = new Set();
    const out = [];
    for (const raw of rawNames || []) {
        const clean = String(raw || "").replace(/\s+/g, " ").trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (!seen.has(key)) {
            seen.add(key);
            out.push(clean);
        }
    }
    return out;
}

const DEFAULT_CATEGORIES = normalizeList(SERVICE_CATEGORIES);

export function notifyCategoriesUpdated(detail = null) {
    try {
        window.dispatchEvent(new CustomEvent(CATEGORIES_UPDATED_EVENT, { detail }));
    } catch {
        // ignore
    }
    try {
        const bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        bc.postMessage({ type: "CATEGORIES_UPDATED", payload: detail });
        bc.close();
    } catch {
        // ignore
    }
}

export async function createServiceCategory(nome, headers = {}) {
    const clean = String(nome || "").replace(/\s+/g, " ").trim();
    const { data } = await api.post("/categorie", { nome: clean }, { headers });
    const createdItem = data?.item || {
        id: data?.id,
        slug: data?.slug,
        nome: data?.nome || clean,
        attiva: data?.attiva !== false,
        created_at: data?.created_at || null,
    };
    notifyCategoriesUpdated(createdItem);
    return { ...data, item: createdItem };
}

export function useServiceCategories(options = {}) {
    const { version = 0, enabled = true } = options;
    const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
    const [items, setItems] = useState([]);
    const [source, setSource] = useState("static");
    const [loading, setLoading] = useState(false);

    const refreshCategories = useCallback(async ({ force = false } = {}) => {
        if (!enabled) return null;
        setLoading(true);
        try {
            const url = force ? `/categorie?_t=${Date.now()}` : "/categorie";
            const reqCfg = force ? { headers: { "Cache-Control": "no-cache" } } : undefined;
            const { data } = await api.get(url, reqCfg);
            const rawList = Array.isArray(data?.categorie)
                ? data.categorie
                : Array.isArray(data?.items)
                ? data.items.map((it) => it?.nome).filter(Boolean)
                : [];
            if (rawList.length > 0) {
                const nextNames = normalizeList([...rawList, ...DEFAULT_CATEGORIES]);
                setCategories(nextNames);
                setItems(Array.isArray(data?.items) ? data.items : []);
                setSource(data?.source === "neon" ? "neon" : "static");
                return nextNames;
            }
            setCategories(DEFAULT_CATEGORIES);
            setSource("static");
            return DEFAULT_CATEGORIES;
        } catch {
            // Fallback sicuro sulle categorie statiche esistenti
            setCategories((prev) => normalizeList([...(prev.length > 0 ? prev : []), ...DEFAULT_CATEGORIES]));
            return null;
        } finally {
            setLoading(false);
        }
    }, [enabled]);

    useEffect(() => {
        if (!enabled) return;
        refreshCategories({ force: version > 0 });
    }, [enabled, version, refreshCategories]);

    useEffect(() => {
        if (!enabled) return;
        const onUpdated = (evt) => {
            const createdName = String(evt?.detail?.nome || "").replace(/\s+/g, " ").trim();
            if (createdName) {
                setCategories((prev) => normalizeList([...prev, createdName]));
            }
            refreshCategories({ force: true });
        };
        window.addEventListener(CATEGORIES_UPDATED_EVENT, onUpdated);

        let bc = null;
        try {
            bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
            bc.onmessage = (msg) => {
                if (msg?.data?.type === "CATEGORIES_UPDATED") {
                    onUpdated({ detail: msg.data.payload });
                }
            };
        } catch {
            // ignore
        }

        return () => {
            window.removeEventListener(CATEGORIES_UPDATED_EVENT, onUpdated);
            if (bc) bc.close();
        };
    }, [enabled, refreshCategories]);

    return {
        categories,
        items,
        source,
        loading,
        refreshCategories,
    };
}

const normGroupKey = (val) =>
    String(val || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ")
        .trim();

function mergeWithCanonicalGroups(baseGroups = []) {
    const byKey = new Map();
    const out = [];

    for (const grp of Array.isArray(baseGroups) ? baseGroups : []) {
        const label = String(grp?.label || grp?.nome || "").trim();
        const key = normGroupKey(label);
        if (!label || !key) continue;
        const seenSubs = new Set();
        const items = [];
        for (const s of Array.isArray(grp?.items) ? grp.items : []) {
            const clean = String(s || "").trim();
            const sk = normGroupKey(clean);
            if (!clean || !sk || seenSubs.has(sk)) continue;
            seenSubs.add(sk);
            items.push(clean);
        }
        const entry = {
            id: String(grp?.id || grp?.slug || label).trim(),
            slug: String(grp?.slug || grp?.id || label).trim(),
            label,
            ordine: Number(grp?.ordine) || 0,
            items,
        };
        if (!byKey.has(key)) {
            byKey.set(key, entry);
            out.push(entry);
        } else {
            const existing = byKey.get(key);
            const existingKeys = new Set(existing.items.map(normGroupKey));
            for (const it of items) {
                const ik = normGroupKey(it);
                if (!existingKeys.has(ik)) {
                    existingKeys.add(ik);
                    existing.items.push(it);
                }
            }
        }
    }

    for (const canon of CANONICAL_SERVICE_GROUPS) {
        const key = normGroupKey(canon.label);
        if (!key) continue;
        if (!byKey.has(key)) {
            const entry = {
                id: canon.id,
                slug: canon.slug,
                label: canon.label,
                ordine: 0,
                items: [...(Array.isArray(canon.items) ? canon.items : [])],
            };
            byKey.set(key, entry);
            out.push(entry);
        } else {
            const existing = byKey.get(key);
            const existingKeys = new Set(existing.items.map(normGroupKey));
            for (const it of Array.isArray(canon.items) ? canon.items : []) {
                const clean = String(it || "").trim();
                const ik = normGroupKey(clean);
                if (clean && ik && !existingKeys.has(ik)) {
                    existingKeys.add(ik);
                    existing.items.push(clean);
                }
            }
        }
    }

    return out;
}

function buildFallbackMacroGroups() {
    return mergeWithCanonicalGroups([]);
}

function mapCatalogToMacroGroups(catalog) {
    if (!Array.isArray(catalog)) return [];
    return catalog
        .filter((cat) => cat && cat.attiva !== false && String(cat.nome || cat.name || "").trim())
        .map((cat) => {
            const label = String(cat.nome || cat.name).trim();
            const slug = String(cat.slug || label).trim();
            const subs = Array.isArray(cat.subcategories)
                ? cat.subcategories.map((s) => String(s || "").trim()).filter(Boolean)
                : Array.isArray(cat.sottocategorie)
                  ? cat.sottocategorie
                        .filter((s) => s && s.attiva !== false)
                        .map((s) => String(s.nome || "").trim())
                        .filter(Boolean)
                  : [];
            return {
                id: slug,
                slug,
                label,
                ordine: Number(cat.ordine) || 0,
                items: subs,
            };
        });
}

export function useServiceCategoryMeta(options = {}) {
    const { enabled = true } = options;
    const [macroGroups, setMacroGroups] = useState(() => buildFallbackMacroGroups());
    const [source, setSource] = useState("static");
    const [loading, setLoading] = useState(false);

    const refreshMeta = useCallback(async ({ force = false } = {}) => {
        if (!enabled) return null;
        setLoading(true);
        try {
            const url = force ? `/categorie/meta?_t=${Date.now()}` : "/categorie/meta";
            const reqCfg = force ? { headers: { "Cache-Control": "no-cache" } } : undefined;
            const { data } = await api.get(url, reqCfg);
            if (data?.source === "neon" && Array.isArray(data?.catalog) && data.catalog.length > 0) {
                const groups = mergeWithCanonicalGroups(mapCatalogToMacroGroups(data.catalog));
                if (groups.length > 0) {
                    setMacroGroups(groups);
                    setSource("neon");
                    return groups;
                }
            }
            const fallback = buildFallbackMacroGroups();
            setMacroGroups(fallback);
            setSource("static");
            return fallback;
        } catch {
            const fallback = buildFallbackMacroGroups();
            setMacroGroups(fallback);
            setSource("static");
            return null;
        } finally {
            setLoading(false);
        }
    }, [enabled]);

    useEffect(() => {
        if (!enabled) return;
        refreshMeta({ force: false });
    }, [enabled, refreshMeta]);

    useEffect(() => {
        if (!enabled) return;
        const onUpdated = () => {
            refreshMeta({ force: true });
        };
        window.addEventListener(CATEGORIES_UPDATED_EVENT, onUpdated);

        let bc = null;
        try {
            bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
            bc.onmessage = (msg) => {
                if (msg?.data?.type === "CATEGORIES_UPDATED") {
                    onUpdated();
                }
            };
        } catch {
            // ignore
        }

        return () => {
            window.removeEventListener(CATEGORIES_UPDATED_EVENT, onUpdated);
            if (bc) bc.close();
        };
    }, [enabled, refreshMeta]);

    return {
        macroGroups,
        source,
        loading,
        refreshMeta,
    };
}

