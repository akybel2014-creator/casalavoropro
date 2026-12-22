import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Menu, X, LogOut, LayoutDashboard, ChevronDown } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import Logo from "@/components/Logo";
import LaunchBanner from "@/components/site/LaunchBanner";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { useAuth, dashboardPathFor } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";

export const NAV_ITEMS = [
    { key: "howItWorks", to: "/#come-funziona", id: "header-nav-come-funziona", primary: true },
    { key: "categories", to: "/#categorie", id: "header-nav-categorie", primary: true },
    { key: "companies", to: "/aziende", id: "header-nav-aziende", primary: true },
    { key: "rental", to: "/noleggio", id: "header-nav-noleggio", primary: true },
    { key: "marketplace", to: "/marketplace", id: "header-nav-marketplace", primary: true },
    { key: "forCompanies", to: "/#per-le-aziende", id: "header-nav-per-aziende", primary: false },
    { key: "free", to: "/gratuito", id: "header-nav-gratuito", primary: false },
    { key: "contact", to: "/#contatti", id: "header-nav-contatti", primary: false },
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
    const [moreOpen, setMoreOpen] = useState(false);
    const [unread, setUnread] = useState(0);
    const moreMenuRef = useRef(null);
    const { user, loading: authLoading, logout } = useAuth();
    const { t, strippedPath, localizePath } = useLanguage();
    const navigate = useNavigate();
    const location = useLocation();

    const navItems = NAV_ITEMS;
    const primaryNavItems = navItems.filter((item) => item.primary);
    const secondaryNavItems = navItems.filter((item) => !item.primary);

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
        setMoreOpen(false);
    }, [location.pathname]);

    useEffect(() => {
        if (!moreOpen) return undefined;
        const onOutsideClick = (e) => {
            if (moreMenuRef.current && !moreMenuRef.current.contains(e.target)) {
                setMoreOpen(false);
            }
        };
        const onEscape = (e) => {
            if (e.key === "Escape") setMoreOpen(false);
        };
        document.addEventListener("mousedown", onOutsideClick);
        document.addEventListener("keydown", onEscape);
        return () => {
            document.removeEventListener("mousedown", onOutsideClick);
            document.removeEventListener("keydown", onEscape);
        };
    }, [moreOpen]);

    const onNavClick = (e, to) => {
        e.preventDefault();
        setOpen(false);
        setMoreOpen(false);
        if (to.includes("#")) {
            const hash = to.split("#")[1];
            if (strippedPath !== "/") {
                navigate(localizePath("/"));
                setTimeout(() => scrollToSection(`#${hash}`), 450);
            } else {
                scrollToSection(`#${hash}`);
            }
        } else {
            navigate(localizePath(to));
        }
    };

    const hasActiveSecondary = secondaryNavItems.some(
        (item) => !item.to.includes("#") && strippedPath === item.to
    );

    return (
        <header
            className={`fixed top-0 inset-x-0 z-50 overflow-x-clip transition-all duration-300 border-b ${
                scrolled
                    ? "bg-navy/85 backdrop-blur-xl border-white/10 shadow-2xl"
                    : "bg-navy/40 backdrop-blur-md border-white/5"
            }`}
        >
            <LaunchBanner />
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex items-center justify-between h-16 sm:h-[72px] gap-3">
                    <div className="flex items-center gap-3 2xl:gap-4 min-w-0">
                        <Link to={localizePath("/")} data-testid="header-logo" className="shrink-0 whitespace-nowrap">
                            <Logo />
                        </Link>

                        <nav className="hidden xl:flex items-center gap-1.5 2xl:gap-3 min-w-0">
                            {primaryNavItems.map((item) => {
                                const isActive = !item.to.includes("#") && strippedPath === item.to;
                                const label = t.nav[item.key];
                                const href = localizePath(item.to);
                                return (
                                    <a
                                        key={item.id}
                                        href={href}
                                        data-testid={item.id}
                                        onClick={(e) => onNavClick(e, item.to)}
                                        className={`px-1.5 2xl:px-2 py-1.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                                            isActive
                                                ? "text-brand bg-brand/10"
                                                : "text-slate-300 hover:text-white hover:bg-white/5"
                                        }`}
                                    >
                                        {label}
                                    </a>
                                );
                            })}

                            <div className="relative shrink-0" ref={moreMenuRef}>
                                <button
                                    type="button"
                                    aria-expanded={moreOpen}
                                    aria-haspopup="menu"
                                    data-testid="header-nav-more-toggle"
                                    onClick={() => setMoreOpen((prev) => !prev)}
                                    className={`inline-flex items-center gap-1 px-1.5 2xl:px-2 py-1.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                                        hasActiveSecondary || moreOpen
                                            ? "text-brand bg-brand/10"
                                            : "text-slate-300 hover:text-white hover:bg-white/5"
                                    }`}
                                >
                                    {t.nav.more}
                                    <ChevronDown
                                        className={`h-3.5 w-3.5 transition-transform ${moreOpen ? "rotate-180" : ""}`}
                                        aria-hidden="true"
                                    />
                                </button>

                                {moreOpen && (
                                    <div
                                        role="menu"
                                        data-testid="header-nav-more-menu"
                                        className="absolute left-0 mt-2 w-52 rounded-xl border border-white/10 bg-navy/95 backdrop-blur-xl shadow-2xl py-1.5 z-50"
                                    >
                                        {secondaryNavItems.map((item) => {
                                            const isActive = !item.to.includes("#") && strippedPath === item.to;
                                            return (
                                                <a
                                                    key={item.id}
                                                    role="menuitem"
                                                    href={localizePath(item.to)}
                                                    data-testid={item.id}
                                                    onClick={(e) => onNavClick(e, item.to)}
                                                    className={`block px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                                                        isActive
                                                            ? "text-brand bg-brand/10"
                                                            : "text-slate-300 hover:text-white hover:bg-white/5"
                                                    }`}
                                                >
                                                    {t.nav[item.key]}
                                                </a>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </nav>
                    </div>

                    <div className="hidden xl:flex items-center gap-1.5 2xl:gap-2 shrink-0">
                        <LanguageSwitcher compact testId="header-language-switcher" />
                        {user ? (
                            <>
                                <Button
                                    data-testid="header-dashboard-button"
                                    variant="ghost"
                                    className="text-slate-200 hover:text-white hover:bg-white/10 whitespace-nowrap px-3"
                                    onClick={() => navigate(localizePath(dashboardPathFor(user.role)))}
                                >
                                    <LayoutDashboard className="h-4 w-4 mr-1.5 shrink-0" />
                                    {user.role === "admin"
                                        ? t.auth.dashboardAdmin
                                        : user.role === "azienda"
                                          ? t.auth.dashboardCompany
                                          : t.auth.dashboardPrivate}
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
                                    aria-label={t.auth.logout}
                                    className="text-slate-400 hover:text-brand hover:bg-white/10 shrink-0"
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
                                    className="text-slate-200 hover:text-white hover:bg-white/10 whitespace-nowrap px-3 text-sm"
                                    onClick={() => navigate(localizePath("/login"))}
                                >
                                    {t.auth.login}
                                </Button>
                                <Button
                                    data-testid="header-register-button"
                                    className="bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white shadow-lg shadow-orange-500/25 rounded-full px-4 text-sm whitespace-nowrap shrink-0"
                                    onClick={() => navigate(localizePath("/registrati"))}
                                >
                                    {t.auth.register}
                                </Button>
                            </>
                        )}
                    </div>

                    <div className="xl:hidden flex items-center gap-2 shrink-0">
                        <LanguageSwitcher compact testId="header-language-switcher-mobile" />
                        <button
                            data-testid="header-mobile-toggle"
                            className="p-2 text-slate-200 rounded-lg hover:bg-white/10"
                            aria-label={t.auth.openMenu}
                            onClick={() => setOpen((v) => !v)}
                        >
                            {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
                        </button>
                    </div>
                </div>
            </div>

            {open && (
                <div className="xl:hidden relative z-50 border-t border-white/10 bg-navy/95 backdrop-blur-xl px-4 pb-6 pt-3">
                    <nav className="flex flex-col">
                        {navItems.map((item) => (
                            <a
                                key={item.id}
                                href={localizePath(item.to)}
                                data-testid={`${item.id}-mobile`}
                                onClick={(e) => onNavClick(e, item.to)}
                                className="px-3 py-3 text-base font-medium text-slate-200 hover:text-white border-b border-white/5"
                            >
                                {t.nav[item.key]}
                            </a>
                        ))}
                    </nav>
                    <div className="mt-4 flex gap-3">
                        {user ? (
                            <>
                                <Button
                                    className="flex-1 rounded-full bg-brand hover:bg-brand-dark text-white"
                                    data-testid="header-dashboard-button-mobile"
                                    onClick={() => navigate(localizePath(dashboardPathFor(user.role)))}
                                >
                                    {user.role === "admin"
                                        ? t.auth.dashboardAdmin
                                        : user.role === "azienda"
                                          ? t.auth.dashboardCompany
                                          : t.auth.dashboardPrivate}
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
                                    <LogOut className="h-4 w-4 mr-2" /> {t.auth.logout}
                                </Button>
                            </>
                        ) : (
                            <>
                                <Button variant="outline" className="flex-1 rounded-full border-white/20 text-white hover:bg-white/10" onClick={() => navigate(localizePath("/login"))}>
                                    {t.auth.login}
                                </Button>
                                <Button className="flex-1 rounded-full bg-brand hover:bg-brand-dark text-white" onClick={() => navigate(localizePath("/registrati"))}>
                                    {t.auth.register}
                                </Button>
                            </>
                        )}
                    </div>
                </div>
            )}
        </header>
    );
}
