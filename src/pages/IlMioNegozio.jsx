import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Loader2, Package } from "lucide-react";
import { api, formatApiError } from "@/lib/api";
import { useAuth, dashboardPathFor } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { getTranslation } from "@/lib/i18n";
import { ShopSetupCard } from "@/components/VenditePrivato";

export default function IlMioNegozio() {
    const { user, loading: authLoading } = useAuth();
    const { t, localizePath } = useLanguage();
    const sm = t?.shopManager ?? getTranslation("it").shopManager;

    const [shop, setShop] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        if (authLoading) return undefined;
        if (!user?.id) {
            setLoading(false);
            return undefined;
        }
        let alive = true;
        setLoading(true);
        setError("");
        api.get("/negozio/me", { params: { _t: Date.now() } })
            .then(({ data }) => {
                if (!alive) return;
                setShop(data?.negozio || null);
            })
            .catch((err) => {
                if (!alive) return;
                setError(formatApiError(err));
            })
            .finally(() => {
                if (alive) setLoading(false);
            });
        return () => {
            alive = false;
        };
    }, [authLoading, user?.id]);

    const backPath =
        user?.role === "privato"
            ? "/area-privato?tab=vendo"
            : user?.role === "azienda"
              ? "/dashboard/annunci"
              : dashboardPathFor(user?.role);

    const backLabel =
        user?.role === "privato"
            ? "Gestisci prodotti e vetrina"
            : user?.role === "azienda"
              ? "Vai ai miei annunci"
              : "Torna alla dashboard";

    return (
        <div className="min-h-screen bg-[#070B14] px-4 pt-32 pb-24 text-[#F8FAFC]" data-testid="il-mio-negozio-page">
            <div className="mx-auto max-w-4xl space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <Link
                        to={localizePath(backPath)}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 transition-colors hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6A00] rounded-lg px-1 py-0.5"
                    >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        {backLabel}
                    </Link>

                    {user?.role === "privato" && (
                        <Link
                            to={localizePath("/area-privato?tab=vendo")}
                            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-[#FF6A00]/50 hover:text-[#FF6A00]"
                        >
                            <Package className="h-3.5 w-3.5" aria-hidden="true" />
                            I miei annunci
                        </Link>
                    )}
                </div>

                {error && (
                    <div
                        role="alert"
                        className="rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm text-red-200"
                    >
                        {error}
                    </div>
                )}

                {loading ? (
                    <div className="flex items-center justify-center rounded-3xl border border-white/10 bg-[#101726] p-12 text-slate-300">
                        <Loader2 className="mr-2.5 h-5 w-5 animate-spin text-[#FF6A00]" aria-hidden="true" />
                        <span>{t?.common?.loading || "Caricamento…"}</span>
                    </div>
                ) : (
                    <ShopSetupCard user={user} shop={shop} onShopSaved={setShop} sm={sm} />
                )}
            </div>
        </div>
    );
}
