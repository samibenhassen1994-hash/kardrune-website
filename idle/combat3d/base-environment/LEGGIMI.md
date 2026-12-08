# Base ambiente PWA — terra battuta, erba secca e cielo chiaro

Il pacchetto contiene solo l’ambiente, non Three.js, l’arena o una nuova app. Riutilizza la libreria, la scena, la camera e le luci già presenti nella PWA. Terremo separati tutti gli asset GLB.

## Three.js

Tieni `ambiente-pwa.mjs` e `terreno-erba-secca.jpg` nella stessa cartella. Avvia l’ambiente una sola volta e chiamane `rimuovi()` quando distruggi o sostituisci la scena.

```js
import * as THREE from 'three';
import { creaAmbientePWA } from './base-ambiente/ambiente-pwa.mjs';

const ambiente = creaAmbientePWA(THREE, scene, {
  centro: [0, 0],        // X, Z al centro della zona in cui si muove la camera
  quota: 0,             // Y della superficie, sotto la base degli oggetti
  maxDistanzaCamera: 12, // distanza massima della camera dal centro, zoom e panoramica inclusi
  latoTexture: 4,       // lato, in unità di gioco, coperto da una copia della texture
});

if (camera.far < ambiente.minCameraFar) {
  camera.far = ambiente.minCameraFar;
  camera.updateProjectionMatrix();
}
const textureCaricata = await ambiente.pronta;
```

I numeri dell’esempio vanno adattati alla scala già in uso. Con l’arena larga circa 1 unità, la prova usa `maxDistanzaCamera: 4.3` e `latoTexture: 2.1`. Se la camera può allontanarsi o spostare il proprio centro, aumenta `maxDistanzaCamera` o ricentra l’ambiente sulla zona giocabile. Se il terreno è allineato al pavimento esistente, controlla che non si sovrapponga alla sabbia dell’arena: abbassa leggermente `quota` se compaiono sfarfallii. Evita di cambiare la scala degli asset per farli coincidere con l’ambiente.

- Il terreno è **visivo**. Non crea collisioni, non sposta gli oggetti e non collega le animazioni della grata. Conserva i collider del gioco o configura un piano fisico separato se serve camminare fuori dall’arena.
- L’orizzonte è una combinazione di cielo sfumato e foschia. Il modulo non cambia le luci. Se la scena possiede già un cielo o della foschia, decidi quale sistema li gestisce (`cielo: false` / `foschia: false` per mantenere il sistema esistente); per un raccordo pulito, mantieni coerenti i colori dell’orizzonte e della foschia. La foschia integrata riguarda anche gli oggetti lontani già nella scena se i materiali la supportano.
- Con Vite o un bundler compatibile la JPEG viene risolta accanto al modulo. Se la PWA serve gli asset da un altro percorso, passa `textureURL`. Per l’offline, inserisci la JPEG nella cache precostituita o nella strategia esistente del service worker. Se non si carica, il terreno resta a tinta unita.
- Per altri motori: usa la JPEG come mappa ripetibile con ripetizione specchiata, un piano piatto e cielo a gradiente abbinato alla foschia. Il modulo JS qui fornito è per Three.js.

## Controlli al momento dell’integrazione

Prova rotazione completa e zoom massimo, anche con camera bassa. Verifica assenza di bordo visibile e di z-fighting alla base degli oggetti; poi misura caricamento e fluidità su un telefono bersaglio, con il gioco reale attivo.
