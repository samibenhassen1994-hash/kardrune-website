// Terreno e cielo indipendenti dagli asset del gioco. Passare la stessa istanza di Three.js usata dalla PWA.
// Un solo piano visivo, una texture locale e nessun cambio a luci, oggetti o collisioni.
export function creaAmbientePWA(THREE, scena, opzioni = {}) {
  const r = opzioni.maxDistanzaCamera ?? 12;
  const scalaTexture = opzioni.latoTexture ?? r / 3;
  if (!Number.isFinite(r) || r <= 0 || !Number.isFinite(scalaTexture) || scalaTexture <= 0) {
    throw new RangeError('maxDistanzaCamera e latoTexture devono essere positivi.');
  }
  const [x, z] = opzioni.centro ?? [0, 0];
  const y = opzioni.quota ?? 0;
  const orizzonte = new THREE.Color(opzioni.orizzonte ?? '#d9cbb6');
  const zenit = new THREE.Color(opzioni.zenit ?? '#86b4d3');
  const foschiaInizio = r * 1.06;
  const foschiaFine = r * 2.25;
  const latoTerreno = r * 12;
  const minCameraFar = foschiaFine * 1.1;
  const usaCielo = opzioni.cielo !== false;
  const usaFoschia = opzioni.foschia !== false;
  const prima = { sfondo: scena.background, foschia: scena.fog };
  const gruppo = new THREE.Group();
  gruppo.name = 'Ambiente_PWA';
  gruppo.position.set(x, y, z);
  const g = new THREE.PlaneGeometry(latoTerreno, latoTerreno, 12, 12);
  g.rotateX(-Math.PI / 2);
  // Lievi differenze di tono a scala grande per rendere meno visibile la ripetizione.
  const position = g.getAttribute('position');
  const color = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i) / r, v = position.getZ(i) / r;
    const onda = Math.sin(u * 2.13 + v * 1.73) * Math.cos(v * 2.21 - u * 0.61);
    const t = 0.97 + 0.035 * onda;
    color.set([t, t + 0.012 * onda, t - 0.012 * onda], 3 * i);
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  const m = new THREE.MeshBasicMaterial({ color: '#999078', vertexColors: true, toneMapped: false });
  const terra = new THREE.Mesh(g, m);
  terra.name = 'Terreno_Visivo';
  gruppo.add(terra);
  scena.add(gruppo);

  let cielo, fog, texture, chiuso = false;
  if (usaFoschia) {
    fog = new THREE.Fog(orizzonte, foschiaInizio, foschiaFine);
    scena.fog = fog;
  }
  if (usaCielo) {
    const w = 16, h = 128;
    const rgb = new Uint8Array(w * h * 4);
    const sample = new THREE.Color();
    for (let j = 0; j < h; j++) {
      const elev = ((j + 0.5) / h - 0.5) * 180;
      const t = THREE.MathUtils.smoothstep(elev, -0.4, 21);
      sample.copy(orizzonte).lerp(zenit, t).convertLinearToSRGB();
      for (let i = 0; i < w; i++) {
        rgb.set([Math.round(sample.r * 255), Math.round(sample.g * 255), Math.round(sample.b * 255), 255], 4 * (j * w + i));
      }
    }
    cielo = new THREE.DataTexture(rgb, w, h, THREE.RGBAFormat);
    cielo.mapping = THREE.EquirectangularReflectionMapping;
    cielo.colorSpace = THREE.SRGBColorSpace;
    cielo.minFilter = cielo.magFilter = THREE.LinearFilter;
    cielo.needsUpdate = true;
    scena.background = cielo;
  }

  const textureURL = opzioni.textureURL ?? new URL('./terreno-erba-secca.jpg', import.meta.url).href;
  const pronta = new THREE.TextureLoader().loadAsync(textureURL).then((t) => {
    if (chiuso) { t.dispose(); return false; }
    texture = t;
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.repeat.setScalar(latoTerreno / scalaTexture);
    t.offset.set(0.173, 0.347);
    t.anisotropy = Math.max(1, Math.min(8, opzioni.anisotropia ?? 4));
    m.color.set('white');
    m.map = t;
    m.needsUpdate = true;
    return true;
  }).catch((errore) => {
    if (!chiuso) opzioni.erroreTexture?.(errore);
    return false; // Il piano a tinta unita rimane utilizzabile anche offline o a caricamento fallito.
  });

  return {
    gruppo, terra, pronta, minCameraFar, foschiaInizio, foschiaFine,
    rimuovi() {
      if (chiuso) return;
      chiuso = true;
      if (usaCielo && scena.background === cielo) scena.background = prima.sfondo;
      if (usaFoschia && scena.fog === fog) scena.fog = prima.foschia;
      gruppo.removeFromParent();
      g.dispose();
      m.dispose();
      texture?.dispose();
      cielo?.dispose();
    },
  };
}
