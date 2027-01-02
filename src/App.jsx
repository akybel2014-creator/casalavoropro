import { Component, useEffect, useState, lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Outlet, Navigate, Link, useLocation } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, useAuth, dashboardPathFor } from "@/context/AuthContext";
import { LanguageProvider, useLanguage } from "@/context/LanguageContext";
import { PREFIX_LANGS } from "@/lib/i18n";
import Header, { scrollToSection } from "@/components/site/Header";
import SeoManager from "@/components/SeoManager";
import Home from "@/pages/Home";

const isShopPopupEnabled =
    String(import.meta.env.VITE_ENABLE_SHOP_POPUP || "").trim().toLowerCase() === "true";

// Componenti non necessari al primo paint della hero: caricati on-demand.
const Footer = lazy(() => import("@/components/site/Footer"));
const CookieBanner = lazy(() => import("@/components/CookieBanner"));
const FreeShopPopup = lazy(() => import("@/components/FreeShopPopup"));
const PaymentSuccess = lazy(() =>
    import("@/pages/PaymentResult").then((m) => ({ default: m.PaymentSuccess }))
);
const PaymentCancel = lazy(() =>
    import("@/pages/PaymentResult").then((m) => ({ default: m.PaymentCancel }))
);

// Route in code-splitting: caricate on-demand per alleggerire il bundle iniziale (JS inutilizzato in home).
const Aziende = lazy(() => import("@/pages/Aziende"));
const Categorie = lazy(() => import("@/pages/Categorie"));
const AziendaDettaglio = lazy(() => import("@/pages/AziendaDettaglio"));
const Annunci = lazy(() => import("@/pages/Annunci"));
const Prezzi = lazy(() => import("@/pages/Prezzi"));
const AnnuncioDettaglio = lazy(() => import("@/pages/AnnuncioDettaglio"));
const Login = lazy(() => import("@/pages/Login"));
const Registrati = lazy(() => import("@/pages/Registrati"));
const NuovaRichiesta = lazy(() => import("@/pages/NuovaRichiesta"));
const DashboardPrivato = lazy(() => import("@/pages/DashboardPrivato"));
const DashboardAzienda = lazy(() => import("@/pages/DashboardAzienda"));
const ResetPassword = lazy(() => import("@/pages/ResetPassword"));
const CambiaPassword = lazy(() => import("@/pages/CambiaPassword"));
const ImpostaPassword = lazy(() => import("@/pages/ImpostaPassword"));
const ReportPubblico = lazy(() => import("@/pages/ReportPubblico"));
const PrivacyPolicy = lazy(() => import("@/pages/PrivacyPolicy"));
const TerminiServizio = lazy(() => import("@/pages/TerminiServizio"));
const CookiePolicy = lazy(() => import("@/pages/CookiePolicy"));
const DirittiGdpr = lazy(() => import("@/pages/DirittiGdpr"));
const Blog = lazy(() => import("@/pages/Blog"));
const BlogNoleggioAttrezzature = lazy(() => import("@/pages/BlogNoleggioAttrezzature"));
const Ristrutturazioni = lazy(() => import("@/pages/Ristrutturazioni"));
const RecensioneAzienda = lazy(() => import("@/pages/RecensioneAzienda"));
const RecensionePiattaforma = lazy(() => import("@/pages/RecensionePiattaforma"));
const NegozioPubblico = lazy(() => import("@/pages/NegozioPubblico"));
const IlMioNegozio = lazy(() => import("@/pages/IlMioNegozio"));
const AdminImport = lazy(() => import("@/pages/AdminImport"));

class ErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { error: null };
    }

    static getDerivedStateFromError(error) {
        return { error };
    }

    render() {
        if (this.state.error) {
            return (
                <div className="min-h-screen bg-navy flex items-center justify-center p-8 text-center">
                    <div>
                        <h1 className="font-display font-black text-2xl text-white">Qualcosa è andato storto</h1>
                        <p className="mt-2 text-slate-400 text-sm">Ricarica la pagina per continuare.</p>
                    </div>
                </div>
            );
        }
        return this.props.children;
    }
}

function ScrollToTop() {
    const { pathname, hash } = useLocation();
    useEffect(() => {
        if (hash) {
            scrollToSection(hash);
            return;
        }
        if (window.__lenis) window.__lenis.scrollTo(0, { immediate: true });
        else window.scrollTo(0, 0);
    }, [pathname, hash]);
    return null;
}

