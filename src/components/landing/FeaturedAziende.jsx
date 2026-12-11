import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, MapPin, Star, Building2 } from "lucide-react";
import { api, extractApiList } from "@/lib/api";
import { AziendaAvatar, VerifiedBadge } from "@/components/AziendaUi";
import { resolveCanonicalCategory } from "@/lib/serviceCategories";

function normalizeHomeCompany(raw) {
    if (!raw || typeof raw !== "object") return null;
    const id = String(raw.id || "").trim();
    const nome = String(raw.nome || raw.nome_ditta || raw.company_name || raw.name || "Azienda").trim();
    if (!id && !nome) return null;

    const rawCats = Array.isArray(raw.categorie)
        ? raw.categorie
        : typeof raw.categorie === "string" && raw.categorie.trim()
            ? [raw.categorie.trim()]
            : raw.categoria
                ? [String(raw.categoria).trim()]
                : [];
    const categorie = rawCats
        .map((c) => resolveCanonicalCategory(c) || String(c || "").trim())
        .filter(Boolean);

    const sottocategorie = Array.isArray(raw.sottocategorie)
        ? raw.sottocategorie.map((s) => String(s || "").trim()).filter(Boolean)
        : [];

    const zone = Array.isArray(raw.zone)
        ? raw.zone.map((z) => String(z || "").trim()).filter(Boolean)
        : raw.zona
            ? [String(raw.zona).trim()]
            : [];

    return {
        id,
        nome,
        categorie: [...new Set(categorie)],
        sottocategorie,
        zone,
        indirizzo: String(raw.indirizzo || "").trim(),
        descrizione: String(raw.descrizione || "").trim(),
        logo: raw.logo_url || raw.logo || raw.avatar_url || null,
        foto: Array.isArray(raw.foto) ? raw.foto : [],
        verified: Boolean(raw.is_verified ?? raw.verificato ?? raw.verificata ?? raw.verified ?? false),
        plan: raw.is_premium || raw.plan === "pro" || raw.piano === "pro" ? "pro" : "free",
        rating: Number(raw.rating) || 0,
        recensioni: Number(raw.recensioni_count ?? raw.recensioni ?? 0) || 0,
    };
}

