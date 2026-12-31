import axios from "axios";

const TOKEN_KEY = "clpro_access_token";
const REFRESH_KEY = "clpro_refresh_token";
const SESSION_HINT_KEY = "clpro_session_hint";

export function setStoredTokens(accessToken, refreshToken) {
    try {
        if (accessToken) localStorage.setItem(TOKEN_KEY, accessToken);
        if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
        if (accessToken || refreshToken) localStorage.setItem(SESSION_HINT_KEY, "1");
    } catch {
        // Ignore storage errors in restricted environments
    }
}

export function clearStoredTokens() {
    try {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(REFRESH_KEY);
        localStorage.removeItem(SESSION_HINT_KEY);
    } catch {
        // Ignore storage errors
    }
}

export function getStoredRefreshToken() {
    try {
        return localStorage.getItem(REFRESH_KEY) || "";
    } catch {
        return "";
    }
}

export function hasAuthAttemptMaterial() {
    try {
        return Boolean(
            localStorage.getItem(TOKEN_KEY) ||
            localStorage.getItem(REFRESH_KEY) ||
            localStorage.getItem(SESSION_HINT_KEY)
        );
    } catch {
        return false;
    }
}

export const api = axios.create({
    baseURL: "/api",
    withCredentials: true,
    headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
    if (config.data instanceof FormData && config.headers) {
        if (typeof config.headers.delete === "function") {
            config.headers.delete("Content-Type");
        } else {
            delete config.headers["Content-Type"];
            delete config.headers["content-type"];
        }
    }
    try {
        const token = localStorage.getItem(TOKEN_KEY);
        if (token) {
            config.headers = config.headers || {};
            config.headers.Authorization = `Bearer ${token}`;
        }
    } catch {
        // Ignore storage errors
    }
    try {
        const method = String(config.method || "get").toLowerCase();
        if (method === "get" && typeof window !== "undefined") {
            const rawUrl = String(config.url || "");
            const cleanPath = rawUrl.split("?")[0];
            const isPublicAnnunciList =
                cleanPath === "/annunci" ||
                (cleanPath.startsWith("/annunci/") &&
                    !cleanPath.startsWith("/annunci/mine") &&
                    !cleanPath.startsWith("/annunci/meta") &&
                    !/\/(foto|recensioni|prenotazioni)(\/|$)/.test(cleanPath));
            const isPublicShop = cleanPath.startsWith("/negozi/");
            const hasExplicitLang =
                /[?&](lang|locale)=/i.test(rawUrl) ||
                Boolean(config.params && (config.params.lang || config.params.locale));

            if ((isPublicAnnunciList || isPublicShop) && !hasExplicitLang) {
                const pathMatch = String(window.location.pathname || "").match(/^\/(es|en|pt|fr|de)(?:\/|$)/i);
                const cookieMatch = String(document.cookie || "").match(/(?:^|;\s*)clpro_lang=(es|en|pt|fr|de)(?:;|$)/i);
                if (pathMatch?.[1]) {
                    config.params = { ...(config.params || {}), lang: pathMatch[1].toLowerCase() };
                } else if (cookieMatch?.[1]) {
                    config.params = { ...(config.params || {}), lang: "it" };
                }
            }
        }
    } catch {
        // Ignore language detection errors
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error?.response?.status === 401) {
            const url = String(error?.config?.url || "");
            const isCredentialSubmit =
                url.includes("/auth/login") ||
                url.includes("/auth/register") ||
                url.includes("/auth/forgot-password") ||
                url.includes("/auth/reset-password") ||
                url.includes("/imposta-password");
            if (!isCredentialSubmit && typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("clpro:auth-invalid", { detail: { url } }));
            }
        }
        return Promise.reject(error);
    }
);

export const CANONICAL_SITE_ORIGIN = "https://casalavoropro.com";

export function getCanonicalOrigin() {
    if (typeof window === "undefined") return CANONICAL_SITE_ORIGIN;
    const host = String(window.location.hostname || "").toLowerCase();
    if (!host || host === "casalavoropro.pages.dev" || host.endsWith(".pages.dev")) {
        return CANONICAL_SITE_ORIGIN;
    }
    return window.location.origin;
}

export function formatApiError(e) {
    const detail = e?.response?.data?.detail;
    if (detail == null) return e?.message || "Qualcosa è andato storto. Riprova.";
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
        return detail
            .map((x) => (x && typeof x.msg === "string" ? x.msg : JSON.stringify(x)))
            .filter(Boolean)
            .join(" ");
    }
    if (typeof detail?.msg === "string") return detail.msg;
    return String(detail);
}

export function extractApiList(data) {
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.items)) return data.items;
    if (data && Array.isArray(data.avatars)) return data.avatars;
    if (data && Array.isArray(data.data)) return data.data;
    return [];
}

