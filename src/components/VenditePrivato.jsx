import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Loader2, Upload, X, Link2, FileUp, Pencil, Trash2, Tag, Phone, MapPin, CheckCircle2, RotateCcw, AlertCircle, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, formatApiError } from "@/lib/api";
import { annuncioImg, prezzoLabel, FILES_BASE, resolveFotoPath } from "@/components/AnnuncioCard";
import { PrezzoIva, PrezzoIvaLine } from "@/components/PrezzoIva";
import { prepareWorkPhotoFile } from "@/lib/img";
import { useAuth } from "@/context/AuthContext";
import {
    DEFAULT_ANNUNCI_META,
    getAnnunciSubcategoriesFor,
    getCascadeLevelsForCategory,
    mergeAnnunciMeta,
    resolveAnnuncioCategory,
    resolveProductCategoryNode,
} from "@/lib/serviceCategories";

const inputCls = "bg-navy/70 border-white/10 text-white placeholder:text-slate-500";
const MAX = 10;
const LEVEL_NONE_VALUE = "__none__";
const EMPTY = { titolo: "", descrizione: "", categoria: "", sottocategoria: "", categoria_slug: "", zona: "", prezzo: "", iva_inclusa: true, stato: "Buono", telefono: "" };
const rid = () => Math.random().toString(36).slice(2);

