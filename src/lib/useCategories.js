import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { SERVICE_CATEGORIES } from "@/lib/serviceCategories";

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
