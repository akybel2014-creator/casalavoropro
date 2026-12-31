import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Building2, User, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Logo } from "@/components/Logo";
import LaunchBanner from "@/components/site/LaunchBanner";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { useAuth, dashboardPathFor } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { formatApiError } from "@/lib/api";
import {
    filterSubcategoriesOnCategoryToggle,
    getSubcategoriesForList,
    hasCorsiCategorySelected,
    isCorsiCategory,
} from "@/lib/serviceCategories";
import { useServiceCategoryMeta } from "@/lib/useCategories";
import {
    REGISTRATION_TERMS_VERSION,
    validateTaxIdByLanguage,
} from "@/lib/partitaIva";
import { validateAndNormalizePhone } from "@/lib/phone";
import CorsiFormazioneSelector from "@/components/CorsiFormazioneSelector";
import RegisterCategorySelector from "@/components/RegisterCategorySelector";

export default function Registrati() {
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const { register } = useAuth();
    const { lang, langConfig, t, localizePath } = useLanguage();
    const redirectParam = params.get("redirect");
    const isDownloadRedirect = redirectParam === "download-app";
    const isCompanyPrefill =
        params.get("ruolo") === "azienda" ||
        params.get("type") === "company" ||
        isDownloadRedirect;
    const [ruolo, setRuolo] = useState(isCompanyPrefill ? "azienda" : "privato");

    useEffect(() => {
        if (isCompanyPrefill) {
            setRuolo("azienda");
        }
    }, [isCompanyPrefill]);

    const [form, setForm] = useState({ name: "", email: "", telefono: "", password: "", nome: "", zone: "", piva: "", descrizione: "" });
    const [categorie, setCategorie] = useState([]);
    const [sottocategorie, setSottocategorie] = useState([]);
    const pendingSelectionRef = useRef({ macro: "", sub: "" });
    const [acceptedTerms, setAcceptedTerms] = useState(false);
    const [pivaError, setPivaError] = useState("");
    const [pivaWarning, setPivaWarning] = useState("");
    const [phoneError, setPhoneError] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        setError("");
        if (!form.piva.trim()) {
            setPivaError("");
            setPivaWarning("");
            return;
        }
        const check = validateTaxIdByLanguage(form.piva, lang, { requiredForIt: false });
        setPivaError(check.blocking ? check.error : "");
        setPivaWarning(check.warning || "");
    }, [lang]);

    const { macroGroups: liveMacroGroups } = useServiceCategoryMeta();
    const hasCorsi = hasCorsiCategorySelected(categorie);
    const availableSubcategories = [];
    const set = (k) => (e) => {
        const val = e.target.value;
        setForm((f) => ({ ...f, [k]: val }));
        if (k === "piva") {
            if (!val.trim()) {
                setPivaError("");
                setPivaWarning("");
            } else {
                const res = validateTaxIdByLanguage(val, lang, { requiredForIt: false });
                setPivaError(res.blocking ? res.error : "");
                setPivaWarning(res.warning || "");
            }
        }
        if (k === "telefono" && phoneError) {
            const check = validateAndNormalizePhone(val, {
                required: t.register.phoneRequiredError,
                invalid: t.register.phoneInvalidError,
            });
            setPhoneError(check.valid ? "" : check.error);
        }
    };
    const addCat = (c) => {
        const clean = String(c || "").trim();
        if (!clean) return;
        setCategorie((cs) =>
            cs.some((x) => x.toLowerCase() === clean.toLowerCase()) ? cs : [...cs, clean]
        );
    };
    const removeCat = (c) => {
        const targetLow = String(c || "").trim().toLowerCase();
        setCategorie((cs) => {
            const next = cs.filter((x) => x !== c);
            const removedGroup = liveMacroGroups.find((g) => g.label.toLowerCase() === targetLow);
            if (removedGroup) {
                const stillSelectedSubs = new Set();
                for (const remainingCat of next) {
                    const remLow = String(remainingCat || "").trim().toLowerCase();
                    const grp = liveMacroGroups.find((g) => g.label.toLowerCase() === remLow);
                    if (grp) {
                        for (const item of grp.items || []) {
                            stillSelectedSubs.add(String(item || "").trim().toLowerCase());
                        }
                    }
                }
                const removedSubSet = new Set(
                    (removedGroup.items || []).map((item) => String(item || "").trim().toLowerCase())
                );
                setSottocategorie((subs) =>
                    subs.filter((s) => {
                        const sLow = String(s || "").trim().toLowerCase();
                        return !removedSubSet.has(sLow) || stillSelectedSubs.has(sLow);
                    })
                );
            } else {
                setSottocategorie((subs) => filterSubcategoriesOnCategoryToggle(next, c, subs));
            }
            return next;
        });
    };
    const addSub = (s) => {
        const clean = String(s || "").trim();
        if (!clean) return;
        setSottocategorie((subs) =>
            subs.some((x) => x.toLowerCase() === clean.toLowerCase()) ? subs : [...subs, clean]
        );
    };
    const removeSub = (s) => {
        const target = String(s || "").trim().toLowerCase();
        setSottocategorie((subs) => subs.filter((x) => String(x || "").trim().toLowerCase() !== target));
    };
    const toggleSub = (s) => setSottocategorie((subs) => (subs.includes(s) ? subs.filter((x) => x !== s) : [...subs, s]));
    const addCourse = (course) => {
        const clean = String(course || "").trim();
        if (!clean) return;
        setSottocategorie((subs) =>
            subs.some((s) => s.toLowerCase() === clean.toLowerCase()) ? subs : [...subs, clean]
        );
    };
    const removeCourse = (course) => {
        const target = String(course || "").trim().toLowerCase();
        setSottocategorie((subs) => subs.filter((s) => s.toLowerCase() !== target));
    };

    const submit = async (e) => {
        e.preventDefault();
        setError("");
        setPivaError("");
        setPivaWarning("");
        setPhoneError("");

        const phoneCheck = validateAndNormalizePhone(form.telefono, {
            required: t.register.phoneRequiredError,
            invalid: t.register.phoneInvalidError,
        });
        if (!phoneCheck.valid) {
            setPhoneError(phoneCheck.error);
            setError(phoneCheck.error);
            toast.error(phoneCheck.error);
            return;
        }

        let finalCategorie = categorie;
        let finalSottocategorie = sottocategorie;
        if (ruolo === "azienda") {
            const pendingMacro = String(pendingSelectionRef.current?.macro || "").trim();
            const pendingSub = String(pendingSelectionRef.current?.sub || "").trim();
            if (finalCategorie.length === 0) {
                if (pendingMacro) {
                    finalCategorie = [pendingMacro];
                    setCategorie(finalCategorie);
                }
                if (pendingSub && !finalSottocategorie.some((x) => x.toLowerCase() === pendingSub.toLowerCase())) {
                    finalSottocategorie = [...finalSottocategorie, pendingSub];
                    setSottocategorie(finalSottocategorie);
                }
            }
            if (finalCategorie.length === 0) {
                const catMsg = "Seleziona almeno una categoria di lavoro prima di creare l'account azienda.";
                setError(catMsg);
                toast.error(catMsg);
                return;
            }
            const vatCheck = validateTaxIdByLanguage(form.piva, lang, { requiredForIt: true });
            if (vatCheck.blocking && !vatCheck.valid) {
                setPivaError(vatCheck.error);
                setError(vatCheck.error);
                toast.error(vatCheck.error);
                return;
            }
            if (vatCheck.warning) {
                setPivaWarning(vatCheck.warning);
            }
            if (!acceptedTerms) {
                const termsMsg = t.register.declarationRequiredError;
                setError(termsMsg);
                toast.error(termsMsg);
                return;
            }
        }

        setBusy(true);
        try {
            const acceptedAtIso = new Date().toISOString();
            const payload = {
                name: form.name.trim(),
                email: form.email.trim().toLowerCase(),
                telefono: phoneCheck.normalized,
                password: form.password,
                ruolo,
                role: ruolo,
                lang,
                country: langConfig.countryCode,
                accepted_terms: ruolo === "azienda" ? Boolean(acceptedTerms) : true,
                accepted_terms_at: acceptedAtIso,
                terms_version: REGISTRATION_TERMS_VERSION,
            };
            if (ruolo === "azienda") {
                const vatNormalized = validateTaxIdByLanguage(form.piva, lang, {
                    requiredForIt: lang === "it",
                }).normalized;
                payload.azienda = {
                    nome: (form.nome || form.name).trim(),
                    telefono: phoneCheck.normalized,
                    categorie: finalCategorie,
                    sottocategorie: finalSottocategorie,
                    zone: form.zone.split(",").map((z) => z.trim()).filter(Boolean),
                    piva: vatNormalized,
                    descrizione: form.descrizione.trim() || undefined,
                };
            }
            const { user, azienda, needsEmailConfirmation } = await register(payload);

            // Notifica subito la homepage e la directory in tempo reale
            if (ruolo === "azienda" && azienda) {
                window.dispatchEvent(new CustomEvent("azienda-registered", { detail: azienda }));
                window.dispatchEvent(new CustomEvent("aziende-updated", { detail: azienda }));

                try {
                    const bc = new BroadcastChannel("casalavoropro_realtime");
                    bc.postMessage({ type: "AZIENDA_REGISTERED", payload: azienda });
                    bc.close();
                } catch { /* ignora */ }
            }

            if (needsEmailConfirmation) {
                toast.success(t.register.emailConfirmationSent);
                navigate(localizePath("/login"));
                return;
            }

            toast.success(`${t.register.welcomeToast}, ${user.name}!`);
            if (isDownloadRedirect) {
                if (ruolo === "azienda" || user?.role === "azienda") {
                    window.location.assign("https://gestionale.applicazione.workers.dev");
                    return;
                }
                toast.info(t.register.appCompanyOnly);
                navigate(localizePath(dashboardPathFor(user.role)));
                return;
            }
            navigate(localizePath(dashboardPathFor(user.role)));
        } catch (err) {
            const msg = err?.message || formatApiError(err);
            setError(msg);
            toast.error(msg);
        } finally {
            setBusy(false);
        }
    };

    const inputCls = "bg-navy/70 border-white/10 text-white placeholder:text-slate-500";
    const isItalianVat = lang === "it";

    return (
        <div className="min-h-screen bg-navy grid-pattern flex items-center justify-center px-4 pt-32 pb-24">
            <div className="fixed top-0 inset-x-0 z-50"><LaunchBanner /></div>
            <div className="w-full max-w-lg">
                <div className="flex justify-center">
                    <Link to={localizePath("/")} data-testid="register-logo"><Logo size={44} /></Link>
                </div>
                <div className="mt-8 rounded-3xl border border-white/10 bg-navy-700/70 p-7 sm:p-9 shadow-2xl">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <h1 className="font-display font-black text-2xl text-white tracking-tight">{t.register.title}</h1>
                            <p className="mt-1 text-sm text-slate-400">
                                {isDownloadRedirect ? t.register.subtitleDownload : t.register.subtitle}
                            </p>
                        </div>
                        <LanguageSwitcher compact testId="register-language-switcher" />
                    </div>

                    <div className="mt-6 grid grid-cols-2 gap-3" data-testid="register-role-toggle">
                        {[
                            { v: "privato", label: t.register.rolePrivate, icon: User, t: "register-role-privato" },
                            { v: "azienda", label: t.register.roleCompany, icon: Building2, t: "register-role-azienda" },
                        ].map((o) => (
                            <button key={o.v} type="button" data-testid={o.t} onClick={() => setRuolo(o.v)}
                                className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-all ${
                                    ruolo === o.v
                                        ? "border-brand bg-brand/15 text-brand shadow-lg shadow-brand/10"
                                        : "border-white/10 text-slate-400 hover:border-white/25 hover:text-white"
                                }`}>
                                <o.icon className="h-4 w-4" /> {o.label}
                            </button>
                        ))}
                    </div>

                    <form onSubmit={submit} className="mt-6 space-y-4" data-testid="register-form">
                        <div className="space-y-2">
                            <Label className="text-slate-300">
                                {t.register.nameLabel} {ruolo === "azienda" ? t.register.nameRefSuffix : ""}
                            </Label>
                            <Input required data-testid="register-name-input" value={form.name} onChange={set("name")} placeholder={t.register.namePlaceholder} className={inputCls} />
                        </div>

                        {ruolo === "azienda" && (
                            <>
                                <div data-testid="register-free-note"
                                    className="rounded-xl border border-brand/40 bg-brand/10 p-4 flex items-center gap-3">
                                    <CheckCircle2 className="h-5 w-5 text-brand shrink-0" />
                                    <p className="text-sm text-white font-semibold">{t.register.freeBoxText}</p>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-slate-300">{t.register.companyNameLabel}</Label>
                                    <Input required data-testid="register-company-name-input" value={form.nome} onChange={set("nome")} placeholder={t.register.companyNamePlaceholder} className={inputCls} />
                                </div>
                                <RegisterCategorySelector
                                    label={t.register.categoriesLabel}
                                    macroGroupsOverride={liveMacroGroups}
                                    multiMacroMode
                                    selectedCategories={categorie}
                                    selectedSubcategories={sottocategorie}
                                    onAddCategory={addCat}
                                    onRemoveCategory={removeCat}
                                    onAddSubcategory={addSub}
                                    onRemoveSubcategory={removeSub}
                                    onPendingSelectionChange={(sel) => {
                                        pendingSelectionRef.current = sel;
                                    }}
                                />
                                {availableSubcategories.length > 0 && (
                                    <div className="space-y-2">
                                        <Label className="text-slate-300">{t.register.subcategoriesLabel}</Label>
                                        <div className="flex flex-wrap gap-1.5" data-testid="register-subcategories">
                                            {availableSubcategories.map((sub) => (
                                                <button key={sub} type="button" onClick={() => toggleSub(sub)}
                                                    className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
                                                        sottocategorie.includes(sub)
                                                            ? "border-brand bg-brand/20 text-white"
                                                            : "border-white/15 text-slate-400 hover:text-white"
                                                    }`}>
                                                    {sub}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                {hasCorsi && (
                                    <CorsiFormazioneSelector
                                        selectedSubcategories={sottocategorie}
                                        onAddCourse={addCourse}
                                        onRemoveCourse={removeCourse}
                                        testIdPrefix="register-corsi"
                                        allowCustom
                                    />
                                )}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="space-y-2">
                                        <Label className="text-slate-300">{t.register.zonesLabel}</Label>
                                        <Input data-testid="register-zone-input" value={form.zone} onChange={set("zone")} placeholder={t.register.zonesPlaceholder} className={inputCls} />
                                    </div>
                                    <div className="space-y-2">
                                        <Label className="text-slate-300">{t.register.vatLabel}</Label>
                                        <Input
                                            required={isItalianVat}
                                            data-testid="register-piva-input"
                                            value={form.piva}
                                            onChange={set("piva")}
                                            onBlur={() => {
                                                const check = validateTaxIdByLanguage(form.piva, lang, {
                                                    requiredForIt: Boolean(form.piva.trim()),
                                                });
                                                setPivaError(check.blocking ? check.error : "");
                                                setPivaWarning(check.warning || "");
                                            }}
                                            placeholder={t.register.vatPlaceholder}
                                            aria-invalid={Boolean(pivaError)}
                                            className={`${inputCls} ${pivaError ? "border-red-500/70" : ""}`}
                                        />
                                        {pivaError && (
                                            <p className="text-xs text-red-400" data-testid="register-piva-error">
                                                {pivaError}
                                            </p>
                                        )}
                                        {!pivaError && pivaWarning && (
                                            <p className="text-xs text-amber-300" data-testid="register-piva-warning">
                                                {pivaWarning}
                                            </p>
                                        )}
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-slate-300">{t.register.descriptionLabel}</Label>
                                    <Textarea data-testid="register-descrizione-input" value={form.descrizione} onChange={set("descrizione")} rows={3}
                                        placeholder={t.register.descriptionPlaceholder} className={`${inputCls} placeholder:text-slate-500`} />
                                </div>
                            </>
                        )}

                        <div className="space-y-2">
                            <Label htmlFor="register-phone-input" className="text-slate-300">
                                {t.register.phoneLabel}
                            </Label>
                            <Input
                                id="register-phone-input"
                                required
                                type="tel"
                                autoComplete="tel"
                                inputMode="tel"
                                data-testid="register-phone-input"
                                value={form.telefono}
                                onChange={set("telefono")}
                                onBlur={() => {
                                    const check = validateAndNormalizePhone(form.telefono, {
                                        required: t.register.phoneRequiredError,
                                        invalid: t.register.phoneInvalidError,
                                    });
                                    setPhoneError(check.valid ? "" : check.error);
                                }}
                                placeholder={t.register.phonePlaceholder}
                                aria-invalid={Boolean(phoneError)}
                                className={`${inputCls} ${phoneError ? "border-red-500/70" : ""}`}
                            />
                            {phoneError && (
                                <p className="text-xs text-red-400" data-testid="register-phone-error">
                                    {phoneError}
                                </p>
                            )}
                            <p className="text-[11px] leading-relaxed text-slate-400" data-testid="register-phone-hint">
                                {t.register.phoneHint}
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-2">
                                <Label className="text-slate-300">{t.register.emailLabel}</Label>
                                <Input required type="email" data-testid="register-email-input" value={form.email} onChange={set("email")} placeholder={t.register.emailPlaceholder} className={inputCls} />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-slate-300">{t.register.passwordLabel}</Label>
                                <Input required type="password" minLength={8} data-testid="register-password-input" value={form.password} onChange={set("password")} placeholder="••••••••" className={inputCls} />
                            </div>
                        </div>

                        {ruolo === "azienda" && (
                            <label
                                className="flex items-start gap-3 rounded-xl border border-white/10 bg-navy/50 p-3.5 text-xs text-slate-300 leading-relaxed cursor-pointer hover:border-white/20 transition-colors"
                                data-testid="register-declaration-label"
                            >
                                <input
                                    type="checkbox"
                                    required
                                    checked={acceptedTerms}
                                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                                    data-testid="register-declaration-checkbox"
                                    className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#FF5500]"
                                />
                                <span>{t.register.declarationText}</span>
                            </label>
                        )}

                        {error && <p className="text-sm text-red-400" data-testid="register-error">{error}</p>}

                        <Button type="submit" disabled={busy} data-testid="register-submit-button"
                            className="w-full rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold shadow-lg shadow-orange-500/25">
                            {busy ? t.register.submitting : ruolo === "azienda" ? t.register.submitCompany : t.register.submitPrivate}
                        </Button>
                        {ruolo === "azienda" && (
                            <p className="text-xs text-slate-400 text-center" data-testid="register-plan-note">
                                {t.register.planNote}
                            </p>
                        )}
                    </form>
                </div>

                <p className="mt-6 text-center text-sm text-slate-400">
                    {t.register.hasAccount}{" "}
                    <Link
                        to={localizePath(isDownloadRedirect ? "/login?redirect=download-app" : "/login")}
                        data-testid="register-to-login-link"
                        className="text-brand font-semibold hover:underline"
                    >
                        {t.register.loginLink}
                    </Link>
                </p>
            </div>
        </div>
    );
}
