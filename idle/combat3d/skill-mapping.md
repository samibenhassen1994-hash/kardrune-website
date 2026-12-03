# Registro skill 3D — locale
{"characters": 15, "cards": 33, "skills": 36, "models": 9, "vfx": 90, "vfxBundled": 23, "audio": 102}
Evoluzioni visive non ancora associate: un modello per personaggio, solo anteprima.
Rig strutturali presenti; nessun personaggio dichiarato PvP-ready.
Cut-in illustrati assegnati: 15 su 15.
Il laboratorio non calcola danni, HP o proc: visualizza presentazioni.

## Personaggi e asset
|Personaggio|Modello|Arma|Cut-in|Rig|PvP pronto|
|---|---|---|---|---|---|
|Sam|SamCombat.glb|missing|sì|struttura presente, deformazioni da approvare|no|
|Lira|MANCANTE|missing|sì|mancante|no|
|Rhea|MANCANTE|missing|sì|mancante|no|
|Dren|MANCANTE|missing|sì|mancante|no|
|Tor|MANCANTE|missing|sì|mancante|no|
|Aria|MANCANTE|missing|sì|mancante|no|
|Kael|MANCANTE|missing|sì|mancante|no|
|Neris|Neris.glb|not_needed|sì|struttura presente, deformazioni da approvare|no|
|Nyra|Nyra.glb|not_needed|sì|struttura presente, deformazioni da approvare|no|
|Zeus|ZeusCombat.glb|not_needed|sì|struttura presente, deformazioni da approvare|no|
|Poseidon|Poseidon.glb|available|sì|struttura presente, deformazioni da approvare|no|
|Ade|Hades.glb|not_needed|sì|struttura presente, deformazioni da approvare|no|
|Atena|Athena.glb|missing|sì|struttura presente, deformazioni da approvare|no|
|Ares|Ares.glb|available|sì|struttura presente, deformazioni da approvare|no|
|Apollo|Apollo.glb|available|sì|struttura presente, deformazioni da approvare|no|