function VendiDialog({ meta, record, onSaved, trigger }) {
    const edit = !!record;
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [f, setF] = useState(EMPTY);
    const [foto, setFoto] = useState([]);       // foto salvate sul server
    const [staged, setStaged] = useState([]);   // foto in coda (prima della pubblicazione)
    const [urlInput, setUrlInput] = useState("");
    const [currentId, setCurrentId] = useState(null);
    const [customSubMode, setCustomSubMode] = useState(false);

    useEffect(() => {
        if (open) {
            if (record) {
                const resolvedCat = resolveAnnuncioCategory(record.categoria);
                const resolvedNode = resolveProductCategoryNode(
                    meta,
                    resolvedCat,
                    record.sottocategoria || "",
                    record.categoria_slug || ""
                );
                const finalCat = resolvedNode ? resolvedNode.root_nome : (resolvedCat || "");
                const finalSub = resolvedNode && resolvedNode.sub_path ? resolvedNode.sub_path : (record.sottocategoria || "");
                const finalSlug = resolvedNode ? resolvedNode.slug : (record.categoria_slug || "");
                const subList = getAnnunciSubcategoriesFor(finalCat, meta?.sottocategorie);
                setF({
                    titolo: record.titolo || "", descrizione: record.descrizione || "", categoria: finalCat,
                    sottocategoria: finalSub, categoria_slug: finalSlug, zona: record.zona || "", prezzo: record.prezzo ?? "",
                    iva_inclusa: record.iva_inclusa !== undefined ? Boolean(record.iva_inclusa) : true,
                    stato: record.stato || "Buono", telefono: record.azienda_telefono || "",
                });
                setCustomSubMode(Boolean(finalSub) && !resolvedNode && !subList.includes(finalSub));
                setFoto(Array.isArray(record.foto) ? record.foto : []);
                setCurrentId(record.id);
            } else {
                setF(EMPTY); setFoto([]); setCurrentId(null); setCustomSubMode(false);
            }
            setStaged([]); setUrlInput("");
        }
    }, [open, record, meta]);

    const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
    const effectiveMeta = meta || DEFAULT_ANNUNCI_META;
    const sottocats = getAnnunciSubcategoriesFor(f.categoria, effectiveMeta?.sottocategorie);
    const cascade = getCascadeLevelsForCategory(effectiveMeta, f.categoria, f.sottocategoria, f.categoria_slug);
    const safeFoto = Array.isArray(foto) ? foto : [];
    const safeStaged = Array.isArray(staged) ? staged : [];
    const total = safeFoto.length + safeStaged.length;

    const handleCategoryChange = (v) => {
        setCustomSubMode(false);
        const rootNode = resolveProductCategoryNode(effectiveMeta, v);
        const nextSlug = rootNode && rootNode.depth === 1 ? rootNode.slug : "";
        setF((p) => ({
            ...p,
            categoria: v,
            sottocategoria: "",
            categoria_slug: nextSlug,
        }));
    };

    const handleCascadeLevelSelect = (levelIdx, val) => {
        if (val === "__custom__") {
            setCustomSubMode(true);
            setF((p) => ({ ...p, sottocategoria: "", categoria_slug: "" }));
            return;
        }
        setCustomSubMode(false);
        if (val === LEVEL_NONE_VALUE) {
            const parentNode = levelIdx > 0 ? cascade.selectedNodes[levelIdx - 1] : cascade.rootNode;
            setF((p) => ({
                ...p,
                sottocategoria: parentNode?.sub_path || "",
                categoria_slug: parentNode?.slug || "",
            }));
            return;
        }
        const level = cascade.levels[levelIdx];
        const chosen = level?.options?.find((opt) => opt.slug === val);
        if (!chosen) return;
        setF((p) => ({
            ...p,
            sottocategoria: chosen.sub_path || chosen.nome,
            categoria_slug: chosen.slug,
        }));
    };

    // ---------- Foto: upload immediato (quando l'annuncio esiste già) ----------
    const uploadFilesNow = async (id, files) => {
        setUploading(true);
        try {
            const fd = new FormData();
            let validCount = 0;
            for (const rawFile of files) {
                const prepared = await prepareWorkPhotoFile(rawFile);
                fd.append("files", prepared.file, prepared.name);
                validCount++;
            }
            if (validCount === 0) return;
            const { data } = await api.post(`/annunci/${id}/foto`, fd);
            setFoto(Array.isArray(data?.foto) ? data.foto : []); onSaved?.();
            toast.success("Foto convertite in WebP leggero e caricate.");
        } catch (err) { toast.error(err?.response ? formatApiError(err) : (err?.message || "Errore caricamento foto.")); }
        finally { setUploading(false); }
    };
    const uploadUrlsNow = async (id, urls) => {
        setUploading(true);
        try {
            const { data } = await api.post(`/annunci/${id}/foto-url`, { urls });
            setFoto(Array.isArray(data?.foto) ? data.foto : []); onSaved?.();
            const n = data.aggiunte || 0, errs = (data.errori || []).length;
            n ? toast.success(`${n} foto aggiunte${errs ? ` · ${errs} ignorate` : ""}.`) : toast.error(`Nessuna foto aggiunta${errs ? ` · ${errs} errori` : ""}.`);
        } catch (err) { toast.error(formatApiError(err)); }
        finally { setUploading(false); }
    };

    // ---------- Foto: handlers (staging prima della pubblicazione) ----------
    const parseUrls = (raw) => (raw || "").split(/[\r\n,;]+/).map((u) => String(u).trim().replace(/^["']|["']$/g, "")).filter((u) => /^https?:\/\//i.test(u));

    const onFiles = async (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = "";
        if (!files.length) return;
        if (currentId) return uploadFilesNow(currentId, files);
        const room = MAX - total;
        if (room <= 0) return toast.error(`Massimo ${MAX} foto.`);
        setUploading(true);
        try {
            const nextStaged = [];
            for (const rawFile of files.slice(0, room)) {
                const prepared = await prepareWorkPhotoFile(rawFile);
                nextStaged.push({
                    id: rid(),
                    kind: "file",
                    file: prepared.file,
                    preview: URL.createObjectURL(prepared.file),
                });
            }
            setStaged((prev) => [...prev, ...nextStaged]);
        } catch (err) {
            toast.error(err?.message || "Formato foto non valido (JPG, PNG, WebP).");
        } finally {
            setUploading(false);
        }
    };

    const onAddUrls = () => {
        const urls = parseUrls(urlInput);
        if (!urls.length) return toast.error("Nessun URL valido (usa http/https).");
        if (currentId) { uploadUrlsNow(currentId, urls); setUrlInput(""); return; }
        const room = MAX - total;
        if (room <= 0) return toast.error(`Massimo ${MAX} foto.`);
        setStaged((prev) => [...prev, ...urls.slice(0, room).map((u) => ({ id: rid(), kind: "url", url: u, preview: u }))]);
        setUrlInput("");
    };

    const onCsv = (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            const urls = parseUrls(String(reader.result || ""));
            if (!urls.length) return toast.error("Nessun URL valido nel CSV.");
            if (currentId) return uploadUrlsNow(currentId, urls);
            const room = MAX - total;
            if (room <= 0) return toast.error(`Massimo ${MAX} foto.`);
            setStaged((prev) => [...prev, ...urls.slice(0, room).map((u) => ({ id: rid(), kind: "url", url: u, preview: u }))]);
        };
        reader.onerror = () => toast.error("Impossibile leggere il CSV.");
        reader.readAsText(file);
    };

    const removeStaged = (id) => setStaged((prev) => prev.filter((s) => s.id !== id));

    const delFoto = async (fid) => {
        try {
            const { data } = await api.delete(`/annunci/${currentId}/foto/${fid}`);
            setFoto(Array.isArray(data?.foto) ? data.foto : []); onSaved?.();
        } catch (err) { toast.error(formatApiError(err)); }
    };

    const uploadStaged = async (id) => {
        const files = staged.filter((s) => s.kind === "file").map((s) => s.file);
        const urls = staged.filter((s) => s.kind === "url").map((s) => s.url);
        if (files.length) {
            const fd = new FormData();
            files.forEach((file) => fd.append("files", file));
            await api.post(`/annunci/${id}/foto`, fd);
        }
        if (urls.length) await api.post(`/annunci/${id}/foto-url`, { urls });
        setStaged([]);
    };

    const submit = async () => {
        if (f.titolo.trim().length < 3) return toast.error("Inserisci un titolo (min 3 caratteri).");
        if (f.descrizione.trim().length < 10) return toast.error("La descrizione deve avere almeno 10 caratteri.");
        if (!f.categoria) return toast.error("Scegli una categoria.");
        if (f.zona.trim().length < 2) return toast.error("Inserisci la zona.");
        if (!(Number(f.prezzo) > 0)) return toast.error("Inserisci un prezzo valido.");
        if (f.telefono.trim().length < 5) return toast.error("Inserisci un numero di telefono per i contatti.");
        setBusy(true);
        try {
            const payload = {
                titolo: f.titolo.trim(),
                descrizione: f.descrizione.trim(),
                categoria: f.categoria,
                sottocategoria: f.sottocategoria || null,
                categoria_slug: String(f.categoria_slug || "").trim() || null,
                zona: f.zona.trim(),
                prezzo: Number(f.prezzo),
                iva_inclusa: Boolean(f.iva_inclusa),
                stato: f.stato,
                telefono: f.telefono.trim(),
            };
            if (currentId) {
                await api.put(`/annunci/${currentId}`, payload);
                let photoErrMsg = "";
                if (staged.length) {
                    try {
                        await uploadStaged(currentId);
                    } catch (photoErr) {
                        photoErrMsg = formatApiError(photoErr);
                    }
                }
                if (photoErrMsg) {
                    toast.error(`Annuncio aggiornato, ma errore nel caricamento foto: ${photoErrMsg}`);
                } else {
                    toast.success("Annuncio aggiornato.");
                }
                await onSaved?.();
                setOpen(false);
            } else {
                const { data } = await api.post("/annunci/privato", payload);
                let photoErrMsg = "";
                const stagedCount = staged.length;
                if (stagedCount && data?.id) {
                    try {
                        await uploadStaged(data.id);
                    } catch (photoErr) {
                        photoErrMsg = formatApiError(photoErr);
                    }
                }
                if (photoErrMsg) {
                    toast.error(`Prodotto salvato su Neon, ma errore nel caricamento foto: ${photoErrMsg}`);
                } else {
                    toast.success(`Prodotto pubblicato!${stagedCount ? ` ${stagedCount} foto caricate.` : ""}`);
                }
                await onSaved?.(data);
                setOpen(false);
            }
        } catch (e) { toast.error(formatApiError(e)); }
        finally { setBusy(false); }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>{trigger}</DialogTrigger>
            <DialogContent className="bg-navy-700 border-white/10 text-white max-w-lg max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="font-display font-black text-xl">{edit ? "Modifica annuncio" : "Vendi un prodotto"}</DialogTitle>
                    <DialogDescription className="text-slate-400 text-sm">Pubblica un prodotto usato nel Marketplace. Gli acquirenti ti contatteranno al numero indicato.</DialogDescription>
                </DialogHeader>
                <div className="space-y-3 mt-2">
                    <div className="space-y-1.5">
                        <Label className="text-slate-300 text-xs">Titolo</Label>
                        <Input data-testid="vendi-titolo" value={f.titolo} onChange={(e) => set("titolo", e.target.value)} placeholder="Es. Tagliaerba a benzina usato" className={inputCls} />
                    </div>
                    <div className="space-y-1.5">
                        <Label className="text-slate-300 text-xs">Descrizione</Label>
                        <Textarea data-testid="vendi-descrizione" rows={3} value={f.descrizione} onChange={(e) => set("descrizione", e.target.value)} placeholder="Condizioni, anno, accessori inclusi…" className={inputCls} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">Categoria</Label>
                            <Select value={f.categoria} onValueChange={handleCategoryChange}>
                                <SelectTrigger data-testid="vendi-categoria" className={inputCls}><SelectValue placeholder="Scegli" /></SelectTrigger>
                                <SelectContent className="bg-navy-700 border-white/10 text-white">
                                    {(Array.isArray(effectiveMeta?.categorie) ? effectiveMeta.categorie : []).map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">Sottocategoria</Label>
                            {cascade.isTreeRoot && cascade.levels[0] && !customSubMode ? (
                                <Select
                                    key={`${f.categoria || "none"}-lvl0`}
                                    value={cascade.levels[0]?.selectedNode?.slug || undefined}
                                    onValueChange={(v) => handleCascadeLevelSelect(0, v)}
                                    disabled={!f.categoria}
                                >
                                    <SelectTrigger data-testid="vendi-sottocategoria" className={inputCls}><SelectValue placeholder="Scegli sottocategoria (facoltativa)" /></SelectTrigger>
                                    <SelectContent className="bg-navy-700 border-white/10 text-white">
                                        <SelectItem value={LEVEL_NONE_VALUE}>Tutte / Nessuna</SelectItem>
                                        {cascade.levels[0].options.map((opt) => (
                                            <SelectItem key={opt.slug} value={opt.slug}>{opt.nome}</SelectItem>
                                        ))}
                                        <SelectItem value="__custom__">Altra / Personalizzata…</SelectItem>
                                    </SelectContent>
                                </Select>
                            ) : (
                                <>
                                    <Select
                                        key={f.categoria || "none"}
                                        value={customSubMode ? "__custom__" : sottocats.includes(f.sottocategoria) ? f.sottocategoria : undefined}
                                        onValueChange={(v) => {
                                            if (v === "__custom__") {
                                                setCustomSubMode(true);
                                                setF((p) => ({ ...p, sottocategoria: "", categoria_slug: "" }));
                                            } else {
                                                setCustomSubMode(false);
                                                const node = resolveProductCategoryNode(effectiveMeta, f.categoria, v);
                                                setF((p) => ({ ...p, sottocategoria: v, categoria_slug: node?.slug || "" }));
                                            }
                                        }}
                                        disabled={!f.categoria}
                                    >
                                        <SelectTrigger data-testid="vendi-sottocategoria" className={inputCls}><SelectValue placeholder={f.categoria ? "Scegli sottocategoria (facoltativa)" : "Prima scegli una categoria"} /></SelectTrigger>
                                        <SelectContent className="bg-navy-700 border-white/10 text-white">
                                            {sottocats.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                                            <SelectItem value="__custom__">Altra / Personalizzata…</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    {customSubMode && (
                                        <Input
                                            value={f.sottocategoria}
                                            onChange={(e) => setF((p) => ({ ...p, sottocategoria: e.target.value, categoria_slug: "" }))}
                                            placeholder="Inserisci sottocategoria"
                                            className={`${inputCls} mt-2`}
                                        />
                                    )}
                                </>
                            )}
                        </div>
                    </div>
                    {cascade.isTreeRoot && !customSubMode && cascade.levels.length > 1 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {cascade.levels.slice(1).map((lvl, sliceIdx) => {
                                const levelIdx = sliceIdx + 1;
                                const parentName = cascade.selectedNodes[levelIdx - 1]?.nome || f.categoria;
                                const labelText = lvl.depth === 3 ? "Tipologia prodotto" : "Dettaglio prodotto";
                                return (
                                    <div key={lvl.depth} className="space-y-1.5">
                                        <Label className="text-slate-300 text-xs">{labelText}</Label>
                                        <Select
                                            value={lvl.selectedNode?.slug || LEVEL_NONE_VALUE}
                                            onValueChange={(v) => handleCascadeLevelSelect(levelIdx, v)}
                                        >
                                            <SelectTrigger data-testid={`vendi-sottocategoria-level-${lvl.depth}`} className={inputCls}>
                                                <SelectValue placeholder={`Scegli in ${parentName}`} />
                                            </SelectTrigger>
                                            <SelectContent className="bg-navy-700 border-white/10 text-white">
                                                <SelectItem value={LEVEL_NONE_VALUE}>Tutto in {parentName}</SelectItem>
                                                {lvl.options.map((opt) => (
                                                    <SelectItem key={opt.slug} value={opt.slug}>{opt.nome}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">Zona</Label>
                            <Input data-testid="vendi-zona" value={f.zona} onChange={(e) => set("zona", e.target.value)} placeholder="Es. Bologna" className={inputCls} />
                        </div>
                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">Prezzo (€)</Label>
                            <Input data-testid="vendi-prezzo" type="number" min="1" value={f.prezzo} onChange={(e) => set("prezzo", e.target.value)} placeholder="180" className={inputCls} />
                        </div>
                    </div>
                    <PrezzoIva
                        prezzo={f.prezzo}
                        ivaInclusa={Boolean(f.iva_inclusa)}
                        onChangeIvaInclusa={(val) => set("iva_inclusa", val)}
                        compact
                        testIdPrefix="vendi-prezzo-iva"
                    />
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs">Stato</Label>
                            <Select value={f.stato} onValueChange={(v) => set("stato", v)}>
                                <SelectTrigger data-testid="vendi-stato" className={inputCls}><SelectValue /></SelectTrigger>
                                <SelectContent className="bg-navy-700 border-white/10 text-white">
                                    {(Array.isArray(effectiveMeta?.stati_usato) ? effectiveMeta.stati_usato : []).map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1.5">
                            <Label className="text-slate-300 text-xs flex items-center gap-1"><Phone className="h-3 w-3 text-brand" /> Telefono</Label>
                            <Input data-testid="vendi-telefono" value={f.telefono} onChange={(e) => set("telefono", e.target.value)} placeholder="+39 333 1234567" className={inputCls} />
                        </div>
                    </div>

                    {/* --- Foto (disponibili sia in creazione sia in modifica) --- */}
                    <div className="space-y-3 rounded-xl border border-white/10 p-3" data-testid="vendi-foto-section">
                        <Label className="text-slate-300 text-xs">Foto (max {MAX}) — {total}/{MAX}</Label>
                        <div className="flex flex-wrap gap-2">
                            {safeFoto.map((p) => (
                                <div key={p.id} className="relative">
                                    <img src={resolveFotoPath(p.path) || `${FILES_BASE}${p.path}`} alt="" className="h-16 w-16 rounded-lg object-contain bg-navy-900/95 p-0.5 border border-white/10" />
                                    <button type="button" onClick={() => delFoto(p.id)} data-testid={`vendi-foto-del-${p.id}`}
                                        className="absolute -top-2 -right-2 h-5 w-5 rounded-full bg-brand hover:bg-brand-dark text-white flex items-center justify-center"><X className="h-3 w-3" /></button>
                                </div>
                            ))}
                            {safeStaged.map((s) => (
                                <div key={s.id} className="relative">
                                    <img src={s.preview} alt="" className="h-16 w-16 rounded-lg object-contain bg-navy-900/95 p-0.5 border border-brand/40" />
                                    <span className="absolute bottom-0 inset-x-0 bg-brand/80 text-white text-[8px] text-center font-semibold rounded-b-lg">IN CODA</span>
                                    <button type="button" onClick={() => removeStaged(s.id)} data-testid={`vendi-staged-del-${s.id}`}
                                        className="absolute -top-2 -right-2 h-5 w-5 rounded-full bg-brand hover:bg-brand-dark text-white flex items-center justify-center"><X className="h-3 w-3" /></button>
                                </div>
                            ))}
                            {total < MAX && (
                                <label className="h-16 w-16 rounded-lg border border-dashed border-white/20 flex items-center justify-center cursor-pointer hover:border-brand" data-testid="vendi-foto-upload">
                                    {uploading ? <Loader2 className="h-5 w-5 animate-spin text-brand" /> : <Upload className="h-5 w-5 text-slate-400" />}
                                    <input type="file" accept="image/*" multiple hidden onChange={onFiles} disabled={uploading} />
                                </label>
                            )}
                        </div>
                        <div className="space-y-1.5 border-t border-white/10 pt-3">
                            <Label className="text-slate-300 text-xs flex items-center gap-1.5"><Link2 className="h-3.5 w-3.5 text-brand" /> Aggiungi da URL (uno per riga o virgola)</Label>
                            <Textarea data-testid="vendi-foto-url-input" value={urlInput} onChange={(e) => setUrlInput(e.target.value)} rows={2} placeholder={"https://.../foto1.jpg\nhttps://.../foto2.jpg"} className={inputCls} disabled={uploading || total >= MAX} />
                            <div className="flex flex-wrap items-center gap-2">
                                <Button type="button" size="sm" onClick={onAddUrls} disabled={uploading || !urlInput.trim() || total >= MAX}
                                    data-testid="vendi-foto-url-add" className="rounded-full bg-brand hover:bg-brand-dark text-white font-semibold">
                                    {uploading ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Link2 className="h-4 w-4 mr-1" />} Aggiungi URL
                                </Button>
                                <label className={`inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-300 cursor-pointer hover:border-brand hover:text-white ${(uploading || total >= MAX) ? "opacity-50 pointer-events-none" : ""}`} data-testid="vendi-foto-csv-upload">
                                    <FileUp className="h-4 w-4" /> Carica CSV di foto
                                    <input type="file" accept=".csv,text/csv,text/plain" hidden onChange={onCsv} disabled={uploading || total >= MAX} />
                                </label>
                            </div>
                            {!currentId && staged.length > 0 && <p className="text-[11px] text-slate-500">Le foto in coda verranno caricate automaticamente quando pubblichi.</p>}
                        </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                        <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-full border-white/20 text-white hover:bg-white/10">Chiudi</Button>
                        <Button type="button" onClick={submit} disabled={busy || uploading} data-testid="vendi-submit"
                            className="rounded-full bg-gradient-to-r from-orange-600 to-amber-500 hover:to-amber-400 text-white font-semibold">
                            {busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}
                            {currentId ? "Salva modifiche" : "Pubblica prodotto"}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

export function VenditePrivato() {
    const { user, loading: authLoading } = useAuth();
    const [items, setItems] = useState(null);
    const [loading, setLoading] = useState(false);
    const [loadError, setLoadError] = useState("");
    const [meta, setMeta] = useState(DEFAULT_ANNUNCI_META);

    const load = useCallback(async () => {
        if (authLoading) return;
        if (!user?.id) {
            setItems([]);
            setLoadError("");
            setLoading(false);
            return;
        }
        setLoading(true);
        setLoadError("");
        const [mRes, rRes] = await Promise.allSettled([
            api.get("/annunci/meta"),
            api.get("/annunci/mine", { params: { _t: Date.now() } }),
        ]);
        if (mRes.status === "fulfilled" && mRes.value?.data && typeof mRes.value.data === "object") {
            setMeta(mergeAnnunciMeta(mRes.value.data));
        } else {
            setMeta(DEFAULT_ANNUNCI_META);
        }
        if (rRes.status === "fulfilled") {
            const payload = rRes.value?.data;
            const list = Array.isArray(payload) ? payload : Array.isArray(payload?.items) ? payload.items : null;
            if (list) {
                setItems(list);
                setLoadError("");
            } else {
                setLoadError("Risposta non valida dal server nel caricamento dei tuoi annunci.");
            }
        } else {
            const msg = formatApiError(rRes.reason);
            setLoadError(msg);
            if (rRes.reason?.response?.status !== 401) {
                toast.error(msg);
            }
        }
        setLoading(false);
    }, [authLoading, user?.id]);

    useEffect(() => { load(); }, [load]);

    const elimina = async (id) => {
        try {
            await api.delete(`/annunci/${id}`);
            setItems((prev) => (Array.isArray(prev) ? prev : []).filter((x) => x.id !== id));
            toast.success("Annuncio eliminato.");
        } catch (e) { toast.error(formatApiError(e)); }
    };

    const toggleVenduto = async (a) => {
        try {
            const { data } = await api.put(`/annunci/${a.id}`, { venduto: !a.venduto });
            setItems((prev) => (Array.isArray(prev) ? prev : []).map((x) => (x.id === a.id ? data : x)));
            toast.success(data.venduto ? "Segnato come venduto: non appare più nel Marketplace." : "Rimesso in vendita.");
        } catch (e) { toast.error(formatApiError(e)); }
    };

    const safeItems = Array.isArray(items) ? items : [];

    return (
        <div className="space-y-5" data-testid="dashboard-vendite">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <p className="text-sm text-slate-400">Vendi i tuoi prodotti usati. Gli acquirenti ti contatteranno al numero che indichi.</p>
                <VendiDialog meta={meta} onSaved={load} trigger={
                    <Button data-testid="vendi-nuovo-button" className="w-full sm:w-auto justify-center rounded-full bg-brand hover:bg-brand-dark text-white font-semibold shrink-0">
                        <Plus className="h-4 w-4 mr-1.5" /> Vendi un prodotto
                    </Button>
                } />
            </div>

            {loadError && (
                <div className="rounded-2xl border border-brand/40 bg-brand/10 p-4 flex flex-wrap items-center justify-between gap-3" data-testid="dashboard-vendite-error">
                    <div className="flex items-start gap-2.5 text-sm text-slate-200">
                        <AlertCircle className="h-5 w-5 text-brand shrink-0 mt-0.5" />
                        <div>
                            <p className="font-semibold text-white">Impossibile caricare i tuoi annunci</p>
                            <p className="text-xs text-slate-300 mt-0.5">{loadError}</p>
                        </div>
                    </div>
                    <Button type="button" size="sm" variant="outline" onClick={load} className="rounded-full border-brand/40 text-white hover:bg-brand/20">
                        Riprova
                    </Button>
                </div>
            )}

            {loading && items === null && !loadError && (
                <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-10 text-center text-slate-400 text-sm flex items-center justify-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-brand" /> Caricamento dei tuoi annunci…
                </div>
            )}

            {!loading && !loadError && Array.isArray(items) && safeItems.length === 0 && (
                <div className="rounded-3xl border border-white/10 bg-navy-700/60 p-10 text-center" data-testid="dashboard-vendite-empty">
                    <Tag className="h-10 w-10 text-slate-500 mx-auto" />
                    <h3 className="mt-4 font-display font-bold text-white text-lg">Nessun prodotto in vendita</h3>
                    <p className="mt-1 text-sm text-slate-400">Pubblica il tuo primo annuncio: è gratuito e lo vedranno tutti nel Marketplace.</p>
                </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
                {safeItems.map((a) => {
                    const isHidden = a.attivo === false || a.disponibile === false;
                    return (
                        <div key={a.id} className="rounded-2xl border border-white/10 bg-navy-700/60 overflow-hidden flex flex-col" data-testid={`vendita-card-${a.id}`}>
                            <div className="relative h-40 w-full bg-navy-900/95 flex items-center justify-center p-2">
                                <img src={annuncioImg(a)} alt={a.titolo} className={`max-h-full max-w-full object-contain ${a.venduto || isHidden ? "opacity-50" : ""}`} />
                                {a.venduto ? (
                                    <span data-testid={`vendita-venduto-badge-${a.id}`} className="absolute top-2 right-2 rounded-full bg-navy-900/90 border border-white/20 text-slate-200 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide shadow-lg">Venduto</span>
                                ) : isHidden ? (
                                    <span data-testid={`vendita-nascosto-badge-${a.id}`} className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-navy-900/90 border border-white/15 text-slate-300 font-bold px-2.5 py-1 text-[11px] uppercase tracking-wide shadow-lg">
                                        <EyeOff className="h-3 w-3" /> Nascosto
                                    </span>
                                ) : (
                                    <span data-testid={`vendita-pubblicato-badge-${a.id}`} className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-brand text-white px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide shadow-lg">
                                        <Eye className="h-3 w-3" /> Pubblicato
                                    </span>
                                )}
                            </div>
                            <div className="p-4 flex flex-col flex-1">
                                <h4 className="font-display font-bold text-white">{a.titolo}</h4>
                                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                                    <span className="flex items-center gap-1"><MapPin className="h-3 w-3 text-brand" /> {a.zona}</span>
                                    <span className="rounded-full bg-white/5 border border-white/10 px-2 py-0.5">{a.categoria}</span>
                                </div>
                                <div className="mt-2">
                                    <p className="font-display font-black text-brand text-lg">{prezzoLabel(a)}</p>
                                    <PrezzoIvaLine
                                        prezzo={a.prezzo}
                                        ivaInclusa={a.iva_inclusa !== undefined ? Boolean(a.iva_inclusa) : true}
                                        testIdPrefix={`vendi-card-iva-${a.id}`}
                                    />
                                </div>
                                <div className="mt-auto pt-3 flex flex-wrap items-center gap-2">
                                    <Button size="sm" variant="outline" onClick={() => toggleVenduto(a)} data-testid={`vendita-venduto-${a.id}`}
                                        className={`rounded-full ${a.venduto ? "border-brand/40 text-brand hover:bg-brand/10" : "border-white/20 text-white hover:bg-white/10"}`}>
                                        {a.venduto ? <><RotateCcw className="h-3.5 w-3.5 mr-1" /> Rimetti in vendita</> : <><CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Venduto</>}
                                    </Button>
                                    <VendiDialog meta={meta} record={a} onSaved={load} trigger={
                                        <Button size="sm" variant="outline" data-testid={`vendita-edit-${a.id}`} className="rounded-full border-white/20 text-white hover:bg-white/10">
                                            <Pencil className="h-3.5 w-3.5 mr-1" /> Modifica
                                        </Button>
                                    } />
                                    <Button size="sm" variant="outline" onClick={() => elimina(a.id, a.titolo)} data-testid={`vendita-delete-${a.id}`}
                                        className="rounded-full border-white/20 text-slate-300 hover:text-white hover:bg-white/10">
                                        <Trash2 className="h-3.5 w-3.5 mr-1" /> Elimina
                                    </Button>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
