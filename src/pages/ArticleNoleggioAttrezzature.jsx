import { useEffect } from "react";
import { Link } from "react-router-dom";
import {
    BookOpen,
    ChevronRight,
    ArrowLeft,
    Calendar,
    Clock,
    User,
    Share2,
    CheckCircle2,
    Lightbulb,
    ArrowRight,
    Wrench,
    Truck,
    ShieldCheck,
    ClipboardList,
    HelpCircle,
    FileText
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export const ARTICLE_NOLEGGIO_METADATA = {
    slug: "noleggiare-o-comprare-attrezzature-edili",
    title: "Noleggiare o comprare attrezzature edili: come scegliere senza sbagliare",
    seoTitle: "Noleggiare o Comprare Attrezzature Edili: Guida Pratica | CasaLavoroPRO",
    metaDescription:
        "Guida pratica per privati, artigiani e imprese: quando conviene il noleggio rispetto all'acquisto sul nuovo o sull'usato, quali controlli fare su macchinari e utensili.",
    canonicalUrl: "/blog/noleggiare-o-comprare-attrezzature-edili",
    date: "13 Dicembre 2026",
    updatedDate: "Aggiornato al 13 dicembre 2026",
    readTime: "7 min di lettura",
    category: "noleggio",
    categoryLabel: "Noleggio & Attrezzature",
    author: "Redazione Tecnica CasaLavoroPRO",
    excerpt:
        "Guida pratica per privati, artigiani e imprese: quando conviene il noleggio rispetto all'acquisto sul nuovo o sull'usato, quali controlli fare su macchinari e utensili e come evitare fermi cantiere o spese inutili."
};

const FAQ_ITEMS = [
    {
        q: "Quando conviene scegliere il noleggio invece dell'acquisto?",
        a: "Il noleggio è quasi sempre la scelta più conveniente per lavorazioni occasionali, cantieri di breve durata, attrezzature ingombranti (come miniescavatori, piattaforme o trabattelli alti) o quando si vuole provare un modello specifico prima di valutarne l'acquisto."
    },
    {
        q: "Quali costi extra vanno considerati oltre al prezzo del macchinario?",
        a: "Sia nel noleggio sia nell'acquisto incidono il trasporto in cantiere, gli accessori o i consumabili (punte, dischi, lame, carburante), l'eventuale deposito cauzionale e, per chi compra, i costi di manutenzione periodica, ricovero e riparazione fuori garanzia."
    },
    {
        q: "Come valutare un attrezzo usato prima di concludere?",
        a: "Oltre all'aspetto esterno, conviene controllare ore di lavoro o usura delle parti mobili, giochi su cuscinetti e mandrini, integrità di cavi e tubi idraulici, stato reale delle batterie e presenza di targhette identificative e manuali d'uso."
    },
    {
        q: "Chi risponde in caso di guasto durante un noleggio?",
        a: "In genere i guasti dovuti a normale usura o difetti del mezzo sono a carico di chi noleggia la macchina (che dovrebbe garantire assistenza o sostituzione), mentre danni da urti, sovraccarichi o uso improprio ricadono sull'utilizzatore. Mettere queste regole per iscritto prima del ritiro evita discussioni."
    }
];

export default function ArticleNoleggioAttrezzature() {
    useEffect(() => {
        const prevTitle = document.title;
        document.title = `${ARTICLE_NOLEGGIO_METADATA.seoTitle} | CasaLavoroPRO`;
        return () => {
            document.title = prevTitle;
        };
    }, []);

    const handleShare = () => {
        if (navigator.share) {
            navigator
                .share({
                    title: ARTICLE_NOLEGGIO_METADATA.title,
                    url: window.location.href
                })
                .catch(() => {});
        } else {
            navigator.clipboard.writeText(window.location.href);
            toast.success("Link dell'articolo copiato negli appunti");
        }
    };

    return (
        <div className="min-h-screen bg-navy text-slate-300 pt-28 sm:pt-36 pb-20">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
                {/* Breadcrumb */}
                <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400 mb-6 flex-wrap">
                    <Link to="/" className="hover:text-white transition-colors">Home</Link>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                    <Link to="/blog" className="hover:text-white transition-colors">Blog & Guide</Link>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                    <span className="text-slate-400">{ARTICLE_NOLEGGIO_METADATA.categoryLabel}</span>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                    <span className="text-slate-200 truncate">Noleggiare o comprare attrezzature edili</span>
                </nav>

                {/* Torna al Blog */}
                <div className="mb-6">
                    <Link
                        to="/blog"
                        className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Torna all'elenco articoli
                    </Link>
                </div>

                {/* Header dell'articolo */}
                <header className="border-b border-white/10 pb-8 mb-10">
                    <div className="flex flex-wrap items-center gap-2 mb-4">
                        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-brand/10 text-brand border border-brand/20">
                            {ARTICLE_NOLEGGIO_METADATA.categoryLabel}
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white/5 text-slate-300 border border-white/10">
                            <span className="h-1.5 w-1.5 rounded-full bg-brand" />
                            {ARTICLE_NOLEGGIO_METADATA.updatedDate}
                        </span>
                    </div>

                    <h1 className="font-display font-black text-3xl sm:text-4xl lg:text-5xl text-white tracking-tight leading-tight">
                        {ARTICLE_NOLEGGIO_METADATA.title}
                    </h1>

                    <p className="mt-4 text-base sm:text-lg text-slate-300 leading-relaxed">
                        {ARTICLE_NOLEGGIO_METADATA.excerpt}
                    </p>

                    {/* Metadati Autore / Data / Tempo */}
                    <div className="mt-6 flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-white/5 text-xs text-slate-400">
                        <div className="flex flex-wrap items-center gap-4">
                            <span className="flex items-center gap-1.5 text-slate-300 font-medium">
                                <User className="h-3.5 w-3.5 text-brand" />
                                {ARTICLE_NOLEGGIO_METADATA.author}
                            </span>
                            <span className="flex items-center gap-1.5">
                                <Calendar className="h-3.5 w-3.5 text-slate-500" />
                                {ARTICLE_NOLEGGIO_METADATA.date}
                            </span>
                            <span className="flex items-center gap-1.5">
                                <Clock className="h-3.5 w-3.5 text-slate-500" />
                                {ARTICLE_NOLEGGIO_METADATA.readTime}
                            </span>
                        </div>

                        <button
                            type="button"
                            onClick={handleShare}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 hover:border-white/20 text-slate-300 text-xs transition-colors"
                        >
                            <Share2 className="h-3.5 w-3.5" />
                            Condividi articolo
                        </button>
                    </div>
                </header>

                {/* Box In Breve */}
                <div className="mb-10 rounded-2xl border border-brand/30 bg-gradient-to-br from-brand/10 via-navy-700/80 to-navy-700/80 p-6 sm:p-7">
                    <div className="flex items-center gap-2 mb-3">
                        <Lightbulb className="h-5 w-5 text-brand shrink-0" />
                        <h2 className="font-display font-bold text-white text-base sm:text-lg">
                            In sintesi: come orientarsi prima di spendere
                        </h2>
                    </div>
                    <ul className="space-y-2.5 text-xs sm:text-sm text-slate-200">
                        <li className="flex items-start gap-2.5">
                            <CheckCircle2 className="h-4 w-4 text-brand shrink-0 mt-0.5" />
                            <span>
                                <strong>Calcola i giorni reali di utilizzo:</strong> se un macchinario ti serve per poche giornate l'anno, il noleggio libera capitale ed evita costi di deposito e manutenzione.
                            </span>
                        </li>
                        <li className="flex items-start gap-2.5">
                            <CheckCircle2 className="h-4 w-4 text-brand shrink-0 mt-0.5" />
                            <span>
                                <strong>Distingui tra usato sano e fine vita:</strong> sul mercato dell'usato conta più lo stato dei componenti soggetti a usura che la vernice esterna.
                            </span>
                        </li>
                        <li className="flex items-start gap-2.5">
                            <CheckCircle2 className="h-4 w-4 text-brand shrink-0 mt-0.5" />
                            <span>
                                <strong>Verifica prima della consegna:</strong> prova sempre l'avviamento, i dispositivi di blocco e gli accessori inclusi prima di portare l'attrezzo in cantiere.
                            </span>
                        </li>
                        <li className="flex items-start gap-2.5">
                            <CheckCircle2 className="h-4 w-4 text-brand shrink-0 mt-0.5" />
                            <span>
                                <strong>Accordi scritti e chiari:</strong> definire tempi, cauzione, trasporto e responsabilità sui danni mette al riparo sia chi noleggia sia chi mette a disposizione il mezzo.
                            </span>
                        </li>
                    </ul>
                </div>

                {/* Indice dell'articolo */}
                <div className="mb-10 rounded-2xl border border-white/10 bg-navy-700/60 p-5 sm:p-6">
                    <p className="font-display font-bold text-xs text-white uppercase tracking-wider mb-3 flex items-center gap-2">
                        <BookOpen className="h-4 w-4 text-brand" />
                        Indice dell'articolo
                    </p>
                    <ol className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-slate-300 list-decimal list-inside">
                        <li><a href="#noleggio-o-acquisto" className="hover:text-brand transition-colors">Quando conviene noleggiare e quando comprare (nuovo o usato)</a></li>
                        <li><a href="#controlli-attrezzatura" className="hover:text-brand transition-colors">Cosa controllare sull'attrezzatura prima di accordarsi</a></li>
                        <li><a href="#sicurezza-responsabilita" className="hover:text-brand transition-colors">Sicurezza, uso corretto e responsabilità tra le parti</a></li>
                        <li><a href="#richieste-annunci-chiari" className="hover:text-brand transition-colors">Come scrivere richieste e annunci chiari e completi</a></li>
                        <li><a href="#faq" className="hover:text-brand transition-colors">Domande frequenti</a></li>
                    </ol>
                </div>

                {/* Corpo editoriale */}
                <article className="space-y-10 text-sm leading-relaxed text-slate-300">
                    {/* Sezione 1 */}
                    <section id="noleggio-o-acquisto" className="scroll-mt-28">
                        <h2 className="font-display font-bold text-2xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-mono text-base">01.</span>
                            Quando conviene noleggiare e quando comprare (nuovo o usato)
                        </h2>
                        <p className="mb-3">
                            Di fronte a un lavoro edile o di manutenzione, la prima tentazione è spesso acquistare l'attrezzatura convinti di ammortizzarla nel tempo. Nella pratica, però, un utensile o un macchinario che resta fermo in magazzino per mesi continua a generare costi: spazio occupato, batterie che si degradano se non ricaricate, guarnizioni che si seccano e perdita di valore.
                        </p>
                        <p className="mb-4">
                            Per decidere in modo lucido conviene partire da tre elementi concreti: quante giornate all'anno userai davvero quel mezzo, quanto è facile trasportarlo e custodirlo, e quanto incide un eventuale guasto sui tempi del tuo lavoro.
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                            <div className="p-4 rounded-xl border border-white/10 bg-navy-700/60 space-y-2">
                                <span className="font-bold text-brand text-sm flex items-center gap-2">
                                    <Truck className="h-4 w-4 shrink-0" />
                                    Noleggio
                                </span>
                                <p className="text-slate-300">
                                    Ideale per lavori saltuari, cantieri brevi o macchine costose e ingombranti come miniescavatori, piattaforme aeree, ponteggi mobili, carotatrici o generatori di potenza.
                                </p>
                                <p className="text-slate-400">
                                    Paghi solo i giorni effettivi di lavoro, hai un mezzo adatto a quello specifico intervento e non ti fai carico della manutenzione straordinaria.
                                </p>
                            </div>

                            <div className="p-4 rounded-xl border border-white/10 bg-navy-700/60 space-y-2">
                                <span className="font-bold text-white text-sm flex items-center gap-2">
                                    <Wrench className="h-4 w-4 text-brand shrink-0" />
                                    Acquisto sul nuovo
                                </span>
                                <p className="text-slate-300">
                                    Ha senso per attrezzatura che usi quasi ogni settimana: avvitatori, livelli laser, smerigliatrici, demolitori leggeri, impastatori o strumenti di misura del tuo mestiere principale.
                                </p>
                                <p className="text-slate-400">
                                    Offre garanzia del produttore, dotazione completa, batterie fresche e piena disponibilità immediata quando scatta un'urgenza.
                                </p>
                            </div>

                            <div className="p-4 rounded-xl border border-white/10 bg-navy-700/60 space-y-2">
                                <span className="font-bold text-white text-sm flex items-center gap-2">
                                    <ClipboardList className="h-4 w-4 text-brand shrink-0" />
                                    Acquisto sull'usato
                                </span>
                                <p className="text-slate-300">
                                    È una soluzione equilibrata per macchinari robusti usati in modo ricorrente ma non quotidiano: betoniere, compressori, tagliapiastrelle ad acqua, trabattelli o muletti manuali.
                                </p>
                                <p className="text-slate-400">
                                    Permette di contenere la spesa iniziale, a patto di saper verificare lo stato meccanico reale e la reperibilità dei ricambi.
                                </p>
                            </div>
                        </div>

                        <div className="mt-4 p-4 rounded-xl border border-white/10 bg-white/5 text-xs text-slate-300">
                            <strong className="text-white block mb-1">La regola pratica del fermo cantiere:</strong>
                            Se un attrezzo economico acquistato di fretta si rompe a metà giornata, il danno non è solo il costo dell'utensile ma la squadra ferma, la consegna saltata e il tempo perso a cercare un sostituto. Su lavorazioni critiche, meglio un mezzo professionale a noleggio per tre giorni che un acquisto sottodimensionato.
                        </div>
                    </section>

                    {/* Sezione 2 */}
                    <section id="controlli-attrezzatura" className="scroll-mt-28">
                        <h2 className="font-display font-bold text-2xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-mono text-base">02.</span>
                            Cosa controllare sull'attrezzatura prima di accordarsi
                        </h2>
                        <p className="mb-4">
                            Che tu stia prendendo un mezzo a noleggio per una settimana o valutando l'acquisto di un utensile usato da un collega o su un annuncio, dieci minuti di verifica prima del pagamento o del carico sul furgone evitano quasi tutti i problemi successivi.
                        </p>

                        <div className="space-y-3 text-xs text-slate-300">
                            <div className="p-4 rounded-xl border border-white/10 bg-navy-700/60 flex items-start gap-3">
                                <span className="h-6 w-6 rounded-full bg-brand/20 text-brand font-bold flex items-center justify-center shrink-0">1</span>
                                <div>
                                    <strong className="text-white block mb-0.5">Identificazione e documentazione di base</strong>
                                    Controlla che la targhetta identificativa sia leggibile con marca, modello e numero di serie. Chiedi se è disponibile il manuale d'uso o la scheda tecnica e, per i mezzi usati o a noleggio strutturati, verifica se sono annotati gli ultimi interventi di manutenzione ordinaria.
                                </div>
                            </div>

                            <div className="p-4 rounded-xl border border-white/10 bg-navy-700/60 flex items-start gap-3">
                                <span className="h-6 w-6 rounded-full bg-brand/20 text-brand font-bold flex items-center justify-center shrink-0">2</span>
                                <div>
                                    <strong className="text-white block mb-0.5">Prova reale sotto carico e a vuoto</strong>
                                    Non limitarti a vedere una foto o sentire che il motore si accende. Fai girare l'utensile o muovi i comandi del macchinario: ascolta rumori metallici anomali, vibrazioni eccessive sul mandrino, slittamenti della frizione o cali di potenza quando il mezzo lavora.
                                </div>
                            </div>

                            <div className="p-4 rounded-xl border border-white/10 bg-navy-700/60 flex items-start gap-3">
                                <span className="h-6 w-6 rounded-full bg-brand/20 text-brand font-bold flex items-center justify-center shrink-0">3</span>
                                <div>
                                    <strong className="text-white block mb-0.5">Parti elettriche, batterie e circuiti idraulici</strong>
                                    Su attrezzature elettriche verifica guaine, spine, interruttori e prese d'aria del motore (polvere di cemento e gesso ostruiscono facilmente il raffreddamento). Su utensili a batteria controlla capacità residua e stato del caricabatterie. Su macchine idrauliche o termiche osserva raccordi, tubi flessibili, pistoni e assenza di trasudamenti di olio.
                                </div>
                            </div>

                            <div className="p-4 rounded-xl border border-white/10 bg-navy-700/60 flex items-start gap-3">
                                <span className="h-6 w-6 rounded-full bg-brand/20 text-brand font-bold flex items-center justify-center shrink-0">4</span>
                                <div>
                                    <strong className="text-white block mb-0.5">Protezioni, sicurezze e consumabili inclusi</strong>
                                    Controlla la presenza dei carter di protezione, dei pulsanti di arresto d'emergenza, dei freni sulle ruote dei trabattelli e dell'integrità di scale e ganci. Chiarisci sempre quali punte, dischi, benne o accessori sono compresi nel prezzo e quali invece vanno pagati a parte.
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Sezione 3 */}
                    <section id="sicurezza-responsabilita" className="scroll-mt-28">
                        <h2 className="font-display font-bold text-2xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-mono text-base">03.</span>
                            Sicurezza, uso corretto e responsabilità tra le parti
                        </h2>
                        <p className="mb-3">
                            Un macchinario efficiente non basta se manca chiarezza su chi può utilizzarlo e su come vanno gestiti eventuali imprevisti. Questo vale tanto per l'impresa strutturata quanto per il privato che noleggia una piccola attrezzatura per lavori domestici.
                        </p>
                        <p className="mb-4">
                            Prima di mettere in moto qualsiasi mezzo, occorre accertarsi che l'utilizzatore abbia i requisiti e le abilitazioni eventualmente richiesti per quella specifica categoria di macchina (ad esempio per piattaforme elevabili, escavatori o mezzi di sollevamento), oltre ai dispositivi di protezione individuale adatti al lavoro da svolgere.
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                            <div className="p-4 rounded-xl border border-white/10 bg-white/5 space-y-2">
                                <span className="font-bold text-white text-sm flex items-center gap-2">
                                    <ShieldCheck className="h-4 w-4 text-brand shrink-0" />
                                    Verbale e foto alla consegna
                                </span>
                                <p className="text-slate-300">
                                    Nel noleggio, scatta sempre quattro o cinque foto chiare al momento del ritiro o dello scarico in cantiere, insieme a chi consegna il mezzo. Annotare graffi preesistenti, livello carburante, accessori consegnati e ore lavorate evita contestazioni al rientro.
                                </p>
                            </div>

                            <div className="p-4 rounded-xl border border-white/10 bg-white/5 space-y-2">
                                <span className="font-bold text-white text-sm flex items-center gap-2">
                                    <FileText className="h-4 w-4 text-brand shrink-0" />
                                    Cosa mettere in chiaro prima dell'uso
                                </span>
                                <p className="text-slate-300">
                                    Definisci in anticipo durata esatta del noleggio, costo di eventuali giorni extra, gestione di pioggia o slittamenti di cantiere, pulizia richiesta prima della riconsegna e procedura da seguire se il mezzo si blocca durante il lavoro.
                                </p>
                            </div>
                        </div>

                        <div className="mt-4 rounded-2xl border border-brand/30 bg-brand/5 p-5 flex items-start gap-3.5">
                            <Lightbulb className="h-5 w-5 text-brand shrink-0 mt-0.5" />
                            <div className="text-xs space-y-1 text-slate-300">
                                <strong className="text-white block font-semibold">Attenzione al trasporto e alla custodia:</strong>
                                Anche una macchina noleggiata per un solo weekend è sotto la responsabilità di chi la riceve fino al momento della restituzione. Verifica di avere un mezzo idoneo per fissare il carico durante il trasporto e un luogo sicuro dove riporre l'attrezzatura durante la notte.
                            </div>
                        </div>
                    </section>

                    {/* Sezione 4 */}
                    <section id="richieste-annunci-chiari" className="scroll-mt-28">
                        <h2 className="font-display font-bold text-2xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-mono text-base">04.</span>
                            Come scrivere richieste e annunci chiari e completi
                        </h2>
                        <p className="mb-4">
                            Gran parte delle telefonate a vuoto nasce da annunci incompleti o richieste troppo generiche. Sia che tu voglia mettere a noleggio o in vendita un'attrezzatura su CasaLavoroPRO, sia che tu stia cercando il mezzo giusto per il tuo cantiere, inserire i dati essenziali fin da subito fa risparmiare tempo a tutti.
                        </p>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                            <div className="p-5 rounded-2xl border border-white/10 bg-navy-700/60 space-y-2.5">
                                <h3 className="font-display font-bold text-sm text-white">
                                    Se pubblichi un annuncio (noleggio o vendita)
                                </h3>
                                <ul className="space-y-2 text-slate-300">
                                    <li className="flex items-start gap-2">
                                        <CheckCircle2 className="h-4 w-4 text-brand shrink-0 mt-0.5" />
                                        <span><strong>Titolo specifico:</strong> indica tipo di attrezzo, marca, modello e caratteristica chiave (peso, altezza di lavoro, voltaggio o portata).</span>
                                    </li>
                                    <li className="flex items-start gap-2">
                                        <CheckCircle2 className="h-4 w-4 text-brand shrink-0 mt-0.5" />
                                        <span><strong>Stato reale e foto nitide:</strong> mostra la macchina intera, la targhetta, gli accessori inclusi ed eventuali segni d'uso senza nascondere difetti.</span>
                                    </li>
                                    <li className="flex items-start gap-2">
                                        <CheckCircle2 className="h-4 w-4 text-brand shrink-0 mt-0.5" />
                                        <span><strong>Condizioni trasparenti:</strong> specifica tariffa (giorno, settimana o vendita), zona esatta di ritiro e se puoi effettuare la consegna in cantiere.</span>
                                    </li>
                                </ul>
                            </div>

                            <div className="p-5 rounded-2xl border border-white/10 bg-navy-700/60 space-y-2.5">
                                <h3 className="font-display font-bold text-sm text-white">
                                    Se cerchi un'attrezzatura o invii una richiesta
                                </h3>
                                <ul className="space-y-2 text-slate-300">
                                    <li className="flex items-start gap-2">
                                        <CheckCircle2 className="h-4 w-4 text-brand shrink-0 mt-0.5" />
                                        <span><strong>Descrivi il lavoro e gli spazi:</strong> specifica larghezza di passaggio, pendenze, altezza da raggiungere o tipo di materiale da lavorare.</span>
                                    </li>
                                    <li className="flex items-start gap-2">
                                        <CheckCircle2 className="h-4 w-4 text-brand shrink-0 mt-0.5" />
                                        <span><strong>Indica date e durata:</strong> sapere se il mezzo serve per due giorni o tre settimane cambia disponibilità, tariffa applicata e logistica.</span>
                                    </li>
                                    <li className="flex items-start gap-2">
                                        <CheckCircle2 className="h-4 w-4 text-brand shrink-0 mt-0.5" />
                                        <span><strong>Chiarisci consegna e operatore:</strong> indica se puoi ritirare autonomamente con furgone o rimorchio oppure se ti serve trasporto (o operatore abilitato).</span>
                                    </li>
                                </ul>
                            </div>
                        </div>
                    </section>

                    {/* Sezione FAQ */}
                    <section id="faq" className="scroll-mt-28">
                        <h2 className="font-display font-bold text-2xl text-white mb-4 flex items-center gap-2">
                            <HelpCircle className="h-6 w-6 text-brand" />
                            Domande frequenti su noleggio e acquisto attrezzature
                        </h2>
                        <div className="space-y-4">
                            {FAQ_ITEMS.map((item, idx) => (
                                <div key={idx} className="rounded-2xl border border-white/10 bg-navy-700/60 p-5 text-xs text-slate-300">
                                    <h3 className="font-display font-bold text-sm text-white mb-2">
                                        {item.q}
                                    </h3>
                                    <p className="leading-relaxed text-slate-400">
                                        {item.a}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </section>
                </article>

                {/* Call To Action Finale */}
                <div className="mt-12 rounded-3xl border border-white/10 bg-gradient-to-r from-brand/15 via-navy-700/80 to-navy-700/80 p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
                    <div>
                        <span className="text-xs uppercase tracking-wider font-semibold text-brand">
                            Cerchi o metti a disposizione un'attrezzatura?
                        </span>
                        <h3 className="font-display font-bold text-xl text-white mt-1">
                            Esplora il Noleggio e il Marketplace di CasaLavoroPRO
                        </h3>
                        <p className="text-xs text-slate-400 mt-1 max-w-md">
                            Confronta annunci di macchinari a noleggio, attrezzature nuove o usate nella tua zona, oppure pubblica gratuitamente la tua inserzione.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                        <Button asChild variant="outline" className="border-white/20 text-white hover:bg-white/10">
                            <Link to="/marketplace">
                                Vai al Marketplace
                            </Link>
                        </Button>
                        <Button asChild className="bg-brand hover:bg-brand/90 text-white">
                            <Link to="/noleggio">
                                Vai al Noleggio
                                <ArrowRight className="h-4 w-4 ml-1.5" />
                            </Link>
                        </Button>
                    </div>
                </div>

                {/* Footer Articolo */}
                <div className="mt-14 pt-8 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
                    <Link
                        to="/blog"
                        className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Torna a tutti gli articoli del Blog
                    </Link>
                    <Link to="/noleggio" className="text-brand hover:underline">
                        Cerca attrezzature a noleggio nella tua zona →
                    </Link>
                </div>
            </div>
        </div>
    );
}
