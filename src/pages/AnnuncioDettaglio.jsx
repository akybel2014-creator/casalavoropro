import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, MapPin, Truck, Recycle, Package, Tag, ShieldCheck, MessageSquare, Star, MessageSquareHeart, Phone, MessageCircle, ShieldAlert, Mail } from "lucide-react";
import { Stars } from "@/components/StarRating";
import { api, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { annuncioImg, prezzoLabel, ContattoAzienda, resolveFotoPath } from "@/components/AnnuncioCard";
import { formatAnnuncioPrice, buildQuickWhatsAppUrl, buildQuickMailtoUrl } from "@/lib/serviceCategories";
import { BlurImage } from "@/components/BlurImage";
import { NoleggioCalendar } from "@/components/NoleggioCalendar";
import { PrezzoIvaLine } from "@/components/PrezzoIva";

export default function AnnuncioDettaglio() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { user } = useAuth();
    const { lang, localizePath } = useLanguage();
    const [a, setA] = useState(null);
    const [error, setError] = useState("");
    const [active, setActive] = useState(0);
    const [recensioni, setRecensioni] = useState([]);

    useEffect(() => {
        let alive = true;
        const load = async () => {
            try {
                const { data } = await api.get(`/annunci/${id}`, { params: { lang } });
                if (alive) setA(data);
            } catch (e) {
                if (alive) setError(formatApiError(e));
            }
        };
        load();
        api.get(`/annunci/${id}/recensioni`).then(({ data }) => {
            if (alive) setRecensioni(data || []);
        }).catch(() => {});
        return () => { alive = false; };
    }, [id, lang]);

    const images = a ? (a.foto?.length ? a.foto.map((f) => resolveFotoPath(f.path)).filter(Boolean) : [annuncioImg(a)]) : [];
    const noleggio = !!a && !["vendita", "usato", "marketplace", "nuovo"].includes(String(a.tipo || "").toLowerCase());
    const isNuovo = !!a && !noleggio && (a.condizione === "nuovo" || a.tipo === "nuovo" || a.stato === "Nuovo");
    const telefono = a ? (a.telefono_whatsapp || a.contatto_telefono || a.azienda_whatsapp || a.azienda_telefono || a.telefono || "") : "";
    const emailVenditore = a ? (a.email_contatto || a.azienda_email || a.email || "") : "";
    const waHref = a ? buildQuickWhatsAppUrl(telefono, a.titolo, a.azienda_nome) : "";
    const mailHref = a ? buildQuickMailtoUrl(emailVenditore, a.titolo) : "";
    const priceInfo = a ? formatAnnuncioPrice(a) : null;
    const comuneRitiro = a ? (a.comune || a.zona) : null;
    const privato = !!a && (a.venditore_privato || (!a.azienda_id && !a.azienda_nome));
    const back = localizePath(noleggio ? "/noleggio" : "/marketplace");

    const richiedi = () => {
        if (noleggio) {
            document.querySelector('[data-testid="noleggio-calendar"]')?.scrollIntoView({ behavior: "smooth", block: "start" });
            return;
        }
        if (privato) {
            document.querySelector('[data-testid="annuncio-whatsapp-button"], [data-testid="annuncio-chiama-button"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
            return;
        }
        if (!user) return navigate("/login");
        if (user.role === "privato") {
            const q = new URLSearchParams({
                categoria: "Altri Servizi", zona: a.zona,
                titolo: `${noleggio ? "Noleggio" : isNuovo ? "Acquisto prodotto" : "Acquisto usato"}: ${a.titolo}`,
                descrizione: `Salve ${a.azienda_nome}, sono interessato all'annuncio "${a.titolo}" (${prezzoLabel(a)}). Potete indicarmi disponibilità e condizioni?`,
            });
            navigate(`/nuova-richiesta?${q.toString()}`);
        } else {
            document.querySelector('[data-testid="annuncio-whatsapp-button"], [data-testid="annuncio-chiama-button"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
        }
    };

    return (
        <div className="bg-navy min-h-screen pt-32 sm:pt-36 pb-20">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
                <Link to={back} data-testid="annuncio-back-link" className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-brand transition-colors">
                    <ArrowLeft className="h-4 w-4" /> {noleggio ? "Tutti i mezzi a noleggio" : "Tutto il Marketplace"}
                </Link>
                {error && <p className="mt-10 text-brand" data-testid="annuncio-error">{error}</p>}
                {!a && !error && <p className="mt-10 text-slate-400">Caricamento annuncio…</p>}

                {a && (
                    <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8" data-testid="annuncio-detail">
                        <div className="lg:col-span-7">
                            <div className="relative rounded-3xl overflow-hidden border border-white/10 bg-navy-900/95 h-72 sm:h-[420px] flex items-center justify-center p-3 sm:p-5">
                                <BlurImage
                                    key={images[active]}
                                    src={images[active]}
                                    alt={a.titolo}
                                    loading="eager"
                                    className="h-full w-full flex items-center justify-center"
                                    imgClassName="max-h-full max-w-full w-auto h-auto object-contain object-center"
                                    data-testid="annuncio-main-img"
                                />
                            </div>
                            {images.length > 1 && (
                                <div className="mt-3 grid grid-cols-4 gap-3">
                                    {images.map((src, i) => (
                                        <button key={src} type="button" onClick={() => setActive(i)} data-testid={`annuncio-thumb-${i}`}
                                            className={`rounded-xl overflow-hidden border bg-navy-900/95 p-1 h-20 flex items-center justify-center transition-colors ${i === active ? "border-brand" : "border-white/10 hover:border-white/30"}`}>
                                            <img src={src} alt="" loading="lazy" decoding="async" className="max-h-full max-w-full w-auto h-auto object-contain" />
                                        </button>
                                    ))}
                                </div>
                            )}
                            {noleggio && <div className="mt-6"><NoleggioCalendar annuncio={a} /></div>}
                            <div className="mt-6 rounded-3xl border border-white/10 bg-navy-700/60 p-6 sm:p-8">
                                <h2 className="font-display font-bold text-white text-xl">Descrizione</h2>
                                <p className="mt-3 text-slate-300 leading-relaxed whitespace-pre-line" data-testid="annuncio-descrizione">{a.descrizione}</p>
                            </div>
                            {noleggio && (
                                <div className="mt-6 rounded-3xl border border-white/10 bg-navy-700/60 p-6 sm:p-8" data-testid="annuncio-recensioni">
                                    <h2 className="font-display font-bold text-white text-xl flex items-center gap-2">
                                        <MessageSquareHeart className="h-5 w-5 text-brand" /> Recensioni dei noleggi
                                    </h2>
                                    {recensioni.length === 0 ? (
                                        <p className="mt-4 text-sm text-slate-500">Nessuna recensione ancora: sarà il primo cliente a raccontare com'è andata.</p>
                                    ) : (
                                        <div className="mt-5 space-y-4">
                                            {recensioni.map((r) => (
                                                <div key={r.id} className="rounded-2xl border border-white/5 bg-navy/60 p-5" data-testid={`annuncio-recensione-${r.id}`}>
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <span className="text-sm font-semibold text-white">{r.client_name}</span>
                                                        <span className="text-xs text-slate-500">{new Date(r.created_at).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" })}</span>
                                                    </div>
                                                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-400">
                                                        <span className="flex items-center gap-1.5">Mezzo <Stars value={r.voto_mezzo} className="h-3.5 w-3.5" /></span>
                                                        <span className="flex items-center gap-1.5">Azienda <Stars value={r.voto_azienda} className="h-3.5 w-3.5" /></span>
                                                    </div>
                                                    <p className="mt-2 text-sm text-slate-300">{r.commento}</p>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        <aside className="lg:col-span-5 min-w-0">
                            <div className="sticky top-24 rounded-3xl border border-brand/30 bg-gradient-to-b from-brand/15 to-navy-700/60 p-4 sm:p-8">
                                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${noleggio ? "bg-brand text-white" : isNuovo ? "bg-white text-navy" : "bg-navy/90 text-slate-100 border border-white/25"}`}>
                                    {noleggio ? <Truck className="h-3 w-3" /> : isNuovo ? <Package className="h-3 w-3" /> : <Recycle className="h-3 w-3" />}
                                    {noleggio ? "Noleggio" : isNuovo ? "Nuovo · Marketplace" : `Usato · ${a.stato || "Buono"}`}
                                </span>
                                {a.venduto && (
                                    <span data-testid="annuncio-venduto-badge" className="ml-2 inline-flex items-center gap-1 rounded-full bg-navy/95 text-brand border border-brand/50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide">
                                        Venduto
                                    </span>
                                )}
                                <h1 className="mt-3 font-display font-black text-2xl sm:text-3xl text-white tracking-tight break-words" data-testid="annuncio-titolo">{a.titolo}</h1>
                                <p className="mt-3 font-display font-black text-3xl text-brand" data-testid="annuncio-prezzo">{priceInfo ? priceInfo.text : prezzoLabel(a)}</p>
                                <PrezzoIvaLine
                                    prezzo={a.prezzo}
                                    ivaInclusa={Boolean(a.iva_inclusa)}
                                    chiediInfo={Boolean(priceInfo?.isChiediInfo)}
                                    unitLabel={noleggio ? (a.modalita_prezzo === "ora" ? "ora" : "giorno") : ""}
                                    className="mt-1 text-xs"
                                />
                                {a.recensioni > 0 && (
                                    <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-300" data-testid="annuncio-detail-rating">
                                        <Star className="h-4 w-4 fill-current text-brand" />
                                        <span className="font-semibold text-white">{Number(a.rating).toFixed(1)}</span>
                                        <span className="text-slate-400">· {a.recensioni} {a.recensioni === 1 ? "recensione" : "recensioni"}</span>
                                    </p>
                                )}
                                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm text-slate-300">
                                    {comuneRitiro && (
                                        <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4 text-brand" /> {comuneRitiro}</span>
                                    )}
                                    {a.categoria && (
                                        <span className="flex items-center gap-1.5">
                                            <Tag className="h-4 w-4 text-brand" />
                                            {a.categoria}{a.sottocategoria ? ` / ${a.sottocategoria}` : ""}
                                        </span>
                                    )}
                                    {a.cauzione !== undefined && a.cauzione !== null && Number(a.cauzione) > 0 && (
                                        <span className="flex items-center gap-1.5 text-slate-200 font-medium">
                                            <ShieldAlert className="h-4 w-4 text-brand" /> Cauzione: {Number(a.cauzione).toLocaleString("it-IT")} €
                                        </span>
                                    )}
                                </div>
                                <div className="mt-6 border-t border-white/10 pt-5">
                                    <p className="text-xs uppercase tracking-wider text-slate-500 font-semibold mb-2">Pubblicato da</p>
                                    <ContattoAzienda a={a} />
                                </div>
                                {a.venduto ? (
                                    <div data-testid="annuncio-venduto-note" className="mt-6 rounded-xl border border-brand/30 bg-brand/10 p-4 text-center">
                                        <p className="font-display font-bold text-brand">Prodotto non più disponibile</p>
                                        <p className="mt-1 text-xs text-slate-400">Questo articolo è stato segnalato come venduto dal venditore.</p>
                                    </div>
                                ) : (
                                    <>
                                        <Button onClick={richiedi} data-testid="annuncio-richiedi-button"
                                            className="mt-6 w-full rounded-xl bg-brand hover:bg-brand-dark text-white shadow-lg shadow-brand/25 font-semibold">
                                            <MessageSquare className="h-4 w-4 mr-2" /> {noleggio ? "Scegli le date e prenota" : "Contatta il venditore"}
                                        </Button>
                                        {waHref && (
                                            <Button asChild data-testid="annuncio-whatsapp-button"
                                                className="mt-3 w-full rounded-xl bg-brand/15 border border-brand/50 text-brand hover:bg-brand hover:text-white font-semibold">
                                                <a href={waHref} target="_blank" rel="noopener noreferrer">
                                                    <MessageCircle className="h-4 w-4 mr-2" /> Contatta su WhatsApp
                                                </a>
                                            </Button>
                                        )}
                                        {mailHref && (
                                            <Button asChild data-testid="annuncio-email-button"
                                                className="mt-3 w-full h-auto min-h-10 py-2.5 px-3 rounded-xl bg-white/5 border border-white/15 text-slate-200 hover:border-brand/50 hover:text-brand font-semibold whitespace-normal break-all text-left">
                                                <a href={mailHref}>
                                                    <Mail className="h-4 w-4 mr-2 shrink-0" /> Invia Email a {emailVenditore}
                                                </a>
                                            </Button>
                                        )}
                                        {telefono && (
                                            <Button asChild data-testid="annuncio-chiama-button"
                                                className="mt-3 w-full h-auto min-h-10 py-2.5 px-3 rounded-xl bg-white/5 border border-white/15 text-slate-200 hover:border-brand/50 hover:text-brand font-semibold whitespace-normal break-words text-left">
                                                <a href={`tel:${telefono.replace(/\s/g, "")}`}><Phone className="h-4 w-4 mr-2 shrink-0" /> Chiama {telefono}</a>
                                            </Button>
                                        )}
                                        <p className="mt-3 text-xs text-slate-500 flex items-center gap-1.5">
                                            <ShieldCheck className="h-3.5 w-3.5 text-brand" /> {privato
                                                ? "Annuncio pubblicato da un privato. Contatta direttamente il venditore."
                                                : "Annuncio pubblicato da un'azienda con Partita IVA iscritta."}
                                        </p>
                                    </>
                                )}
                            </div>
                        </aside>
                    </div>
                )}
            </div>
        </div>
    );
}