function useAfterFirstPaint(delayMs = 1200) {
    const [ready, setReady] = useState(false);
    useEffect(() => {
        let idleId = null;
        let timerId = null;
        const rafId = requestAnimationFrame(() => {
            if (typeof window.requestIdleCallback === "function") {
                idleId = window.requestIdleCallback(() => setReady(true), { timeout: delayMs });
            } else {
                timerId = window.setTimeout(() => setReady(true), delayMs);
            }
        });
        return () => {
            cancelAnimationFrame(rafId);
            if (idleId !== null && typeof window.cancelIdleCallback === "function") {
                window.cancelIdleCallback(idleId);
            }
            if (timerId !== null) window.clearTimeout(timerId);
        };
    }, [delayMs]);
    return ready;
}

function SmoothScroll() {
    useEffect(() => {
        if (typeof window === "undefined") return undefined;
        // Evita Lenis su touch/mobile e per chi preferisce moto ridotto (riduce TBT e lavoro su main thread).
        const isFinePointer = window.matchMedia?.("(pointer: fine)")?.matches;
        const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
        if (!isFinePointer || prefersReduced) return undefined;

        let alive = true;
        let lenis = null;
        let raf = null;
        let started = false;
        let idleId = null;
        let timerId = null;

        const init = () => {
            if (!alive || started) return;
            started = true;
            import("lenis").then(({ default: Lenis }) => {
                if (!alive) return;
                lenis = new Lenis({ duration: 1.15, smoothWheel: true });
                window.__lenis = lenis;
                const loop = (t) => {
                    if (!alive) return;
                    lenis.raf(t);
                    raf = requestAnimationFrame(loop);
                };
                raf = requestAnimationFrame(loop);
            });
        };

        const onFirstWheel = () => init();
        window.addEventListener("wheel", onFirstWheel, { once: true, passive: true });
        if (typeof window.requestIdleCallback === "function") {
            idleId = window.requestIdleCallback(init, { timeout: 2500 });
        } else {
            timerId = window.setTimeout(init, 2000);
        }

        return () => {
            alive = false;
            window.removeEventListener("wheel", onFirstWheel);
            if (idleId !== null && typeof window.cancelIdleCallback === "function") {
                window.cancelIdleCallback(idleId);
            }
            if (timerId !== null) window.clearTimeout(timerId);
            if (raf) cancelAnimationFrame(raf);
            if (lenis) lenis.destroy();
            window.__lenis = null;
        };
    }, []);
    return null;
}

function DeferredWidgets() {
    const ready = useAfterFirstPaint(1200);
    if (!ready) return null;
    return (
        <Suspense fallback={null}>
            <CookieBanner />
        </Suspense>
    );
}

function PublicLayout() {
    const ready = useAfterFirstPaint(1200);
    return (
        <div className="min-h-screen bg-navy">
            <Header />
            <main>
                <Outlet />
            </main>
            <Suspense fallback={<div className="min-h-[280px] bg-navy" aria-hidden="true" />}>
                <Footer />
            </Suspense>
            {isShopPopupEnabled && ready && (
                <Suspense fallback={null}>
                    <FreeShopPopup />
                </Suspense>
            )}
        </div>
    );
}

function LocalizedNavigate({ to }) {
    const { localizePath } = useLanguage();
    return <Navigate to={localizePath(to)} replace />;
}

function ProtectedRoute({ roles, children }) {
    const { user, loading } = useAuth();
    const { localizePath } = useLanguage();
    const location = useLocation();

    if (loading) {
        return (
            <div className="min-h-screen bg-navy flex items-center justify-center">
                <p className="text-slate-400 text-sm">Caricamento…</p>
            </div>
        );
    }
    if (!user) {
        return (
            <Navigate
                to={localizePath("/login")}
                state={{ from: `${location.pathname}${location.search}` }}
                replace
            />
        );
    }
    if (user.deve_cambiare_password) {
        return <Navigate to={localizePath("/cambia-password")} replace />;
    }
    if (roles && !roles.includes(user.role)) {
        return <Navigate to={localizePath(dashboardPathFor(user.role))} replace />;
    }
    return children;
}

function AdminRoute({ children }) {
    const { user, loading } = useAuth();
    const { localizePath } = useLanguage();

    if (loading) {
        return <PageLoader />;
    }
    if (user && user.role !== "admin") {
        return <Navigate to={localizePath(dashboardPathFor(user.role))} replace />;
    }
    return children;
}

function NotFound() {
    const { t, localizePath } = useLanguage();
    return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4">
            <p className="font-display font-black text-7xl text-stroke">404</p>
            <h1 className="mt-4 font-display font-bold text-2xl text-white">{t.notFound.title}</h1>
            <p className="mt-2 text-sm text-slate-400">{t.notFound.subtitle}</p>
            <Link to={localizePath("/")} className="mt-6 text-brand font-semibold hover:underline">
                {t.notFound.backHome}
            </Link>
        </div>
    );
}

function DashLayout({ children }) {
    return (
        <div className="min-h-screen bg-navy">
            <Header />
            {children}
        </div>
    );
}