## Abilità originali e assegnazioni
|ID|Nome|Comportamento originale|Trigger|VFX|Audio cast / impatto|
|---|---|---|---|---|---|
|C1|Colpo preciso|Il primo attacco diretto infligge +8 danni. Una volta per duello|Primo attacco|wind_slash_01 (target)|wind_cast / wind_impact|
|C2|Pelle dura|Riduce di 8 il primo danno diretto ricevuto. Una carica|Primo colpo subito|light_shield_01 (self)|light_cast / light_impact|
|C3|Resistenza|Inizia il duello con +15 HP massimi e attuali. Passiva|Inizio duello|light_shield_01 (self)|light_cast / light_impact|
|C4|Tenacia|Sotto il 50% HP, il prossimo colpo infligge +10 danni. Una volta|Prima volta sotto metà HP|fire_aura_01 (self)|fire_cast / fire_impact|
|C5|Mira stabile|+3 punti percentuali al CRIT effettivo, fino al 25%. Passiva|Sempre attiva|fire_aura_01 (self)|fire_cast / fire_impact|
|N1|Furia|Sotto il 50% HP, gli attacchi diretti infliggono +15% danni. Finché la condizione vale|Ogni attacco sotto metà HP|fire_aura_01 (self)|fire_cast / fire_impact|
|N2|Veleno|Il primo colpo riuscito applica 6 danni per 2 azioni nemiche. 2 tick; non si riapplica|Primo colpo riuscito|poison_aura_01 (target)|poison_cast / poison_impact|
|N3|Ripicca|Alla prima perdita di HP diretta restituisce 15 danni. Una reazione|Primo danno diretto subito|light_slash_01 (target)|light_cast / light_impact|
|N4|Meditazione|Dopo il terzo attacco recupera 20 HP, senza superare il massimo. Una volta|Terzo attacco proprio|light_aura_01 (self)|light_cast / light_impact|
|N5|Colpo indebolente|Il primo colpo riuscito riduce ATK nemico del 10% per 2 attacchi. 2 attacchi nemici|Primo colpo riuscito|dark_aura_01 (target)|dark_cast / dark_impact|
|R1|Vampirismo|Recupera il 12% del danno diretto effettivamente inflitto. HP massimi|Ogni colpo diretto|dark_aura_01 (self)|dark_cast / dark_impact|
|R2|Schivata|25% di probabilità di annullare un colpo diretto. Un proc per duello|Colpo diretto in arrivo|wind_aura_01 (self)|wind_cast / wind_impact|
|R3|Scudo arcano|Riduce del 40% il primo danno diretto ricevuto. Una carica|Primo colpo non schivato|light_shield_01 (self)|light_cast / light_impact|
|R4|Sanguinamento|Il primo CRIT riuscito applica 12 danni per 2 azioni nemiche. 2 tick; max 24|Primo CRIT riuscito|dark_slash_01 (target)|dark_cast / dark_impact|
|R5|Punizione|Se il nemico ha più HP attuali, infligge +20% danni diretti. Finché la condizione vale|Prima del colpo|fire_aura_01 (self)|fire_cast / fire_impact|
|E1|Doppio colpo|35% di probabilità di un secondo colpo al 50% di ATK. Un proc; colpo extra non critico|Attacco diretto|wind_slash_01 (target)|wind_cast / wind_impact|
|E2|Barriera runica|Riduce del 30% i primi 2 danni diretti ricevuti. 2 cariche|Colpo diretto in arrivo|light_shield_01 (self)|light_cast / light_impact|
|E3|Ritorsione|Dopo il primo CRIT subito, il prossimo attacco è CRIT garantito. Una volta|Primo CRIT subito|light_slash_01 (target)|light_cast / light_impact|
|E4|Spaccascudi|Il primo attacco infligge +20% danni e ignora gli scudi. Una volta; non ignora Schivata|Primo attacco|rock_impact_01 (target)|rock_cast / rock_impact|
|E5|Carica Arcana|Ogni colpo non critico carica +10 danni, fino a +30; scarica su CRIT o quinto attacco. Una scarica per duello|Colpi non critici|light_charge_01 (self)|light_cast / light_impact|
|L1|Maledizione eterna|Il primo colpo riuscito riduce ATK base nemico del 25% per il duello. Non cumulabile|Primo colpo riuscito|dark_aura_01 (target)|dark_cast / dark_impact|
|L2|Esecuzione|Contro nemici sotto 30% HP massimi, un attacco infligge +50% danni. Una volta|Bersaglio sotto 30% HP|dark_impact_01 (target)|dark_cast / dark_impact|
|L3|Sigillo del Silenzio|Il primo colpo riuscito sopprime le skill attivabili per 2 azioni nemiche. 2 azioni; passivi e DoT persistono|Primo colpo riuscito|dark_shield_01 (target)|dark_cast / dark_impact|
|L4|Sabotaggio|Il primo colpo riuscito riduce il CRIT nemico di 10 punti. Resto del duello; minimo 0%|Primo colpo riuscito|dark_aura_01 (target)|dark_cast / dark_impact|
|L5|Congelamento|Il primo CRIT riuscito salta il prossimo attacco nemico; altrimenti il quarto colpo riuscito. Un salto per duello|CRIT o quarto colpo riuscito|ice_aura_01 (target)|ice_cast / ice_impact|
|U1|Tempesta runica|Ogni terzo attacco aggiunge un colpo non critico al 70% di ATK. 2 attivazioni; no catene|Ogni terzo attacco|thunder_strike_01 (target)|thunder_cast / thunder_impact|
|U2|Destino|Annulla il primo CRIT nemico e contrattacca con il 100% di ATK. Una volta; contrattacco non critico|Primo CRIT nemico|light_slash_01 (target)|light_cast / light_impact|
|U3|Fiamma cosmica|Il primo colpo applica bruciatura del 10% HP massimi per 3 azioni. Max 35 per tick; 3 tick|Primo colpo riuscito|fire_aura_01 (target)|fire_cast / fire_impact|
|U4|Scudo divino|Riduce del 60% i primi 2 danni diretti ricevuti. 2 cariche|Colpo diretto in arrivo|light_shield_01 (self)|light_cast / light_impact|
|U5|Ascensione|Dopo ogni attacco, ATK cresce del 15% fino a +60%. 4 stack; fino a fine duello|Fine di ogni attacco|light_column_01 (self)|light_cast / light_impact|
|D1|Giudizio Divino|Zeus infligge +22% ATK; il primo attacco +18 danni. La prossima carta ottiene +15% ATK. Bonus alla prossima carta per un solo duello|Attacchi e carta successiva|thunder_strike_01 (target)|thunder_cast / thunder_impact|
|D2|Marea Sovrana|Il primo attacco infligge +16 danni e il primo colpo subito è ridotto del 30%. La prossima carta riduce il primo colpo del 20%. Un colpo per effetto|Primo attacco, prima difesa e carta successiva|water_shield_01 (self)|water_cast / water_impact|
|D3|Patto delle Ombre|Ade recupera il 12% del danno diretto inflitto. La prossima carta recupera l’8% del danno diretto inflitto. Massimo HP; solo il duello seguente|Colpi diretti a segno|dark_aura_01 (self)|dark_cast / dark_impact|
|D4|Egida della Saggezza|Riduce del 25% il primo danno subito. +3 punti CRIT alla prossima carta. Una volta; CRIT massimo 25%|Primo colpo ricevuto e carta successiva|light_shield_01 (self)|light_cast / light_impact|
|D5|Furia di Guerra|Ares infligge +12% ATK e +15 danni col primo attacco. La prossima carta ottiene +10% ATK. Bonus successivo valido un duello|Attacchi e carta successiva|fire_aura_01 (self)|fire_cast / fire_impact|
|D6|Luce Guaritrice|Apollo recupera 45 HP dopo il primo colpo subito. La prossima carta recupera 60 HP dopo il primo colpo subito. Una cura se sopravvive; massimo HP|Primo colpo ricevuto|light_aura_01 (self)|light_cast / light_impact|

