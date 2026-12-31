import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Menu, X, LogOut, LayoutDashboard } from "lucide-react";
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
                window.__lenis.scrollTo(targetEl, { offset: -144 });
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
    const [myShop, setMyShop] = useState(null);
    const { user, loading: authLoading, logout } = useAuth();
    const { t, strippedPath, localizePath } = useLanguage();
    const navigate = useNavigate();
    const location = useLocation();

    const navItems = NAV_ITEMS;
    const primaryNavItems = navItems.filter((item) => item.primary);
    const secondaryNavItems = navItems.filter((item) => !item.primary && item.key !== "free");

    const hasActiveShop = Boolean(myShop?.slug && myShop?.attivo !== false);
    const shopManagePath = user?.role === "privato" ? "/area-privato?tab=vendo" : "/il-mio-negozio";
    const shopPrimaryTo = !user
        ? `/login?next=${encodeURIComponent("/il-mio-negozio")}`
        : hasActiveShop
          ? `/negozio/${encodeURIComponent(String(myShop.slug))}`
          : shopManagePath;
    const shopPrimaryLabel = hasActiveShop
        ? t.shopManager?.myShopTitle || t.nav.openShop
        : t.nav.openShop;
    const shopPrimaryActive = hasActiveShop
        ? strippedPath === `/negozio/${myShop.slug}`
        : strippedPath === "/il-mio-negozio" ||
          (strippedPath === "/area-privato" && location.search.includes("tab=vendo"));
    const shopManageActive =
        strippedPath === "/il-mio-negozio" ||
        (strippedPath === "/area-privato" && location.search.includes("tab=vendo"));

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
        if (authLoading || !user?.id || !["privato", "azienda", "admin"].includes(user.role)) {
            setMyShop(null);
            return undefined;
        }
        let alive = true;
        api.get("/negozio/me", { params: { _t: Date.now() } })
            .then(({ data }) => {
                if (!alive) return;
                setMyShop(data?.negozio || null);
            })
            .catch(() => {
                if (alive) setMyShop(null);
            });

        const handleShopUpdated = (event) => {
            if (!alive) return;
            if (event?.detail && Object.prototype.hasOwnProperty.call(event.detail, "negozio")) {
                setMyShop(event.detail.negozio || null);
            }
        };
        window.addEventListener("clpro:negozio-updated", handleShopUpdated);
        return () => {
            alive = false;
            window.removeEventListener("clpro:negozio-updated", handleShopUpdated);
        };
    }, [authLoading, user?.id, user?.role]);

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

    return (
        <header
            className={`fixed top-0 inset-x-0 z-50 overflow-x-clip transition-all duration-300 border-b ${
                open
                    ? "bg-navy border-white/15 shadow-2xl"
                    : scrolled
                      ? "bg-navy/90 backdrop-blur-xl border-white/10 shadow-2xl"
                      : "bg-navy/75 backdrop-blur-md border-white/10"
            }`}
        >
            <LaunchBanner />
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex items-center justify-between h-16 sm:h-[72px] gap-3">
                    <div className="flex items-center gap-3 2xl:gap-4 min-w-0">
                        <Link to={localizePath("/")} data-testid="header-logo" className="shrink-0 whitespace-nowrap">
                            <Logo />
                        </Link>

                        <nav className="hidden xl:flex items-center gap-1 2xl:gap-2.5 min-w-0">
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
                                        className={`px-2 py-1.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/70 ${
                                            isActive
                                                ? "text-brand bg-brand/15"
                                                : "text-slate-200 hover:text-white hover:bg-white/10 active:bg-brand/15 active:text-brand"
                                        }`}
                                    >
                                        {label}
                                    </a>
                                );
                            })}
                        </nav>
                    </div>

                    <div className="hidden xl:flex items-center gap-1.5 2xl:gap-2 shrink-0">
                        <Link
                            to={localizePath("/gratuito")}
                            data-testid="header-free-badge"
                            className="inline-flex items-center rounded-full border border-brand/50 bg-brand/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-brand hover:bg-brand/25 active:bg-brand/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand transition-colors whitespace-nowrap shrink-0"
                        >
                            100% GRATUITO
                        </Link>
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
                        <Link
                            to={localizePath("/gratuito")}
                            data-testid="header-free-badge-tablet"
                            className="hidden sm:inline-flex items-center rounded-full border border-brand/50 bg-brand/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-brand hover:bg-brand/25 active:bg-brand/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand transition-colors whitespace-nowrap shrink-0"
                        >
                            100% GRATUITO
                        </Link>
                        <LanguageSwitcher compact testId="header-language-switcher-mobile" />
                        <button
                            type="button"
                            data-testid="header-mobile-toggle"
                            aria-expanded={open}
                            aria-controls="header-mobile-drawer"
                            aria-label={t.auth.openMenu}
                            onClick={() => setOpen((v) => !v)}
                            className={`p-2 rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                                open
                                    ? "border-brand/60 bg-brand/15 text-brand"
                                    : "border-white/15 bg-navy-700 text-slate-100 hover:bg-white/10 hover:text-white hover:border-brand/50 active:bg-brand/15 active:text-brand"
                            }`}
                        >
                            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                        </button>
                    </div>
                </div>
            </div>

            <div className={`border-t border-white/10 ${open ? "bg-navy-700/80" : "bg-navy-700/50"}`}>
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex items-start sm:items-center justify-between xl:justify-start gap-2 sm:gap-3 2xl:gap-4 min-w-0">
                        <div
                            className="hidden xl:block shrink-0 invisible select-none pointer-events-none h-0 overflow-hidden"
                            aria-hidden="true"
                        >
                            <Logo />
                        </div>
                        <nav
                            aria-label="Navigazione secondaria"
                            data-testid="header-secondary-nav"
                            className="flex flex-wrap items-center gap-x-1 2xl:gap-x-2.5 gap-y-0.5 sm:gap-y-1 py-1.5 min-w-0"
                        >
                            {secondaryNavItems.map((item) => {
                                const isActive = !item.to.includes("#") && strippedPath === item.to;
                                return (
                                    <a
                                        key={item.id}
                                        href={localizePath(item.to)}
                                        data-testid={item.id}
                                        onClick={(e) => onNavClick(e, item.to)}
                                        className={`px-1.5 sm:px-2 py-1 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/70 ${
                                            isActive
                                                ? "text-brand bg-brand/15"
                                                : "text-slate-200 hover:text-white hover:bg-white/10 active:bg-brand/15 active:text-brand"
                                        }`}
                                    >
                                        {t.nav[item.key]}
                                    </a>
                                );
                            })}
                            <a
                                href={localizePath(shopPrimaryTo)}
                                data-testid="header-nav-apri-negozio"
                                onClick={(e) => onNavClick(e, shopPrimaryTo)}
                                className={`px-1.5 sm:px-2 py-1 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/70 ${
                                    shopPrimaryActive
                                        ? "text-brand bg-brand/15"
                                        : "text-brand hover:text-white hover:bg-brand/20 active:bg-brand/25"
                                }`}
                            >
                                {shopPrimaryLabel}
                            </a>
                            {hasActiveShop && (
                                <a
                                    href={localizePath(shopManagePath)}
                                    data-testid="header-nav-gestisci-negozio"
                                    onClick={(e) => onNavClick(e, shopManagePath)}
                                    className={`px-1.5 sm:px-2 py-1 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/70 ${
                                        shopManageActive
                                            ? "text-brand bg-brand/15"
                                            : "text-slate-300 hover:text-white hover:bg-white/10 active:bg-brand/15 active:text-brand"
                                    }`}
                                >
                                    {t.nav.manageShop}
                                </a>
                            )}
                        </nav>
                        <Link
                            to={localizePath("/gratuito")}
                            data-testid="header-free-badge-mobile"
                            className="sm:hidden mt-1.5 inline-flex items-center rounded-full border border-brand/50 bg-brand/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand hover:bg-brand/25 active:bg-brand/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand transition-colors whitespace-nowrap shrink-0"
                        >
                            100% GRATUITO
                        </Link>
                    </div>
                </div>
            </div>

            {open && (
                <div
                    id="header-mobile-drawer"
                    data-testid="header-mobile-drawer"
                    className="xl:hidden relative z-50 border-t border-white/15 bg-navy text-slate-100 shadow-2xl px-4 pb-6 pt-3 max-h-[calc(100dvh-132px)] overflow-y-auto overscroll-contain"
                >
                    <nav aria-label="Menu mobile" className="flex flex-col gap-0.5">
                        {navItems.map((item) => {
                            const isActive = !item.to.includes("#") && strippedPath === item.to;
                            return (
                                <a
                                    key={item.id}
                                    href={localizePath(item.to)}
                                    data-testid={`${item.id}-mobile`}
                                    onClick={(e) => onNavClick(e, item.to)}
                                    className={`px-3 py-3 text-base font-medium rounded-lg border-b border-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                                        isActive
                                            ? "bg-brand/15 text-brand border-l-2 border-l-brand border-b-white/10"
                                            : "text-slate-100 hover:bg-white/10 hover:text-white active:bg-brand/15 active:text-brand"
                                    }`}
                                >
                                    {t.nav[item.key]}
                                </a>
                            );
                        })}
                        <a
                            href={localizePath(shopPrimaryTo)}
                            data-testid="header-nav-apri-negozio-mobile"
                            onClick={(e) => onNavClick(e, shopPrimaryTo)}
                            className={`px-3 py-3 text-base font-semibold rounded-lg border-b border-white/10 last:border-b-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                                shopPrimaryActive
                                    ? "bg-brand/15 text-brand border-l-2 border-l-brand border-b-white/10"
                                    : "text-brand hover:bg-brand/15 hover:text-white active:bg-brand/25"
                            }`}
                        >
                            {shopPrimaryLabel}
                        </a>
                        {hasActiveShop && (
                            <a
                                href={localizePath(shopManagePath)}
                                data-testid="header-nav-gestisci-negozio-mobile"
                                onClick={(e) => onNavClick(e, shopManagePath)}
                                className={`px-3 py-3 text-base font-medium rounded-lg border-b border-white/10 last:border-b-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                                    shopManageActive
                                        ? "bg-brand/15 text-brand border-l-2 border-l-brand border-b-white/10"
                                        : "text-slate-200 hover:bg-white/10 hover:text-white active:bg-brand/15 active:text-brand"
                                }`}
                            >
                                {t.nav.manageShop}
                            </a>
                        )}
                    </nav>
                    <div className="mt-4 pt-4 border-t border-white/10 flex gap-3">
                        {user ? (
                            <>
                                <Button
                                    className="flex-1 rounded-full bg-gradient-to-r from-brand-dark via-brand to-brand-amber hover:brightness-110 active:brightness-95 text-white font-semibold shadow-lg shadow-brand/25 focus-visible:ring-2 focus-visible:ring-brand"
                                    data-testid="header-dashboard-button-mobile"
                                    onClick={() => {
                                        setOpen(false);
                                        navigate(localizePath(dashboardPathFor(user.role)));
                                    }}
                                >
                                    {user.role === "admin"
                                        ? t.auth.dashboardAdmin
                                        : user.role === "azienda"
                                          ? t.auth.dashboardCompany
                                          : t.auth.dashboardPrivate}
                                    {unread > 0 && (
                                        <span data-testid="unread-badge-header-mobile" className="ml-1 inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 rounded-full bg-navy text-white border border-white/25 text-[11px] font-bold">
                                            {unread}
                                        </span>
                                    )}
                                </Button>
                                <Button
                                    variant="outline"
                                    data-testid="header-logout-button-mobile"
                                    className="rounded-full border-white/25 bg-navy-700 text-slate-100 hover:bg-white/10 hover:text-white hover:border-white/40 active:bg-white/15 focus-visible:ring-2 focus-visible:ring-brand px-5"
                                    onClick={() => {
                                        setOpen(false);
                                        logout();
                                    }}
                                >
                                    <LogOut className="h-4 w-4 mr-2" /> {t.auth.logout}
                                </Button>
                            </>
                        ) : (
                            <>
                                <Button
                                    variant="outline"
                                    data-testid="header-login-button-mobile"
                                    className="flex-1 rounded-full border-white/25 bg-navy-700 text-slate-100 hover:bg-white/10 hover:text-white hover:border-white/40 active:bg-white/15 focus-visible:ring-2 focus-visible:ring-brand"
                                    onClick={() => {
                                        setOpen(false);
                                        navigate(localizePath("/login"));
                                    }}
                                >
                                    {t.auth.login}
                                </Button>
                                <Button
                                    data-testid="header-register-button-mobile"
                                    className="flex-1 rounded-full bg-gradient-to-r from-brand-dark via-brand to-brand-amber hover:brightness-110 active:brightness-95 text-white font-semibold shadow-lg shadow-brand/25 focus-visible:ring-2 focus-visible:ring-brand"
                                    onClick={() => {
                                        setOpen(false);
                                        navigate(localizePath("/registrati"));
                                    }}
                                >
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
