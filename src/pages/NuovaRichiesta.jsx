import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Siren, Camera, ImagePlus, X, Loader2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/context/AuthContext";
import { api, formatApiError } from "@/lib/api";
import { prepareWorkPhotoFile } from "@/lib/img";
import { resolveCanonicalCategory } from "@/lib/serviceCategories";
import { useServiceCategoryMeta } from "@/lib/useCategories";
import RegisterCategorySelector from "@/components/RegisterCategorySelector";

const MAX_WORK_PHOTOS = 6;

export default function NuovaRichiesta() {
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const { user } = useAuth();
    const fileInputRef = useRef(null);

    const splitPipe = (raw) =>
        String(raw || "")
            .split("|")
            .map((s) => s.trim())
            .filter(Boolean);

    const initialCats = splitPipe(params.get("categoria")).map((c) => resolveCanonicalCategory(c) || c).filter(Boolean);
    const initialSubs = splitPipe(params.get("sottocategoria"));

    const [form, setForm] = useState({
        titolo: params.get("titolo") || "",
        zona: params.get("zona") || "",
        budget: "",
        descrizione: params.get("descrizione") || "",
        urgente: params.get("urgente") === "true",
    });
    const [categorie, setCategorie] = useState(initialCats);
    const [sottocategorie, setSottocategorie] = useState(initialSubs);
    const pendingSelectionRef = useRef({ macro: "", sub: "" });
    const [photos, setPhotos] = useState([]);
    const [photoBusy, setPhotoBusy] = useState(false);
    const [photoError, setPhotoError] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    const { macroGroups: liveMacroGroups, source: categoryMetaSource } = useServiceCategoryMeta();
    const isLiveNeonCategories = categoryMetaSource === "neon" && liveMacroGroups.length > 0;

    // Ripristino dati salvati da ricerca homepage o sessione precedente
    useEffect(() => {
        try {
            const raw = sessionStorage.getItem("clpro_pending_richiesta");
            if (raw) {
                const saved = JSON.parse(raw);
                if (saved) {
                    setForm((f) => ({
                        ...f,
                        titolo: saved.cosa ? `Richiesta: ${saved.cosa}` : (saved.descrizione?.slice(0, 50) || f.titolo),
                        zona: saved.dove || f.zona,
                        descrizione: saved.descrizione || f.descrizione,
                    }));
                    if (saved.cosa) {
                        const resolved = resolveCanonicalCategory(saved.cosa);
                        if (resolved) {
                            setCategorie((prev) =>
                                prev.some((x) => x.toLowerCase() === resolved.toLowerCase()) ? prev : [...prev, resolved]
                            );
                        }
                    }

                    if (saved.foto_base64 && Array.isArray(saved.foto_base64)) {
                        const restored = saved.foto_base64.slice(0, MAX_WORK_PHOTOS).map((item, idx) => ({
                            id: `restored-${idx}-${Date.now()}`,
                            previewUrl: item.data,
                            name: item.name || `foto-${idx + 1}.jpg`,
                            size: item.size || 0,
                            base64Data: item,
                        }));
                        setPhotos(restored);
                    }
                    sessionStorage.removeItem("clpro_pending_richiesta");
                    toast.info("Dati e foto recuperati dal modulo di ricerca della homepage.");
                }
            }
        } catch {
            // ignore
        }
    }, []);

    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
    const inputCls = "bg-navy/70 border-white/10 text-white placeholder:text-slate-500";

    const addCat = (c) => {
        const clean = String(c || "").trim();
        if (!clean) return;
        setCategorie((cs) => (cs.some((x) => x.toLowerCase() === clean.toLowerCase()) ? cs : [...cs, clean]));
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
            }
            return next;
        });
    };

    const addSub = (s) => {
        const clean = String(s || "").trim();
        if (!clean) return;
        setSottocategorie((subs) => (subs.some((x) => x.toLowerCase() === clean.toLowerCase()) ? subs : [...subs, clean]));
    };

    const removeSub = (s) => {
        const target = String(s || "").trim().toLowerCase();
        setSottocategorie((subs) => subs.filter((x) => String(x || "").trim().toLowerCase() !== target));
    };

    const handleFileChange = async (e) => {
        const files = Array.from(e.target.files || []);
        if (fileInputRef.current) fileInputRef.current.value = "";
        if (files.length === 0) return;

        setPhotoError("");
        const remaining = MAX_WORK_PHOTOS - photos.length;
        if (remaining <= 0) {
            const msg = `Puoi allegare al massimo ${MAX_WORK_PHOTOS} foto in totale.`;
            setPhotoError(msg);
            toast.error(msg);
            return;
        }
        if (files.length > remaining) {
            const msg = `Puoi aggiungere ancora ${remaining} ${remaining === 1 ? "foto" : "foto"} (massimo ${MAX_WORK_PHOTOS}).`;
            setPhotoError(msg);
            toast.error(msg);
        }

        const slice = files.slice(0, remaining);
        setPhotoBusy(true);
        const validPhotos = [];
        const errors = [];

        for (const rawFile of slice) {
            try {
                const prepared = await prepareWorkPhotoFile(rawFile);
                validPhotos.push({
                    id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                    file: prepared.file,
                    previewUrl: URL.createObjectURL(prepared.file),
                    name: prepared.name,
                    size: prepared.size,
                });
            } catch (err) {
                const msg = err?.message || `Impossibile elaborare "${rawFile.name}".`;
                errors.push(msg);
                toast.error(msg);
            }
        }

        if (validPhotos.length > 0) {
            setPhotos((prev) => [...prev, ...validPhotos].slice(0, MAX_WORK_PHOTOS));
        }
        if (errors.length > 0) {
            setPhotoError(errors[0]);
        }
        setPhotoBusy(false);
    };

    const removePhoto = (id) => {
        setPhotoError("");
        setPhotos((prev) => {
            const removed = prev.find((p) => p.id === id);
            if (removed?.previewUrl && removed.previewUrl.startsWith("blob:")) {
                URL.revokeObjectURL(removed.previewUrl);
            }
            return prev.filter((p) => p.id !== id);
        });
    };

    const submit = async (e) => {
        e.preventDefault();
        setError("");

        let finalCategorie = categorie;
        let finalSottocategorie = sottocategorie;
        if (finalCategorie.length === 0) {
            const pendingMacro = String(pendingSelectionRef.current?.macro || "").trim();
            const pendingSub = String(pendingSelectionRef.current?.sub || "").trim();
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
            const msg = "Seleziona almeno una macrocategoria prima di inviare la richiesta.";
            setError(msg);
            toast.error(msg);
            return;
        }

        setBusy(true);
        try {
            const fd = new FormData();
            fd.append("titolo", form.titolo);
            fd.append("categoria", finalCategorie.join(" | "));
            fd.append("sottocategoria", finalSottocategorie.join(" | "));
            fd.append("zona", form.zona);
            fd.append("budget", form.budget || "");
            fd.append("descrizione", form.descrizione);
            fd.append("urgente", form.urgente ? "true" : "false");

            photos.forEach((p) => {
                if (p.file) fd.append("files", p.file, p.name || p.file.name || "foto.jpg");
            });

            const base64List = photos.filter((p) => p.base64Data).map((p) => p.base64Data);
            if (base64List.length > 0) {
                fd.append("foto_base64", JSON.stringify(base64List));
            }

            await api.post("/richieste", fd);

            toast.success(
                form.urgente
                    ? "Richiesta urgente inviata! Le aziende con Emergenze 24/7 sono state avvisate subito."
                    : "Richiesta inviata! Le aziende della tua zona sono state avvisate."
            );
            navigate("/area-privato");
        } catch (err) {
            const msg = formatApiError(err);
            setError(msg);
            toast.error(msg);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="min-h-screen bg-navy grid-pattern px-4 pt-32 pb-24">
            <div className="max-w-2xl mx-auto">
                <h1 className="font-display font-black text-3xl text-white tracking-tight">Nuova richiesta di preventivo</h1>
                <p className="mt-2 text-sm text-slate-400">
                    Ciao {user?.name}, descrivi il lavoro: le aziende verificate della tua zona ti invieranno preventivi gratuiti.
                </p>

                <form onSubmit={submit} data-testid="nuova-richiesta-form" className="mt-8 space-y-5 rounded-3xl border border-white/10 bg-navy-700/70 p-6 sm:p-8">
                    <div className="space-y-2">
                        <Label className="text-slate-300">Titolo della richiesta</Label>
                        <Input required minLength={3} data-testid="richiesta-titolo-input" value={form.titolo} onChange={set("titolo")}
                            placeholder="Es. Sostituzione caldaia in appartamento" className={inputCls} />
                    </div>

                    <RegisterCategorySelector
                        label="Macrocategorie e sottocategorie richieste"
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
                        sourceLabel={
                            isLiveNeonCategories
                                ? "Catalogo attivo sincronizzato con Neon"
                                : "Catalogo locale di fallback"
                        }
                        testIdPrefix="richiesta"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label className="text-slate-300">Zona</Label>
                            <Input required data-testid="richiesta-zona-input" value={form.zona} onChange={set("zona")} placeholder="Città o provincia" className={inputCls} />
                        </div>
                        <div className="space-y-2">
                            <Label className="text-slate-300">Budget indicativo (opzionale)</Label>
                            <Input data-testid="richiesta-budget-input" value={form.budget} onChange={set("budget")} placeholder="Es. 1.000 - 2.000 EUR" className={inputCls} />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label className="text-slate-300">Descrizione del lavoro</Label>
                        <Textarea required minLength={5} rows={4} data-testid="richiesta-descrizione-input" value={form.descrizione} onChange={set("descrizione")}
                            placeholder="Racconta cosa serve: ambiente, urgenza, materiali, tempistiche…" className={inputCls} />
                    </div>

                    {/* Caricamento Foto manuale multi-foto */}
                    <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between">
                            <Label className="text-slate-300 flex items-center gap-1.5">
                                <Camera className="h-4 w-4 text-brand" />
                                Foto dei lavori (facoltative, max {MAX_WORK_PHOTOS})
                            </Label>
                            <span className="text-xs text-slate-400">
                                {photos.length}/{MAX_WORK_PHOTOS} foto allegate
                            </span>
                        </div>

                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                            multiple
                            className="hidden"
                            onChange={handleFileChange}
                            data-testid="richiesta-photo-input"
                        />

                        {photos.length < MAX_WORK_PHOTOS && (
                            <button
                                type="button"
                                disabled={photoBusy}
                                onClick={() => fileInputRef.current?.click()}
                                data-testid="richiesta-photo-upload-button"
                                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-dashed border-white/20 hover:border-brand/60 bg-navy/40 hover:bg-navy/70 text-slate-300 hover:text-white text-xs sm:text-sm font-medium transition-colors disabled:opacity-60"
                            >
                                {photoBusy ? (
                                    <Loader2 className="h-4 w-4 text-brand animate-spin" />
                                ) : (
                                    <ImagePlus className="h-4 w-4 text-brand" />
                                )}
                                <span>
                                    {photoBusy
                                        ? "Ottimizzazione foto in corso..."
                                        : photos.length === 0
                                          ? "Carica foto del lavoro dalla galleria o fotocamera (JPG, PNG, WEBP fino a 5 MB)"
                                          : "Aggiungi altre foto"}
                                </span>
                            </button>
                        )}

                        {photoError && (
                            <div
                                data-testid="richiesta-photo-error"
                                className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300 flex items-center gap-2"
                            >
                                <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                                <span>{photoError}</span>
                            </div>
                        )}

                        {photos.length > 0 && (
                            <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                {photos.map((p, idx) => (
                                    <div
                                        key={p.id}
                                        data-testid={`richiesta-photo-preview-${idx}`}
                                        className="relative group rounded-xl border border-white/10 bg-navy p-2 flex items-center gap-2"
                                    >
                                        <img
                                            src={p.previewUrl}
                                            alt={p.name}
                                            className="h-12 w-12 rounded-lg object-cover bg-navy-800 shrink-0"
                                        />
                                        <div className="min-w-0 flex-1 pr-5">
                                            <p className="text-xs font-medium text-white truncate">{p.name}</p>
                                            {p.size > 0 && (
                                                <p className="text-[10px] text-slate-400">{(p.size / (1024 * 1024)).toFixed(2)} MB</p>
                                            )}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => removePhoto(p.id)}
                                            title="Rimuovi foto"
                                            data-testid={`richiesta-photo-remove-${idx}`}
                                            className="absolute right-2 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full bg-white/10 hover:bg-red-500/20 hover:text-red-400 text-slate-400 flex items-center justify-center transition-colors"
                                        >
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    <label className="flex items-start gap-3 rounded-2xl border border-brand/40 bg-brand/10 p-4 cursor-pointer" data-testid="richiesta-urgente-box">
                        <input
                            type="checkbox"
                            data-testid="richiesta-urgente-checkbox"
                            checked={!!form.urgente}
                            onChange={(e) => setForm((f) => ({ ...f, urgente: e.target.checked }))}
                            className="mt-0.5 h-4 w-4 accent-[#FF5A1F]"
                        />
                        <span>
                            <span className="flex items-center gap-2 text-sm font-semibold text-brand">
                                <Siren className="h-4 w-4" /> È un'emergenza urgente
                            </span>
                            <span className="block mt-1 text-xs text-slate-400">
                                Le aziende con Emergenze 24/7 della tua categoria riceveranno subito un avviso WhatsApp e potranno intervenire in giornata.
                            </span>
                        </span>
                    </label>

                    {error && <p className="text-sm text-red-400" data-testid="richiesta-error">{error}</p>}

                    <Button type="submit" disabled={busy || photoBusy} data-testid="richiesta-submit-button"
                        className="w-full rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold shadow-lg shadow-orange-500/25 h-12">
                        {busy ? (
                            <span className="flex items-center justify-center gap-2">
                                <Loader2 className="h-4 w-4 animate-spin" /> Invio richiesta in corso...
                            </span>
                        ) : form.urgente ? "Invia richiesta urgente" : "Invia richiesta gratuita"}
                    </Button>
                </form>
            </div>
        </div>
    );
}
