# PvP Test — Player vs CPU (locale)

## Bilanciamento locale v3
Il preset `test-balance.mjs` riduce l'auto-attacco a 0,25× e porta ATTACCO a 0,95× e SKILL a 1×. Zeus/Ares: +8% ATK e +8 al primo colpo. Cure a uso singolo: 20% HP massimi; skill difensive a uso singolo: guardia più barriera consumabile del 18% HP massimi. Vampirismo/Patto delle Ombre: cura del 18% del danno effettivo. Questi valori sostituiscono quelli sperimentali precedenti, non il catalogo originale.

Guardia normale: 65%; entro 0,2 s dall'impatto: 85%. Schivata: 30% + CRIT, bonus tempismo +50 punti entro 0,16 s, tetto 85%. Schivata riuscita/parata perfetta abilita +25% sul prossimo ATTACCO manuale entro 4 s. La UI mostra il tempo all'impatto, la barriera e il contrattacco disponibile. Regole identiche per giocatore e CPU.

Il preset viene applicato una volta alle vecchie impostazioni della sessione, conservando statistiche e gli altri parametri. `scripts/balance-local.mjs` confronta 40 seed per personaggio su otto avversari di Zeus, con soli auto-attacchi, pressione continua dei comandi e difese sincronizzate. Tutti gli otto hanno vittorie; la strategia sincronizzata vince più spesso della pressione continua. Test sintetico con statistiche uguali, CPU normale e skill Veleno sui tre personaggi non divini: non è una misura delle percentuali di vittoria degli utenti né una certificazione di tutte le combinazioni di skill.

Aggiornamento: camera allontanata di circa il 15%; carica iniziale SKILL predefinita di 8 secondi. Meditazione, Marea Sovrana, Egida della Saggezza e Luce Guaritrice (cura/difesa senza danno nel test) hanno una sola carica per duello, per giocatore e CPU. Il pulsante indica «Usata» dopo l'attivazione; Reset ripristina la carica. Le skill che infliggono danni restano riutilizzabili. Questa regola sostituisce la ripetibilità delle cure e difese descritta nella tabella iniziale qui sotto. Le vecchie impostazioni di sessione ricevono la nuova carica iniziale senza perdere gli altri parametri.

Aprire `duel.html?mode=realtime`, oppure il collegamento nel laboratorio o nell'arena demo. Scegliere i modelli nei due selettori; in **Configura** scegliere skill, statistiche e difficoltà. **Inizia** riproduce l'ingresso già esistente e avvia il duello. Sono ammessi due modelli identici.

## Configurazioni importate
35 file dell'utente sono importati in `approved-skill-profiles.json`. Ogni file contiene un'esportazione cumulativa: viene presa solo la skill corrispondente al nome del file, incluse le personalizzazioni per personaggio. `approved-skill-import.json` conserva la provenienza. **U5 Ascensione non è presente in alcun allegato**: utilizza il default del laboratorio, non una scelta approvata. I salvataggi del browser non vengono sovrascritti.

## Regole sperimentali
Cataloghi e limite CRIT 25% sono copie esatte dei moduli originali in `rules/`; non sono modificati. La compatibilità rispetta i sei dèi a skill fissa e le skill non divine per Sam, Nyra e Neris; senza selezione delle evoluzioni, si possono provare tutte le rarità normali. Sono disponibili i nove modelli già integrati. Gli altri sei personaggi senza modello restano esclusi.

Il motore originale `resolveSkillDuel()` resta intatto e non viene chiamato come simulatore interattivo. Le regole in `realtime-engine.mjs` sono un adattamento sperimentale separato, non un sostituto del PvP online.

