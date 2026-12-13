import { Link } from "react-router-dom";
import { Shield, ChevronRight, ArrowLeft } from "lucide-react";

export default function PrivacyPolicy() {
    return (
        <div className="min-h-screen bg-navy text-slate-300 pt-28 sm:pt-36 pb-20">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
                {/* Breadcrumb */}
                <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400 mb-6">
                    <Link to="/" className="hover:text-white transition-colors">Home</Link>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
                    <span className="text-slate-200">Privacy Policy</span>
                </nav>

                {/* Header */}
                <div className="border-b border-white/10 pb-8 mb-10">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-brand/10 text-brand border border-brand/20 mb-4">
                        <Shield className="h-3.5 w-3.5" />
                        Informativa sulla Privacy (Regolamento UE 2016/679 - GDPR)
                    </div>
                    <h1 className="font-display font-black text-3xl sm:text-4xl text-white tracking-tight">
                        Informativa sul Trattamento dei Dati Personali
                    </h1>
                    <p className="mt-3 text-sm text-slate-400 leading-relaxed">
                        Ai sensi degli articoli 13 e 14 del Regolamento (UE) 2016/679 (&quot;GDPR&quot;),
                        la presente informativa illustra in modo chiaro e trasparente le modalità, le finalità, le basi giuridiche
                        e i criteri di conservazione dei dati personali trattati tramite la piattaforma CasaLavoroPRO.
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <span>Piattaforma: CasaLavoroPRO</span>
                        <span>·</span>
                        <span>Versione: 1.0</span>
                    </div>
                </div>

                {/* Sezioni informative */}
                <div className="space-y-10 text-sm leading-relaxed text-slate-300">
                    {/* 01. Titolare del Trattamento */}
                    <section className="scroll-mt-28" id="titolare">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">01.</span>
                            Titolare del Trattamento e Contatti
                        </h2>
                        <p>
                            Il Titolare del trattamento dei dati personali raccolti attraverso la piattaforma CasaLavoroPRO è il gestore del portale
                            web accessibile su <strong className="text-white">casalavoropro.com</strong>.
                        </p>
                        <div className="mt-3 p-4 rounded-xl border border-white/10 bg-navy-700/60 space-y-2 text-xs text-slate-300">
                            <p>
                                <strong className="text-white">Piattaforma di riferimento:</strong> CasaLavoroPRO (casalavoropro.com)
                            </p>
                            <p>
                                <strong className="text-white">Email per informazioni e richieste privacy:</strong>{" "}
                                <a href="mailto:info@casalavoropro.com" className="text-brand hover:underline font-medium">
                                    info@casalavoropro.com
                                </a>
                            </p>
                            <p>
                                <strong className="text-white">Orari di assistenza:</strong> Lun–Ven 9:00–18:00
                            </p>
                        </div>
                    </section>

                    {/* 02. Ruoli nel Trattamento */}
                    <section className="scroll-mt-28" id="ruolo">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">02.</span>
                            Ruolo di CasaLavoroPRO nei singoli servizi
                        </h2>
                        <p>
                            CasaLavoroPRO opera come piattaforma digitale gratuita finalizzata a favorire l&apos;incontro tra soggetti privati
                            e operatori economici (artigiani, professionisti, imprese edili e impiantistiche).
                            I ruoli privacy si articolano come segue:
                        </p>
                        <ul className="mt-3 space-y-2.5 list-disc list-inside text-xs sm:text-sm text-slate-300">
                            <li>
                                <strong>Gestione della piattaforma e degli account:</strong> CasaLavoroPRO tratta i dati degli iscritti
                                (privati e aziende) in qualità di <em>Titolare autonomo del trattamento</em> per quanto concerne la registrazione
                                gratuita, l&apos;accesso autenticato, la directory aziendale, il rilascio dei badge di verifica e la sicurezza
                                informatica del sistema.
                            </li>
                            <li>
                                <strong>Richieste di preventivo e relazioni bilaterali:</strong> quando un privato compila e trasmette
                                una richiesta di preventivo, CasaLavoroPRO rende disponibili la descrizione e le eventuali fotografie del lavoro
                                alle aziende iscritte per la categoria e la zona indicate. Una volta ricevuti i dati per formulare il preventivo,{" "}
                                <em>l&apos;impresa destinataria tratta i dati dell&apos;utente privato in qualità di autonomo Titolare del trattamento</em>{" "}
                                per la gestione dei preventivi, dei sopralluoghi e degli eventuali rapporti contrattuali diretti.
                            </li>
                            <li>
                                <strong>Noleggio attrezzature e marketplace:</strong> gli accordi di noleggio o di compravendita tra inserzionisti
                                e richiedenti avvengono direttamente tra le parti; ciascun soggetto tratta i recapiti dell&apos;altro quale autonomo
                                titolare del rapporto instaurato.
                            </li>
                        </ul>
                    </section>

                    {/* 03. Tipologie di Dati Trattati */}
                    <section className="scroll-mt-28" id="dati-raccolti">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">03.</span>
                            Tipologie di Dati Personali Trattati
                        </h2>
                        <p>
                            In relazione alle funzionalità disponibili sulla piattaforma, CasaLavoroPRO tratta le seguenti categorie di dati:
                        </p>

                        <div className="mt-4 space-y-4">
                            <div className="p-4 rounded-xl border border-white/10 bg-navy-700/60">
                                <h3 className="font-display font-semibold text-white text-sm mb-1.5 flex items-center gap-2">
                                    <span className="h-2 w-2 rounded-full bg-brand" />
                                    A. Account Utenti Privati
                                </h3>
                                <ul className="space-y-1.5 text-xs text-slate-300 list-disc list-inside">
                                    <li><strong>Dati di registrazione e profilo:</strong> nome e cognome, indirizzo email, eventuale recapito telefonico e città/zona.</li>
                                    <li><strong>Credenziali di accesso:</strong> password memorizzata esclusivamente in forma crittografata (hash unidirezionale), mai in chiaro.</li>
                                </ul>
                            </div>

                            <div className="p-4 rounded-xl border border-white/10 bg-navy-700/60">
                                <h3 className="font-display font-semibold text-white text-sm mb-1.5 flex items-center gap-2">
                                    <span className="h-2 w-2 rounded-full bg-brand" />
                                    B. Richieste di Preventivo, Descrizioni e Fotografie dei Lavori
                                </h3>
                                <ul className="space-y-1.5 text-xs text-slate-300 list-disc list-inside">
                                    <li><strong>Dati della richiesta:</strong> categoria dell&apos;intervento, comune o zona geografica, titolo dell&apos;esigenza, budget indicativo, tempistiche e urgenza.</li>
                                    <li><strong>Descrizione e fotografie allegate:</strong> testo descrittivo e immagini caricate dall&apos;utente (fino a 4 foto) per illustrare i lavori da realizzare.</li>
                                    <li><strong>Accesso riservato alle foto:</strong> le fotografie delle richieste di preventivo non sono pubbliche e sono visibili esclusivamente al richiedente e alle imprese della categoria/zona interessata.</li>
                                    <li><strong>Messaggistica e recensioni:</strong> messaggi scambiati tra privato e azienda tramite chat interna e valutazioni rilasciate sui servizi.</li>
                                </ul>
                            </div>

                            <div className="p-4 rounded-xl border border-white/10 bg-navy-700/60">
                                <h3 className="font-display font-semibold text-white text-sm mb-1.5 flex items-center gap-2">
                                    <span className="h-2 w-2 rounded-full bg-brand" />
                                    C. Imprese, Artigiani e Professionisti
                                </h3>
                                <ul className="space-y-1.5 text-xs text-slate-300 list-disc list-inside">
                                    <li><strong>Dati anagrafici e aziendali:</strong> denominazione o ragione sociale, Partita IVA, recapiti telefonici, sito web, descrizione dei servizi e categorie d&apos;opera o formazione.</li>
                                    <li><strong>Zone di operatività e mappa:</strong> comuni o province di competenza e posizione geografica per la ricerca nella directory.</li>
                                    <li><strong>Reperibilità ed emergenze:</strong> eventuale disponibilità per interventi urgenti 24/7, notturni o nel fine settimana e recapito dedicato.</li>
                                    <li><strong>Documenti di verifica:</strong> documentazione societaria caricata per la verifica del profilo, consultabile esclusivamente dagli amministratori della piattaforma.</li>
                                    <li><strong>Portfolio, offerte di lavoro e registro cantieri:</strong> fotografie pubbliche dei lavori, annunci di ricerca personale e agenda interventi gestita nell&apos;area riservata aziendale.</li>
                                </ul>
                            </div>

                            <div className="p-4 rounded-xl border border-white/10 bg-navy-700/60">
                                <h3 className="font-display font-semibold text-white text-sm mb-1.5 flex items-center gap-2">
                                    <span className="h-2 w-2 rounded-full bg-brand" />
                                    D. Noleggio Attrezzature e Marketplace
                                </h3>
                                <ul className="space-y-1.5 text-xs text-slate-300 list-disc list-inside">
                                    <li><strong>Dati degli annunci:</strong> fotografie, titolo, categoria, descrizione, disponibilità, condizioni e tariffe/prezzi indicati dall&apos;inserzionista.</li>
                                    <li><strong>Dati delle prenotazioni e contatti:</strong> date richieste, recapiti delle parti e note operative scambiate per il noleggio o l&apos;acquisto.</li>
                                </ul>
                            </div>

                            <div className="p-4 rounded-xl border border-white/10 bg-navy-700/60">
                                <h3 className="font-display font-semibold text-white text-sm mb-1.5 flex items-center gap-2">
                                    <span className="h-2 w-2 rounded-full bg-brand" />
                                    E. Dati Tecnici di Navigazione e Sessione
                                </h3>
                                <p className="text-xs text-slate-300">
                                    Durante la navigazione i sistemi raccolgono dati tecnici strettamente necessari all&apos;erogazione del servizio:
                                    indirizzo IP, User-Agent del browser, identificativi di sessione autenticati e log di sicurezza.
                                    Non vengono utilizzati cookie di profilazione pubblicitaria. Per maggiori dettagli consulta la{" "}
                                    <Link to="/cookie-policy" className="text-brand hover:underline font-medium">Cookie Policy</Link>.
                                </p>
                            </div>
                        </div>
                    </section>

                    {/* 04. Finalità e Basi Giuridiche */}
                    <section className="scroll-mt-28" id="finalita">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">04.</span>
                            Finalità del Trattamento e Basi Giuridiche
                        </h2>
                        <p className="mb-4">
                            I dati personali sono trattati in conformità all&apos;art. 6 del GDPR sulla base delle seguenti condizioni di liceità:
                        </p>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs border-collapse">
                                <thead>
                                    <tr className="border-b border-white/20 text-white font-semibold">
                                        <th className="py-2.5 pr-4">Finalità del Trattamento</th>
                                        <th className="py-2.5 pr-4">Base Giuridica (GDPR)</th>
                                        <th className="py-2.5">Natura del Conferimento</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/10 text-slate-300">
                                    <tr>
                                        <td className="py-2.5 pr-4">Registrazione gratuita, autenticazione sicura e gestione profilo (privato o azienda)</td>
                                        <td className="py-2.5 pr-4">Art. 6(1)(b) — Esecuzione del servizio richiesto dall&apos;utente</td>
                                        <td className="py-2.5">Obbligatorio per accedere alle aree riservate</td>
                                    </tr>
                                    <tr>
                                        <td className="py-2.5 pr-4">Pubblicazione e inoltro delle richieste di preventivo (descrizione e foto) alle imprese della zona</td>
                                        <td className="py-2.5 pr-4">Art. 6(1)(b) — Esecuzione della specifica richiesta inviata</td>
                                        <td className="py-2.5">Obbligatorio per ricevere preventivi; le foto sono facoltative</td>
                                    </tr>
                                    <tr>
                                        <td className="py-2.5 pr-4">Verifica formale dei profili aziendali e gestione del badge &quot;Azienda Verificata&quot;</td>
                                        <td className="py-2.5 pr-4">Art. 6(1)(b) e Art. 6(1)(f) — Affidabilità e trasparenza della piattaforma</td>
                                        <td className="py-2.5">Facoltativo; necessario per ottenere il badge di verifica</td>
                                    </tr>
                                    <tr>
                                        <td className="py-2.5 pr-4">Pubblicazione annunci di noleggio, marketplace e offerte di lavoro</td>
                                        <td className="py-2.5 pr-4">Art. 6(1)(b) — Esecuzione del servizio di pubblicazione vetrina</td>
                                        <td className="py-2.5">Facoltativo; necessario per pubblicare annunci</td>
                                    </tr>
                                    <tr>
                                        <td className="py-2.5 pr-4">Sicurezza informatica, prevenzione abusi, spam o accessi non autorizzati</td>
                                        <td className="py-2.5 pr-4">Art. 6(1)(f) — Legittimo interesse alla protezione dei sistemi e degli utenti</td>
                                        <td className="py-2.5">Inerente al funzionamento tecnico del servizio</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </section>

                    {/* 05. Assenza di decisioni automatizzate */}
                    <section className="scroll-mt-28" id="ai-scan">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">05.</span>
                            Assenza di Processi Decisionali Automatizzati (Art. 22 GDPR)
                        </h2>
                        <p>
                            CasaLavoroPRO adotta flussi di compilazione e gestione manuali: gli utenti inseriscono e gestiscono
                            direttamente le proprie richieste, gli annunci e i profili professionali senza processi decisionali
                            automatizzati né profilazioni algoritmiche vincolanti ai sensi dell&apos;art. 22 GDPR.
                        </p>
                    </section>

                    {/* 06. Comunicazione e Destinatari */}
                    <section className="scroll-mt-28" id="destinatari">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">06.</span>
                            Destinatari e Comunicazione dei Dati
                        </h2>
                        <p>I dati personali non vengono ceduti per finalità pubblicitarie e possono essere trattati o comunicati esclusivamente a:</p>
                        <ul className="mt-2.5 space-y-2 list-disc list-inside text-xs text-slate-300">
                            <li>
                                <strong>Imprese e professionisti iscritti su CasaLavoroPRO:</strong> limitatamente alle richieste di preventivo
                                inviate per la categoria e la zona di interesse, affinché possano formulare una proposta tecnica.
                            </li>
                            <li>
                                <strong>Fornitori tecnici e infrastrutturali:</strong> operatori incaricati di servizi di hosting, database cloud
                                e invio di email transazionali di servizio, vincolati al rispetto della normativa privacy applicabile.
                            </li>
                            <li>
                                <strong>Autorità competenti:</strong> nei soli casi previsti da norme di legge o da provvedimenti dell&apos;Autorità Giudiziaria.
                            </li>
                        </ul>
                    </section>

                    {/* 07. Trasferimenti Extra-SEE */}
                    <section className="scroll-mt-28" id="trasferimenti">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">07.</span>
                            Trasferimento dei Dati verso Paesi Terzi (Extra-SEE)
                        </h2>
                        <p>
                            Qualora singoli fornitori di servizi cloud o infrastrutturali trattino dati al di fuori dello Spazio Economico Europeo (SEE),
                            il trasferimento avviene nel rispetto del Capo V del GDPR, in presenza di una Decisione di Adeguatezza della Commissione Europea
                            o mediante Clausole Contrattuali Standard (SCC) e adeguate misure di sicurezza tecniche e organizzative.
                        </p>
                    </section>

                    {/* 08. Tempi di Conservazione */}
                    <section className="scroll-mt-28" id="conservazione">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">08.</span>
                            Tempi e Criteri di Conservazione dei Dati
                        </h2>
                        <p>
                            I dati personali sono conservati per il tempo necessario al perseguimento delle finalità per cui sono stati raccolti,
                            secondo criteri di proporzionalità e minimizzazione:
                        </p>
                        <ul className="mt-2.5 space-y-2 list-disc list-inside text-xs text-slate-300">
                            <li>
                                <strong>Dati dell&apos;account (privato o azienda):</strong> conservati finché il profilo resta attivo e rimossi o
                                anonimizzati su richiesta di chiusura dell&apos;account, fatti salvi eventuali obblighi di legge.
                            </li>
                            <li>
                                <strong>Richieste di preventivo, foto allegate e messaggi interni:</strong> conservati per il tempo necessario alla
                                gestione della richiesta e dello storico nell&apos;area riservata dell&apos;utente, e cancellati su richiesta dell&apos;interessato.
                            </li>
                            <li>
                                <strong>Documenti aziendali di verifica:</strong> conservati per la durata della verifica e della permanenza del profilo
                                aziendale sulla piattaforma.
                            </li>
                            <li>
                                <strong>Log tecnici e dati di navigazione:</strong> conservati per il periodo strettamente necessario alla sicurezza
                                dei sistemi informatici e alla prevenzione di attività illecite.
                            </li>
                        </ul>
                    </section>

                    {/* 09. Diritti dell'Interessato */}
                    <section className="scroll-mt-28" id="diritti">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">09.</span>
                            I Tuoi Diritti ai Sensi del GDPR (Artt. 15–22)
                        </h2>
                        <p>
                            Ai sensi degli articoli da 15 a 22 del GDPR, puoi esercitare gratuitamente in qualsiasi momento i seguenti diritti:
                        </p>
                        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div className="p-3.5 rounded-xl border border-white/10 bg-navy-700/60">
                                <strong className="text-white block mb-1">Diritto di Accesso (Art. 15)</strong>
                                Ottenere conferma dell&apos;esistenza di dati che ti riguardano e riceverne copia con le informazioni sul trattamento.
                            </div>
                            <div className="p-3.5 rounded-xl border border-white/10 bg-navy-700/60">
                                <strong className="text-white block mb-1">Diritto di Rettifica (Art. 16)</strong>
                                Richiedere la correzione dei dati inesatti o l&apos;integrazione dei dati personali incompleti.
                            </div>
                            <div className="p-3.5 rounded-xl border border-white/10 bg-navy-700/60">
                                <strong className="text-white block mb-1">Diritto alla Cancellazione / Oblio (Art. 17)</strong>
                                Chiedere la cancellazione dei dati personali quando non sono più necessari per le finalità del servizio.
                            </div>
                            <div className="p-3.5 rounded-xl border border-white/10 bg-navy-700/60">
                                <strong className="text-white block mb-1">Diritto di Limitazione (Art. 18)</strong>
                                Ottenere la limitazione del trattamento nei casi previsti dalla normativa vigente.
                            </div>
                            <div className="p-3.5 rounded-xl border border-white/10 bg-navy-700/60">
                                <strong className="text-white block mb-1">Diritto alla Portabilità (Art. 20)</strong>
                                Ricevere i propri dati in formato strutturato, di uso comune e leggibile da dispositivo automatico.
                            </div>
                            <div className="p-3.5 rounded-xl border border-white/10 bg-navy-700/60">
                                <strong className="text-white block mb-1">Diritto di Opposizione e Revoca (Artt. 7 e 21)</strong>
                                Opporti al trattamento basato sul legittimo interesse o revocare un consenso precedentemente prestato.
                            </div>
                        </div>

                        <div className="mt-4 p-4 rounded-xl border border-brand/30 bg-brand/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                            <div>
                                <p className="font-semibold text-white text-sm">Modalità per l&apos;esercizio dei diritti</p>
                                <p className="text-xs text-slate-300">
                                    Puoi inviare una richiesta scritta con oggetto &quot;Esercizio Diritti Privacy&quot; all&apos;indirizzo{" "}
                                    <a href="mailto:info@casalavoropro.com" className="text-brand hover:underline font-medium">
                                        info@casalavoropro.com
                                    </a>.
                                </p>
                            </div>
                            <Link
                                to="/gdpr"
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand text-white font-semibold text-xs hover:bg-brand-dark transition-colors shrink-0"
                            >
                                Consulta la guida GDPR
                                <ChevronRight className="h-3.5 w-3.5" />
                            </Link>
                        </div>
                    </section>

                    {/* 10. Reclamo al Garante */}
                    <section className="scroll-mt-28" id="reclamo">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">10.</span>
                            Diritto di Reclamo all&apos;Autorità di Controllo
                        </h2>
                        <p>
                            Qualora ritenga che il trattamento dei propri dati personali violi le disposizioni del GDPR, l&apos;interessato ha il diritto
                            di proporre reclamo all&apos;Autorità di Controllo competente (in Italia il Garante per la Protezione dei Dati Personali).
                        </p>
                        <div className="mt-3 p-4 rounded-xl border border-white/10 bg-navy-700/60 text-xs text-slate-300 space-y-1.5">
                            <p><strong className="text-white">Autorità di Controllo per l&apos;Italia:</strong> Garante per la Protezione dei Dati Personali</p>
                            <p><strong className="text-white">Sede istituzionale:</strong> Piazza Venezia n. 11 - 00187 Roma (RM)</p>
                            <p><strong className="text-white">Sito web ufficiale:</strong> <a href="https://www.garanteprivacy.it" target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">www.garanteprivacy.it</a></p>
                            <p><strong className="text-white">Centralino telefonico:</strong> (+39) 06.696771</p>
                            <p><strong className="text-white">Posta Elettronica Certificata:</strong> protocollo@pec.gpdp.it</p>
                            <p><strong className="text-white">Email ordinaria:</strong> garante@gpdp.it</p>
                        </div>
                    </section>

                    {/* 11. Modifiche */}
                    <section className="scroll-mt-28" id="modifiche">
                        <h2 className="font-display font-bold text-xl text-white mb-3 flex items-center gap-2">
                            <span className="text-brand font-display text-base">11.</span>
                            Aggiornamenti della Presente Informativa
                        </h2>
                        <p>
                            La presente informativa può essere aggiornata periodicamente in conseguenza di modifiche normative o evoluzioni
                            tecniche della piattaforma. Le versioni aggiornate sono sempre consultabili su questa pagina.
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
                        <Link to="/termini" className="hover:text-white transition-colors">Termini di Servizio</Link>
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
