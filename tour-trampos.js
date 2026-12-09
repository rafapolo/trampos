/* Webdoc do trampos: roteiro, adaptador do MapLibre e tema sonoro ("relógio de ponto").
   Motor em tour.js e som.js (copiados da skill webdoc, sem mudança). Números: {chave} vem de dados/fatos.json,
   contado por pipeline/fatos.py dos mesmos arquivos que o mapa carrega; conferência em design/achados.md. */
(() => {
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const BR = [-52.8, -13.2];
  let FATOS = null;
  const Q0 = new URLSearchParams(location.search);   // lido já: o site reescreve o endereço ao desenhar

  // vista = o que o painel do site escolheria; med 'd' = em 31/12, 'm' = média do ano
  const roteiro = [
    { id: 'abertura', camera: { centro: BR, zoom: 3.35 }, deriva: { zoom: 0.25 },
      vista: { cat: '41', ocup: '411010', modo: 'n', x: 2500, med: 'd' },
      kicker: { pt: 'Brasil · 2025 · RAIS', en: 'Brazil · 2025 · RAIS' },
      frase: { pt: '{total_mi|1} milhões de empregos formais. O mais comum de todos: assistente administrativo, {assist_mi|1} milhões.',
        en: '{total_mi|1} million formal jobs. The most common of all: administrative assistant, {assist_mi|1} million.' },
      som: { raiz: 0, fato: { valor: 'assist_mi', min: 0.1, max: 10, escala: 'log' } } },
    { id: 'caras', camera: { centro: [-49.5, -15.2], zoom: 3.85, fase: 0 }, voo: 0.15, deriva: { fase: 3.99, zoom: 0.2 },
      vista: { cat: '41', ocup: '411010', modo: 'n', x: 1000, med: 'd' },
      kicker: { pt: 'Brasil · municípios · RAIS', en: 'Brazil · municipalities · RAIS' },
      frase: { pt: 'Mas cada cidade tem sua ocupação mais comum: escritório em {caras_escritorio}, fábrica em {caras_fabrica}, escola em {caras_escola}, campo em {caras_campo}.',
        en: 'But each town has its own most common job: office in {caras_escritorio}, factory in {caras_fabrica}, school in {caras_escola}, farm in {caras_campo}.' },
      som: { raiz: -5, fato: { valor: 'caras_escola', min: 0, max: 1000 } } },
    { id: 'caminhao', camera: { centro: BR, zoom: 3.5 }, deriva: { zoom: 0.3 },
      vista: { cat: '78', ocup: '782510', modo: 'n', x: 2500, med: 'd' },
      kicker: { pt: 'Brasil · motorista de caminhão', en: 'Brazil · truck drivers' },
      frase: { pt: 'Motorista de caminhão está em {caminhao_munis} municípios; os 5 maiores juntam só {caminhao_top5|0}% deles.',
        en: 'Truck drivers are in {caminhao_munis} towns; the 5 largest hold only {caminhao_top5|0}% of them.' },
      literais: ['5 maiores', '5 largest'], som: { raiz: -3, fato: { valor: 'caminhao_top5', min: 0, max: 100 } } },
    { id: 'analista', camera: { centro: [-47.2, -22.8], zoom: 5.3 }, arco: { zoom: -0.9 }, deriva: { zoom: 0.35 },
      vista: { cat: '21', ocup: '212405', modo: 'n', x: 2500, med: 'd' },
      kicker: { pt: 'Sudeste · analista de sistemas', en: 'Southeast · systems analysts' },
      frase: { pt: 'Analista de sistemas é o avesso: só 5 cidades têm {analista_top5|0}% de todos do país.',
        en: 'Systems analysts are the reverse: just 5 cities hold {analista_top5|0}% of the country’s total.' },
      literais: ['5 cidades', '5 cities'], som: { raiz: 2, fato: { valor: 'analista_top5', min: 0, max: 100 } } },
    { id: 'sp', camera: { centro: [-46.62, -23.6], zoom: 8.6 }, arco: { zoom: -0.6 }, deriva: { zoom: 0.4 },
      vista: { cat: '41', ocup: '*', modo: 'n', x: 2500, med: 'd' },
      kicker: { pt: 'São Paulo · 2025 · RAIS', en: 'São Paulo · 2025 · RAIS' },
      frase: { pt: 'Só a cidade de São Paulo tem {sp_pct|1}% de todo o emprego formal do Brasil: 1 em cada {sp_um_em}.',
        en: 'The city of São Paulo alone has {sp_pct|1}% of all of Brazil’s formal jobs: 1 in every {sp_um_em}.' },
      literais: ['1 em cada', '1 in every'], som: { raiz: 0, fato: { valor: 'sp_pct', min: 0, max: 20 } } },
    { id: 'ceramica', camera: { centro: [-47.53, -22.46], zoom: 9.4 }, arco: { zoom: -1.2 }, deriva: { zoom: 0.35 },
      vista: { cat: '75', ocup: '752305', modo: 'q', x: 2, piso: 100, med: 'd' },
      kicker: { pt: 'Santa Gertrudes · SP · RAIS', en: 'Santa Gertrudes · SP · RAIS' },
      frase: { pt: 'Em Santa Gertrudes (SP), {sg_pct|0}% dos empregos formais são de ceramista: é o polo do piso cerâmico.',
        en: 'In Santa Gertrudes (SP), {sg_pct|0}% of formal jobs are ceramicists: the hub of ceramic tiles.' },
      som: { raiz: -2, fato: { valor: 'sg_pct', min: 0, max: 40 } } },
    { id: 'calcados', camera: { centro: [-38.5, -4.1], zoom: 9.1 }, arco: { zoom: -2.2 }, deriva: { zoom: 0.35 },
      vista: { cat: '76', ocup: '764205', modo: 'q', x: 2, piso: 100, med: 'd' },
      kicker: { pt: 'Horizonte · CE · RAIS', en: 'Horizonte · CE · RAIS' },
      frase: { pt: 'O sapato também foi para o Ceará: em Horizonte, 1 em cada {hz_um_em} empregos é de costurador de calçados.',
        en: 'Shoes moved to Ceará too: in Horizonte, 1 in every {hz_um_em} jobs is a shoe stitcher.' },
      literais: ['1 em cada', '1 in every'], som: { raiz: -5, fato: { valor: 'hz_um_em', min: 1, max: 20 } } },
    { id: 'melao', camera: { centro: [-37.38, -4.72], zoom: 9.4 }, arco: { zoom: -0.8 }, deriva: { zoom: 0.35 },
      vista: { cat: '62', ocup: '622510', modo: 'q', x: 2, piso: 100, med: 'd' },
      kicker: { pt: 'Icapuí · CE · RAIS', en: 'Icapuí · CE · RAIS' },
      frase: { pt: 'E em Icapuí, no litoral do Ceará, {ic_pct|0}% de todo o emprego formal está no cultivo de melão.',
        en: 'And in Icapuí, on the Ceará coast, {ic_pct|0}% of all formal jobs are in melon farming.' },
      som: { raiz: -7, fato: { valor: 'ic_pct', min: 0, max: 40 } } },
    { id: 'safra', camera: { centro: [-46.99, -18.94], zoom: 7.2, med: 0 }, arco: { zoom: -1.6 }, dur: 15000, deriva: { med: 1, zoom: 0.25 },
      vista: { cat: '62', ocup: '622610', modo: 'n', x: 300, med: 'd' },
      kicker: { pt: 'Patrocínio · MG · café', en: 'Patrocínio · MG · coffee' },
      frase: { pt: 'Em Patrocínio (MG), 31/12 mostra {pat_dez} pessoas no café; a média do ano, {pat_med}. A colheita já tinha acabado.',
        en: 'In Patrocínio (MG), Dec 31 shows {pat_dez} people in coffee; the year’s average, {pat_med}. The harvest was over.' },
      literais: ['31/12', 'Dec 31'], som: { raiz: -3, fato: { valor: 'pat_med', min: 0, max: 1000 } } },
    { id: 'fecho', camera: { centro: [-47.5, -17.5], zoom: 4.6 }, deriva: { zoom: -0.5 },
      vista: { cat: '62', ocup: '622610', modo: 'n', x: 300, med: 'm' },
      kicker: { pt: 'Brasil · 2025 · RAIS', en: 'Brazil · 2025 · RAIS' },
      frase: { pt: 'No país, o café tem {cafe_mais|0}% mais gente na média do ano do que em dezembro. Escolha uma ocupação: o mapa é seu.',
        en: 'Across Brazil, coffee has {cafe_mais|0}% more people on average than in December. Pick a job: the map is yours.' },
      som: { raiz: 0, fato: { valor: 'cafe_mais', min: 0, max: 100 } } },
  ];

  // as quatro caras da cena "caras", uma por quarto da cena
  const CARAS = [['41', '411010'], ['78', '784205'], ['23', '231210'], ['62', '621005']];
  const A = () => window.trampos, mapa = () => window.mapa;
  const ajusteZoom = () => Math.min(0, Math.log2(Math.min(innerWidth / 1280, innerHeight / 800)));
  let cenaId = null, faseAtual = -1, medAtual = null;

  // grande grupo da ocupação à vista → classe de som
  function grupo() {
    const c = A().estado().cat;
    if (c === '23' || c === '33') return 'escola';
    return { 1: 'escritorio', 2: 'escritorio', 3: 'escritorio', 4: 'escritorio', 5: 'servico', 6: 'campo' }[c[0]] || 'fabrica';
  }

  const adaptador = {
    async preparar() { await Promise.all(['41', '78', '23', '62', '21', '75', '76'].map((c) => A().carregaCubo(c))); },
    valores: () => ({ ...FATOS }),
    camera: {
      angulares: ['bearing'],
      ler() {
        const m = mapa(), c = m.getCenter(), e = A().estado();
        return { centro: [c.lng, c.lat], zoom: m.getZoom() - ajusteZoom(), bearing: m.getBearing(), fase: Math.max(0, faseAtual), med: e.med === 'm' ? 1 : 0 };
      },
      por(c) {
        mapa().jumpTo({ center: c.centro, zoom: c.zoom + ajusteZoom(), bearing: c.bearing || 0 });
        if (cenaId === 'caras') {
          const i = lim(Math.floor(c.fase || 0), 0, 3);
          if (i !== faseAtual) { faseAtual = i; A().escolhe({ cat: CARAS[i][0], ocup: CARAS[i][1] }); }
        } else if (cenaId === 'safra') {
          const med = (c.med || 0) < 0.5 ? 'd' : 'm';
          if (med !== medAtual) { medAtual = med; A().escolhe({ med }); }
        }
      },
      sinais(c) {
        const p = maplibregl.MercatorCoordinate.fromLngLat(c.centro), k = 2 ** c.zoom * 512 / innerWidth;
        return { perto: lim((c.zoom - 3.5) / 7, 0, 1), incl: 0, rumo: ((c.bearing || 0) * Math.PI) / 180, pos: [p.x * k, p.y * k] };
      },
    },
    // a partitura: os pontos à vista; laranja toca o timbre do grupo da ocupação, cinza toca baixinho
    elementos() {
      const m = mapa(), w = innerWidth, h = innerHeight, g = grupo();
      const fs = m.queryRenderedFeatures({ layers: ['pontos'] }), passo = Math.max(1, Math.ceil(fs.length / 3000)), els = [];
      for (let i = 0; i < fs.length; i += passo) {
        const f = fs[i], p = m.project(f.geometry.coordinates);
        if (p.x < 0 || p.x > w || p.y < 0 || p.y > h) continue;
        const [x, y] = f.geometry.coordinates;
        els.push({ classe: f.properties.a ? g : 'cinza', x: (p.x / w) * 2 - 1, y: p.y / h, peso: f.properties.a ? 1 + f.properties.b : 0.4,
          id: `${x.toFixed(4)},${y.toFixed(4)}` });
      }
      return els;
    },
    aplicar(c) {
      cenaId = c.id; faseAtual = -1; medAtual = null;
      document.getElementById('ficha').hidden = true;
      A().escolhe({ piso: 100, ...c.vista });
      if (c.id === 'caras') faseAtual = 0;
      if (c.id === 'safra') medAtual = 'd';
    },
    estado: {
      salvar: () => ({ vista: A().estado(), cam: adaptador.camera.ler() }),
      restaurar(s, { fim }) {
        cenaId = null;
        A().escolhe(s.vista);
        if (!fim) mapa().jumpTo({ center: s.cam.centro, zoom: s.cam.zoom + ajusteZoom(), bearing: s.cam.bearing });
      },
    },
    maos(on) {
      const m = mapa();
      m.setPadding(on ? { top: 0, bottom: 0, left: 0, right: 0 } : { top: 0, bottom: Math.round(innerHeight * (innerWidth < 720 ? 0.26 : 0.14)), left: 0, right: 0 });
      for (const k of ['scrollZoom', 'boxZoom', 'dragPan', 'keyboard', 'doubleClickZoom', 'touchZoomRotate']) on ? m[k].enable() : m[k].disable();
    },
  };

  // ── som: relógio de ponto (lá, pentatônica maior, andamento de turno) ──
  const tema = {
    raizHz: 110, escala: [0, 2, 4, 7, 9], bpm: 92, sala: 2.6,
    bordao: [[0, 0, 'sine', 0.42], [7, 0, 'sine', 0.16], [0, 1, 'triangle', 0.05]],
    passo(K, { t, n, cam, raiz, vista, cam01 }) {
      const mx = vista.mix || {}, laranja = 1 - (mx.cinza || 0);
      // o relógio: tique seco a cada tempo, mais presente de perto
      if (n % 4 === 0) K.golpe(t, 0.05 + 0.1 * cam01.ritmo, { freq: n % 8 === 0 ? 3400 : 2900, dec: 0.022, q: 2, pan: -0.25 });
      // o ponto batido: golpe mais grave no começo do compasso, onde há gente acima do limite
      if (n % 16 === 0 && laranja > 0.05) K.golpe(t, 0.12 + 0.25 * laranja, { freq: 820, dec: 0.07, q: 1.2, pan: 0.2, envio: 0.2 });
      // turno cheio: contratempo quando a tela está densa de laranja
      if (n % 4 === 2 && vista.densidade * laranja > 0.35) K.golpe(t, 0.05 + 0.08 * cam.vel, { freq: 2200, dec: 0.03, pan: 0.3 });
      if (n % 16 === 0) K.nota(K.hz(raiz, -1), t, 2.0, 0.5 * cam01.baixo + 0.02, { tipo: 'sine' });
    },
    vozes: {
      escritorio: (K, { t, freq, v, pan }) => { K.nota(freq * 2, t, 0.14, v * 0.45, { tipo: 'square', pan, brilho: 2.5 }); K.golpe(t, v * 0.12, { freq: 4200, dec: 0.012, pan }); },
      escola: (K, { t, freq, v, pan }) => K.sino(freq * 2, t, v * 0.5, pan),
      servico: (K, { t, freq, v, pan }) => K.nota(freq * 2, t, 0.35, v * 0.45, { tipo: 'triangle', pan, brilho: 3 }),
      campo: (K, { t, freq, v, pan }) => { K.golpe(t, v * 0.3, { freq: 520, dec: 0.09, q: 3, pan }); K.nota(freq, t, 0.3, v * 0.4, { tipo: 'triangle', pan, brilho: 1.4 }); },
      fabrica: (K, { t, freq, v, pan }) => { K.nota(freq * 2.76, t, 0.5, v * 0.25, { tipo: 'sine', pan, brilho: 5, envio: 0.6 }); K.nota(freq, t, 0.12, v * 0.3, { tipo: 'square', pan, brilho: 1.2 }); },
      cinza: (K, { t, freq, v, pan }) => K.nota(freq, t, 0.5, v * 0.18, { tipo: 'sine', pan, brilho: 1 }),
    },
    cena(K, { t, raiz }) { K.sino(K.hz(raiz, 1), t, 0.4); K.sopro(t, 2.2, 0.18, { freq: 400, ate: 900 }); },
    fato(K, { t, v, freq }) { K.nota(freq, t, 0.6 + v * 1.4, 0.45 + v * 0.45, { tipo: 'triangle', brilho: 4 }); K.sino(freq * 2, t + 0.05, 0.3 + v * 0.3); },
    cadencia(K, { t }) { [4, 2, 1, 0].forEach((g, i) => K.nota(K.hz(K.grau(g), 1), t + i * 0.36, 1, 0.5, { tipo: 'triangle' })); K.sino(K.hz(0), t + 1.5, 0.8); return 2.2; },
  };

  async function inicia() {
    try { FATOS = await (await fetch('dados/fatos.json')).json(); } catch (e) { console.error(e); return; }
    const q = Q0;
    const som = (window.som = criaSom({ chave: 'trampos-som', tema }));
    const tour = (window.tour = criaTour({ roteiro, adaptador, som, idiomas: q.get('lang') === 'en' ? ['en', 'pt'] : ['pt', 'en'] }));
    window.__roteiro = roteiro;
    window.__camera = (c) => adaptador.camera.por({ ...adaptador.camera.ler(), ...c });
    const bt = document.getElementById('btTour');
    bt.hidden = !!tour.invalido;
    bt.onclick = () => tour.iniciar();
    if (q.get('tour')) {
      const u = new URLSearchParams(location.search); u.delete('tour');
      history.replaceState(null, '', location.pathname + (u.toString() ? '?' + u : '') + location.hash);
      tour.convida();
    }
  }
  document.addEventListener('mapa-pronto', inicia, { once: true });
})();
