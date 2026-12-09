/* Três fontes fazem a música, e nenhuma é gravada:
     1. os ELEMENTOS à vista são a partitura: um piano roll de 4 linhas × 16 colunas em volta do centro; a classe
        de cada elemento escolhe o timbre, pelo peso dela na tela. Tela vazia não tem melodia; câmera parada repete
        a frase; mexer pouco muda pouco (nada é sorteado na melodia: o mesmo lugar sempre soa igual).
     2. o ZOOM abre as camadas (cam01): longe só a cama; perto entram ritmo, baixo e, por fim, a melodia.
     3. o FATO de cada cena toca o seu número.
   Som-base do tour: música gerada na hora com Web Audio, sem arquivo. Aqui ficam a cadeia mestre, a sala,
   o bordão, o agendador e a ligação com a câmera e com os números. O TEMA é do projeto: sem ele não há som.

   const som = criaSom({ chave: 'meusite-som', tema });

   tema:
     raizHz, escala (semitons, ex. [0,2,4,7,9]), bpm, sala (s de cauda)
     bordao: [[semitom, oitava, tipo, volume], ...]
     passo(K, { t, n, dur, cam, raiz, vista, cam01 })   chamado a cada semicolcheia n (ritmo, textura)
     vozes: { classe: (K, { t, freq, v, pan, dur }) }   o timbre de cada classe de elemento à vista
     textura(K, { mix, pan, cam, t })     opcional, a cada leitura da vista: camadas contínuas por classe
     cena(K, { t, i, raiz })              marca a entrada de cada cena
     fato(K, { t, v, freq })              o som de UM número: v 0..1 (altura, força e duração saem dele)
     cadencia(K, { t }) → segundos        fecho do filme
   K (kit): { ctx, bus, sala, ruido, hz(semi, oit), grau(g), nota, golpe, sino, sopro } */