| Skill | Adattamento locale |
|---|---|
| C1–C5, N1, N3, R1–R5, E2, E3, E5, U2, U4, U5, D3 | Trigger passivo/condizionale automatico, mai ripetuto dal pulsante SKILL. Scudi e proc una tantum conservano cariche/limiti. |
| N2, N5, L1, L3, L4, L5, U3 | SKILL applica rispettivamente veleno, indebolimento, maledizione, silenzio, sabotaggio, congelamento o bruciatura. Il precedente trigger automatico è sostituito. |
| N4, D6 | Cura manuale ripetibile di 20 / 45 HP; nessuna cura automatica aggiuntiva. |
| E1, U1 | SKILL aggiunge un colpo non critico al 50% / 70%, senza catene. Nel test è garantito, non usa il proc/contatore originale. |
| E4, L2 | SKILL ignora gli scudi e aggiunge 20%, oppure aumenta del 50% sotto il 30% HP. |
| D1, D5 | Bonus ATK 22% / 12% permanente applicato una volta e bonus primo colpo 18 / 15; SKILL esegue un attacco dedicato, non riapplica il bonus primo colpo. |
| D2, D4 | SKILL attiva la guardia sperimentale. Non somma una seconda riduzione automatica del primo colpo. |

Nessuna benedizione alla carta successiva è applicata: il test è un solo round. Le durate DoT/silenzio/indebolimento seguono gli attacchi del portatore, non secondi. I moltiplicatori di danno sono quelli sperimentali impostati nel pannello, anche per i bonus ai colpi. L'HP predefinito è 700 per consentire più ricariche nell'arco di 60 secondi.

Le skill attive usano movimento, VFX, audio e tempi importati. Le reazioni passive mostrano l'effetto al trigger senza interrompere un attacco già in corso; i bonus offensivi prevedibili utilizzano anche il movimento mappato. Una sola fascia/camera cinematica alla volta, priorità al primo evento: una seconda skill simultanea mantiene movimento, effetto e audio senza sovrapporre le fasce.

## Simulazione e controlli
Clock fisso 60 Hz gestito fuori dal render loop; RNG LCG con seed, input separato `input(player, action)` e eventi con id/tick. La CPU usa la stessa interfaccia e gli stessi cooldown, con reazione ed errori legati alla difficoltà. Nessun matchmaking. Il renderer sincronizza la posa al tempo della simulazione. Impatti nello stesso tick sono risolti in batch prima del KO; a scadenza vengono cancellate le azioni pendenti e confrontate le percentuali HP. Una pausa minima fra auto-attacchi mantiene utilizzabili i comandi manuali. Guardia e schivata possono interrompere il proprio auto-attacco, non una skill già lanciata.

Durante i cut-in il tempo continua. Quando la scheda browser è nascosta il test locale viene sospeso; al ritorno riprende senza recuperare tempo nascosto. Reset elimina effetti, audio, azioni pendenti e stato del motore. Nessuna modifica ai salvataggi del gioco.

**Esporta test JSON** salva i parametri sperimentali (formato distinto dai profili skill). Configurazioni conservate solo nella sessione browser. Le scelte audiovisive approvate sono caricate dal file importato. Per modificarle si usa il laboratorio e si reimportano i JSON approvati.

## Verifica
Test unitari per simultaneità, RNG, guardia, schivata riuscita/fallita, critici, input manuali, cooldown, skill attive/passive, tutti i 36 id, CPU su tre difficoltà, timeout, doppio KO, reset e limiti. Test storici arena/audio/cinematiche e 108 duelli del motore autorevole restano validi. Prova browser di un duello completo con modelli identici, skill, danni, fine timer, reset e viewport mobile senza scroll. Nessun deploy o merge.

## Arena locale 3 contro 3
Aprire `duel.html?mode=realtime`: scegliere tre carte (senza duplicati nella squadra), la skill di ciascuna e premere Entra nell’arena. Il bot schiera tre avatar casuali. Tutti e sei combattono simultaneamente; attacchi base sincronizzati, skill individuali tramite i tre ritratti circolari, carica iniziale 8 s. Nessun comando manuale di attacco, parata o schivata. Le skill passive sono indicate Auto.
Il bersaglio è l’avversario vivo nella corsia più vicina; al KO viene scelto un altro bersaglio. Vittoria per eliminazione della squadra, oppure confronto della salute residua proporzionale dopo 120 s. Carte riapre la selezione, Riparti azzera lo scontro. La precedente prova 1 contro 1 resta disponibile con `?mode=realtime&format=duel`.
Solo demo locale, senza connessione al PvP o modifiche ai dati dell’account.
