import { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
    api,
    clearStoredTokens,
    formatApiError,
    getStoredRefreshToken,
    hasAuthAttemptMaterial,
    setStoredTokens,
} from "@/lib/api";

const AuthCtx = createContext(null);

export const useAuth = () => useContext(AuthCtx);

function normalizeAziendaRow(row) {
    if (!row) return null;
    const isClaimed =
        row.is_claimed !== undefined && row.is_claimed !== null
            ? Boolean(row.is_claimed)
            : Boolean(row.owner_id);
    const isVerified =
        row.is_verified !== undefined && row.is_verified !== null
            ? Boolean(row.is_verified)
            : Boolean(row.verificato ?? row.verificata ?? row.verified);
    const isPremium =
        row.is_premium !== undefined && row.is_premium !== null
            ? Boolean(row.is_premium)
            : String(row.piano || row.plan || "").toLowerCase() === "pro";

    return {
        ...row,
        logo: row.logo_url || row.logo || null,
        foto: Array.isArray(row.foto) ? row.foto : [],
        categorie: Array.isArray(row.categorie) ? row.categorie : [],
        zone: Array.isArray(row.zone) ? row.zone : [],
        is_claimed: isClaimed,
        is_verified: isVerified,
        is_premium: isPremium,
        verified: Boolean(row.is_verified || row.verificato || row.verificata || row.verified),
        plan: isPremium ? "pro" : row.piano || row.plan || "free",
        recensioni: Number(row.recensioni_count ?? row.recensioni ?? 0),
        rating: Number(row.rating) || 0,
    };
}

function normalizeUserRow(user) {
    if (!user) return null;
    const rawRole = String(user.role || "privato").trim().toLowerCase();
    return {
        ...user,
        role: rawRole === "company" ? "azienda" : rawRole,
    };
}

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [azienda, setAzienda] = useState(null);
    const [loading, setLoading] = useState(true);

    const refreshMe = useCallback(async () => {
        if (!hasAuthAttemptMaterial()) {
            setUser(null);
            setAzienda(null);
            return false;
        }
        const tryRefreshToken = async () => {
            const refreshToken = getStoredRefreshToken();
            if (!refreshToken) {
                clearStoredTokens();
                return false;
            }
            try {
                const { data: refData } = await api.post("/auth/refresh", {
                    refresh_token: refreshToken,
                });
                if (refData?.access_token) {
                    setStoredTokens(refData.access_token, refData.refresh_token);
                    const { data: meData } = await api.get("/auth/me");
                    if (meData?.user) {
                        setUser(normalizeUserRow(meData.user));
                        setAzienda(normalizeAziendaRow(meData.azienda));
                        return true;
                    }
                }
            } catch {
                // fall through to clearStoredTokens
            }
            clearStoredTokens();
            return false;
        };
        try {
            const { data } = await api.get("/auth/me");
            if (data?.user) {
                setUser(normalizeUserRow(data.user));
                setAzienda(normalizeAziendaRow(data.azienda));
                return true;
            }
            if (await tryRefreshToken()) {
                return true;
            }
        } catch {
            if (await tryRefreshToken()) {
                return true;
            }
        }
        setUser(null);
        setAzienda(null);
        return false;
    }, []);

    useEffect(() => {
        refreshMe().finally(() => setLoading(false));
    }, [refreshMe]);

    useEffect(() => {
        const onAuthInvalid = (ev) => {
            const url = String(ev?.detail?.url || "");
            if (url.includes("/auth/refresh")) {
                clearStoredTokens();
                setUser(null);
                setAzienda(null);
                return;
            }
            if (!getStoredRefreshToken()) {
                clearStoredTokens();
                setUser(null);
                setAzienda(null);
            }
        };
        window.addEventListener("clpro:auth-invalid", onAuthInvalid);
        return () => window.removeEventListener("clpro:auth-invalid", onAuthInvalid);
    }, []);

    const login = useCallback(async (email, password) => {
        const cleanEmail = String(email || "").trim().toLowerCase();
        try {
            const { data } = await api.post("/auth/login", {
                email: cleanEmail,
                password,
            });
            setStoredTokens(data.access_token, data.refresh_token);
            const normUser = normalizeUserRow(data.user);
            const normAz = normalizeAziendaRow(data.azienda);
            setUser(normUser);
            setAzienda(normAz);
            return { user: normUser, azienda: normAz };
        } catch (err) {
            throw new Error(formatApiError(err));
        }
    }, []);

    const register = useCallback(async (payload) => {
        try {
            const { data } = await api.post("/auth/register", payload);
            setStoredTokens(data.access_token, data.refresh_token);
            const normUser = normalizeUserRow(data.user);
            const normAz = normalizeAziendaRow(data.azienda);
            setUser(normUser);
            setAzienda(normAz);
            return {
                user: normUser,
                azienda: normAz,
                needsEmailConfirmation: false,
            };
        } catch (err) {
            throw new Error(formatApiError(err));
        }
    }, []);

    const logout = useCallback(async () => {
        try {
            await api.post("/auth/logout");
        } catch {
            /* ignora */
        } finally {
            clearStoredTokens();
            setUser(null);
            setAzienda(null);
        }
    }, []);

    return (
        <AuthCtx.Provider value={{ user, azienda, loading, login, register, logout, refreshMe }}>
            {children}
        </AuthCtx.Provider>
    );
}

export const dashboardPathFor = (role) =>
    role === "admin" ? "/admin/import" : role === "azienda" ? "/dashboard" : "/area-privato";
