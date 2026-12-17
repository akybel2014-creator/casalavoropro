import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Menu, X, LogOut, LayoutDashboard } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import Logo from "@/components/Logo";
import LaunchBanner from "@/components/site/LaunchBanner";
import { useAuth, dashboardPathFor } from "@/context/AuthContext";

export const NAV_ITEMS = [
    { label: "Come funziona", to: "/#come-funziona", id: "header-nav-come-funziona" },
    { label: "Categorie", to: "/#categorie", id: "header-nav-categorie" },
    { label: "Aziende", to: "/aziende", id: "header-nav-aziende" },
    { label: "Noleggio Attrezzi", to: "/noleggio", id: "header-nav-noleggio" },
    { label: "Marketplace", to: "/marketplace", id: "header-nav-marketplace" },
    { label: "Per le aziende", to: "/#per-le-aziende", id: "header-nav-per-aziende" },
    { label: "100% Gratuito", to: "/gratuito", id: "header-nav-gratuito" },
    { label: "Contatti", to: "/#contatti", id: "header-nav-contatti" },
];

export function scrollToSection(hash) {
    const id = String(hash || "").replace(/^#/, "").trim();
    if (!id || typeof document === "undefined") return;
    window.dispatchEvent(new CustomEvent("clpro:scroll-to-section", { detail: { id } }));

    const tryScroll = (attemptsLeft) => {
        const targetEl = document.getElementById(id);
        if (targetEl) {
            if (window.__lenis) {
                window.__lenis.scrollTo(targetEl, { offset: -84 });
            } else {
                targetEl.scrollIntoView({ behavior: "smooth" });
            }
            return;
        }
        if (attemptsLeft > 0) {
            setTimeout(() => tryScroll(attemptsLeft - 1), 60);
        }
    };

    requestAnimationFrame(() => tryScroll(16));
}

export default function Header() {
    const [scrolled, setScrolled] = useState(false);
    const [open, setOpen] = useState(false);
    const [unread, setUnread] = useState(0);
    const { user, loading: authLoading, logout } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const navItems = NAV_ITEMS;

    useEffect(() => {
        if (authLoading || !user?.id) {
            setUnread(0);
            return undefined;
        }
        let alive = true;
        let intervalId = null;
        let lastFetchAt = 0;
        let consecutiveServerErrors = 0;
        const stopPolling = () => {
            if (intervalId) {
                clearInterval(intervalId);
                intervalId = null;
            }
        };
        const fetchCount = async ({ force = false } = {}) => {
            if (!alive) return;
            if (!force && typeof document !== "undefined" && document.visibilityState === "hidden") {
                return;
            }
            const now = Date.now();
            if (!force && now - lastFetchAt < 15000) return;
            lastFetchAt = now;
            try {
                const { data } = await api.get("/chat/unread-count");
                if (!alive) return;
                consecutiveServerErrors = 0;
                if (data?.authenticated === false) {
                    setUnread(0);
                    stopPolling();
                    return;
                }
                const nextTotal = Number(data?.total ?? 0);
                setUnread(Number.isFinite(nextTotal) && nextTotal >= 0 ? nextTotal : 0);
            } catch (err) {
                const status = Number(err?.response?.status || 0);
                if (status === 401 || status === 402 || status === 403 || status === 503) {
                    if (alive && (status === 401 || status === 403)) setUnread(0);
                    stopPolling();
                    return;
                }
                consecutiveServerErrors += 1;
                if (consecutiveServerErrors >= 2) {
                    stopPolling();
                }
            }
        };
        const onChatRead = () => fetchCount({ force: true });
        const onVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                fetchCount();
            }
        };
        fetchCount({ force: true });
        intervalId = setInterval(() => fetchCount(), 60000);
        window.addEventListener("chat-read", onChatRead);
        document.addEventListener("visibilitychange", onVisibilityChange);
        return () => {
            alive = false;
            stopPolling();
            window.removeEventListener("chat-read", onChatRead);
            document.removeEventListener("visibilitychange", onVisibilityChange);
        };
    }, [authLoading, user?.id]);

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
                            const isActive = !item.to.includes("#") && location.pathname === item.to;
                            return (
                                <a
                                    key={item.id}
                                    href={item.to}
                                    data-testid={item.id}
                                    onClick={(e) => onNavClick(e, item.to)}
                                    className={`px-2 2xl:px-2.5 py-2 text-[13px] 2xl:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                                        isActive
                                            ? "text-brand bg-brand/10"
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
                                    {user.role === "admin" ? "Area Admin" : user.role === "azienda" ? "Area Aziende" : "Area Privati"}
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
                    <nav className="flex flex-col">
                        {navItems.map((item) => (
                            <a
                                key={item.id}
                                href={item.to}
                                data-testid={`${item.id}-mobile`}
                                onClick={(e) => onNavClick(e, item.to)}
                                className="px-3 py-3 text-base font-medium text-slate-200 hover:text-white border-b border-white/5"
                            >
                                {item.label}
                            </a>
                        ))}
                    </nav>
                    <div className="mt-4 flex gap-3">
                        {user ? (
                            <>
                                <Button
                                    className="flex-1 rounded-full bg-brand hover:bg-brand-dark text-white"
                                    data-testid="header-dashboard-button-mobile"
                                    onClick={() => navigate(dashboardPathFor(user.role))}
                                >
                                    {user.role === "admin" ? "Area Admin" : user.role === "azienda" ? "Area Aziende" : "Area Privati"}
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