## Carte / evoluzioni / skill possibili
- sam:1 — Sam, Evoluzione 1: C1, C2, C3, C4, C5, N1, N2, N3, N4, N5, R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- sam:2 — Sam, Evoluzione 2: N1, N2, N3, N4, N5, R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- sam:3 — Sam, Evoluzione 3: R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- lira:1 — Lira, Evoluzione 1: C1, C2, C3, C4, C5, N1, N2, N3, N4, N5, R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- lira:2 — Lira, Evoluzione 2: N1, N2, N3, N4, N5, R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- lira:3 — Lira, Evoluzione 3: R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- rhea:1 — Rhea, Evoluzione 1: C1, C2, C3, C4, C5, N1, N2, N3, N4, N5, R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- rhea:2 — Rhea, Evoluzione 2: N1, N2, N3, N4, N5, R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- rhea:3 — Rhea, Evoluzione 3: R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- dren:1 — Dren, Evoluzione 1: C1, C2, C3, C4, C5, N1, N2, N3, N4, N5, R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- dren:2 — Dren, Evoluzione 2: N1, N2, N3, N4, N5, R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- dren:3 — Dren, Evoluzione 3: R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- tor:1 — Tor, Evoluzione 1: C1, C2, C3, C4, C5, N1, N2, N3, N4, N5, R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- tor:2 — Tor, Evoluzione 2: N1, N2, N3, N4, N5, R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- tor:3 — Tor, Evoluzione 3: R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- aria:1 — Aria, Evoluzione 1: C1, C2, C3, C4, C5, N1, N2, N3, N4, N5, R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- aria:2 — Aria, Evoluzione 2: N1, N2, N3, N4, N5, R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- aria:3 — Aria, Evoluzione 3: R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- kael:1 — Kael, Evoluzione 1: C1, C2, C3, C4, C5, N1, N2, N3, N4, N5, R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- kael:2 — Kael, Evoluzione 2: N1, N2, N3, N4, N5, R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- kael:3 — Kael, Evoluzione 3: R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- neris:1 — Neris, Evoluzione 1: C1, C2, C3, C4, C5, N1, N2, N3, N4, N5, R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- neris:2 — Neris, Evoluzione 2: N1, N2, N3, N4, N5, R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- neris:3 — Neris, Evoluzione 3: R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- nyra:1 — Nyra, Evoluzione 1: C1, C2, C3, C4, C5, N1, N2, N3, N4, N5, R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- nyra:2 — Nyra, Evoluzione 2: N1, N2, N3, N4, N5, R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- nyra:3 — Nyra, Evoluzione 3: R1, R2, R3, R4, R5, E1, E2, E3, E4, E5, L1, L2, L3, L4, L5, U1, U2, U3, U4, U5. Skill effettiva dal grant, non tutte simultanee.
- zeus:3 — Zeus, Forma unica: D1. Skill effettiva dal grant, non tutte simultanee.
- poseidon:3 — Poseidon, Forma unica: D2. Skill effettiva dal grant, non tutte simultanee.
- hades:3 — Ade, Forma unica: D3. Skill effettiva dal grant, non tutte simultanee.
- athena:3 — Atena, Forma unica: D4. Skill effettiva dal grant, non tutte simultanee.
- ares:3 — Ares, Forma unica: D5. Skill effettiva dal grant, non tutte simultanee.
- apollo:3 — Apollo, Forma unica: D6. Skill effettiva dal grant, non tutte simultanee.

## Audio cinematico
Whoosh sword_swing_02 + explosion_big_01 filtrato nei bassi + energia Sakuga specifica; durata 650ms. Nessun campione dichiarato cinematico premium nel pacchetto: combinazione di originali con inviluppo, pitch e filtri. Cast e impatto separati.

## Contratto futuro PvP
Il chiamante passa le due carte selezionate dal server (id, stage, attack, crit, skillId), ownedIds e il risultato originale (startHp, maxHp, log). Nessun valore dimostrativo o ricalcolo. Il renderer non dimostra autenticità del payload: autenticazione resta al server esistente.