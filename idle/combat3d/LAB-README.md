# Laboratorio skill — profili condivisi v2

Aggiornamento catalogo locale: tutti i 90 effetti Sakuga dello ZIP sono disponibili nel selettore (67 aggiunti ai 23 iniziali), con atlanti originali 1024px e metadati. Caricamento su richiesta e cache limitata invariati. Le 36 skill originali sono tutte presenti. Per reimportare il catalogo completo nel workspace usare `work/import-all-lab-vfx.ps1`; nessuna pubblicazione inclusa.

URL locale: http://127.0.0.1:8787/idle/combat3d/lab.html

## Uso attuale
1. Scegli una delle 36 skill e un personaggio disponibile per la prova. Non esiste più un selettore carta/evoluzione: gli adattamenti valgono per tutte le evoluzioni.
2. **Effetti Sakuga della skill**: effetto, posizione, dimensione, audio lancio/impatto e relativi volumi sono condivisi da tutti i personaggi per quella skill.
3. **Movimento della skill**: scegli nel catalogo comune, ricercabile per nome e provenienza. Il movimento è salvato per skill e rimane selezionato cambiando modello di prova. Velocità, tempi e audio del cut-in restano adattabili per personaggio + skill.
4. **Solo movimento** prova un ciclo senza audio/VFX/cut-in. **Sequenza completa** combina il profilo condiviso della skill e quello del personaggio. La durata visiva si estende per completare la clip; Idle/Waiting restano a 1×.
5. **Ripristina movimento ed effetti comuni** cancella soltanto le modifiche condivise della skill. **Ripristina adattamenti** cancella soltanto l’adattamento del personaggio corrente per quella skill.
6. Salvataggio automatico nella chiave locale `kardrune-skill-lab-v2`. **Salva JSON** esporta `kardrune-skill-profiles-v2.json`. Importazione supportata sia per v2 sia per il vecchio formato v1.

Il laboratorio consente combinazioni libere per preparare le presentazioni: NON concede skill alle carte, non modifica quelle possedute e non altera requisiti/eleggibilità, danni, statistiche o motore PvP.

## Dati riutilizzabili
```
{ "version": 2,
  "skills": { "N2": { "effect": "poison_aura_01" } },
  "characters": { "sam": { "N2": { "animation": "Sword_Judgment", "rate": 1.75 } } }
}
```
`skill-profiles.mjs` espone `resolveProfile(registry, profiles, heroId, skillId)`: unisce defaults, effetti della skill e adattamenti del personaggio. Non accetta una carta/evoluzione come chiave. `updateProfile` valida campo e appartenenza della clip al modello. Il renderer usa esclusivamente la configurazione risultante.

## Migrazione
I salvataggi v1 per carta/skill vengono convertiti. Se ci sono valori diversi da unificare, viene mantenuta la prima carta in ordine alfabetico (prima evoluzione per lo stesso personaggio). Tutte le configurazioni originali restano in `migration.legacyConfigs`, esportate nel JSON; i conflitti sono elencati in `migration.warnings` e mostrati nell’interfaccia. La chiave localStorage v1 non viene cancellata né riscritta. Un import non valido non sostituisce i profili attuali.

## Verifiche v2
- VFX condiviso fra Sam e Nyra per Veleno, senza duplicazione per evoluzione.
- Movimento condiviso per skill; tempi adattabili per personaggio/skill.
- Due ripristini indipendenti, sequenza completa e anteprima singola.
- Export/import v2, persistenza al refresh, migrazione v1 con conflitti e backup preservato.
- Rifiuto di personaggi/skill sconosciuti, campi errati e animazioni appartenenti ad altri modelli.
- Desktop e viewport mobile senza scroll della pagina; il pannello comandi scorre internamente.
- 108 risultati del motore originale preservati dall’adattatore PvP, non collegato al gioco pubblico.

## Stato
15 personaggi, 33 carte giocabili (27 evoluzioni normali + 6 dèi a forma unica), 36 skill originali. 9 modelli presenti: Sam, Neris con spirito, Nyra, Zeus, Poseidon, Ade, Atena, Ares, Apollo. Mancano Lira, Rhea, Dren, Tor, Aria, Kael.

Armi separate disponibili nei GLB: Sunblade di Ares, tridente di Poseidon, lira di Apollo. Armi di Sam e Atena mancanti/da confermare; nessun modello esterno assegnato come sostituto. Gli altri quattro modelli magici usano la presentazione attuale senza arma esterna. Le armi dei sei personaggi mancanti restano da definire.

