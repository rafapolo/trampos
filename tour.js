/* Motor-base do tour cinematográfico. Script clássico (funciona em file:// e injetado numa página única).
   Copie para o projeto; o que muda de um site para outro fica no adaptador e no roteiro (ver demo.js).

   const tour = criaTour({ roteiro, adaptador, som, idiomas: ['pt', 'en'], textos });

   Um relógio só (TOUR.t, em ms de filme) comanda câmera, legenda, progresso e eventos de som: pausar
   é parar o relógio, e o ?rapido=N o multiplica. Nada aqui usa setTimeout para marcar tempo de cena.

   adaptador:
     preparar()            async, opcional: baixa o que as cenas usam (só depois do clique de começar)
     valores()             { chave: número | [números] } contados dos dados carregados
     camera.ler()          objeto plano com a câmera de agora
     camera.por(cam)       aplica a câmera na hora, sem animação (chamada a cada quadro)
     camera.sinais(cam)    { perto: 0..1, incl: 0..1, rumo: rad, pos: [x, y] em larguras de tela }, para o som
     elementos()           o que está à vista agora: [{ classe, x: -1..1, y: 0 (alto)..1, peso, id }], até ~3 mil;
                           é a partitura: quem está na tela toca, e quem está no centro toca mais
     camera.angulares      chaves que giram pelo lado curto (graus), ex. ['bearing']
     camera.logaritmicas   chaves que mudam em razão, ex. ['dist']; zoom de mapa já é log, não entra
     aplicar(cena)         liga camadas, realces e filtros da cena
     estado.salvar()       tudo o que o tour mexe, câmera inclusive
     estado.restaurar(s, { fim })   fim = visto até o fim; Esc = fim false
     maos(on)              liga e desliga os gestos do motor do mapa */
