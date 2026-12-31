import { useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/Logo";
import LaunchBanner from "@/components/site/LaunchBanner";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { useAuth, dashboardPathFor } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { api, formatApiError } from "@/lib/api";

export default function Login() {
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const { login } = useAuth();
    const { t, localizePath } = useLanguage();
    const redirectParam = searchParams.get("redirect");
    const isDownloadRedirect = redirectParam === "download-app";
    const nextParam = searchParams.get("next");
    const safeNext =
        typeof nextParam === "string" && nextParam.startsWith("/") && !nextParam.startsWith("//")
            ? nextParam
            : null;
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const [showForgot, setShowForgot] = useState(false);
    const [forgotSent, setForgotSent] = useState(false);

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
            const { user } = await login(email, password);
            if (user?.deve_cambiare_password) {
                toast.info(t.login.firstLoginPassword);
                navigate(localizePath("/cambia-password"), { replace: true });
                return;
            }
            toast.success(`${t.login.welcomeBack}, ${user.name}!`);
            const rawFrom = location.state?.from;
            const safeFrom =
                typeof rawFrom === "string" && rawFrom.startsWith("/") && !rawFrom.startsWith("//")
                    ? rawFrom
                    : null;
            if (isDownloadRedirect) {
                if (user.role !== "azienda" && user.role !== "company") {
                    toast.info(t.login.appCompanyOnly);
                    navigate(localizePath("/registrati?type=company&redirect=download-app"));
                    return;
                }
                window.location.assign("https://gestionale.applicazione.workers.dev");
                return;
            }
            navigate(safeFrom || (safeNext ? localizePath(safeNext) : null) || localizePath(dashboardPathFor(user.role)));
        } catch (err) {
            setError(err?.message || formatApiError(err));
        } finally {
            setBusy(false);
        }
    };

    const sendForgot = async (e) => {
        if (e?.preventDefault) e.preventDefault();
        const cleanEmail = String(email || "").trim().toLowerCase();
        if (!cleanEmail || !cleanEmail.includes("@")) {
            toast.error(t.login.invalidEmail);
            return;
        }
        try {
            await api.post("/auth/forgot-password", { email: cleanEmail });
            setForgotSent(true);
        } catch (err) {
            toast.error(err?.message || formatApiError(err));
        }
    };

    return (
        <div className="min-h-screen bg-navy grid-pattern flex items-center justify-center px-4 pt-32 pb-24">
            <div className="fixed top-0 inset-x-0 z-50"><LaunchBanner /></div>
            <div className="w-full max-w-md">
                <div className="flex justify-center">
                    <Link to={localizePath("/")} data-testid="login-logo"><Logo size={44} /></Link>
                </div>
                <div className="mt-8 rounded-3xl border border-white/10 bg-navy-700/70 p-7 sm:p-9 shadow-2xl">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <h1 className="font-display font-black text-2xl text-white tracking-tight">{t.login.title}</h1>
                            <p className="mt-1 text-sm text-slate-400">
                                {isDownloadRedirect ? t.login.subtitleDownload : t.login.subtitle}
                            </p>
                        </div>
                        <LanguageSwitcher compact testId="login-language-switcher" />
                    </div>

                    <form onSubmit={submit} className="mt-7 space-y-5" data-testid="login-form">
                        <div className="space-y-2">
                            <Label htmlFor="email" className="text-slate-300">{t.login.emailLabel}</Label>
                            <Input id="email" data-testid="login-email-input" type="email" required value={email}
                                onChange={(e) => setEmail(e.target.value)} placeholder={t.login.emailPlaceholder}
                                className="bg-navy/70 border-white/10 text-white placeholder:text-slate-500" />
                        </div>
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <Label htmlFor="password" className="text-slate-300">{t.login.passwordLabel}</Label>
                                <button type="button" data-testid="login-forgot-link" onClick={() => setShowForgot((v) => !v)}
                                    className="text-xs text-brand hover:underline">{t.login.forgotLink}</button>
                            </div>
                            <Input id="password" data-testid="login-password-input" type="password" required value={password}
                                onChange={(e) => setPassword(e.target.value)} placeholder="••••••••"
                                className="bg-navy/70 border-white/10 text-white placeholder:text-slate-500" />
                        </div>

                        {showForgot && (
                            <div className="rounded-xl border border-brand/30 bg-brand/10 p-4">
                                {forgotSent ? (
                                    <p className="text-sm text-slate-200">{t.login.forgotSent}</p>
                                ) : (
                                    <div className="flex gap-2" data-testid="forgot-form">
                                        <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                                            placeholder={t.login.forgotPlaceholder} className="bg-navy/70 border-white/10 text-white" />
                                        <Button type="button" onClick={sendForgot} variant="outline" className="rounded-xl border-brand text-brand hover:bg-brand hover:text-navy shrink-0">
                                            {t.login.sendLink}
                                        </Button>
                                    </div>
                                )}
                            </div>
                        )}

                        {error && <p className="text-sm text-red-400" data-testid="login-error">{error}</p>}

                        <Button type="submit" disabled={busy} data-testid="login-submit-button"
                            className="w-full rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold shadow-lg shadow-orange-500/25">
                            {busy ? t.login.submitting : t.login.submit}
                        </Button>
                    </form>
                </div>

                <p className="mt-6 text-center text-sm text-slate-400">
                    {t.login.noAccount}{" "}
                    <Link
                        to={localizePath(
                            isDownloadRedirect
                                ? "/registrati?type=company&redirect=download-app"
                                : safeNext
                                  ? `/registrati?next=${encodeURIComponent(safeNext)}`
                                  : "/registrati"
                        )}
                        data-testid="login-to-register-link"
                        className="text-brand font-semibold hover:underline"
                    >
                        {t.login.registerFree}
                    </Link>
                </p>
            </div>
        </div>
    );
}