(() => {
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));

  function criaSom({ chave, tema: M }) {
    let ctx = null, saida, bus, sala, salaG, bordao, ruido, K = null;
    let tocando = false, pausado = false, ligado = true, timer = 0, vez = 0;
    let prox = 0, n = 0, raiz = 0, nivel = 1;
    const DUR = 60 / M.bpm / 4;
    const cam01 = { cama: 1, ritmo: 0, baixo: 0, melodia: 0 };
    const vista = { mix: {}, pan: {}, densidade: 0, m: new Float32Array(64), g: new Float32Array(64) };
    const cam = { perto: 0.3, incl: 0, rumo: 0, vel: 0, giro: 0 };
    try { ligado = localStorage.getItem(chave) !== 'off'; } catch { /* sem armazenamento */ }

    const hz = (semi, oit = 0) => M.raizHz * 2 ** ((semi + 12 * oit) / 12);
    const grau = g => M.escala[((g % M.escala.length) + M.escala.length) % M.escala.length] + 12 * Math.floor(g / M.escala.length);

    function montar() {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (navigator.audioSession) navigator.audioSession.type = 'ambient';
      // passa-altas → compressor → limitador → teto suave: nenhum tema estoura
      const pa = ctx.createBiquadFilter(); pa.type = 'highpass'; pa.frequency.value = 35;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.2;
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -3; limit.ratio.value = 20; limit.attack.value = 0.002; limit.release.value = 0.1;
      const teto = ctx.createWaveShaper(), curva = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) curva[i] = 0.95 * Math.tanh((i / 511.5 - 1) * 1.2) / Math.tanh(1.2);
      teto.curve = curva;
      saida = ctx.createGain(); saida.gain.setValueAtTime(0, 0);
      bus = ctx.createGain(); bus.gain.value = 0.8;
      bus.connect(pa); pa.connect(comp); comp.connect(limit); limit.connect(teto); teto.connect(saida); saida.connect(ctx.destination);

      const tam = Math.floor(ctx.sampleRate * (M.sala || 3)), ir = ctx.createBuffer(2, tam, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c); let lp = 0;
        for (let i = 0; i < tam; i++) {
          const x = i / tam;
          lp += (Math.random() * 2 - 1 - lp) * (0.9 - 0.85 * x);      // os agudos morrem antes
          d[i] = lp * (1 - x) ** 2.8 * 0.5;
        }
      }
      const conv = ctx.createConvolver(); conv.buffer = ir;
      sala = ctx.createGain(); salaG = sala.gain; sala.gain.value = 0.3;
      sala.connect(conv); conv.connect(bus);

      ruido = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const r = ruido.getChannelData(0);
      for (let i = 0; i < r.length; i++) r[i] = Math.random() * 2 - 1;

      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.6; f.frequency.value = 400;
      const pan = ctx.createStereoPanner(), g = ctx.createGain(); g.gain.value = 0;
      const osc = (M.bordao || [[0, -2, 'triangle', 1], [0, -1, 'sine', 0.6], [7, -1, 'sine', 0.3]]).map(([s, o, tipo, v]) => {
        const x = ctx.createOscillator(), xg = ctx.createGain();
        x.type = tipo; xg.gain.value = v; x.connect(xg); xg.connect(g); x.start();
        return { x, s, o };
      });
      g.connect(f); f.connect(pan); pan.connect(bus);
      const env = ctx.createGain(); env.gain.value = 0.4; f.connect(env); env.connect(sala);
      bordao = { g, f, pan, osc };
      K = { get ctx() { return ctx; }, bus, sala, ruido, hz, grau, nota, golpe, sino, sopro };
      afina(0, 0);
    }
    function afina(semi, deslize) {
      for (const { x, s, o } of bordao.osc) x.frequency.setTargetAtTime(hz(semi + s, o), ctx.currentTime, deslize || 0.001);
    }
    // destino comum: pan, saída seca e envio para a sala
    function destino(pan = 0, envio = 0.5) {
      const p = ctx.createStereoPanner(); p.pan.value = lim(pan, -1, 1); p.connect(bus);
      const e = ctx.createGain(); e.gain.value = envio; p.connect(e); e.connect(sala);
      return p;
    }

    // ---------- blocos de timbre ----------
    function nota(freq, t, dur, v = 0.5, { tipo = 'triangle', pan = 0, brilho = 4, ataque = 0.01, envio = 0.5 } = {}) {
      const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = tipo; o.frequency.value = freq; lp.type = 'lowpass'; lp.frequency.value = Math.min(18000, freq * brilho);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12 * v, t + ataque); g.gain.exponentialRampToValueAtTime(0.0005, t + ataque + dur);
      o.connect(lp); lp.connect(g); g.connect(destino(pan, envio)); o.start(t); o.stop(t + ataque + dur + 0.05);
    }
    function golpe(t, v, { pan = 0, freq = 1800, dec = 0.08, q = 0.9, envio = 0.3 } = {}) {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = ruido; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3 * v, t + 0.001); g.gain.exponentialRampToValueAtTime(0.0005, t + dec);
      s.connect(f); f.connect(g); g.connect(destino(pan, envio)); s.start(t, Math.random() * 1.5); s.stop(t + dec + 0.02);
    }
    const PARCIAIS = [[0.5, 1, 6], [1, 0.7, 4], [1.19, 0.45, 3], [1.5, 0.3, 2.5], [2, 0.35, 2], [2.52, 0.18, 1.2], [3.01, 0.12, 0.9]];
    function sino(freq, t, v = 0.6, pan = 0) {
      const d = destino(pan, 0.7), g = ctx.createGain(); g.gain.value = 0.11 * v; g.connect(d);
      for (const [r, a, dec] of PARCIAIS) {
        const o = ctx.createOscillator(), og = ctx.createGain(), fim = t + dec * (0.5 + v);
        o.frequency.value = freq * r;
        og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(a, t + 0.004); og.gain.exponentialRampToValueAtTime(0.0005, fim);
        o.connect(og); og.connect(g); o.start(t); o.stop(fim + 0.1);
      }
    }
    function sopro(t, dur, v = 0.4, { freq = 600, ate = 1200, pan = 0 } = {}) {   // vento, água, folhas
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = ruido; s.loop = true; f.type = 'bandpass'; f.Q.value = 1.2;
      f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(ate, t + dur);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12 * v, t + dur * 0.4); g.gain.linearRampToValueAtTime(0, t + dur);
      s.connect(f); f.connect(g); g.connect(destino(pan, 0.5)); s.start(t); s.stop(t + dur + 0.05);
    }

    function agendar() {
      if (!ctx || !tocando || pausado || ctx.state !== 'running') return;
      if (prox < ctx.currentTime - 0.5) prox = ctx.currentTime + 0.05;     // o timer ficou preso: não despeja o atraso
      while (prox < ctx.currentTime + 0.12) {
        M.passo?.(K, { t: prox, n, dur: DUR, cam, raiz, vista, cam01 });
        toca(prox, n);
        n++; prox += DUR;
      }
    }
    const faixa = (x, a, b) => { const k = lim((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
    const hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
    // elementos na tela → mistura por classe (peso maior no centro, potência igual) e piano roll
    function leVista(els) {
      const soma = {}, lado = {}; let total = 0;
      const M1 = new Float32Array(64), Y = new Float32Array(64), H = new Float32Array(64);
      for (const e of els) {
        const p = e.peso ?? 1, w = p * Math.exp(-(e.x * e.x + (2 * e.y - 1) ** 2) / 0.4);
        if (!(w > 0)) continue;
        soma[e.classe] = (soma[e.classe] || 0) + w; lado[e.classe] = (lado[e.classe] || 0) + w * e.x; total += w;
        const c = (e.x + 1) / 2 * 15, l = Math.floor(e.y * 4);
        if (c < 0 || c > 15 || l < 0 || l > 3) continue;
        const c0 = Math.floor(c), u = c - c0, ny = e.y * 4 - l, h = (hash(e.id ?? `${e.classe}${p}`) % 1024) / 1024 - 0.5;
        // dividido entre duas colunas vizinhas: arrastar move a nota aos poucos
        for (const [col, q] of [[c0, 1 - u], [Math.min(15, c0 + 1), u]]) { const k = l * 16 + col; M1[k] += q * p; Y[k] += q * p * (l + ny); H[k] += q * p * h; }
      }
      vista.mix = {}; vista.pan = {};
      for (const c of Object.keys(soma)) { vista.mix[c] = Math.sqrt(soma[c] / total); vista.pan[c] = lado[c] / soma[c]; }
      vista.densidade = total ? lim(Math.log10(1 + total) / 2.5, 0, 1) : 0;
      let maior = 0; for (const x of M1) maior = Math.max(maior, x);
      for (let k = 0; k < 64; k++) {
        vista.m[k] = maior ? M1[k] / maior : 0;
        vista.g[k] = M1[k] ? Math.round((2 - Y[k] / M1[k]) * 3 + (H[k] / M1[k]) * 7) : 0;   // alto na tela = agudo
      }
      return vista;
    }
    // melodia: a célula mais cheia de cada coluna, nos tempos que a densidade permite; a classe dona sai do peso dela
    function toca(t, n) {
      if (!M.vozes || cam01.melodia < 0.05) return;
      const col = n % 16;
      if (n % 2 && vista.densidade < 0.6) return;
      if (n % 4 && vista.densidade < 0.25) return;
      let k = -1, v = 0.12;
      for (let l = 0; l < 4; l++) if (vista.m[l * 16 + col] > v) { v = vista.m[l * 16 + col]; k = l * 16 + col; }
      if (k < 0) return;
      const cs = Object.keys(vista.mix).filter(c => M.vozes[c]).sort(), tot = cs.reduce((s, c) => s + vista.mix[c] ** 2, 0);
      let r = (hash(`${k}`) % 1000) / 1000 * tot, dona = cs.at(-1);
      for (const c of cs) { r -= vista.mix[c] ** 2; if (r <= 0) { dona = c; break; } }
      if (!dona) return;
      M.vozes[dona](K, { t, freq: hz(grau(vista.g[k] + 5) + raiz, 0), v: (0.35 + 0.5 * v) * cam01.melodia, pan: (col - 7.5) / 12, dur: DUR * 2 });
    }
    function volume(alvo, s) {
      const t = ctx.currentTime;
      // setTarget parte do valor real do motor: ler gain.value logo após criar devolve o padrão (1) no Firefox e estoura
      saida.gain.cancelScheduledValues(t); saida.gain.setTargetAtTime(alvo, t, s / 5); saida.gain.setValueAtTime(alvo, t + s);   // chega ao alvo no tempo pedido, mesmo com o áudio atrasado
    }

    // ---------- API do motor ----------
    function iniciar({ volume: alvo = 1 } = {}) {   // a primeira vez, só dentro de um gesto
      vez++; tocando = true; pausado = false;
      if (!ligado) return;
      if (!ctx) montar();
      ctx.resume();
      nivel = alvo; volume(alvo, 0.4);
      bordao.g.gain.cancelScheduledValues(ctx.currentTime); bordao.g.gain.setTargetAtTime(0.1, ctx.currentTime, 1);
      prox = ctx.currentTime + 0.1; n = 0;
      clearInterval(timer); timer = setInterval(agendar, 25);
    }
    const soa = () => tocando && ligado && ctx;
    function cena(i, semi) {
      raiz = semi;
      if (!soa()) return;
      afina(raiz, 0.9);
      M.cena?.(K, { t: ctx.currentTime + 0.02, i, raiz });
    }
    function camera(s) {
      Object.assign(cam, s);
      cam01.ritmo = faixa(cam.perto, 0.05, 0.35); cam01.baixo = faixa(cam.perto, 0.15, 0.5); cam01.melodia = faixa(cam.perto, 0.2, 0.6);
      if (!soa()) return;
      const t = ctx.currentTime;
      bordao.f.frequency.setTargetAtTime(250 + cam.perto * 1800, t, 0.2);        // perto = claro
      bordao.pan.pan.setTargetAtTime(Math.sin(cam.rumo) * 0.5, t, 0.2);          // giro = lado
      salaG.setTargetAtTime(0.18 + cam.incl * 0.4, t, 0.3);                      // deitar = eco
    }
    function verVista(els) {
      leVista(els);
      if (soa()) M.textura?.(K, { mix: vista.mix, pan: vista.pan, densidade: vista.densidade, cam, t: ctx.currentTime });
    }
    const freqDe = v => hz(grau(Math.round(v * 14)) + raiz, 0);                  // maior número = mais agudo, na escala do tema
    let ultimoFato = null;
    function fato(v, t0) {
      ultimoFato = v;
      if (!soa()) return;
      M.fato(K, { t: t0 ?? ctx.currentTime + 0.03, v, freq: freqDe(v) });
    }
    function serie(vs, ms) {                // a curva dos dados vira melodia; no máximo 16 pontos
      ultimoFato = vs.at(-1);
      if (!soa()) return;
      const k = Math.min(16, vs.length), t0 = ctx.currentTime + 0.05;
      for (let i = 0; i < k; i++) fato(vs[k === 1 ? 0 : Math.round(i * (vs.length - 1) / (k - 1))], t0 + i * ms / 1000 / k);
    }
    function pausa(on) { pausado = on; if (ctx && ligado) on ? ctx.suspend() : ctx.resume(); }
    function parar(fim) {
      if (!tocando) return;
      tocando = false; clearInterval(timer);
      const minha = ++vez;
      if (!ctx) return;
      if (pausado) { pausado = false; saida.gain.value = 0; return; }
      const t = ctx.currentTime, espera = fim && ligado ? (M.cadencia?.(K, { t }) ?? 0) : 0, fade = fim ? 3.5 : 0.8;
      saida.gain.cancelScheduledValues(t); saida.gain.setTargetAtTime(0, t + espera, fade / 5); saida.gain.setValueAtTime(0, t + espera + fade);
      bordao.g.gain.setTargetAtTime(0, t + espera, fade / 3);
      setTimeout(() => { if (minha === vez) ctx.suspend(); }, (espera + fade + 0.5) * 1000);
    }
    function alternar() {
      ligado = !ligado;
      try { localStorage.setItem(chave, ligado ? 'on' : 'off'); } catch { /* sem armazenamento */ }
      if (!tocando) return ligado;
      if (!ligado) { if (ctx) { volume(0, 0.3); clearInterval(timer); } }
      else { const p = pausado; iniciar({ volume: nivel }); afina(raiz, 0.05); if (p) pausa(true); }
      return ligado;
    }
    const acorda = () => { if (ctx && tocando && !pausado && ligado && ctx.state !== 'running') ctx.resume(); };
    document.addEventListener('visibilitychange', () => {
      if (!ctx || !tocando || pausado || !ligado) return;
      document.hidden ? ctx.suspend() : ctx.resume();
    });
    let an = null, fluxoNo = null;
    return {
      iniciar, cena, camera, vista: verVista, fato, serie, pausa, parar, alternar, acorda,
      ligado: () => ligado, criado: () => !!ctx, estado: () => ctx?.state ?? null, ultimoFato: () => ultimoFato,
      leitura: () => JSON.parse(JSON.stringify({ mix: vista.mix, densidade: vista.densidade, m: [...vista.m], g: [...vista.g], cam01 })),
      // a saída como MediaStream, para gravar o áudio do filme (exporta.ts); só depois de iniciar()
      fluxo() {
        if (!ctx) return null;
        if (!fluxoNo) { fluxoNo = ctx.createMediaStreamDestination(); saida.connect(fluxoNo); }
        return fluxoNo.stream;
      },
      pico() {                              // diagnóstico: > 0 soa, < 1 não estoura
        if (!ctx) return null;
        if (!an) { an = ctx.createAnalyser(); an.fftSize = 8192; saida.connect(an); }
        const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d);
        return d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
      },
    };
  }
  window.criaSom = criaSom;
})();