export default function FeaturedAziende() {
    const [companies, setCompanies] = useState([]);
    const [loading, setLoading] = useState(true);

    const loadCompanies = useCallback(async () => {
        try {
            const { data } = await api.get("/aziende?limit=6");
            const list = extractApiList(data).map(normalizeHomeCompany).filter(Boolean);
            if (list.length > 0) {
                setCompanies(list.slice(0, 6));
                setLoading(false);
                return;
            }
        } catch {
            /* fallback sotto */
        }

        try {
            const { data: heroData } = await api.get("/stats/hero");
            const fallbackList = extractApiList(heroData).map(normalizeHomeCompany).filter(Boolean);
            setCompanies(fallbackList.slice(0, 6));
        } catch {
            setCompanies([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadCompanies();

        const refresh = () => loadCompanies();
        window.addEventListener("azienda-registered", refresh);
        window.addEventListener("aziende-updated", refresh);

        let bc = null;
        try {
            bc = new BroadcastChannel("casalavoropro_realtime");
            bc.onmessage = (msg) => {
                if (msg.data?.type === "AZIENDA_REGISTERED" || msg.data?.type === "AZIENDE_UPDATED") {
                    loadCompanies();
                }
            };
        } catch {
            /* ignora */
        }

        return () => {
            window.removeEventListener("azienda-registered", refresh);
            window.removeEventListener("aziende-updated", refresh);
            if (bc) bc.close();
        };
    }, [loadCompanies]);

    return (
        <section id="aziende-home" className="relative bg-navy-800/40 border-y border-white/5 py-14 sm:py-20" data-testid="home-featured-aziende">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
                    <div>
                        <p className="text-xs uppercase tracking-[0.24em] font-semibold text-brand">Professionisti</p>
                        <h2 className="mt-2 font-display font-black tracking-tight text-2xl sm:text-3xl text-white">
                            Aziende e artigiani attivi
                        </h2>
                        <p className="mt-1.5 text-sm text-slate-400">
                            Imprese locali disponibili per preventivi e lavori in casa.
                        </p>
                    </div>
                    <Link
                        to="/aziende"
                        className="text-sm font-semibold text-brand hover:text-white transition-colors inline-flex items-center gap-1.5"
                    >
                        Vedi tutte le aziende <ArrowUpRight className="h-4 w-4" />
                    </Link>
                </div>

                {loading && (
                    <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                        {[0, 1, 2].map((i) => (
                            <div key={i} className="h-44 rounded-2xl border border-white/10 bg-navy-700/40 animate-pulse" />
                        ))}
                    </div>
                )}

                {!loading && companies.length === 0 && (
                    <div className="mt-8 rounded-2xl border border-white/10 bg-navy-700/40 p-8 text-center">
                        <Building2 className="h-8 w-8 text-slate-500 mx-auto" />
                        <p className="mt-3 text-sm text-slate-300 font-medium">
                            Nessuna azienda ancora pubblicata al momento.
                        </p>
                        <Link
                            to="/registrati?type=company"
                            className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-white transition-colors"
                        >
                            Registra la tua azienda <ArrowUpRight className="h-4 w-4" />
                        </Link>
                    </div>
                )}

                {!loading && companies.length > 0 && (
                    <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                        {companies.map((a) => (
                            <Link
                                key={a.id || a.nome}
                                to={a.id ? `/aziende/${a.id}` : "/aziende"}
                                data-testid={`home-azienda-card-${a.id || a.nome}`}
                                className="group flex flex-col justify-between rounded-2xl border border-white/10 bg-navy-700/60 p-5 hover:-translate-y-1 hover:border-brand/50 hover:shadow-xl hover:shadow-brand/10 transition-all duration-300"
                            >
                                <div>
                                    <div className="flex items-start gap-3.5">
                                        <AziendaAvatar
                                            nome={a.nome}
                                            logo={a.logo}
                                            foto={a.foto}
                                            verified={a.verified}
                                            size="h-12 w-12 text-base"
                                        />
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h3 className="font-display font-bold text-white text-base truncate group-hover:text-brand transition-colors">
                                                    {a.nome}
                                                </h3>
                                            </div>
                                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                                                <VerifiedBadge verified={a.verified} />
                                                {a.plan === "pro" && (
                                                    <span className="rounded-full bg-brand/15 px-2 py-0.5 text-[11px] font-bold text-brand uppercase tracking-wide">
                                                        PRO
                                                    </span>
                                                )}
                                                {a.rating > 0 && (
                                                    <span className="inline-flex items-center gap-1 text-brand-amber font-semibold">
                                                        <Star className="h-3.5 w-3.5 fill-current" />
                                                        {a.rating.toFixed(1)}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {a.descrizione && (
                                        <p className="mt-3 text-xs text-slate-300/90 line-clamp-2 leading-relaxed">
                                            {a.descrizione}
                                        </p>
                                    )}

                                    <div className="mt-3 flex flex-wrap gap-1.5">
                                        {(a.categorie.length > 0 ? a.categorie.slice(0, 2) : ["Servizi per la casa"]).map((cat) => (
                                            <span
                                                key={cat}
                                                className="rounded-full bg-brand/10 border border-brand/25 px-2.5 py-0.5 text-[11px] font-medium text-brand"
                                            >
                                                {cat}
                                            </span>
                                        ))}
                                        {a.sottocategorie.slice(0, 1).map((sub) => (
                                            <span
                                                key={sub}
                                                className="rounded-full bg-white/5 border border-white/10 px-2.5 py-0.5 text-[11px] text-slate-300"
                                            >
                                                {sub}
                                            </span>
                                        ))}
                                    </div>
                                </div>

                                <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
                                    <span className="inline-flex items-center gap-1 truncate">
                                        <MapPin className="h-3.5 w-3.5 text-brand shrink-0" />
                                        <span className="truncate">
                                            {a.zone.length > 0 ? a.zone.slice(0, 2).join(" · ") : a.indirizzo || "Italia"}
                                        </span>
                                    </span>
                                    <span className="font-semibold text-brand shrink-0 inline-flex items-center gap-1">
                                        Scheda <ArrowUpRight className="h-3.5 w-3.5" />
                                    </span>
                                </div>
                            </Link>
                        ))}
                    </div>
                )}
            </div>
        </section>
    );
}
