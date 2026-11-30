import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Menu, X, LogOut, LayoutDashboard, FolderKanban } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import Logo from "@/components/Logo";
import LaunchBanner from "@/components/site/LaunchBanner";
import { useAuth, dashboardPathFor } from "@/context/AuthContext";
import { GESTIONALE_TARGET_URL, isExternalGestionaleUrl } from "@/lib/gestionaleLink";

export const NAV_ITEMS = [
    { label: "Come funziona", to: "/#come-funziona", id: "header-nav-come-funziona" },
    { label: "Categorie", to: "/#categorie", id: "header-nav-categorie" },
    { label: "Noleggio Attrezzi", to: "/noleggio", id: "header-nav-noleggio" },
    { label: "Marketplace", to: "/mercatino", id: "header-nav-mercatino" },
    { label: "Aziende", to: "/aziende", id: "header-nav-aziende" },
    { label: "Gestionale Preventivi", to: GESTIONALE_TARGET_URL, id: "header-nav-gestionale" },
    { label: "Per le aziende", to: "/#per-le-aziende", id: "header-nav-per-aziende" },
    { label: "Prezzi", to: "/prezzi", id: "header-nav-prezzi" },
    { label: "Contatti", to: "/#contatti", id: "header-nav-contatti" },
];

// Mostrata solo dopo l'iscrizione (privati e aziende): l'analisi bolletta vive nell'area riservata.
const ANALISI_ITEM = { label: "Analisi Energetica", to: "/analisi-energetica", id: "header-nav-analisi" };

