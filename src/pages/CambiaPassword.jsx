import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { KeyRound, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/Logo";
import LaunchBanner from "@/components/site/LaunchBanner";
import { useAuth, dashboardPathFor } from "@/context/AuthContext";
import { api, formatApiError } from "@/lib/api";

export default function CambiaPassword() {
    const { user, loading, refreshMe, logout } = useAuth();
    const navigate = useNavigate();
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    if (loading) {
        return (
            <div className="min-h-screen bg-navy flex items-center justify-center">
                <p className="text-slate-400 text-sm">Caricamento…</p>
            </div>
        );
    }

    if (!user) {
        return <Navigate to="/login" replace />;
    }

    if (!user.deve_cambiare_password) {
        return <Navigate to={dashboardPathFor(user.role)} replace />;
    }

    const submit = async (e) => {
        e.preventDefault();
        setError("");
        if (newPassword.length < 8) {
            setError("La nuova password deve contenere almeno 8 caratteri.");
            return;
        }
        if (newPassword !== confirmPassword) {
            setError("Le due password non coincidono.");
            return;
        }

        setBusy(true);
        try {
            await api.post("/auth/change-password", { new_password: newPassword });
            await refreshMe();
            toast.success("Password aggiornata. Accesso completato.");
            navigate(dashboardPathFor(user.role), { replace: true });
        } catch (err) {
            setError(formatApiError(err) || "Impossibile aggiornare la password.");
        } finally {
            setBusy(false);
        }
    };

    const handleLogout = async () => {
        await logout();
        navigate("/login", { replace: true });
    };

    return (
        <div className="min-h-screen bg-navy grid-pattern flex items-center justify-center px-4 pt-32 pb-24">
            <div className="fixed top-0 inset-x-0 z-50"><LaunchBanner /></div>
            <div className="w-full max-w-md">
                <div className="flex justify-center">
                    <Logo size={44} />
                </div>
                <div className="mt-8 rounded-3xl border border-white/10 bg-navy-700/70 p-7 sm:p-9 shadow-2xl">
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand/15 border border-brand/30 text-brand mb-4">
                        <KeyRound className="h-5 w-5" />
                    </div>
                    <h1 className="font-display font-black text-2xl text-white tracking-tight">
                        Imposta una nuova password
                    </h1>
                    <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                        Hai effettuato il primo accesso con la password temporanea associata a <strong className="text-white">{user.email}</strong>.
                        Per proseguire, imposta una password personale di almeno 8 caratteri.
                    </p>

                    <form onSubmit={submit} className="mt-6 space-y-4" data-testid="force-change-password-form">
                        <div className="space-y-1.5">
                            <Label htmlFor="new-pw" className="text-slate-300">Nuova password (minimo 8 caratteri)</Label>
                            <Input
                                id="new-pw"
                                type="password"
                                required
                                minLength={8}
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                placeholder="Inserisci la nuova password"
                                data-testid="force-change-password-input"
                                className="bg-navy/70 border-white/10 text-white placeholder:text-slate-500"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="confirm-pw" className="text-slate-300">Conferma nuova password</Label>
                            <Input
                                id="confirm-pw"
                                type="password"
                                required
                                minLength={8}
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                placeholder="Ripeti la nuova password"
                                data-testid="force-change-password-confirm-input"
                                className="bg-navy/70 border-white/10 text-white placeholder:text-slate-500"
                            />
                        </div>

                        {error && (
                            <p className="text-sm text-red-400" data-testid="force-change-password-error">
                                {error}
                            </p>
                        )}

                        <Button
                            type="submit"
                            disabled={busy}
                            data-testid="force-change-password-submit"
                            className="w-full rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold shadow-lg shadow-orange-500/25"
                        >
                            {busy ? "Salvataggio…" : "Salva nuova password e continua"}
                        </Button>
                    </form>

                    <div className="mt-5 pt-4 border-t border-white/10 flex justify-center">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={handleLogout}
                            className="text-xs text-slate-400 hover:text-white gap-1.5"
                        >
                            <LogOut className="h-3.5 w-3.5" /> Esci dall&apos;account
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}