function PageLoader() {
    return (
        <div className="min-h-screen bg-navy flex items-center justify-center">
            <p className="text-slate-400 text-sm">Caricamento…</p>
        </div>
    );
}

function AppRoutes() {
    return (
        <Routes>
            <Route element={<PublicLayout />}>
                <Route index element={<Home />} />
                <Route path="" element={<Home />} />
                <Route path="aziende" element={<Aziende />} />
                <Route path="categorie" element={<Categorie />} />
                <Route path="aziende/:id" element={<AziendaDettaglio />} />
                <Route path="noleggio" element={<Annunci tipo="noleggio" />} />
                <Route path="marketplace" element={<Annunci tipo="usato" />} />
                <Route path="negozio/:slug" element={<NegozioPubblico />} />
                <Route path="gratuito" element={<Prezzi />} />
                <Route path="prezzi" element={<Prezzi />} />
                <Route path="annunci/:id" element={<AnnuncioDettaglio />} />
                <Route path="r/:token" element={<ReportPubblico />} />
                <Route path="privacy-policy" element={<PrivacyPolicy />} />
                <Route path="privacy" element={<LocalizedNavigate to="/privacy-policy" />} />
                <Route path="termini" element={<TerminiServizio />} />
                <Route path="termini-di-servizio" element={<LocalizedNavigate to="/termini" />} />
                <Route path="cookie-policy" element={<CookiePolicy />} />
                <Route path="cookie" element={<LocalizedNavigate to="/cookie-policy" />} />
                <Route path="gdpr" element={<DirittiGdpr />} />
                <Route path="blog" element={<Blog />} />
                <Route path="blog/noleggio-e-attrezzature" element={<BlogNoleggioAttrezzature />} />
                <Route path="blog/:slug" element={<Blog />} />
                <Route path="ristrutturazioni" element={<Ristrutturazioni />} />
                <Route path="recensione" element={<RecensioneAzienda />} />
                <Route path="recensione/:token" element={<RecensioneAzienda />} />
                <Route path="recensione-piattaforma" element={<RecensionePiattaforma />} />
                <Route path="recensisci-casalavoropro" element={<RecensionePiattaforma />} />
                <Route path="*" element={<NotFound />} />
            </Route>
            <Route path="login" element={<Login />} />
            <Route path="registrati" element={<Registrati />} />
            <Route path="reset-password" element={<ResetPassword />} />
            <Route path="cambia-password" element={<CambiaPassword />} />
            <Route path="imposta-password" element={<ImpostaPassword />} />
            <Route path="nuova-richiesta" element={<ProtectedRoute roles={["privato"]}><DashLayout><NuovaRichiesta /></DashLayout></ProtectedRoute>} />
            <Route path="area-privato" element={<ProtectedRoute roles={["privato"]}><DashLayout><DashboardPrivato /></DashLayout></ProtectedRoute>} />
            <Route path="dashboard" element={<ProtectedRoute roles={["azienda"]}><DashLayout><DashboardAzienda /></DashLayout></ProtectedRoute>} />
            <Route path="dashboard/azienda" element={<LocalizedNavigate to="/dashboard" />} />
            <Route path="dashboard/:section" element={<ProtectedRoute roles={["azienda"]}><DashLayout><DashboardAzienda /></DashLayout></ProtectedRoute>} />
            <Route path="il-mio-negozio" element={<ProtectedRoute roles={["privato", "azienda", "admin"]}><DashLayout><IlMioNegozio /></DashLayout></ProtectedRoute>} />
            <Route path="analisi-energetica" element={<LocalizedNavigate to="/nuova-richiesta" />} />
            <Route path="admin/import" element={<AdminRoute><AdminImport /></AdminRoute>} />
            <Route path="payment/success" element={<PaymentSuccess />} />
            <Route path="payment/cancel" element={<PaymentCancel />} />
        </Routes>
    );
}

function App() {
    return (
        <ErrorBoundary>
            <BrowserRouter>
                <LanguageProvider>
                    <AuthProvider>
                        <SeoManager />
                        <SmoothScroll />
                        <ScrollToTop />
                        <Toaster theme="dark" position="top-center" richColors />
                        <Suspense fallback={<PageLoader />}>
                            <Routes>
                                {PREFIX_LANGS.map((langCode) => (
                                    <Route key={langCode} path={`/${langCode}/*`} element={<AppRoutes />} />
                                ))}
                                <Route path="/*" element={<AppRoutes />} />
                            </Routes>
                        </Suspense>
                        <DeferredWidgets />
                    </AuthProvider>
                </LanguageProvider>
            </BrowserRouter>
        </ErrorBoundary>
    );
}

export default App;
