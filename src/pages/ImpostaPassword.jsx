import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/Logo";
import LaunchBanner from "@/components/site/LaunchBanner";
import { useAuth } from "@/context/AuthContext";
import { api, formatApiError, setStoredTokens } from "@/lib/api";

export default function ImpostaPassword() {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const { refreshMe } = useAuth();
    const token = (params.get("token") || "").trim();

    const [nuovaPassword, setNuovaPassword] = useState("");
    const [confermaPassword, setConfermaPassword] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    const submit = async (e) => {
        e.preventDefault();
        setError("");

        if (!token) {
            setError("Token di attivazione mancante nell'URL. Apri il link ricevuto via email.");
            return;
        }
        if (nuovaPassword.length < 8) {
            setError("La nuova password deve contenere almeno 8 caratteri.");
            return;
        }
        if (nuovaPassword !== confermaPassword) {
            setError("Le due password non coincidono.");
            return;
        }

        setBusy(true);
        try {
            const { data } = await api.post("/imposta-password", {
                token,
                nuova_password: nuovaPassword,
            });
            if (data?.access_token) {
                setStoredTokens(data.access_token, data.refresh_token);
                await refreshMe();
            }
            toast.success("Password impostata con successo. Profilo attivato.");
            const rawTarget = String(data?.redirect_to || "/dashboard");
            const safeTarget = rawTarget.startsWith("/") && !rawTarget.startsWith("//") ? rawTarget : "/dashboard";
            navigate(safeTarget, { replace: true });
        } catch (err) {
            setError(formatApiError(err) || "Link non valido o scaduto. Richiedi un nuovo invio all'amministratore.");
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="min-h-screen bg-navy grid-pattern flex items-center justify-center px-4 pt-32 pb-24">
            <div className="fixed top-0 inset-x-0 z-50"><LaunchBanner /></div>
            <div className="w-full max-w-md">
                <div className="flex justify-center">
                    <Link to="/"><Logo size={44} /></Link>
                </div>

                <div className="mt-8 rounded-3xl border border-white/10 bg-navy-700/70 p-7 sm:p-9 shadow-2xl">
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand/15 border border-brand/30 text-brand mb-4">
                        <KeyRound className="h-5 w-5" />
                    </div>
                    <h1 className="font-display font-black text-2xl text-white tracking-tight">
                        Imposta la tua password
                    </h1>
                    <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                        Scegli una password personale di almeno 8 caratteri per attivare l&apos;accesso al tuo profilo CasaLavoroPRO.
                    </p>

                    {!token ? (
                        <div className="mt-6 space-y-4">
                            <p className="text-sm text-red-400" data-testid="imposta-password-missing-token">
                                Link incompleto o token mancante. Apri il collegamento ricevuto via email.
                            </p>
                            <Link
                                to="/login"
                                className="inline-flex w-full items-center justify-center rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold py-2.5 text-sm"
                            >
                                Vai alla pagina di accesso
                            </Link>
                        </div>
                    ) : (
                        <form onSubmit={submit} className="mt-6 space-y-4" data-testid="imposta-password-form">
                            <div className="space-y-1.5">
                                <Label htmlFor="nuova-password" className="text-slate-300">
                                    Nuova password (minimo 8 caratteri)
                                </Label>
                                <Input
                                    id="nuova-password"
                                    type="password"
                                    required
                                    minLength={8}
                                    value={nuovaPassword}
                                    onChange={(e) => setNuovaPassword(e.target.value)}
                                    placeholder="Inserisci la nuova password"
                                    data-testid="imposta-password-input"
                                    className="bg-navy/70 border-white/10 text-white placeholder:text-slate-500"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="conferma-password" className="text-slate-300">
                                    Conferma nuova password
                                </Label>
                                <Input
                                    id="conferma-password"
                                    type="password"
                                    required
                                    minLength={8}
                                    value={confermaPassword}
                                    onChange={(e) => setConfermaPassword(e.target.value)}
                                    placeholder="Ripeti la nuova password"
                                    data-testid="imposta-password-confirm-input"
                                    className="bg-navy/70 border-white/10 text-white placeholder:text-slate-500"
                                />
                            </div>

                            {error && (
                                <p className="text-sm text-red-400" data-testid="imposta-password-error">
                                    {error}
                                </p>
                            )}

                            <Button
                                type="submit"
                                disabled={busy}
                                data-testid="imposta-password-submit"
                                className="w-full rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold shadow-lg shadow-orange-500/25"
                            >
                                {busy ? "Salvataggio in corso…" : "Salva password e vai al profilo"}
                            </Button>
                        </form>
                    )}

                    <p className="mt-6 text-center text-sm text-slate-400">
                        <Link to="/login" className="text-brand font-semibold hover:underline">
                            Torna al login
                        </Link>
                    </p>
                </div>
            </div>
        </div>
    );
}
