import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Building2, User, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Logo } from "@/components/Logo";
import LaunchBanner from "@/components/site/LaunchBanner";
import { useAuth, dashboardPathFor } from "@/context/AuthContext";
import { formatApiError } from "@/lib/api";
import {
    SERVICE_CATEGORIES,
    filterSubcategoriesOnCategoryToggle,
    getSubcategoriesForList,
    hasCorsiCategorySelected,
    isCorsiCategory,
} from "@/lib/serviceCategories";
import CorsiFormazioneSelector from "@/components/CorsiFormazioneSelector";

export default function Registrati() {
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const { register } = useAuth();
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
    const [form, setForm] = useState({ name: "", email: "", password: "", nome: "", zone: "", piva: "", descrizione: "" });
    const [categorie, setCategorie] = useState([]);
    const [sottocategorie, setSottocategorie] = useState([]);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    const hasCorsi = hasCorsiCategorySelected(categorie);
    const availableSubcategories = getSubcategoriesForList(categorie.filter((c) => !isCorsiCategory(c)));
    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
    const toggleCat = (c) => {
        setCategorie((cs) => {
            const removing = cs.includes(c);
            const next = removing ? cs.filter((x) => x !== c) : [...cs, c];
            if (removing) {
                setSottocategorie((subs) => filterSubcategoriesOnCategoryToggle(next, c, subs));
            }
            return next;
        });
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
        setBusy(true);
        setError("");
        try {
            const payload = {
                name: form.name.trim(),
                email: form.email.trim().toLowerCase(),
                password: form.password,
                ruolo,
                role: ruolo,
            };
            if (ruolo === "azienda") {
                payload.azienda = {
                    nome: (form.nome || form.name).trim(),
                    categorie,
                    sottocategorie,
                    zone: form.zone.split(",").map((z) => z.trim()).filter(Boolean),
                    piva: form.piva.trim() || undefined,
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
                toast.success("Account creato! Controlla la tua email per confermare la registrazione e poi accedi.");
                navigate("/login");
                return;
            }

            toast.success(`Benvenuto su CasaLavoroPRO, ${user.name}!`);
            if (isDownloadRedirect) {
                if (ruolo === "azienda" || user?.role === "azienda") {
                    window.location.assign("https://gestionale.applicazione.workers.dev");
                    return;
                }
                toast.info("L'App Gestionale Mobile è riservata esclusivamente alle aziende.");
                navigate(dashboardPathFor(user.role));
                return;
            }
            navigate(dashboardPathFor(user.role));
        } catch (err) {
            const msg = err?.message || formatApiError(err);
            setError(msg);
            toast.error(msg);
        } finally {
            setBusy(false);
        }
    };

    const inputCls = "bg-navy/70 border-white/10 text-white placeholder:text-slate-500";

    return (
        <div className="min-h-screen bg-navy grid-pattern flex items-center justify-center px-4 pt-32 pb-24">
            <div className="fixed top-0 inset-x-0 z-50"><LaunchBanner /></div>
            <div className="w-full max-w-lg">
                <div className="flex justify-center">
                    <Link to="/" data-testid="register-logo"><Logo size={44} /></Link>
                </div>
                <div className="mt-8 rounded-3xl border border-white/10 bg-navy-700/70 p-7 sm:p-9 shadow-2xl">
                    <h1 className="font-display font-black text-2xl text-white tracking-tight">Crea il tuo account</h1>
                    <p className="mt-1 text-sm text-slate-400">
                        {isDownloadRedirect
                            ? "Registrati gratis come azienda per scaricare e installare l'App Gestionale Mobile."
                            : "Gratis, senza vincoli. Scegli chi sei."}
                    </p>

                    <div className="mt-6 grid grid-cols-2 gap-3" data-testid="register-role-toggle">
                        {[
                            { v: "privato", label: "Sono un Privato", icon: User, t: "register-role-privato" },
                            { v: "azienda", label: "Sono un'Azienda", icon: Building2, t: "register-role-azienda" },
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
                            <Label className="text-slate-300">Il tuo nome {ruolo === "azienda" ? "(referente)" : ""}</Label>
                            <Input required data-testid="register-name-input" value={form.name} onChange={set("name")} placeholder="Mario Rossi" className={inputCls} />
                        </div>

                        {ruolo === "azienda" && (
                            <>
                                <div data-testid="register-free-note"
                                    className="rounded-xl border border-brand/40 bg-brand/10 p-4 flex items-start gap-3">
                                    <CheckCircle2 className="h-5 w-5 text-brand shrink-0 mt-0.5" />
                                    <div>
                                        <p className="text-sm text-white font-semibold">Iscrizione gratuita, senza costi né carta di credito.</p>
                                        <p className="mt-1 text-xs text-slate-300">
                                            Oggi tutte le funzioni sono incluse gratis. Il{" "}
                                            <span className="line-through text-slate-400">Profilo PRO €4,99/mese</span>{" "}
                                            <span className="font-semibold text-brand">arriverà in futuro</span>: per ora non paghi nulla.
                                        </p>
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-slate-300">Nome dell'azienda</Label>
                                    <Input required data-testid="register-company-name-input" value={form.nome} onChange={set("nome")} placeholder="EdilNuova Srl" className={inputCls} />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-slate-300">Categorie di lavoro</Label>
                                    <div className="flex flex-wrap gap-1.5" data-testid="register-categories">
                                        {SERVICE_CATEGORIES.map((c) => (
                                            <button key={c} type="button" onClick={() => toggleCat(c)}
                                                className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
                                                    categorie.includes(c)
                                                        ? "border-brand bg-brand/15 text-brand"
                                                        : "border-white/15 text-slate-400 hover:text-white"
                                                }`}>
                                                {c}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                {availableSubcategories.length > 0 && (
                                    <div className="space-y-2">
                                        <Label className="text-slate-300">Sottocategorie e specializzazioni (opzionale)</Label>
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
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-2">
                                        <Label className="text-slate-300">Zone (separate da virgola)</Label>
                                        <Input data-testid="register-zone-input" value={form.zone} onChange={set("zone")} placeholder="Milano, Monza" className={inputCls} />
                                    </div>
                                    <div className="space-y-2">
                                        <Label className="text-slate-300">Partita IVA</Label>
                                        <Input data-testid="register-piva-input" value={form.piva} onChange={set("piva")} placeholder="IT01234567890" className={inputCls} />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-slate-300">Descrizione azienda</Label>
                                    <Textarea data-testid="register-descrizione-input" value={form.descrizione} onChange={set("descrizione")} rows={3}
                                        placeholder="Cosa fa la tua azienda, esperienze, servizi offerti…" className={`${inputCls} placeholder:text-slate-500`} />
                                </div>
                            </>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-2">
                                <Label className="text-slate-300">Email</Label>
                                <Input required type="email" data-testid="register-email-input" value={form.email} onChange={set("email")} placeholder="tu@email.it" className={inputCls} />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-slate-300">Password (min 8 caratteri)</Label>
                                <Input required type="password" minLength={8} data-testid="register-password-input" value={form.password} onChange={set("password")} placeholder="••••••••" className={inputCls} />
                            </div>
                        </div>

                        {error && <p className="text-sm text-red-400" data-testid="register-error">{error}</p>}

                        <Button type="submit" disabled={busy} data-testid="register-submit-button"
                            className="w-full rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold shadow-lg shadow-orange-500/25">
                            {busy ? "Creazione…" : ruolo === "azienda" ? "Crea Account Azienda Gratis" : "Registrati"}
                        </Button>
                        {ruolo === "azienda" && (
                            <p className="text-xs text-slate-400 text-center" data-testid="register-plan-note">
                                L'iscrizione è completamente gratuita: profilo in directory, preventivi, cantieri, annunci e offerte di lavoro inclusi.
                                Nessun abbonamento e nessuna carta di credito. Il Profilo PRO verrà introdotto in futuro.
                            </p>
                        )}
                    </form>
                </div>

                <p className="mt-6 text-center text-sm text-slate-400">
                    Hai già un account?{" "}
                    <Link
                        to={isDownloadRedirect ? "/login?redirect=download-app" : "/login"}
                        data-testid="register-to-login-link"
                        className="text-brand font-semibold hover:underline"
                    >
                        Accedi
                    </Link>
                </p>
            </div>
        </div>
    );
}
