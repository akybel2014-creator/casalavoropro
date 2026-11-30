import { useEffect, useRef, useState } from "react";
import type * as React from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Circle,
  Cloud,
  CloudOff,
  Download,
  Euro,
  FileJson,
  FolderKanban,
  HardDrive,
  LayoutDashboard,
  MapPin,
  Phone,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Wrench,
} from "lucide-react";
import { Button as RawButton } from "@/components/ui/button";
import { Input as RawInput } from "@/components/ui/input";
import { Label as RawLabel } from "@/components/ui/label";
import { Textarea as RawTextarea } from "@/components/ui/textarea";

const Button = RawButton as React.ComponentType<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link";
    size?: "default" | "sm" | "lg" | "icon";
    asChild?: boolean;
  }
>;
const Input = RawInput as React.ComponentType<React.InputHTMLAttributes<HTMLInputElement>>;
const Label = RawLabel as React.ComponentType<React.LabelHTMLAttributes<HTMLLabelElement>>;
const Textarea = RawTextarea as React.ComponentType<React.TextareaHTMLAttributes<HTMLTextAreaElement>>;
import { useAuth } from "@/context/AuthContext";
import { formatApiError } from "@/lib/api";
import {
  type CantiereStato,
  type GestionaleCantiere,
  type GestionaleCliente,
  type GestionaleMovimento,
  type GestionaleScadenza,
  type GestionaleSnapshot,
  type MovimentoStato,
  type MovimentoTipo,
  type ScadenzaTipo,
  createDemoGestionaleSnapshot,
  createEmptySnapshot,
  createGestionaleId,
  exportGestionaleJson,
  fetchGestionaleStatus,
  loadLocalGestionale,
  parseGestionaleBackupFile,
  saveLocalGestionale,
  syncGestionaleWithCloud,
} from "@/lib/gestionaleStore";

const inputCls = "bg-navy/70 border-white/10 text-white placeholder:text-slate-500";
const selectCls =
  "w-full rounded-xl bg-navy/70 border border-white/10 text-white px-3 py-2 text-sm outline-none focus:border-brand";

const CANTIERE_STATI: Record<CantiereStato, { label: string; cls: string }> = {
  pianificato: { label: "Pianificato", cls: "bg-amber-500/15 text-amber-400" },
  in_corso: { label: "In corso", cls: "bg-blue-500/15 text-blue-400" },
  completato: { label: "Completato", cls: "bg-emerald-500/15 text-emerald-400" },
  fatturato: { label: "Fatturato", cls: "bg-brand/15 text-brand" },
};

const MOVIMENTO_TIPI: Record<MovimentoTipo, { label: string; cls: string }> = {
  preventivo: { label: "Preventivo", cls: "bg-blue-500/15 text-blue-300" },
  fattura: { label: "Fattura", cls: "bg-emerald-500/15 text-emerald-300" },
  spesa: { label: "Spesa", cls: "bg-red-500/15 text-red-300" },
};

const MOVIMENTO_STATI: Record<MovimentoStato, string> = {
  bozza: "Bozza",
  inviato: "Inviato",
  accettato: "Accettato",
  pagato: "Pagato",
};

const SCADENZA_TIPI: Record<ScadenzaTipo, string> = {
  sopralluogo: "Sopralluogo",
  cantiere: "Cantiere",
  fiscale: "Fiscale / Scadenza",
  materiali: "Ordine Materiali",
};

type TabKey = "cantieri" | "clienti" | "movimenti" | "scadenze";

