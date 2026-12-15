# Adventure · prova locale

Il server di prova usa Node 24, ws (solo sviluppo) e SQLite in memoria. Avviare con `node live-pvp/preview-adventure.mjs` con ws risolvibile da Node. Aprire http://127.0.0.1:8794/ sullo stesso PC. Ogni scheda riceve un Sam Stage 2 di prova. Il server accetta solo connessioni locali. Non pubblicare questo script.

## Componenti

- `src/adventure.js` gestisce ammissione prioritaria per umani, sostituzione, simulazione e accredito. `src/adventure-bots.js` usa Territory e la stessa stanza, senza socket bot. `src/expedition.js` coordina i saluti. Il modulo territory-session.mjs espone le funzioni esistenti di visibilità e progressione.
- `src/adventure-bot-config.js` regola personalità, competenza, reazioni, chat, inviti, popolazione e quote. Le simulazioni precedono la nuova preferenza di duello tra bot. Il codice resta disattivato in assenza del flag. Dopo backup e migrazione 0020, la configurazione di produzione imposta ADVENTURE_BOTS_ENABLED a true. Per fermare i nuovi ingressi automatici impostarlo a false e ripubblicare il Worker.
- Scelte prudenziali per i premi contro bot, da convalidare prima del rilascio. 50 Shard per eliminazione idonea, una per stanza e vincitore, massimo quattro al giorno UTC, intervallo 90 s, permanenza minima 15 s per entrambi. Il limite in Shard del trigger è fissato a 50. Il credito è atomico e vincolato a vita, stanza e account reale. Quote di estrazione separate.
- `tests/adventure-bots.test.js`, `tests/adventure-load.test.js` e suite esistenti. 139 test superati. Wrangler dry-run riuscito.

## Simulazioni

`node live-pvp/sim-adventure.mjs 1000`. Esecuzione divisa in quattro lotti da 250 con offset 0, 250, 500 e 750. Stessi semi 1–1000, tre profili con Sam, cinque preferenze. L'agente del giocatore riusa la logica decisionale, accetta gli inviti e punta a estrarre da 35 Shard. La baseline è in solitaria. Premi teorici per una prima partita senza quote pregresse, nessun accesso D1. Non è una previsione sui giocatori reali.

| Metrica | Solo | Con bot |
|---|---:|---:|
| Sopravvivenza | 90,4% | 80,6% |
| Estrazioni | 90% | 80,5% |
| Shard medi | 33,31 | 32,35 |
| Di cui da eliminazione bot | 0 | 5,35 |
| Livello medio finale | 3,217 | 2,392 |
| Sessioni con danno PvP | 0 | 60,4% |
| Eliminazioni del giocatore contro bot per partita | 0 | 0,125 |
| Eliminazioni causate da bot per partita, inclusi altri bot | 0 | 0,362 |
| Mostri vivi, campionati ogni secondo | 82,61% | 65,50% |
| Almeno un party nella stanza | 0 | 6,6% |
| Inviti per partita | 0 | 0,102 |
| Risposte per saluto iniziale | — | 1 |
| Durata media in secondi | 87,46 | 70,66 |
| CPU Node in ms/s simulato, media dei quattro lotti senza serializzazione | 0,83 | 1,57 |

Prima di aumentare la popolazione suggerisco di provare un obiettivo di 5–6 partecipanti e più inviti tra vicini. La disponibilità dei mostri scende di 17 punti percentuali e le alleanze sono rare. Nessun cambiamento alle carte.

## Prestazioni locali

Un client reale simulato e 0, 5, 7 o 11 bot per 4 secondi di clock controllato. In tutti i casi 80 snapshot. In una prova rispettivamente 21,3 / 57,0 / 63,9 / 107,1 kB/s per client prima della compressione. CPU Node con serializzazione e parsing di test 11,75 / 11,75 / 7,75 / 19,5 ms/s. Delta heap +1,58 / +3,07 / −0,35 / +2,74 MB, influenzati dal garbage collector e non indicativi della memoria a regime.

Chrome headless locale, personaggio fermo e un bot visibile nel protocollo, 116–120 FPS e ping locale 1–4 ms durante un breve campione. Non misura il costo Cloudflare, le performance su telefono o la latenza Internet. Nessun nuovo Durable Object, messaggio client o timer separato per bot. Restano da misurare CPU e durata su Cloudflare e la fluidità con più dispositivi.