export function scrollToSection(hash) {
    const id = hash.replace(/^#/, "");
    if (!id) return;
    if (window.__lenis) window.__lenis.scrollTo(`#${id}`, { offset: -84 });
    else document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
}

export default function Header() {
    const [scrolled, setScrolled] = useState(false);
    const [open, setOpen] = useState(false);
    const [unread, setUnread] = useState(0);
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const externalGestionale = isExternalGestionaleUrl(GESTIONALE_TARGET_URL);

    // L'analisi energetica compare nel menu solo per privati/aziende loggati (dopo l'iscrizione).
    const navItems = user
        ? [...NAV_ITEMS.slice(0, 4), ANALISI_ITEM, ...NAV_ITEMS.slice(4)]
        : NAV_ITEMS;

    useEffect(() => {
        if (!user) {
            setUnread(0);
            return undefined;
        }
        let alive = true;
        const fetchCount = async () => {
            try {
                const { data } = await api.get("/chat/unread-count");
                if (alive) setUnread(data.total);
            } catch {
                /* silenzioso: il poll riprova */
            }
        };
        fetchCount();
        const t = setInterval(fetchCount, 20000);
        window.addEventListener("chat-read", fetchCount);
        return () => {
            alive = false;
            clearInterval(t);
            window.removeEventListener("chat-read", fetchCount);
        };
    }, [user]);

    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 24);
        onScroll();
        window.addEventListener("scroll", onScroll, { passive: true });
        return () => window.removeEventListener("scroll", onScroll);
    }, []);

    useEffect(() => {
        setOpen(false);
    }, [location.pathname]);

    const onNavClick = (e, to) => {
        if (isExternalGestionaleUrl(to)) {
            setOpen(false);
            return;
        }
        e.preventDefault();
        setOpen(false);
        if (to.includes("#")) {
            const hash = to.split("#")[1];
            if (location.pathname !== "/") {
                navigate("/");
                setTimeout(() => scrollToSection(`#${hash}`), 450);
            } else {
                scrollToSection(`#${hash}`);
            }
        } else {
            navigate(to);
        }
    };

    return (
        <header
            className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 border-b ${
                scrolled
                    ? "bg-navy/85 backdrop-blur-xl border-white/10 shadow-2xl"
                    : "bg-navy/40 backdrop-blur-md border-white/5"
            }`}
        >
            <LaunchBanner />
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex items-center justify-between h-16 sm:h-[72px] gap-2">
                    <Link to="/" data-testid="header-logo" className="shrink-0">
                        <Logo />
                    </Link>

                    <nav className="hidden xl:flex items-center gap-0.5">
                        {navItems.map((item) => {
                            const external = isExternalGestionaleUrl(item.to);
                            const isGestionale = item.id === "header-nav-gestionale";
                            const isActive = !external && !item.to.includes("#") && location.pathname === item.to;
                            return (
                                <a
                                    key={item.id}
                                    href={item.to}
                                    target={external ? "_blank" : undefined}
                                    rel={external ? "noopener noreferrer" : undefined}
                                    data-testid={item.id}
                                    onClick={(e) => onNavClick(e, item.to)}
                                    className={`px-2 2xl:px-2.5 py-2 text-[13px] 2xl:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                                        isActive
                                            ? "text-brand bg-brand/10"
                                            : isGestionale
                                              ? "text-brand hover:text-white hover:bg-brand/15 font-semibold"
                                              : "text-slate-300 hover:text-white hover:bg-white/5"
                                    }`}
                                >
                                    {item.label}
                                </a>
                            );
                        })}
                    </nav>

                    <div className="hidden xl:flex items-center gap-2 shrink-0">
                        {user ? (
                            <>
                                <Button
                                    data-testid="header-dashboard-button"
                                    variant="ghost"
                                    className="text-slate-200 hover:text-white hover:bg-white/10"
                                    onClick={() => navigate(dashboardPathFor(user.role))}
                                >
                                    <LayoutDashboard className="h-4 w-4 mr-2" />
                                    {user.role === "azienda" ? "Area Aziende" : "Area Privati"}
                                    {unread > 0 && (
                                        <span data-testid="unread-badge-header" className="ml-1 inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 rounded-full bg-brand text-white text-[11px] font-bold">
                                            {unread}
                                        </span>
                                    )}
                                </Button>
                                <Button
                                    data-testid="header-logout-button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label="Esci"
                                    className="text-slate-400 hover:text-brand hover:bg-white/10"
                                    onClick={() => logout()}
                                >
                                    <LogOut className="h-4 w-4" />
                                </Button>
                            </>
                        ) : (
                            <>
                                <Button
                                    data-testid="header-login-button"
                                    variant="ghost"
                                    className="text-slate-200 hover:text-white hover:bg-white/10"
                                    onClick={() => navigate("/login")}
                                >
                                    Accedi
                                </Button>
                                <Button
                                    data-testid="header-register-button"
                                    className="bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white shadow-lg shadow-orange-500/25 rounded-full px-5"
                                    onClick={() => navigate("/registrati")}
                                >
                                    Registrati
                                </Button>
                            </>
                        )}
                    </div>

                    <div className="xl:hidden flex items-center gap-2 shrink-0">
                        {externalGestionale ? (
                            <a
                                href={GESTIONALE_TARGET_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-testid="header-gestionale-compact"
                                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-brand/50 bg-brand/10 px-3.5 py-1.5 text-xs font-semibold text-brand hover:bg-brand hover:text-white transition-colors whitespace-nowrap"
                            >
                                <FolderKanban className="h-3.5 w-3.5" />
                                Gestionale Preventivi
                            </a>
                        ) : (
                            <Link
                                to={GESTIONALE_TARGET_URL}
                                data-testid="header-gestionale-compact"
                                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-brand/50 bg-brand/10 px-3.5 py-1.5 text-xs font-semibold text-brand hover:bg-brand hover:text-white transition-colors whitespace-nowrap"
                            >
                                <FolderKanban className="h-3.5 w-3.5" />
                                Gestionale Preventivi
                            </Link>
                        )}
                        <button
                            data-testid="header-mobile-toggle"
                            className="p-2 text-slate-200 rounded-lg hover:bg-white/10"
                            aria-label="Apri menu"
                            onClick={() => setOpen((v) => !v)}
                        >
                            {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
                        </button>
                    </div>
                </div>
            </div>

            {open && (
                <div className="xl:hidden border-t border-white/10 bg-navy/95 backdrop-blur-xl px-4 pb-6 pt-3">
                    {externalGestionale ? (
                        <a
                            href={GESTIONALE_TARGET_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            data-testid="header-gestionale-mobile-cta"
                            onClick={() => setOpen(false)}
                            className="mb-3 flex w-full items-center justify-center gap-2 rounded-full border border-brand/60 bg-brand/15 px-4 py-2.5 text-sm font-bold text-brand hover:bg-brand hover:text-white transition-colors"
                        >
                            <FolderKanban className="h-4 w-4" />
                            Gestionale Preventivi
                        </a>
                    ) : (
                        <Link
                            to={GESTIONALE_TARGET_URL}
                            data-testid="header-gestionale-mobile-cta"
                            onClick={() => setOpen(false)}
                            className="mb-3 flex w-full items-center justify-center gap-2 rounded-full border border-brand/60 bg-brand/15 px-4 py-2.5 text-sm font-bold text-brand hover:bg-brand hover:text-white transition-colors"
                        >
                            <FolderKanban className="h-4 w-4" />
                            Gestionale Preventivi
                        </Link>
                    )}

                    <nav className="flex flex-col">
                        {navItems.map((item) => {
                            const external = isExternalGestionaleUrl(item.to);
                            return (
                                <a
                                    key={item.id}
                                    href={item.to}
                                    target={external ? "_blank" : undefined}
                                    rel={external ? "noopener noreferrer" : undefined}
                                    data-testid={`${item.id}-mobile`}
                                    onClick={(e) => onNavClick(e, item.to)}
                                    className="px-3 py-3 text-base font-medium text-slate-200 hover:text-white border-b border-white/5"
                                >
                                    {item.label}
                                </a>
                            );
                        })}
                    </nav>
                    <div className="mt-4 flex gap-3">
                        {user ? (
                            <>
                                <Button
                                    className="flex-1 rounded-full bg-brand hover:bg-brand-dark text-white"
                                    data-testid="header-dashboard-button-mobile"
                                    onClick={() => navigate(dashboardPathFor(user.role))}
                                >
                                    {user.role === "azienda" ? "Area Aziende" : "Area Privati"}
                                    {unread > 0 && (
                                        <span data-testid="unread-badge-header-mobile" className="ml-1 inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 rounded-full bg-white/20 text-white text-[11px] font-bold">
                                            {unread}
                                        </span>
                                    )}
                                </Button>
                                <Button
                                    variant="outline"
                                    data-testid="header-logout-button-mobile"
                                    className="rounded-full border-white/20 text-white hover:bg-white/10 px-5"
                                    onClick={() => logout()}
                                >
                                    <LogOut className="h-4 w-4 mr-2" /> Esci
                                </Button>
                            </>
                        ) : (
                            <>
                                <Button variant="outline" className="flex-1 rounded-full border-white/20 text-white hover:bg-white/10" onClick={() => navigate("/login")}>
                                    Accedi
                                </Button>
                                <Button className="flex-1 rounded-full bg-brand hover:bg-brand-dark text-white" onClick={() => navigate("/registrati")}>
                                    Registrati
                                </Button>
                            </>
                        )}
                    </div>
                </div>
            )}
        </header>
    );
}