Il modello corrente dei personaggi normali è disponibile per anteprima nelle tre evoluzioni, ma NON certificato come aspetto corretto di ciascuna evoluzione. Skin/ossa rilevate strutturalmente; verifica completa delle deformazioni e delle armi ancora da approvare. Tutti readyForPvP=false. Cut-in illustrati: tutti i 15 personaggi (14 panorami dal file skill-cut-in.zip più Zeus già presente). Le immagini dei personaggi senza modello sono consultabili dal registro; nessun modello sostitutivo. Non vengono generati o sostituiti asset mancanti.

Mappatura completa in skill-mapping.md e skill-registry.json. Analizzati 90 effetti Sakuga e 102 audio (31 Sakuga + 71 FantasySFX). Distribuito un sottoinsieme di 23 VFX, caricato solo su richiesta: massimo quattro flipbook simultaneamente in cache per la skill selezionata. Modelli e triangoli invariati; stesso toon renderer. Materiali/texture vengono riutilizzati e liberati al cambio.

## Collegamento futuro
pvp-presentation-adapter.mjs esporta preparePresentation(registry, {cards, ownedIds, result}). Le carte selezionate dal server devono avere id, stage, attack, crit, skillId. result è l'output autorevole di live-pvp/src/skill_duel.js con startHp, maxHp e log. Nessuna statistica predefinita; nessun tiro casuale o ricalcolo del danno. L'adattatore valida struttura, skill/evoluzione, presenza fra ownedIds e ordine degli eventi. Autenticazione e prova di proprietà restano responsabilità del server esistente. Il PvP pubblico NON è collegato al nuovo renderer.

## Verifiche eseguite
- 33 insiemi carta/skill, 36 configurazioni e validazione import/statistiche.
- 108 duelli completi del motore originale: eventi, HP, danni, cure e statistiche preservati.
- 9 modelli caricati e tutte le 36 skill riprodotte nel browser senza errori JavaScript.
- 23 atlanti: dimensioni PNG, frame e coordinate coerenti con i metadati originali.
- Tutti i 15 cut-in decodificati; fasce verificate sui 9 modelli, inclusa migrazione delle configurazioni precedenti senza alterare velocità o volumi.
- Desktop e viewport mobile 390/320px; nessuno scroll della pagina (pannello comandi scorre internamente).
- JSON esportato e ricaricato, persistenza al refresh, rifiuto import non valido, stop della sequenza, audio separato.
- Localhost reale: HTTP 200, segnale Web Audio attivo e senza clipping nel caso testato, sincronizzazione dei tre strati a t=0 e dell'impatto a t=1.1.
- Durata completa di Apollo e posizione VFX sui personaggi con movimento del bacino.

Non effettuati test su hardware iOS/Android reale. WAV di riserva per OGG e Web Audio standard già presenti. Nessun merge, push, deploy o modifica del backend/bilanciamento.

## Licenze
Sakuga: lab-assets/LICENSE-SAKUGA.md, credito visibile nell'arena. FantasySFX: audio/LICENSE.txt e audio/README.txt. I cut-in usano esclusivamente le immagini fornite dall’utente. I 14 nuovi panorami sono convertiti in WebP a qualità 94, senza ritagli né ridimensionamenti (2172×724), per 6,34 MiB complessivi.


## Catalogo comune dei movimenti
168 movimenti distinti da 182 clip sorgenti in 30 file: tutti i nove GLB, pacchetti Meshy forniti (incluse versioni precedenti) e FBX/GLB generali allegati. Le copie identiche sono unificate conservando la provenienza. Il riquadro **Effetto della skill nel gioco** mostra descrizione originale, attivazione e limiti.

Retarget Mixamo e scheletri Unreal tramite posa di riposo; movimento orizzontale del bacino centrato per la prova in arena. Ossa delle dita mancanti ignorate. Nessuna modifica alle mesh, ai pesi o alle animazioni originali. Dati campionati a 60 fps, caricamento su richiesta, cache di sei movimenti e quattro azioni adattate.

Verificati nel browser tutti i 168 movimenti su Sam, trasferimento di un movimento sui nove personaggi, le due clip con scheletro Unreal, ricerca, assegnazione condivisa, esportazione e persistenza. Questo non certifica assenza di intersezioni per ogni combinazione di modello e movimento.

Rigenerazione nel workspace originale: Blender esegue `scripts/build-motion-library.py`; poi Node esegue `scripts/capture-glb-motions.cjs` e lo stesso con `--extras`, con Playwright disponibile tramite NODE_PATH. La cattura Three.js conserva esattamente le rotazioni originali dei GLB. I percorsi sorgenti sono quelli locali degli allegati.