(() => {
  const TETO = 120000;                      // 2 min, sem exceção: cortar frase, não subir o teto
  const FRASE_MIN = 6000;
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const suave = t => 0.5 - Math.cos(Math.PI * t) / 2;
  const q = new URLSearchParams(location.search);
  const RAPIDO = lim(+(q.get('rapido') || 1) || 1, 1, 60);

  const NUMERO = /\{(\w+)(?:\|(\w+))?\}/g;  // {chave}, {chave|1} = 1 casa decimal, {chave|ano} = sem milhar

  // tempo de leitura da versão mais longa, para o filme durar o mesmo em todo idioma
  function duracao(c, idiomas) {
    const maior = Math.max(...idiomas.map(l => (c.frase?.[l] || '').length));
    return c.dur ?? lim(1500 + 65 * maior, 7000, 16000);
  }

  /* o roteiro é recusado antes de abrir, não no meio do filme: teto de tempo, idioma faltando,
     número digitado à mão, valor que os dados não têm */
  function confere(roteiro, idiomas, valores) {
    const erros = [], total = roteiro.reduce((s, c) => s + duracao(c, idiomas), 0);
    if (total > TETO) erros.push(`o tour tem ${Math.round(total / 1000)} s e o teto é ${TETO / 1000} s`);
    for (const c of roteiro) {
      if (duracao(c, idiomas) < FRASE_MIN) erros.push(`${c.id}: menos de ${FRASE_MIN / 1000} s para ler a frase`);
      for (const l of idiomas) for (const campo of ['kicker', 'frase']) {
        const texto = c[campo]?.[l];
        if (!texto) { erros.push(`${c.id}: falta ${campo}.${l}`); continue; }
        if (valores) for (const [, k] of texto.matchAll(NUMERO))
          if (!Number.isFinite(valores[k])) erros.push(`${c.id}: {${k}} não é número em valores()`);
        // algarismo solto só passa se for ano (1000–2100) ou estiver em "literais" (cifra citada, com fonte em achados.md)
        let resto = texto.replace(NUMERO, ' ');
        for (const lit of c.literais || []) resto = resto.split(lit).join(' ');
        for (const n of resto.match(/\d[\d.,]*/g) || [])
          if (!/^(1\d{3}|20\d{2}|2100)[.,]?$/.test(n)) erros.push(`${c.id}: "${n}" digitado à mão em ${campo}.${l}`);
      }
      const f = c.som?.fato;
      if (f && valores) {
        const v = valores[f.serie ?? f.valor];
        if (f.serie ? !(Array.isArray(v) && v.length) : !Number.isFinite(v)) erros.push(`${c.id}: som.fato sem dado em valores()`);
      }
    }
    return { erros, total };
  }

  // fato → 0..1; a faixa vem do roteiro e o número, dos dados
  function posicao(v, f) {
    const g = f.escala === 'log' ? x => Math.log(Math.max(1e-9, x)) : x => x;
    return f.max === f.min ? 0.5 : lim((g(v) - g(f.min)) / (g(f.max) - g(f.min)), 0, 1);
  }

  function criaTour({ roteiro, adaptador: A, som = null, idiomas = ['pt', 'en'], textos = {} }) {
    const L = idiomas.includes(q.get('tour')) ? q.get('tour')
      : idiomas.includes(q.get('lang')) ? q.get('lang') : idiomas[0];
    const LOCAL = { pt: 'pt-BR', en: 'en-US', es: 'es', de: 'de-CH', fr: 'fr' }[L] || L;
    const T = { ...({
      pt: { comecar: 'Começar o tour', sub: '{s} · com som', explorar: 'só explorar', sair: '✕ esc', som: 'Som', pausar: 'Pausar', seguir: 'Continuar', carregando: 'Carregando…', aria: 'Tour', som_liga: 'Ligar o som do mapa (M)', som_desliga: 'Desligar o som do mapa (M)' },
      en: { comecar: 'Start the tour', sub: '{s} · with sound', explorar: 'just explore', sair: '✕ esc', som: 'Sound', pausar: 'Pause', seguir: 'Resume', carregando: 'Loading…', aria: 'Tour', som_liga: 'Turn the map sound on (M)', som_desliga: 'Turn the map sound off (M)' },
    }[L] || {}), ...(textos[L] || {}) };
    for (const [k, v] of Object.entries({ comecar: 'Tour', sub: '{s}', explorar: '✕', sair: '✕ esc', som: '♪', pausar: '❚❚', seguir: '▶', carregando: '…', aria: 'Tour', som_liga: '♪ (M)', som_desliga: '♪ (M)' })) T[k] ??= v;
    const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { erros: errosTexto, total: TOTAL } = confere(roteiro, idiomas, null);
    if (errosTexto.length) {   // roteiro ruim tira o tour do ar, nunca o site: lançar aqui derrubaria a IIFE do mapa
      console.error('roteiro do tour:\n' + errosTexto.join('\n'));
      const nada = () => {};
      return { invalido: true, iniciar: nada, parar: nada, pausa: nada, convida: nada, ambiente: nada, mostra: nada,
        ativo: () => false, pausado: () => false, cena: () => -1, total: () => TOTAL, cenas: () => roteiro.length };
    }
    const INI = []; roteiro.reduce((s, c, i) => (INI[i] = s, s + duracao(c, idiomas)), 0);

    // ---------- moldura ----------
    const faz = (tag, id, pai, txt) => { const e = document.createElement(tag); e.id = id; if (txt) e.textContent = txt; pai.append(e); return e; };
    const raiz = faz('div', 'tour', document.body); raiz.hidden = true;
    raiz.setAttribute('role', 'region'); raiz.setAttribute('aria-label', T.aria);
    const trava = faz('div', 'tour-trava', raiz);
    faz('div', 'tour-cima', raiz); faz('div', 'tour-baixo', raiz);
    const cap = faz('div', 'tour-cap', raiz);
    cap.setAttribute('aria-live', 'polite');
    const kicker = faz('span', 'tour-kicker', cap), frase = faz('span', 'tour-frase', cap);
    const prog = faz('div', 'tour-prog', raiz), barra = document.createElement('i'); prog.append(barra);
    const resta = faz('span', 'tour-resta', raiz);
    const botoes = faz('div', 'tour-botoes', raiz);
    const bSair = faz('button', 'tour-sair', botoes, T.sair), bPausa = faz('button', 'tour-pausa', botoes, '❚❚'), bSom = faz('button', 'tour-som', botoes, '♪');
    for (const b of [bSair, bPausa, bSom]) b.type = 'button';
    bSom.hidden = !som;
    bSom.setAttribute('aria-label', T.som); bPausa.setAttribute('aria-label', T.pausar);

    const convite = faz('div', 'tour-convite', document.body); convite.hidden = true;
    convite.setAttribute('role', 'dialog'); convite.setAttribute('aria-modal', 'true'); convite.setAttribute('aria-label', T.comecar);
    const bComeca = faz('button', 'tour-comeca', convite, T.comecar);
    faz('small', 'tour-sub', bComeca, T.sub.replace('{s}', TOTAL >= 60000 ? `${Math.floor(TOTAL / 60000)} min ${Math.round(TOTAL / 1000) % 60} s` : `${Math.round(TOTAL / 1000)} s`));
    const bExplora = faz('button', 'tour-explora', convite, T.explorar);
    for (const b of [bComeca, bExplora]) b.type = 'button';

    // ---------- estado ----------
    let ativo = false, pausado = false, t = 0, ult = 0, raf = 0, cena = -1, salvo = null, vez = 0, parado = false;
    let vistaEm = 0, VAL = {}, de = null, ate = null, sinaisAnt = null, fatoTocado = false, textoPosto = false, foco = null, inertes = [];

    const num = (k, modo) => new Intl.NumberFormat(LOCAL, modo === 'ano' ? { useGrouping: false, maximumFractionDigits: 0 }
      : { minimumFractionDigits: +modo || 0, maximumFractionDigits: +modo || 0 }).format(VAL[k]);
    const texto = s => s.replace(NUMERO, (_, k, modo) => num(k, modo));

    // ---------- câmera ----------
    const ang = new Set(A.camera.angulares || []), logs = new Set(A.camera.logaritmicas || []);
    function mistura(a, b, e) {
      const r = { ...a };
      for (const k of Object.keys(b)) {
        const x = a[k], y = b[k];
        if (Array.isArray(y)) r[k] = y.map((v, i) => x[i] + (v - x[i]) * e);
        else if (typeof y !== 'number') r[k] = y;
        else if (ang.has(k)) r[k] = x + ((((y - x) % 360) + 540) % 360 - 180) * e;
        else if (logs.has(k)) r[k] = Math.exp(Math.log(x) + (Math.log(y) - Math.log(x)) * e);
        else r[k] = x + (y - x) * e;
      }
      return r;
    }
    const soma = (cam, d) => {
      const r = { ...cam };
      for (const [k, v] of Object.entries(d || {})) r[k] = Array.isArray(v) ? v.map((x, i) => r[k][i] + x) : logs.has(k) ? r[k] * v : r[k] + v;
      return r;
    };
    // deriva soma sem dar a volta curta: um giro de 300° tem de girar 300°
    const derivaEm = (cam, d, e) => {
      const parte = {};
      for (const [k, v] of Object.entries(d || {})) parte[k] = Array.isArray(v) ? v.map(x => x * e) : logs.has(k) ? v ** e : v * e;
      return soma(cam, parte);
    };

    function poeCamera(c, local, dur) {
      if (!ate) return;
      const voo = reduz || parado ? 0 : Math.min(4500, dur * (c.voo ?? 0.35));
      let cam;
      if (local < voo) {
        const e = suave(local / voo);
        cam = mistura(de, ate, e);
        for (const [k, v] of Object.entries(c.arco || {})) cam[k] += v * Math.sin(Math.PI * e);   // sobe no meio do voo
      } else cam = reduz || parado ? ate : derivaEm(ate, c.deriva, suave(lim((local - voo) / (dur - voo), 0, 1)));
      A.camera.por(cam);
      return cam;
    }
    function sonda(cam, dt) {
      if (!som || !cam || !A.camera.sinais || dt <= 0) return;
      const s = A.camera.sinais(cam), a = sinaisAnt || s, k = 1000 / dt;
      const dpos = Math.hypot((s.pos?.[0] ?? 0) - (a.pos?.[0] ?? 0), (s.pos?.[1] ?? 0) - (a.pos?.[1] ?? 0));
      const drumo = Math.atan2(Math.sin(s.rumo - a.rumo), Math.cos(s.rumo - a.rumo));
      som.camera({ perto: s.perto, incl: s.incl, rumo: s.rumo, vel: lim((dpos + Math.abs(s.perto - a.perto)) * k, 0, 1), giro: drumo * k });
      sinaisAnt = s;
      const agora = performance.now();
      if (A.elementos && agora - vistaEm > 180) { vistaEm = agora; som.vista(A.elementos()); }
    }
    /* fora do filme o mesmo som segue o mapa do visitante (só depois de um gesto): mesma medida, mais baixo.
       Parado 60 s, dorme; a câmera mexeu, acorda. */
    let ambTimer = 0, ambAnt = '', ambMexeu = 0, ambUlt = 0, ambDorme = false;
    function ambiente(on) {
      clearInterval(ambTimer); ambTimer = 0;
      marcaAmb(on);
      if (!som) return;
      if (!on) { if (!ativo) som.parar(false); return; }
      ambMexeu = ambUlt = performance.now(); ambDorme = false; ambAnt = ''; sinaisAnt = null;
      if (!ativo) som.iniciar({ volume: 0.45 });
      ambTimer = setInterval(() => {
        const agora = performance.now();
        if (ativo) { ambMexeu = ambUlt = agora; return; }
        const c = A.camera.ler(), j = JSON.stringify(c);
        if (j !== ambAnt) { ambAnt = j; ambMexeu = agora; if (ambDorme) { ambDorme = false; som.iniciar({ volume: 0.45 }); } }
        if (!ambDorme && agora - ambMexeu > 60000) { ambDorme = true; som.parar(false); }
        if (!ambDorme) sonda(c, agora - ambUlt);
        ambUlt = agora;
      }, 120);
    }

    // ---------- cenas ----------
    function entra(i) {
      cena = i; fatoTocado = textoPosto = false;
      const c = roteiro[i];
      cap.classList.remove('on');
      A.aplicar?.(c);
      de = A.camera.ler();
      ate = c.camera ? { ...de, ...c.camera } : de;
      som?.cena(i, c.som?.raiz ?? 0);
    }
    function legenda(c) {
      textoPosto = true;
      kicker.textContent = texto(c.kicker[L]); frase.textContent = texto(c.frase[L]);
      cap.classList.add('on');
    }
    function fato(c) {
      fatoTocado = true;
      const f = c.som?.fato;
      if (!f || !som) return;
      if (f.serie) {
        const s = VAL[f.serie], faixa = { min: f.min ?? Math.min(...s), max: f.max ?? Math.max(...s), escala: f.escala };
        som.serie(s.map(v => posicao(v, faixa)), (f.ms ?? 4000) / RAPIDO);
      } else som.fato(posicao(VAL[f.valor], f));
    }

    function quadro(agora) {
      if (!ativo) return;
      raf = requestAnimationFrame(quadro);
      // aba escondida não roda rAF: ao voltar, o salto é descartado e o filme segue de onde parou
      const dt = Math.min(1000, Math.max(0, agora - ult)); ult = agora;
      if (pausado) return;
      if (!parado) t += dt * RAPIDO;
      try {
        if (t >= TOTAL) return parar(true);
        let i = cena; while (i < roteiro.length - 1 && t >= INI[i + 1]) entra(++i);   // nenhuma cena é pulada, mesmo travando
        const c = roteiro[cena], local = t - INI[cena], dur = duracao(c, idiomas);
        sonda(poeCamera(c, local, dur), dt);
        if (!textoPosto && (local > 450 || parado)) legenda(c);
        if (!fatoTocado && local > (c.som?.em ?? 1400) && !parado) fato(c);
        if (textoPosto && !parado && dur - local < 350) cap.classList.remove('on');
        c.quadro?.(local / dur);
        A.quadro?.(c, local / dur);
      } catch (e) { console.error(e); return parar(false); }
      barra.style.transform = `scaleX(${t / TOTAL})`;
      const s = Math.ceil((TOTAL - t) / 1000);
      resta.textContent = s >= 60 ? `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${s} s`;
    }

    // ---------- trava: a câmera é do roteiro ----------
    const EVENTOS = ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'mousemove', 'click', 'dblclick', 'auxclick', 'contextmenu', 'wheel', 'touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'dragstart'];
    const livre = e => e.target instanceof Element && e.target.closest('#tour-botoes, #tour-convite');
    const engole = e => {
      if (livre(e)) { if (e.type === 'pointerdown') som?.acorda(); return; }
      e.stopImmediatePropagation();
      if (e.cancelable && !/^pointer/.test(e.type)) e.preventDefault();
    };
    const teclas = e => {
      if (e.metaKey || e.ctrlKey || e.altKey || /^F\d+$/.test(e.key)) return;      // atalhos do navegador ficam
      // espaço é sempre pausa: com o foco no ✕, o espaço nativo sairia do tour
      if (e.key === 'Tab' || (livre(e) && e.key === 'Enter')) return e.stopImmediatePropagation();
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.type !== 'keydown' || e.repeat) return;
      if (e.key === 'Escape') parar(false);
      else if (e.key === ' ') pausa();
      else if (e.key === 'm' || e.key === 'M') alternaSom();
    };
    function prende(on) {
      const f = on ? addEventListener : removeEventListener;
      for (const ev of EVENTOS) f(ev, engole, { capture: true, passive: false });
      for (const ev of ['keydown', 'keyup', 'keypress']) f(ev, teclas, { capture: true });
      if (on) {
        inertes = [...document.body.children].filter(e => e !== raiz && !e.inert && !['SCRIPT', 'STYLE', 'LINK'].includes(e.tagName));
        inertes.forEach(e => { e.inert = true; });
      } else { inertes.forEach(e => { e.inert = false; }); inertes = []; }
      A.maos?.(!on);
    }

    // ---------- abrir, pausar, parar ----------
    async function iniciar(opcoes = {}) {
      if (ativo) return;
      const minha = ++vez;
      ativo = true; pausado = false; parado = !!opcoes.parado; t = 0; cena = -1; sinaisAnt = null;
      salvo = null; de = ate = null; kicker.textContent = frase.textContent = '';
      if (!parado) som?.iniciar();          // dentro do gesto, antes de qualquer await
      foco = document.activeElement;
      convite.hidden = true;
      document.body.classList.add('em-tour');
      raiz.hidden = false; raiz.classList.remove('saindo');
      void raiz.offsetWidth; raiz.classList.add('on');
      bPausa.textContent = '❚❚'; marcaSom();
      prende(true);
      bSair.focus({ preventScroll: true });
      try {
        salvo = A.estado.salvar();
        if (A.preparar) { frase.textContent = T.carregando; cap.classList.add('on'); await A.preparar(); }
        if (minha !== vez || !ativo) return;                  // Esc durante a carga
        VAL = A.valores();
        const { erros } = confere(roteiro, idiomas, VAL);
        if (erros.length) throw new Error('roteiro do tour:\n' + erros.join('\n'));
        entra(0);
        ult = performance.now(); raf = requestAnimationFrame(quadro);
      } catch (e) { console.error(e); if (minha === vez) parar(false); }
    }
    function parar(fim = false) {
      if (!ativo) return;
      ativo = false; vez++; cancelAnimationFrame(raf);
      som?.parar(fim);
      if (ambTimer) setTimeout(() => { if (!ativo && ambTimer) som.iniciar({ volume: 0.45 }); }, fim ? 5500 : 1000);
      prende(false);
      raiz.classList.add('saindo'); raiz.classList.remove('on'); cap.classList.remove('on');
      document.body.classList.remove('em-tour');
      try { if (salvo !== null) A.estado.restaurar(salvo, { fim }); } catch (e) { console.error(e); }
      foco?.focus?.({ preventScroll: true });
      setTimeout(() => { if (!ativo) raiz.hidden = true; }, 900);
      dispatchEvent(new CustomEvent('tour-fim', { detail: { fim } }));
    }
    function pausa(on = !pausado) {
      if (!ativo || cena < 0 || on === pausado) return;
      pausado = on; ult = performance.now();
      som?.pausa(on);
      bPausa.textContent = on ? '▶' : '❚❚'; bPausa.setAttribute('aria-label', on ? T.seguir : T.pausar);
    }
    /* ♪ do canto (#btSom): o som fora do filme. Aparece onde há Web Audio e um tema de som (roteiro inválido tira os dois);
       desligado ao abrir (o AudioContext só nasce no clique); M liga e desliga fora do tour, e no tour vale
       o ♪ da moldura. Ligado, volta sozinho depois do filme. */
    const btAmb = document.getElementById('btSom');
    function marcaAmb(on) {
      if (!btAmb) return;
      btAmb.classList.toggle('mudo', !on); btAmb.setAttribute('aria-pressed', on);
      btAmb.setAttribute('aria-label', on ? T.som_desliga : T.som_liga);
    }
    if (btAmb && som && (window.AudioContext || window.webkitAudioContext)) {
      btAmb.hidden = false; marcaAmb(false);
      btAmb.addEventListener('click', () => ambiente(!ambTimer));
      addEventListener('keydown', e => {
        if (ativo || e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.key !== 'm' && e.key !== 'M')) return;
        if (e.target instanceof Element && e.target.closest('input, select, textarea, [contenteditable]')) return;
        ambiente(!ambTimer);
      });
    }
    function marcaSom() { if (som) { bSom.classList.toggle('mudo', !som.ligado()); bSom.setAttribute('aria-pressed', som.ligado()); } }
    function alternaSom() { som?.alternar(); marcaSom(); }
    document.addEventListener('visibilitychange', () => { ult = performance.now(); });
    bSair.addEventListener('click', () => parar(false));
    bPausa.addEventListener('click', () => pausa());
    bSom.addEventListener('click', alternaSom);

    // ---------- convite: o clique é o gesto que libera o som ----------
    function convida() {
      convite.hidden = false; bComeca.focus({ preventScroll: true });
      const fecha = () => { convite.hidden = true; removeEventListener('keydown', tecla, true); };
      const tecla = e => { if (e.key === 'Escape') { e.stopPropagation(); fecha(); } };
      addEventListener('keydown', tecla, true);
      bComeca.onclick = () => { fecha(); iniciar(); };
      bExplora.onclick = fecha;
      convite.onclick = e => { if (e.target === convite) fecha(); };
    }
    if (q.has('tour')) {
      // o parâmetro sai do endereço: recarregar abre o site, não o filme
      const u = new URL(location.href);
      if (idiomas.includes(q.get('tour'))) u.searchParams.set('lang', q.get('tour'));
      u.searchParams.delete('tour');
      try { history.replaceState(history.state, '', u); } catch { /* file:// */ }
      convida();
    }

    return {
      iniciar, parar, pausa, convida, ambiente, somAmbiente: () => !!ambTimer,
      ativo: () => ativo, pausado: () => pausado, cena: () => cena, total: () => TOTAL, cenas: () => roteiro.length,
      // inspeção: cena i parada na câmera final, sem relógio nem som, para afinar olhando captura
      async mostra(i) {
        if (!ativo) await iniciar({ parado: true });
        if (!ativo) return;
        parado = true; t = INI[i]; entra(i);
      },
    };
  }

  window.criaTour = criaTour;
  window.tourConfere = confere;
})();