function formatEur(val: number): string {
  return `€ ${Number(val || 0).toLocaleString("it-IT", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "Mai";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function Gestionale() {
  const { user } = useAuth();
  const [data, setData] = useState<GestionaleSnapshot>(() => loadLocalGestionale());
  const [tab, setTab] = useState<TabKey>("cantieri");
  const [search, setSearch] = useState("");
  const [cantiereFilter, setCantiereFilter] = useState<"tutti" | CantiereStato>("tutti");
  const [syncing, setSyncing] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<{
    checked: boolean;
    neonConfigured: boolean;
    storage: "neon" | "memory";
  }>({ checked: false, neonConfigured: false, storage: "memory" });

  const importInputRef = useRef<HTMLInputElement | null>(null);

  // Forms state
  const [cantiereForm, setCantiereForm] = useState({
    titolo: "",
    cliente_id: "",
    cliente_nome: "",
    indirizzo: "",
    categoria: "",
    data_inizio: new Date().toISOString().slice(0, 10),
    data_fine: "",
    stato: "pianificato" as CantiereStato,
    importo_preventivo: "",
    costi_materiali: "",
    note: "",
  });

  const [clienteForm, setClienteForm] = useState({
    nome: "",
    telefono: "",
    email: "",
    indirizzo: "",
    piva_cf: "",
    note: "",
  });

  const [movimentoForm, setMovimentoForm] = useState({
    tipo: "preventivo" as MovimentoTipo,
    numero: "",
    titolo: "",
    cliente_nome: "",
    cantiere_id: "",
    data: new Date().toISOString().slice(0, 10),
    importo: "",
    stato: "bozza" as MovimentoStato,
    note: "",
  });

  const [scadenzaForm, setScadenzaForm] = useState({
    titolo: "",
    data: new Date().toISOString().slice(0, 10),
    ora: "09:00",
    tipo: "sopralluogo" as ScadenzaTipo,
    note: "",
  });

  // Unica lettura di stato cloud all'avvio / cambio utente (nessun loop su `data`)
  useEffect(() => {
    let active = true;
    fetchGestionaleStatus()
      .then((res) => {
        if (!active) return;
        setCloudStatus({
          checked: true,
          neonConfigured: Boolean(res.neon_configured),
          storage: res.storage || "memory",
        });
      })
      .catch(() => {
        if (!active) return;
        setCloudStatus({ checked: true, neonConfigured: false, storage: "memory" });
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  // Salvataggio locale immediato ad ogni modifica utente
  const commitLocal = (updater: (prev: GestionaleSnapshot) => GestionaleSnapshot) => {
    setData((prev) => {
      const next = updater(prev);
      return saveLocalGestionale(next, true);
    });
  };

  // ---------- HANDLERS CANTIERI ----------
  const addCantiere = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cantiereForm.titolo.trim()) {
      toast.error("Inserisci il titolo del cantiere o lavoro.");
      return;
    }
    const linkedCliente = data.clienti.find((c) => c.id === cantiereForm.cliente_id);
    const now = new Date().toISOString();
    const item: GestionaleCantiere = {
      id: createGestionaleId("cnt"),
      titolo: cantiereForm.titolo.trim(),
      cliente_id: cantiereForm.cliente_id,
      cliente_nome: linkedCliente?.nome || cantiereForm.cliente_nome.trim(),
      indirizzo: cantiereForm.indirizzo.trim() || linkedCliente?.indirizzo || "",
      categoria: cantiereForm.categoria.trim(),
      data_inizio: cantiereForm.data_inizio,
      data_fine: cantiereForm.data_fine,
      stato: cantiereForm.stato,
      importo_preventivo: Math.max(0, Number(cantiereForm.importo_preventivo) || 0),
      costi_materiali: Math.max(0, Number(cantiereForm.costi_materiali) || 0),
      note: cantiereForm.note.trim(),
      updated_at: now,
    };
    commitLocal((prev) => ({ ...prev, cantieri: [item, ...prev.cantieri] }));
    setCantiereForm({
      titolo: "",
      cliente_id: "",
      cliente_nome: "",
      indirizzo: "",
      categoria: "",
      data_inizio: new Date().toISOString().slice(0, 10),
      data_fine: "",
      stato: "pianificato",
      importo_preventivo: "",
      costi_materiali: "",
      note: "",
    });
    toast.success("Cantiere salvato in locale.");
  };

  const updateCantiereStato = (id: string, stato: CantiereStato) => {
    const now = new Date().toISOString();
    commitLocal((prev) => ({
      ...prev,
      cantieri: prev.cantieri.map((c) => (c.id === id ? { ...c, stato, updated_at: now } : c)),
    }));
  };

  const removeCantiere = (id: string) => {
    const now = new Date().toISOString();
    commitLocal((prev) => ({
      ...prev,
      cantieri: prev.cantieri.filter((c) => c.id !== id),
      deleted_ids: { ...prev.deleted_ids, [id]: now },
    }));
    toast.success("Cantiere rimosso.");
  };

  // ---------- HANDLERS CLIENTI ----------
  const addCliente = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clienteForm.nome.trim()) {
      toast.error("Inserisci il nome del cliente.");
      return;
    }
    const now = new Date().toISOString();
    const item: GestionaleCliente = {
      id: createGestionaleId("cli"),
      nome: clienteForm.nome.trim(),
      telefono: clienteForm.telefono.trim(),
      email: clienteForm.email.trim(),
      indirizzo: clienteForm.indirizzo.trim(),
      piva_cf: clienteForm.piva_cf.trim(),
      note: clienteForm.note.trim(),
      updated_at: now,
    };
    commitLocal((prev) => ({ ...prev, clienti: [item, ...prev.clienti] }));
    setClienteForm({ nome: "", telefono: "", email: "", indirizzo: "", piva_cf: "", note: "" });
    toast.success("Cliente salvato in rubrica.");
  };

  const removeCliente = (id: string) => {
    const now = new Date().toISOString();
    commitLocal((prev) => ({
      ...prev,
      clienti: prev.clienti.filter((c) => c.id !== id),
      deleted_ids: { ...prev.deleted_ids, [id]: now },
    }));
    toast.success("Cliente rimosso.");
  };

  // ---------- HANDLERS MOVIMENTI ----------
  const addMovimento = (e: React.FormEvent) => {
    e.preventDefault();
    if (!movimentoForm.titolo.trim()) {
      toast.error("Inserisci una descrizione per il documento o spesa.");
      return;
    }
    const now = new Date().toISOString();
    const item: GestionaleMovimento = {
      id: createGestionaleId("mov"),
      tipo: movimentoForm.tipo,
      numero: movimentoForm.numero.trim(),
      titolo: movimentoForm.titolo.trim(),
      cliente_nome: movimentoForm.cliente_nome.trim(),
      cantiere_id: movimentoForm.cantiere_id,
      data: movimentoForm.data,
      importo: Math.max(0, Number(movimentoForm.importo) || 0),
      stato: movimentoForm.stato,
      note: movimentoForm.note.trim(),
      updated_at: now,
    };
    commitLocal((prev) => ({ ...prev, movimenti: [item, ...prev.movimenti] }));
    setMovimentoForm({
      tipo: movimentoForm.tipo,
      numero: "",
      titolo: "",
      cliente_nome: "",
      cantiere_id: "",
      data: new Date().toISOString().slice(0, 10),
      importo: "",
      stato: "bozza",
      note: "",
    });
    toast.success("Voce contabile salvata in locale.");
  };

  const updateMovimentoStato = (id: string, stato: MovimentoStato) => {
    const now = new Date().toISOString();
    commitLocal((prev) => ({
      ...prev,
      movimenti: prev.movimenti.map((m) => (m.id === id ? { ...m, stato, updated_at: now } : m)),
    }));
  };

  const removeMovimento = (id: string) => {
    const now = new Date().toISOString();
    commitLocal((prev) => ({
      ...prev,
      movimenti: prev.movimenti.filter((m) => m.id !== id),
      deleted_ids: { ...prev.deleted_ids, [id]: now },
    }));
    toast.success("Voce rimossa.");
  };

  // ---------- HANDLERS SCADENZE ----------
  const addScadenza = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scadenzaForm.titolo.trim()) {
      toast.error("Inserisci il titolo dell'appuntamento o scadenza.");
      return;
    }
    const now = new Date().toISOString();
    const item: GestionaleScadenza = {
      id: createGestionaleId("scd"),
      titolo: scadenzaForm.titolo.trim(),
      data: scadenzaForm.data,
      ora: scadenzaForm.ora,
      tipo: scadenzaForm.tipo,
      completato: false,
      note: scadenzaForm.note.trim(),
      updated_at: now,
    };
    commitLocal((prev) => ({ ...prev, scadenze: [item, ...prev.scadenze] }));
    setScadenzaForm({
      titolo: "",
      data: new Date().toISOString().slice(0, 10),
      ora: "09:00",
      tipo: "sopralluogo",
      note: "",
    });
    toast.success("Promemoria salvato.");
  };

  const toggleScadenza = (id: string) => {
    const now = new Date().toISOString();
    commitLocal((prev) => ({
      ...prev,
      scadenze: prev.scadenze.map((s) =>
        s.id === id ? { ...s, completato: !s.completato, updated_at: now } : s
      ),
    }));
  };

  const removeScadenza = (id: string) => {
    const now = new Date().toISOString();
    commitLocal((prev) => ({
      ...prev,
      scadenze: prev.scadenze.filter((s) => s.id !== id),
      deleted_ids: { ...prev.deleted_ids, [id]: now },
    }));
    toast.success("Promemoria eliminato.");
  };

  // ---------- BACKUP JSON & SYNC CLOUD ON-DEMAND ----------
  const handleExportBackup = () => {
    exportGestionaleJson(data);
    toast.success("Backup .json esportato!");
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const restored = await parseGestionaleBackupFile(file);
      const saved = saveLocalGestionale(restored, true);
      setData(saved);
      toast.success("Backup .json ripristinato con successo!");
    } catch (err: any) {
      toast.error(err?.message || "Impossibile importare il file JSON.");
    } finally {
      if (importInputRef.current) importInputRef.current.value = "";
    }
  };

  const handleLoadDemo = () => {
    const demo = saveLocalGestionale(createDemoGestionaleSnapshot(), true);
    setData(demo);
    toast.success("Dati di esempio caricati in locale.");
  };

  const handleResetLocal = () => {
    const empty = saveLocalGestionale(createEmptySnapshot(), true);
    setData(empty);
    toast.success("Archivio locale svuotato.");
  };

  const handleCloudSync = async () => {
    if (!user) {
      toast.info("Accedi o registrati per sincronizzare i dati su Cloud Neon. I tuoi dati locali restano al sicuro su questo dispositivo.");
      return;
    }
    setSyncing(true);
    try {
      const res = await syncGestionaleWithCloud(data);
      setData(res.snapshot);
      toast.success(
        res.storage === "neon"
          ? "Sincronizzazione completata con Neon PostgreSQL!"
          : "Sincronizzazione completata con il server dell'istanza."
      );
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setSyncing(false);
    }
  };

  // ---------- METRICHE & FILTRI ----------
  const q = search.trim().toLowerCase();
  const filteredCantieri = data.cantieri.filter((c) => {
    if (cantiereFilter !== "tutti" && c.stato !== cantiereFilter) return false;
    if (!q) return true;
    return (
      c.titolo.toLowerCase().includes(q) ||
      c.cliente_nome.toLowerCase().includes(q) ||
      c.indirizzo.toLowerCase().includes(q) ||
      c.categoria.toLowerCase().includes(q)
    );
  });

  const filteredClienti = data.clienti.filter((c) => {
    if (!q) return true;
    return (
      c.nome.toLowerCase().includes(q) ||
      c.telefono.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.indirizzo.toLowerCase().includes(q)
    );
  });

  const filteredMovimenti = data.movimenti.filter((m) => {
    if (!q) return true;
    return (
      m.titolo.toLowerCase().includes(q) ||
      m.numero.toLowerCase().includes(q) ||
      m.cliente_nome.toLowerCase().includes(q)
    );
  });

  const filteredScadenze = data.scadenze.filter((s) => {
    if (!q) return true;
    return s.titolo.toLowerCase().includes(q) || s.note.toLowerCase().includes(q);
  });

  const cantieriAttivi = data.cantieri.filter((c) => c.stato === "pianificato" || c.stato === "in_corso").length;
  const totalePreventivi = data.cantieri.reduce((acc, c) => acc + (c.importo_preventivo || 0), 0);
  const totaleSpeseMov = data.movimenti
    .filter((m) => m.tipo === "spesa")
    .reduce((acc, m) => acc + (m.importo || 0), 0);
  const totaleCostiCantieri = data.cantieri.reduce((acc, c) => acc + (c.costi_materiali || 0), 0);
  const totaleSpese = totaleSpeseMov + totaleCostiCantieri;
  const scadenzeAperte = data.scadenze.filter((s) => !s.completato).length;
  const isEmpty =
    data.clienti.length === 0 &&
    data.cantieri.length === 0 &&
    data.movimenti.length === 0 &&
    data.scadenze.length === 0;

  return (
    <div className="min-h-screen bg-navy grid-pattern px-4 pt-28 sm:pt-32 pb-24" data-testid="gestionale-page">
      <div className="max-w-7xl mx-auto">
        {/* Header del Gestionale + Stato Local-First & Sync */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 rounded-3xl border border-white/10 bg-navy-700/70 backdrop-blur-xl p-6 sm:p-8 shadow-2xl">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand/15 px-3 py-1 text-xs font-bold text-brand uppercase tracking-wider">
                <Wrench className="h-3.5 w-3.5" /> Gestionale Artigiani
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-400">
                <HardDrive className="h-3.5 w-3.5" /> Local-First · Salvataggio immediato
              </span>
              {cloudStatus.checked && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                    cloudStatus.neonConfigured
                      ? "bg-blue-500/15 text-blue-300"
                      : "bg-white/10 text-slate-300"
                  }`}
                >
                  {cloudStatus.neonConfigured ? (
                    <>
                      <Cloud className="h-3.5 w-3.5" /> Sync Neon disponibile
                    </>
                  ) : (
                    <>
                      <CloudOff className="h-3.5 w-3.5" /> Modalità locale / preview
                    </>
                  )}
                </span>
              )}
            </div>
            <h1 className="mt-3 font-display font-black text-2xl sm:text-3xl lg:text-4xl text-white tracking-tight">
              Cantieri, Clienti &amp; Contabilità Lavori
            </h1>
            <p className="mt-1.5 text-sm text-slate-300 max-w-2xl">
              Ogni modifica viene salvata istantaneamente sul tuo dispositivo, anche offline. Esporta un backup{" "}
              <code className="text-brand font-semibold">.json</code> in qualsiasi momento o sincronizza su cloud quando vuoi.
            </p>
            <p className="mt-2 text-xs text-slate-400">
              Ultimo salvataggio locale: <strong className="text-slate-200">{formatDateTime(data.updated_at)}</strong>
              {" · "}
              Ultimo sync cloud: <strong className="text-slate-200">{formatDateTime(data.last_synced_at)}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportFile}
              className="hidden"
              data-testid="gestionale-import-input"
            />
            <Button
              type="button"
              variant="outline"
              onClick={handleExportBackup}
              data-testid="gestionale-export-button"
              className="rounded-xl border-white/15 bg-navy/60 text-white hover:bg-white/10"
            >
              <Download className="h-4 w-4 mr-2 text-brand" />
              Backup .json
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => importInputRef.current?.click()}
              data-testid="gestionale-import-button"
              className="rounded-xl border-white/15 bg-navy/60 text-white hover:bg-white/10"
            >
              <Upload className="h-4 w-4 mr-2 text-brand" />
              Ripristina .json
            </Button>
            {user ? (
              <Button
                type="button"
                disabled={syncing}
                onClick={handleCloudSync}
                data-testid="gestionale-sync-button"
                className="rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold shadow-lg shadow-orange-500/25"
              >
                <RefreshCw className={`h-4 w-4 mr-2 ${syncing ? "animate-spin" : ""}`} />
                {syncing ? "Sincronizzazione…" : "Sincronizza Cloud"}
              </Button>
            ) : (
              <Button
                asChild
                data-testid="gestionale-login-sync-button"
                className="rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold shadow-lg shadow-orange-500/25"
              >
                <Link to="/login" state={{ from: "/gestionale" }}>
                  <Cloud className="h-4 w-4 mr-2" />
                  Accedi per Sync Cloud
                </Link>
              </Button>
            )}
          </div>
        </div>

        {/* Azioni rapide demo / area azienda */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {isEmpty && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleLoadDemo}
                data-testid="gestionale-demo-button"
                className="rounded-full border-brand/40 bg-brand/10 text-brand hover:bg-brand hover:text-white"
              >
                <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                Carica dati di esempio
              </Button>
            )}
            {!isEmpty && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={handleResetLocal}
                className="rounded-full text-slate-400 hover:text-red-400 hover:bg-red-500/10"
              >
                <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                Svuota archivio locale
              </Button>
            )}
          </div>
          {user?.role === "azienda" && (
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-brand transition-colors"
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              Torna all'Area Aziende
            </Link>
          )}
        </div>

        {/* KPI Riepilogo */}
        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" data-testid="gestionale-kpis">
          <div className="rounded-2xl border border-white/10 bg-navy-700/60 p-4 sm:p-5">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Cantieri attivi</p>
            <p className="mt-2 font-display font-black text-2xl sm:text-3xl text-white">{cantieriAttivi}</p>
            <p className="mt-1 text-xs text-slate-400">{data.cantieri.length} totali registrati</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-navy-700/60 p-4 sm:p-5">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Valore cantieri</p>
            <p className="mt-2 font-display font-black text-2xl sm:text-3xl text-emerald-400">
              {formatEur(totalePreventivi)}
            </p>
            <p className="mt-1 text-xs text-slate-400">Margine stimato: {formatEur(totalePreventivi - totaleSpese)}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-navy-700/60 p-4 sm:p-5">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Costi &amp; Spese</p>
            <p className="mt-2 font-display font-black text-2xl sm:text-3xl text-brand">{formatEur(totaleSpese)}</p>
            <p className="mt-1 text-xs text-slate-400">Materiali e forniture</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-navy-700/60 p-4 sm:p-5">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Clienti &amp; Agenda</p>
            <p className="mt-2 font-display font-black text-2xl sm:text-3xl text-white">{data.clienti.length}</p>
            <p className="mt-1 text-xs text-slate-400">{scadenzeAperte} scadenze aperte</p>
          </div>
        </div>

        {/* Tab Navigation + Ricerca */}
        <div className="mt-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1" role="tablist">
            {[
              { key: "cantieri" as TabKey, label: "Cantieri", count: data.cantieri.length, Icon: FolderKanban },
              { key: "clienti" as TabKey, label: "Clienti", count: data.clienti.length, Icon: Users },
              { key: "movimenti" as TabKey, label: "Preventivi & Spese", count: data.movimenti.length, Icon: Receipt },
              { key: "scadenze" as TabKey, label: "Scadenze", count: data.scadenze.length, Icon: CalendarDays },
            ].map(({ key, label, count, Icon }) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                data-testid={`gestionale-tab-${key}`}
                onClick={() => setTab(key)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold border transition-colors whitespace-nowrap ${
                  tab === key
                    ? "border-brand bg-brand text-white shadow-md shadow-brand/20"
                    : "border-white/10 bg-navy-700/60 text-slate-300 hover:text-white hover:border-white/25"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
                <span className="rounded-full bg-black/20 px-2 py-0.5 text-xs">{count}</span>
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cerca nei record locali…"
              data-testid="gestionale-search-input"
              className="pl-9 bg-navy-700/70 border-white/10 text-white placeholder:text-slate-500"
            />
          </div>
        </div>

        {/* Contenuto Tab */}
        <div className="mt-6">
          {tab === "cantieri" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={addCantiere}
                data-testid="gestionale-cantiere-form"
                className="lg:col-span-4 rounded-3xl border border-white/10 bg-navy-700/70 p-5 sm:p-6 space-y-4"
              >
                <h2 className="font-display font-bold text-white text-lg flex items-center gap-2">
                  <Briefcase className="h-5 w-5 text-brand" /> Nuovo Cantiere / Lavoro
                </h2>
                <div className="space-y-1.5">
                  <Label className="text-slate-300">Titolo lavoro *</Label>
                  <Input
                    required
                    value={cantiereForm.titolo}
                    onChange={(e) => setCantiereForm({ ...cantiereForm, titolo: e.target.value })}
                    placeholder="Es. Impianto elettrico villa"
                    className={inputCls}
                  />
                </div>
                {data.clienti.length > 0 ? (
                  <div className="space-y-1.5">
                    <Label className="text-slate-300">Cliente in rubrica</Label>
                    <select
                      value={cantiereForm.cliente_id}
                      onChange={(e) => setCantiereForm({ ...cantiereForm, cliente_id: e.target.value })}
                      className={selectCls}
                    >
                      <option value="">-- Seleziona o scrivi sotto --</option>
                      {data.clienti.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
                {!cantiereForm.cliente_id && (
                  <div className="space-y-1.5">
                    <Label className="text-slate-300">Nome cliente</Label>
                    <Input
                      value={cantiereForm.cliente_nome}
                      onChange={(e) => setCantiereForm({ ...cantiereForm, cliente_nome: e.target.value })}
                      placeholder="Nome cliente o condominio"
                      className={inputCls}
                    />
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label className="text-slate-300">Indirizzo cantiere</Label>
                  <Input
                    value={cantiereForm.indirizzo}
                    onChange={(e) => setCantiereForm({ ...cantiereForm, indirizzo: e.target.value })}
                    placeholder="Via, città"
                    className={inputCls}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-slate-300">Data inizio</Label>
                    <Input
                      type="date"
                      value={cantiereForm.data_inizio}
                      onChange={(e) => setCantiereForm({ ...cantiereForm, data_inizio: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-slate-300">Stato</Label>
                    <select
                      value={cantiereForm.stato}
                      onChange={(e) => setCantiereForm({ ...cantiereForm, stato: e.target.value as CantiereStato })}
                      className={selectCls}
                    >
                      <option value="pianificato">Pianificato</option>
                      <option value="in_corso">In corso</option>
                      <option value="completato">Completato</option>
                      <option value="fatturato">Fatturato</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-slate-300">Preventivo (€)</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={cantiereForm.importo_preventivo}
                      onChange={(e) => setCantiereForm({ ...cantiereForm, importo_preventivo: e.target.value })}
                      placeholder="0"
                      className={inputCls}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-slate-300">Costi mat. (€)</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={cantiereForm.costi_materiali}
                      onChange={(e) => setCantiereForm({ ...cantiereForm, costi_materiali: e.target.value })}
                      placeholder="0"
                      className={inputCls}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-slate-300">Note operative</Label>
                  <Textarea
                    rows={2}
                    value={cantiereForm.note}
                    onChange={(e) => setCantiereForm({ ...cantiereForm, note: e.target.value })}
                    placeholder="Materiali, accesso, dettagli tecnici…"
                    className={inputCls}
                  />
                </div>
                <Button
                  type="submit"
                  className="w-full rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold"
                >
                  <Plus className="h-4 w-4 mr-2" /> Salva Cantiere
                </Button>
              </form>

              <div className="lg:col-span-8 space-y-4">
                <div className="flex flex-wrap gap-2">
                  {(["tutti", "pianificato", "in_corso", "completato", "fatturato"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setCantiereFilter(st)}
                      className={`rounded-full px-3.5 py-1 text-xs font-semibold border transition-colors ${
                        cantiereFilter === st
                          ? "border-brand bg-brand/15 text-brand"
                          : "border-white/10 text-slate-400 hover:text-white"
                      }`}
                    >
                      {st === "tutti" ? "Tutti" : CANTIERE_STATI[st].label}
                    </button>
                  ))}
                </div>

                {filteredCantieri.length === 0 ? (
                  <div className="rounded-3xl border border-white/10 bg-navy-700/50 p-10 text-center">
                    <FolderKanban className="h-10 w-10 text-slate-500 mx-auto" />
                    <p className="mt-3 text-sm text-slate-400">
                      Nessun cantiere trovato. Aggiungi un nuovo lavoro dal modulo a fianco o carica i dati di esempio.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3" data-testid="gestionale-cantieri-list">
                    {filteredCantieri.map((c) => {
                      const st = CANTIERE_STATI[c.stato] || CANTIERE_STATI.pianificato;
                      return (
                        <div
                          key={c.id}
                          className="rounded-2xl border border-white/10 bg-navy-700/60 p-5"
                          data-testid={`cantiere-card-${c.id}`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <h3 className="font-display font-bold text-white text-lg">{c.titolo}</h3>
                              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                                {c.cliente_nome && (
                                  <span className="flex items-center gap-1 text-slate-300">
                                    <Users className="h-3.5 w-3.5 text-brand" /> {c.cliente_nome}
                                  </span>
                                )}
                                {c.indirizzo && (
                                  <span className="flex items-center gap-1">
                                    <MapPin className="h-3.5 w-3.5 text-brand" /> {c.indirizzo}
                                  </span>
                                )}
                                {c.data_inizio && (
                                  <span className="flex items-center gap-1">
                                    <CalendarDays className="h-3.5 w-3.5 text-brand" /> {c.data_inizio}
                                  </span>
                                )}
                                <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                                  <Euro className="h-3.5 w-3.5" /> {formatEur(c.importo_preventivo)}
                                </span>
                                {c.costi_materiali > 0 && (
                                  <span className="text-slate-400">Costi: {formatEur(c.costi_materiali)}</span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <select
                                value={c.stato}
                                onChange={(e) => updateCantiereStato(c.id, e.target.value as CantiereStato)}
                                className={`rounded-full px-3 py-1 text-xs font-semibold border-0 outline-none cursor-pointer ${st.cls}`}
                              >
                                <option value="pianificato">Pianificato</option>
                                <option value="in_corso">In corso</option>
                                <option value="completato">Completato</option>
                                <option value="fatturato">Fatturato</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => removeCantiere(c.id)}
                                aria-label="Elimina cantiere"
                                className="p-2 rounded-full text-red-400 hover:bg-red-500/10 transition-colors"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                          {c.note && <p className="mt-3 text-sm text-slate-300 leading-relaxed">{c.note}</p>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "clienti" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={addCliente}
                data-testid="gestionale-cliente-form"
                className="lg:col-span-4 rounded-3xl border border-white/10 bg-navy-700/70 p-5 sm:p-6 space-y-4"
              >
                <h2 className="font-display font-bold text-white text-lg flex items-center gap-2">
                  <Users className="h-5 w-5 text-brand" /> Nuovo Cliente
                </h2>
                <div className="space-y-1.5">
                  <Label className="text-slate-300">Nome / Ragione Sociale *</Label>
                  <Input
                    required
                    value={clienteForm.nome}
                    onChange={(e) => setClienteForm({ ...clienteForm, nome: e.target.value })}
                    placeholder="Es. Mario Rossi / Studio Bianchi"
                    className={inputCls}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-slate-300">Telefono</Label>
                    <Input
                      value={clienteForm.telefono}
                      onChange={(e) => setClienteForm({ ...clienteForm, telefono: e.target.value })}
                      placeholder="+39 335…"
                      className={inputCls}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-slate-300">Email</Label>
                    <Input
                      type="email"
                      value={clienteForm.email}
                      onChange={(e) => setClienteForm({ ...clienteForm, email: e.target.value })}
                      placeholder="cliente@email.it"
                      className={inputCls}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-slate-300">Indirizzo</Label>
                  <Input
                    value={clienteForm.indirizzo}
                    onChange={(e) => setClienteForm({ ...clienteForm, indirizzo: e.target.value })}
                    placeholder="Via, CAP, Città"
                    className={inputCls}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-slate-300">P.IVA / Codice Fiscale</Label>
                  <Input
                    value={clienteForm.piva_cf}
                    onChange={(e) => setClienteForm({ ...clienteForm, piva_cf: e.target.value })}
                    placeholder="Opzionale"
                    className={inputCls}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-slate-300">Note</Label>
                  <Textarea
                    rows={2}
                    value={clienteForm.note}
                    onChange={(e) => setClienteForm({ ...clienteForm, note: e.target.value })}
                    placeholder="Orari preferiti, citofono, riferimenti…"
                    className={inputCls}
                  />
                </div>
                <Button
                  type="submit"
                  className="w-full rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold"
                >
                  <Plus className="h-4 w-4 mr-2" /> Salva Cliente
                </Button>
              </form>

              <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4" data-testid="gestionale-clienti-list">
                {filteredClienti.length === 0 ? (
                  <div className="sm:col-span-2 rounded-3xl border border-white/10 bg-navy-700/50 p-10 text-center">
                    <Users className="h-10 w-10 text-slate-500 mx-auto" />
                    <p className="mt-3 text-sm text-slate-400">Rubrica clienti vuota.</p>
                  </div>
                ) : (
                  filteredClienti.map((c) => (
                    <div key={c.id} className="rounded-2xl border border-white/10 bg-navy-700/60 p-5 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-display font-bold text-white text-lg">{c.nome}</h3>
                          <button
                            type="button"
                            onClick={() => removeCliente(c.id)}
                            aria-label="Elimina cliente"
                            className="p-1.5 rounded-full text-red-400 hover:bg-red-500/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="mt-2 space-y-1 text-xs text-slate-300">
                          {c.telefono && (
                            <p className="flex items-center gap-1.5">
                              <Phone className="h-3.5 w-3.5 text-brand" /> {c.telefono}
                            </p>
                          )}
                          {c.indirizzo && (
                            <p className="flex items-center gap-1.5 text-slate-400">
                              <MapPin className="h-3.5 w-3.5 text-brand" /> {c.indirizzo}
                            </p>
                          )}
                          {c.email && <p className="text-slate-400">{c.email}</p>}
                          {c.piva_cf && <p className="text-slate-500">CF/P.IVA: {c.piva_cf}</p>}
                        </div>
                        {c.note && <p className="mt-3 text-xs text-slate-400 leading-relaxed">{c.note}</p>}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === "movimenti" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={addMovimento}
                data-testid="gestionale-movimento-form"
                className="lg:col-span-4 rounded-3xl border border-white/10 bg-navy-700/70 p-5 sm:p-6 space-y-4"
              >
                <h2 className="font-display font-bold text-white text-lg flex items-center gap-2">
                  <Receipt className="h-5 w-5 text-brand" /> Nuovo Preventivo / Spesa
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-slate-300">Tipo</Label>
                    <select
                      value={movimentoForm.tipo}
                      onChange={(e) => setMovimentoForm({ ...movimentoForm, tipo: e.target.value as MovimentoTipo })}
                      className={selectCls}
                    >
                      <option value="preventivo">Preventivo</option>
                      <option value="fattura">Fattura</option>
                      <option value="spesa">Spesa / Fornitura</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-slate-300">Numero</Label>
                    <Input
                      value={movimentoForm.numero}
                      onChange={(e) => setMovimentoForm({ ...movimentoForm, numero: e.target.value })}
                      placeholder="Es. PRV-01"
                      className={inputCls}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-slate-300">Descrizione *</Label>
                  <Input
                    required
                    value={movimentoForm.titolo}
                    onChange={(e) => setMovimentoForm({ ...movimentoForm, titolo: e.target.value })}
                    placeholder="Es. Sostituzione caldaia"
                    className={inputCls}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-slate-300">Cliente o Fornitore</Label>
                  <Input
                    value={movimentoForm.cliente_nome}
                    onChange={(e) => setMovimentoForm({ ...movimentoForm, cliente_nome: e.target.value })}
                    placeholder="Nome cliente / fornitore"
                    className={inputCls}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-slate-300">Importo (€)</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={movimentoForm.importo}
                      onChange={(e) => setMovimentoForm({ ...movimentoForm, importo: e.target.value })}
                      placeholder="0,00"
                      className={inputCls}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-slate-300">Stato</Label>
                    <select
                      value={movimentoForm.stato}
                      onChange={(e) => setMovimentoForm({ ...movimentoForm, stato: e.target.value as MovimentoStato })}
                      className={selectCls}
                    >
                      <option value="bozza">Bozza</option>
                      <option value="inviato">Inviato</option>
                      <option value="accettato">Accettato</option>
                      <option value="pagato">Pagato</option>
                    </select>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-slate-300">Data</Label>
                  <Input
                    type="date"
                    value={movimentoForm.data}
                    onChange={(e) => setMovimentoForm({ ...movimentoForm, data: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <Button
                  type="submit"
                  className="w-full rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold"
                >
                  <Plus className="h-4 w-4 mr-2" /> Registra Voce
                </Button>
              </form>

              <div className="lg:col-span-8 space-y-3" data-testid="gestionale-movimenti-list">
                {filteredMovimenti.length === 0 ? (
                  <div className="rounded-3xl border border-white/10 bg-navy-700/50 p-10 text-center">
                    <FileJson className="h-10 w-10 text-slate-500 mx-auto" />
                    <p className="mt-3 text-sm text-slate-400">Nessun preventivo, fattura o spesa registrata.</p>
                  </div>
                ) : (
                  filteredMovimenti.map((m) => {
                    const badge = MOVIMENTO_TIPI[m.tipo] || MOVIMENTO_TIPI.preventivo;
                    return (
                      <div key={m.id} className="rounded-2xl border border-white/10 bg-navy-700/60 p-5 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}>
                              {badge.label}
                            </span>
                            {m.numero && <span className="text-xs font-mono text-slate-400">{m.numero}</span>}
                            <span className="text-xs text-slate-400">{m.data}</span>
                          </div>
                          <h3 className="mt-1.5 font-display font-bold text-white text-base sm:text-lg">{m.titolo}</h3>
                          {m.cliente_nome && <p className="text-xs text-slate-400">{m.cliente_nome}</p>}
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-display font-black text-lg text-white">{formatEur(m.importo)}</span>
                          <select
                            value={m.stato}
                            onChange={(e) => updateMovimentoStato(m.id, e.target.value as MovimentoStato)}
                            className="rounded-full bg-white/10 text-slate-200 px-3 py-1 text-xs font-semibold border-0 outline-none cursor-pointer"
                          >
                            {Object.entries(MOVIMENTO_STATI).map(([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => removeMovimento(m.id)}
                            aria-label="Elimina movimento"
                            className="p-2 rounded-full text-red-400 hover:bg-red-500/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {tab === "scadenze" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={addScadenza}
                data-testid="gestionale-scadenza-form"
                className="lg:col-span-4 rounded-3xl border border-white/10 bg-navy-700/70 p-5 sm:p-6 space-y-4"
              >
                <h2 className="font-display font-bold text-white text-lg flex items-center gap-2">
                  <CalendarDays className="h-5 w-5 text-brand" /> Nuova Scadenza / Appuntamento
                </h2>
                <div className="space-y-1.5">
                  <Label className="text-slate-300">Attività *</Label>
                  <Input
                    required
                    value={scadenzaForm.titolo}
                    onChange={(e) => setScadenzaForm({ ...scadenzaForm, titolo: e.target.value })}
                    placeholder="Es. Sopralluogo Via Garibaldi"
                    className={inputCls}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-slate-300">Data</Label>
                    <Input
                      type="date"
                      value={scadenzaForm.data}
                      onChange={(e) => setScadenzaForm({ ...scadenzaForm, data: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-slate-300">Ora</Label>
                    <Input
                      type="time"
                      value={scadenzaForm.ora}
                      onChange={(e) => setScadenzaForm({ ...scadenzaForm, ora: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-slate-300">Categoria</Label>
                  <select
                    value={scadenzaForm.tipo}
                    onChange={(e) => setScadenzaForm({ ...scadenzaForm, tipo: e.target.value as ScadenzaTipo })}
                    className={selectCls}
                  >
                    {Object.entries(SCADENZA_TIPI).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-slate-300">Note</Label>
                  <Textarea
                    rows={2}
                    value={scadenzaForm.note}
                    onChange={(e) => setScadenzaForm({ ...scadenzaForm, note: e.target.value })}
                    placeholder="Dettagli o attrezzatura necessaria…"
                    className={inputCls}
                  />
                </div>
                <Button
                  type="submit"
                  className="w-full rounded-xl bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-semibold"
                >
                  <Plus className="h-4 w-4 mr-2" /> Aggiungi in Agenda
                </Button>
              </form>

              <div className="lg:col-span-8 space-y-3" data-testid="gestionale-scadenze-list">
                {filteredScadenze.length === 0 ? (
                  <div className="rounded-3xl border border-white/10 bg-navy-700/50 p-10 text-center">
                    <CalendarDays className="h-10 w-10 text-slate-500 mx-auto" />
                    <p className="mt-3 text-sm text-slate-400">Nessun appuntamento o scadenza in agenda.</p>
                  </div>
                ) : (
                  filteredScadenze.map((s) => (
                    <div
                      key={s.id}
                      className={`rounded-2xl border p-5 flex items-start justify-between gap-3 transition-colors ${
                        s.completato
                          ? "border-emerald-500/20 bg-navy-700/35 opacity-75"
                          : "border-white/10 bg-navy-700/60"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => toggleScadenza(s.id)}
                          aria-label={s.completato ? "Segna da fare" : "Segna completata"}
                          className="mt-0.5 text-brand hover:scale-105 transition-transform"
                        >
                          {s.completato ? (
                            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                          ) : (
                            <Circle className="h-5 w-5 text-slate-400" />
                          )}
                        </button>
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-slate-200 font-semibold">
                              {SCADENZA_TIPI[s.tipo] || "Cantiere"}
                            </span>
                            {s.data && <span>{s.data}</span>}
                            {s.ora && <span>· {s.ora}</span>}
                          </div>
                          <h3
                            className={`mt-1 font-display font-bold text-base sm:text-lg ${
                              s.completato ? "line-through text-slate-400" : "text-white"
                            }`}
                          >
                            {s.titolo}
                          </h3>
                          {s.note && <p className="mt-1 text-xs text-slate-400">{s.note}</p>}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeScadenza(s.id)}
                        aria-label="Elimina scadenza"
                        className="p-2 rounded-full text-red-400 hover:bg-red-500/10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
