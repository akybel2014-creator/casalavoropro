import { Link } from "react-router-dom";
import { Scale, ChevronRight, ArrowLeft, CheckCircle2 } from "lucide-react";

export default function TerminiServizio() {
    return (
        <div className="min-h-screen bg-navy text-slate-300 pt-28 sm:pt-36 pb-20">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
                {/* Breadcrumb */}
                <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400 mb-6">
                    <Link to="/" className="hover:text-white transition-colors">Home</Link>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                    <span className="text-slate-200">Termini di Servizio</span>
                </nav>

                {/* Header */}
                <div className="border-b border-white/10 pb-8 mb-10">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-brand/10 text-brand border border-brand/20 mb-4">
                        <Scale className="h-3.5 w-3.5" />
                        Condizioni Generali di Servizio
                    </div>
                    <h1 className="font-display font-black text-3xl sm:text-4xl text-white tracking-tight">
                        Termini e Condizioni di Servizio
                    </h1>
                    <p className="mt-3 text-sm text-slate-400 leading-relaxed">
                        Le presenti Condizioni Generali disciplinano l&apos;accesso e l&apos;utilizzo gratuito della piattaforma web
                        CasaLavoroPRO da parte degli utenti privati, delle imprese artigiane e dei professionisti del settore casa.
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <span>Piattaforma: CasaLavoroPRO</span>
                        <span>·</span>
                        <span>Versione: 1.0</span>
                    </div>
                </div>

                {/* Box Avviso Ruolo Piattaforma */}
                <div className="mb-10 rounded-2xl border border-white/10 bg-navy-700/60 p-6 sm:p-7 text-xs text-slate-300 leading-relaxed">
                    <h2 className="font-display font-bold text-base text-white mb-2 flex items-center gap-2">
                        <CheckCircle2 className="h-5 w-5 text-brand" />
                        Natura del Servizio e Ruolo di CasaLavoroPRO
                    </h2>
                    <p className="mb-2">
                        CasaLavoroPRO mette a disposizione una piattaforma digitale gratuita destinata a facilitare la ricerca,
                        il contatto, lo scambio di preventivi, il noleggio di attrezzature e la compravendita di prodotti e macchinari
                        tra utenti privati e operatori economici indipendenti.
                    </p>
                    <p>
                        La piattaforma opera come bacheca, directory e strumento di contatto tra domanda e offerta: <strong>CasaLavoroPRO non è parte contraente</strong>{" "}
                        nei contratti d&apos;opera, di appalto, di noleggio o di compravendita conclusi direttamente tra gli utenti e le imprese registrate. Non applica commissioni sui lavori o sulle opere.
                    </p>
                </div>

                {/* Sezioni */}
                <div className="space-y-10 text-sm leading-relaxed text-slate-300">
                    {/* 1. Definizioni */}
                    <section className="scroll-mt-28" id="definizioni">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">01.</span>
                            Definizioni
                        </h2>
                        <ul className="space-y-2 list-disc list-inside text-xs text-slate-300">
                            <li><strong>Piattaforma / Portale:</strong> il sito web e i servizi digitali accessibili su casalavoropro.com.</li>
                            <li><strong>CasaLavoroPRO / Gestore:</strong> la gestione tecnica e amministrativa della piattaforma CasaLavoroPRO (contatti: info@casalavoropro.com).</li>
                            <li><strong>Utente Privato:</strong> la persona fisica che utilizza il portale per esigenze personali o familiari al di fuori della propria attività professionale.</li>
                            <li><strong>Azienda / Professionista:</strong> l&apos;impresa artigiana, il tecnico o il professionista che opera nel settore casa, edilizia, impiantistica, noleggio o formazione.</li>
                            <li><strong>Richiesta di Preventivo:</strong> la descrizione di un intervento per la casa pubblicata da un Utente Privato per ricevere proposte dalle imprese.</li>
                            <li><strong>Annuncio (Noleggio / Marketplace):</strong> l&apos;inserzione pubblicata sulla piattaforma per il noleggio o la vendita di attrezzature, utensili, materiali o macchinari.</li>
                        </ul>
                    </section>

                    {/* 2. Registrazione e Account */}
                    <section className="scroll-mt-28" id="account">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">02.</span>
                            Registrazione, Requisiti di Accesso e Sicurezza dell&apos;Account
                        </h2>
                        <p>
                            L&apos;accesso alle funzionalità riservate (richieste di preventivo, risposte, messaggistica, gestione annunci e cantiere)
                            richiede la creazione di un account gratuito.
                        </p>
                        <ul className="mt-3 space-y-2 list-disc list-inside text-xs text-slate-300">
                            <li>L&apos;utente dichiara di essere maggiorenne e dotato di piena capacità di agire.</li>
                            <li>I dati inseriti in fase di registrazione e aggiornamento profilo devono essere veritieri, accurati e aggiornati.</li>
                            <li>Le credenziali di accesso sono personali e non cedibili a terzi; l&apos;utente è responsabile della riservatezza della propria password.</li>
                            <li>CasaLavoroPRO può sospendere o rimuovere account che pubblichino contenuti illeciti, ingannevoli o contrari al buon funzionamento del servizio.</li>
                        </ul>
                    </section>

                    {/* 3. Verifica Aziende e Badge */}
                    <section className="scroll-mt-28" id="aziende-verifica">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">03.</span>
                            Aziende Iscritte, Documentazione Societaria e Badge Verificato
                        </h2>
                        <p>
                            Le imprese e i professionisti possono sottoporre a controllo la propria Partita IVA ed eventuale documentazione
                            societaria o tecnica per ottenere il badge <strong>&quot;Azienda Verificata&quot;</strong>.
                        </p>
                        <div className="mt-3 p-4 rounded-xl border border-white/10 bg-navy-700/60 text-xs text-slate-300 space-y-2">
                            <p>
                                <strong>Portata del controllo:</strong> la verifica svolta da CasaLavoroPRO riguarda esclusivamente il riscontro formale
                                di dati anagrafici, Partita IVA, eventuale visura camerale e coerenza del profilo. Non equivale a certificazione tecnica,
                                collaudo, verifica DURC/SOA né a garanzia economica o esecutiva sul cantiere.
                            </p>
                            <p>
                                <strong>Responsabilità sui lavori:</strong> ciascuna impresa resta l&apos;unica responsabile dell&apos;esecuzione a regola d&apos;arte
                                delle opere, del rispetto delle norme di sicurezza sul lavoro (D.Lgs. 81/2008) e delle garanzie di legge verso il committente.
                            </p>
                        </div>
                    </section>

                    {/* 4. Richieste di Preventivo */}
                    <section className="scroll-mt-28" id="preventivi">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">04.</span>
                            Richieste di Preventivo e Rapporti tra Privati e Imprese
                        </h2>
                        <p>
                            La pubblicazione di richieste di preventivo e l&apos;invio di risposte da parte delle aziende avvengono gratuitamente sulla piattaforma.
                        </p>
                        <ul className="mt-2 space-y-2 list-disc list-inside text-xs text-slate-300">
                            <li>Le richieste devono riguardare interventi reali, descritti in modo chiaro e lecito.</li>
                            <li>I preventivi inviati tramite CasaLavoroPRO costituiscono proposte informative o preliminari soggette a eventuale sopralluogo tecnico.</li>
                            <li>Gli accordi contrattuali, le tempistiche e i compensi per i lavori vengono definiti direttamente tra cliente e azienda.</li>
                        </ul>
                    </section>

                    {/* 5. Noleggio e Marketplace */}
                    <section className="scroll-mt-28" id="noleggio-usato">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">05.</span>
                            Noleggio Attrezzature e Marketplace
                        </h2>
                        <p>
                            La piattaforma ospita sezioni dedicate al noleggio di mezzi e attrezzature da lavoro e alla compravendita di prodotti nuovi o usati.
                        </p>
                        <div className="mt-3 space-y-3">
                            <div className="p-4 rounded-xl border border-white/10 bg-navy-700/60 text-xs text-slate-300">
                                <p className="font-semibold text-white mb-1">A. Condizioni per gli Inserzionisti</p>
                                <p>
                                    Chi pubblica un annuncio garantisce la piena disponibilità del bene, la conformità alle norme di sicurezza applicabili
                                    e la corrispondenza tra fotografie, descrizione, stato d&apos;uso e condizioni economiche indicate.
                                </p>
                            </div>

                            <div className="p-4 rounded-xl border border-white/10 bg-navy-700/60 text-xs text-slate-300">
                                <p className="font-semibold text-white mb-1">B. Prenotazioni, Cauzioni e Disdette</p>
                                <p>
                                    Le date di noleggio, l&apos;eventuale cauzione, le modalità di consegna/ritiro e gli eventuali termini di cancellazione o
                                    rimborso sono concordati direttamente tra l&apos;utente interessato e l&apos;inserzionista secondo quanto specificato nell&apos;annuncio.
                                </p>
                            </div>
                        </div>
                    </section>

                    {/* 6. Ricerca Operai */}
                    <section className="scroll-mt-28" id="offerte-lavoro">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">06.</span>
                            Annunci di Offerta di Lavoro e Ricerca Personale
                        </h2>
                        <p>
                            Le aziende possono pubblicare annunci per la ricerca di personale qualificato e collaboratori nel settore edile e impiantistico.
                        </p>
                        <p className="mt-2 text-xs text-slate-300">
                            Gli annunci devono rispettare le normative vigenti in materia di lavoro e pari opportunità, senza contenuti discriminatori.
                            CasaLavoroPRO funge esclusivamente da spazio informativo e non opera come agenzia di somministrazione.
                        </p>
                    </section>

                    {/* 7. Registro Interventi */}
                    <section className="scroll-mt-28" id="registro-cantieri">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">07.</span>
                            Registro Interventi e Fotografie di Cantiere
                        </h2>
                        <p>
                            Le imprese possono documentare lo stato avanzamento lavori tramite schede intervento e fotografie nell&apos;area riservata.
                        </p>
                        <p className="mt-2 text-xs text-slate-300">
                            L&apos;utente che carica immagini garantisce di disporre delle necessarie autorizzazioni e di non riprendere soggetti terzi
                            non consenzienti né informazioni riservate non pertinenti.
                        </p>
                    </section>

                    {/* 8. Stime informative */}
                    <section className="scroll-mt-28" id="analisi-bollette">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">08.</span>
                            Contenuti Informativi e Guide Tecniche
                        </h2>
                        <div className="p-4 rounded-xl border border-white/10 bg-navy-700/60 text-xs text-slate-300 space-y-2">
                            <p>
                                Guide, articoli e stime orientative presenti sul portale hanno scopo puramente informativo e non sostituiscono
                                perizie tecniche, progetti esecutivi o consulenze professionali personalizzate rese da tecnici abilitati.
                            </p>
                        </div>
                    </section>

                    {/* 9. Gratuità del Servizio */}
                    <section className="scroll-mt-28" id="gratuita-servizio">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">09.</span>
                            Gratuità del Servizio per Privati e Aziende
                        </h2>
                        <div className="p-4 rounded-xl border border-white/10 bg-navy-700/60 text-xs text-slate-300 space-y-2">
                            <p>
                                L&apos;iscrizione e l&apos;utilizzo della piattaforma CasaLavoroPRO sono interamente gratuiti sia per gli utenti privati
                                sia per le aziende e i professionisti.
                            </p>
                            <p>
                                Non sono richiesti abbonamenti, canoni periodici, crediti o gettoni a pagamento sulle richieste ricevute,
                                carta di credito in registrazione né commissioni sui lavori o sui contatti gestiti tramite la piattaforma.
                            </p>
                        </div>
                    </section>

                    {/* 10. Proprietà intellettuale */}
                    <section className="scroll-mt-28" id="proprieta-intellettuale">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">10.</span>
                            Proprietà Intellettuale e Contenuti dell&apos;Utente
                        </h2>
                        <p>
                            Tutti gli elementi grafici, i testi editoriali, il codice sorgente, il logo e la struttura del sito appartengono a CasaLavoroPRO
                            e sono tutelati dalla normativa sul diritto d&apos;autore.
                        </p>
                        <p className="mt-2 text-xs text-slate-300">
                            Caricando foto, loghi o descrizioni, l&apos;utente concede a CasaLavoroPRO l&apos;autorizzazione gratuita a visualizzare tali
                            contenuti sulla piattaforma esclusivamente per l&apos;erogazione del servizio richiesto.
                        </p>
                    </section>

                    {/* 11. Limitazione di Responsabilità */}
                    <section className="scroll-mt-28" id="responsabilita">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">11.</span>
                            Limitazione di Responsabilità
                        </h2>
                        <p>
                            Nei limiti consentiti dalla legge applicabile, CasaLavoroPRO non risponde per:
                        </p>
                        <ul className="mt-2 space-y-1.5 list-disc list-inside text-xs text-slate-300">
                            <li>Ritardi, difformità o inadempimenti relativi alle prestazioni d&apos;opera concordate tra utenti e imprese;</li>
                            <li>Stato d&apos;uso, conformità o vizi dei beni noleggiati o venduti dagli inserzionisti nelle bacheche del sito;</li>
                            <li>Interruzioni temporanee del servizio dovute a manutenzione tecnica, guasti di rete o cause di forza maggiore;</li>
                            <li>Esattezza e aggiornamento dei dati e delle condizioni inserite autonomamente dagli utenti nei propri annunci o profili.</li>
                        </ul>
                    </section>

                    {/* 12. Legge applicabile e foro competente */}
                    <section className="scroll-mt-28" id="legge-foro">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">12.</span>
                            Legge Applicabile e Foro Competente
                        </h2>
                        <p>
                            Le presenti Condizioni Generali sono regolate dalla legge italiana.
                        </p>
                        <div className="mt-3 p-4 rounded-xl border border-white/10 bg-navy-700/60 text-xs text-slate-300 space-y-2">
                            <p>
                                <strong>Per gli utenti Privati (Consumatori):</strong> per qualsiasi controversia la competenza territoriale spetta al giudice
                                del luogo di residenza o di domicilio del consumatore, ai sensi del D.Lgs. 206/2005 (Codice del Consumo). È inoltre disponibile
                                la piattaforma europea per la risoluzione online delle controversie (ODR) su{" "}
                                <a href="https://ec.europa.eu/consumers/odr" target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
                                    ec.europa.eu/consumers/odr
                                </a>.
                            </p>
                            <p>
                                <strong>Per gli utenti Professionisti e Aziende:</strong> per qualsiasi controversia tra CasaLavoroPRO e un operatore
                                professionale si applicano le norme ordinarie sulla competenza territoriale previste dal Codice di Procedura Civile vigente.
                            </p>
                        </div>
                    </section>

                    {/* 13. Contatti */}
                    <section className="scroll-mt-28" id="contatti">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">13.</span>
                            Comunicazioni e Assistenza Clienti
                        </h2>
                        <p>
                            Per richieste di supporto sull&apos;uso della piattaforma, messaggistica, gestione richieste, segnalazioni o comunicazioni
                            relative ai presenti Termini di Servizio è possibile scrivere al servizio assistenza (non fornisce direzione lavori né
                            consulenza legale o tecnica sostitutiva di un professionista abilitato):
                        </p>
                        <p className="mt-2 text-xs text-white">
                            Email: <a href="mailto:info@casalavoropro.com" className="text-brand hover:underline">info@casalavoropro.com</a> · Assistenza attiva Lun–Ven 9:00–18:00
                        </p>
                    </section>
                </div>

                {/* Footer link indietro */}
                <div className="mt-14 pt-8 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
                    <Link to="/" className="inline-flex items-center gap-1.5 hover:text-white transition-colors">
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Torna alla Home
                    </Link>
                    <div className="flex items-center gap-3">
                        <Link to="/privacy-policy" className="hover:text-white transition-colors">Privacy Policy</Link>
                        <span>·</span>
                        <Link to="/cookie-policy" className="hover:text-white transition-colors">Cookie Policy</Link>
                        <span>·</span>
                        <Link to="/gdpr" className="hover:text-white transition-colors">Diritti GDPR</Link>
                    </div>
                </div>
            </div>
        </div>
    );
}
