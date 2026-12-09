"use strict";
// trampos: categoria (subgrupo principal CBO) → ocupação → municípios acima do limite, em densidade de pontos.

const MAX_PONTOS = 40000;
const PASSOS = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000];
const $ = (id) => document.getElementById(id);
const fmt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const curto = (v) => v >= 1e6 ? `${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`
  : v >= 1e4 ? `${Math.round(v / 1e3)} mil` : fmt.format(v);
const pct = (v) => `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: v < .01 ? 2 : 1 })}%`;

const estado = { cat: null, ocup: "*", modo: "n", x: 2500, piso: 100, med: "m" };
let MUN, CBO, GEO = [], idxGeo = new Map(), cubos = new Map(), linhas = [], mapa;

// ---------- sorteio de pontos dentro do município (determinístico por id) ----------
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function dentro(x, y, aneis) {
  let d = false;
  for (const r of aneis) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) d = !d;
  }
  return d;
}
function pontosDe(g, k) {
  while (g.pts.length < k) {
    let ok = false;
    for (let t = 0; t < 300 && !ok; t++) {
      const x = g.bb[0] + g.r() * (g.bb[2] - g.bb[0]), y = g.bb[1] + g.r() * (g.bb[3] - g.bb[1]);
      if (dentro(x, y, g.aneis)) { g.pts.push([x, y]); ok = true; }
    }
    if (!ok) g.pts.push(g.aneis[0][0]);
  }
  return g.pts;
}

// ---------- dados ----------
async function carregaCubo(cat) {
  if (!cubos.has(cat)) {
    const buf = await (await fetch(`dados/cubo/${cat}.bin`)).arrayBuffer();
    const k = new Uint32Array(buf, 0, 1)[0];
    cubos.set(cat, { k, mun: new Uint16Array(buf, 4, k), oc: new Uint16Array(buf, 4 + 2 * k, k), n: new Uint32Array(buf, 4 + 4 * k, k), m: new Uint32Array(buf, 4 + 8 * k, k) });
  }
  return cubos.get(cat);
}
const totMun = (i) => estado.med === "m" ? MUN[i][7] / 12 : MUN[i][3];
const totOc = (o) => estado.med === "m" ? o[4] : o[2];
const catAtual = () => CBO.cats.find((c) => c.cod === estado.cat);

// [{i (índice do município), n, p}] da ocupação escolhida (ou soma da categoria)
async function valores() {
  const c = await carregaCubo(estado.cat), cat = catAtual();
  const oi = estado.ocup === "*" ? -1 : cat.ocup.findIndex((o) => o[0] === estado.ocup);
  const soma = new Map();
  const col = estado.med === "m" ? c.m : c.n, div = estado.med === "m" ? 12 : 1;
  for (let j = 0; j < c.k; j++) if (oi < 0 || c.oc[j] === oi) soma.set(c.mun[j], (soma.get(c.mun[j]) || 0) + col[j]);
  const lista = [...soma].map(([i, s]) => ({ i, n: s / div, p: totMun(i) ? s / div / totMun(i) : 0 })).filter((v) => v.n >= 0.5);
  // QL = % da ocupação no município ÷ % da ocupação no país
  const br = lista.reduce((t, v) => t + v.n, 0) / (estado.med === "m" ? CBO.total_m : CBO.total);
  for (const v of lista) v.q = br ? v.p / br : 0;
  return lista;
}

const met = (v) => estado.modo === "n" ? v.n : v.q;
const fmtMet = (v) => estado.modo === "n" ? curto(v.n) : fmtQ(v.q);
const fmtQ = (q) => `${q.toLocaleString("pt-BR", { maximumFractionDigits: q < 10 ? 1 : 0 })}×`;
const fmtX = (x) => estado.modo === "n" ? fmt.format(x) : `QL ${fmtQ(x)}`;

// ---------- desenho ----------
async function atualiza() {
  linhas = await valores();
  linhas.sort((a, b) => met(b) - met(a));
  const passa = linhas.filter((v) => met(v) >= estado.x && (estado.modo === "n" || v.n >= estado.piso));

  const tot = passa.reduce((s, v) => s + v.n, 0);
  const passo = PASSOS.find((s) => linhas.reduce((t, v) => t + Math.max(1, Math.round(v.n / s)), 0) <= MAX_PONTOS) || PASSOS.at(-1);

  const feats = [];
  const ok = new Set(passa);
  for (const v of linhas) {
    const g = idxGeo.get(MUN[v.i][0]);
    if (!g) continue;
    const k = Math.max(1, Math.round(v.n / passo));
    // faixas acima do limite: x–2x, 2x–5x, ≥5x
    const a = ok.has(v), f = met(v) / estado.x, brilho = !a ? 0.6 : f < 2 ? 0.5 : f < 5 ? 0.78 : 1;
    for (const [x, y] of pontosDe(g, k).slice(0, k)) feats.push({ type: "Feature", geometry: { type: "Point", coordinates: [x, y] }, properties: { b: brilho, a: a ? 1 : 0 } });
  }
  mapa.getSource("pontos").setData({ type: "FeatureCollection", features: feats });

  $("leg-txt").textContent = `1 ponto = ${fmt.format(passo)} ${passo === 1 ? "pessoa" : "pessoas"} · ${nomeOcup().toLowerCase()}`;
  const tudo = linhas.reduce((s, v) => s + v.n, 0);
  $("resumo").innerHTML = passa.length
    ? `<b>${fmt.format(passa.length)}</b> município${passa.length > 1 ? "s" : ""} · <b>${fmt.format(tot)}</b> trabalhadores (${pct(tot / (tudo || 1))} dos ${fmt.format(tudo)} do país nessa ocupação)`
    : "";
  const aviso = $("aviso");
  if (!passa.length) {
    const melhor = linhas.find((v) => estado.modo === "n" || v.n >= estado.piso);
    aviso.hidden = false;
    if (!melhor) aviso.textContent = "Nenhum município tem essa ocupação acima do piso.";
    else {
      const val = estado.modo === "n" ? melhor.n : Math.floor(melhor.q * 10) / 10;
      aviso.innerHTML = `Nenhum município passa de ${fmtX(estado.x)}. O maior é ${MUN[melhor.i][1]} (${MUN[melhor.i][2]}) com ${fmtX(val)}. <button id="usa">usar ${fmtX(val)}</button>`;
      $("usa").onclick = () => { estado.x = val; $("x").value = val; mudou(); };
    }
  } else aviso.hidden = true;

  rotulos.lista = passa.slice(0, 5);
  desenhaRotulos();
  ranking(passa);
  salvaUrl();
}

const nomeOcup = () => estado.ocup === "*" ? catAtual().nome : catAtual().ocup.find((o) => o[0] === estado.ocup)[1];

const rotulos = { lista: [] };
let CAPITAIS = [];
const sede = (i) => MUN[i][4] != null ? [MUN[i][4], MUN[i][5]] : idxGeo.get(MUN[i][0])?.c || [0, 0];

// ---------- ranking no painel ----------
function ranking(passa) {
  const top = passa.slice(0, 10), max = top.length ? met(top[0]) : 1;
  $("ranking").innerHTML = top.length ? `<h2>${estado.modo === "n" ? "Maiores" : "Mais concentrados"}</h2><ol>` + top.map((v) =>
    `<li data-i="${v.i}" tabindex="0"><span class="nome">${MUN[v.i][1]} <small>${MUN[v.i][2]}</small></span>`
    + `<span class="barra"><i style="width:${(100 * met(v) / max).toFixed(1)}%"></i></span><span class="v">${fmtMet(v)}</span></li>`).join("") + "</ol>" : "";
  for (const li of $("ranking").querySelectorAll("li")) {
    const i = Number(li.dataset.i);
    li.onmouseenter = li.onfocus = () => destaca(i);
    li.onmouseleave = li.onblur = () => destaca(null);
    li.onclick = () => mapa.flyTo({ center: sede(i), zoom: Math.max(mapa.getZoom(), 8) });
  }
}
let destacado = null;
function destaca(i) {
  if (destacado != null) mapa.setFeatureState({ source: "mun", id: destacado }, { h: false });
  destacado = i;
  if (i != null) mapa.setFeatureState({ source: "mun", id: i }, { h: true });
}
function desenhaRotulos() {
  const el = $("rotulos");
  if (!mapa) return;
  const centro = mapa.project(mapa.getCenter());
  const usados = [];
  let svg = "", html = "";
  const nos = new Set(rotulos.lista.map((v) => v.i));
  if (mapa.getZoom() < 7) for (const i of CAPITAIS) if (!nos.has(i)) {
    const p = mapa.project(sede(i));
    html += `<div class="capital" style="left:${p.x}px;top:${p.y}px">${MUN[i][1]}</div>`;
  }
  for (const v of rotulos.lista) {
    const p = mapa.project(sede(v.i));
    const dx = p.x < centro.x ? -1 : 1;
    const limite = innerWidth > 700 ? innerWidth - 370 - 110 : innerWidth - 110;
    let bx = p.x + (p.x + 110 > limite ? -1 : dx) * 110, by = p.y + (p.y < centro.y ? -55 : 55);
    for (let t = 0; t < 8 && usados.some((u) => Math.abs(u[0] - bx) < 200 && Math.abs(u[1] - by) < 30); t++) by += by < p.y ? -34 : 34;
    usados.push([bx, by]);
    svg += `<line x1="${p.x}" y1="${p.y}" x2="${bx}" y2="${by}"/><circle cx="${p.x}" cy="${p.y}" r="3"/>`;
    const val = fmtMet(v);
    html += `<div class="rotulo" style="left:${bx}px;top:${by}px">${MUN[v.i][1]}<span class="v">${val}</span></div>`;
  }
  el.innerHTML = `<svg>${svg}</svg>${html}`;
}

// ---------- interface ----------
// Lista própria (role=listbox): setas, PageUp/Down, Home/End e roda do mouse; a seta já escolhe e o mapa acompanha.
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function desenhaLista(el, itens, valor) {
  el.innerHTML = itens.map((it) => `<li role="option" id="${el.id}-${it.v}" data-v="${it.v}" aria-selected="${it.v === valor}"`
    + `${it.todas ? ' class="todas"' : ""}><span class="t">${esc(it.t)}</span><span class="n">${it.n}</span></li>`).join("")
    || `<li class="vazio">nada encontrado</li>`;
  marca(el, valor, false);
}
function marca(el, valor, rolar = true) {
  let sel = null;
  for (const li of el.children) { const on = li.dataset.v === valor; li.setAttribute("aria-selected", on); if (on) sel = li; }
  if (sel) { el.setAttribute("aria-activedescendant", sel.id); if (rolar) sel.scrollIntoView({ block: "nearest" }); }
}
function ligaLista(el, escolhe, teclado = el) {
  el.onclick = (e) => { const li = e.target.closest("li[data-v]"); if (li) { escolhe(li.dataset.v); marca(el, li.dataset.v); } };
  teclado.addEventListener("keydown", (e) => {
    const lis = [...el.querySelectorAll("li[data-v]")];
    if (!lis.length) return;
    let k = lis.findIndex((li) => li.getAttribute("aria-selected") === "true");
    const pag = Math.max(1, Math.floor(el.clientHeight / (lis[0].offsetHeight || 24)) - 1);
    const novo = { ArrowDown: k + 1, ArrowUp: k - 1, PageDown: k + pag, PageUp: k - pag, Home: 0, End: lis.length - 1 }[e.key];
    if (novo == null || (teclado !== el && (e.key === "Home" || e.key === "End"))) return;
    e.preventDefault();
    const v = lis[Math.max(0, Math.min(lis.length - 1, novo))].dataset.v;
    marca(el, v); escolhe(v);
  });
}
function preencheCats() {
  desenhaLista($("cat"), [...CBO.cats].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    .map((c) => ({ v: c.cod, t: c.nome, n: curto(estado.med === "m" ? c.total_m : c.total) })), estado.cat);
}
function preencheOcup() {
  const cat = catAtual(), q = $("busca").value.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const ops = cat.ocup.filter((o) => !q || (o[1] + " " + o[6] + " " + o[0]).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").includes(q));
  desenhaLista($("ocup"), (q ? [] : [{ v: "*", t: `Todas — ${cat.nome}`, n: curto(estado.med === "m" ? cat.total_m : cat.total), todas: true }])
    .concat(ops.map((o) => ({ v: o[0], t: o[1], n: curto(totOc(o)) }))), estado.ocup);
  oficial();
}
// nome oficial da CBO embaixo da lista (o menu usa o nome curto)
function oficial() {
  const cat = catAtual(), o = cat.ocup.find((k) => k[0] === estado.ocup);
  $("oficial").textContent = o ? `CBO ${o[0]} · ${o[6]}` : `CBO ${cat.cod === "XX" ? "—" : cat.cod} · ${cat.oficial}`;
}
function mudou() { atualiza().catch((e) => console.error(e)); }

function salvaUrl() {
  const u = new URLSearchParams({ c: estado.cat, o: estado.ocup, m: estado.modo, x: estado.x, med: estado.med });
  if (estado.modo === "q") u.set("piso", estado.piso);
  history.replaceState(null, "", "?" + u);
}
function leUrl() {
  const u = new URLSearchParams(location.search);
  const c = CBO.cats.find((k) => k.cod === u.get("c"));
  estado.cat = c ? c.cod : "71";
  const cat = catAtual();
  estado.ocup = u.get("o") && cat.ocup.some((o) => o[0] === u.get("o")) ? u.get("o") : "*";
  estado.modo = u.get("m") === "q" ? "q" : "n";
  estado.med = u.get("med") === "d" ? "d" : "m";
  estado.x = Number(u.get("x")) || (estado.modo === "n" ? 2500 : 2);
  estado.piso = Number(u.get("piso")) || 100;
}
function aplicaModo() {
  const p = estado.modo === "q";
  $("modo-n").classList.toggle("ativo", !p); $("modo-p").classList.toggle("ativo", p);
  $("modo-n").setAttribute("aria-pressed", !p); $("modo-p").setAttribute("aria-pressed", p);
  $("x-rot").textContent = p ? "municípios com QL ≥" : "municípios com ≥";
  $("x-un").textContent = p ? "× a média do país" : "trabalhadores";
  $("x").step = p ? "0.5" : "100";
  $("piso-linha").hidden = !p;
  $("x").value = estado.x; $("piso").value = estado.piso;
  const m = estado.med === "m";
  $("med-m").classList.toggle("ativo", m); $("med-d").classList.toggle("ativo", !m);
  $("med-m").setAttribute("aria-pressed", m); $("med-d").setAttribute("aria-pressed", !m);
}

function liga() {
  let tl;
  const depois = () => { clearTimeout(tl); tl = setTimeout(mudou, 120); };  // segurar a seta não refaz o mapa a cada item
  ligaLista($("cat"), (v) => { if (v === estado.cat) return; estado.cat = v; estado.ocup = "*"; $("busca").value = ""; preencheOcup(); depois(); });
  $("busca").oninput = preencheOcup;
  $("btNotas").onclick = () => { const d = $("sobre"); d.open = true; d.scrollIntoView({ block: "nearest" }); };
  for (const [id, med] of [["med-m", "m"], ["med-d", "d"]]) $(id).onclick = () => {
    if (estado.med === med) return; estado.med = med; aplicaModo(); preencheCats(); preencheOcup(); mudou(); };
  const escOcup = (v) => { if (v === estado.ocup) return; estado.ocup = v; oficial(); depois(); };
  ligaLista($("ocup"), escOcup);
  ligaLista($("ocup"), escOcup, $("busca"));  // setas também funcionam digitando na busca
  $("modo-n").onclick = () => { if (estado.modo === "n") return; estado.modo = "n"; estado.x = 2500; aplicaModo(); mudou(); };
  $("modo-p").onclick = () => { if (estado.modo === "q") return; estado.modo = "q"; estado.x = 2; aplicaModo(); mudou(); };
  let t;
  const num = (campo, el) => { clearTimeout(t); t = setTimeout(() => { const v = Number(el.value); if (v >= 0 && el.value !== "") { estado[campo] = v; mudou(); } }, 250); };
  $("x").oninput = (e) => num("x", e.target);
  $("piso").oninput = (e) => num("piso", e.target);
}

function ficha() {
  const el = $("ficha");
  mapa.on("mousemove", "mun", (e) => {
    const id = String(e.features[0].properties.id), g = idxGeo.get(id), v = linhas.find((l) => l.i === g.i);
    const m = MUN[g.i];
    const pos = v ? linhas.indexOf(v) + 1 : 0;
    el.innerHTML = `<b>${m[1]}</b> (${m[2]})<br>` + (v
      ? `<span class="v">${fmt.format(v.n)}</span> trabalhadores · <span class="v">${pct(v.p)}</span> do município<br>QL <span class="v">${fmtQ(v.q)}</span> a média do país · ${pos}º ${estado.modo === "n" ? "em número" : "em QL"}`
      : `nenhum vínculo nessa ocupação<br>${fmt.format(Math.round(totMun(g.i)))} vínculos formais no município`);
    el.hidden = false;
    el.style.left = Math.min(e.point.x + 14, innerWidth - el.offsetWidth - 8) + "px";
    el.style.top = e.point.y + 14 + "px";
    if (destacado !== g.i) destaca(g.i);
  });
  mapa.on("mouseleave", "mun", () => {
    el.hidden = true;
    destaca(null);
  });
}

async function inicia() {
  const [m, c, topo] = await Promise.all(["municipios.json", "cbo.json", "brasil.topo.json"].map((f) => fetch("dados/" + f).then((r) => r.json())));
  MUN = m; CBO = c;
  $("ano").textContent = CBO.ano;
  const idxMun = new Map(MUN.map((r, i) => [r[0], i]));
  CAPITAIS = MUN.map((r, i) => r[6] ? i : -1).filter((i) => i >= 0 && MUN[i][4] != null);
  const viz = await fetch("dados/vizinhos.geojson").then((r) => r.json());
  const munGeo = topojson.feature(topo, topo.objects.mun);
  for (const f of munGeo.features) {
    const id = String(f.properties.id), i = idxMun.get(id);
    if (i == null) continue;
    const aneis = f.geometry.type === "Polygon" ? f.geometry.coordinates : f.geometry.coordinates.flat();
    const xs = aneis.flat().map((p) => p[0]), ys = aneis.flat().map((p) => p[1]);
    const bb = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    f.id = i;
    const g = { i, aneis, bb, r: rng(Number(id)), pts: [] };
    g.c = pontosDe(g, 1)[0];
    GEO.push(g); idxGeo.set(id, g);
  }
  const uf = topojson.feature(topo, topo.objects.uf);
  const pais = topojson.merge(topo, topo.objects.uf.geometries);

  leUrl(); preencheCats(); preencheOcup(); aplicaModo(); liga();

  mapa = new maplibregl.Map({
    container: "mapa", attributionControl: { compact: true, customAttribution: "RAIS 2025 · MTE" },
    style: { version: 8, sources: {}, layers: [{ id: "fundo", type: "background", paint: { "background-color": "#121619" } }] },
    bounds: [[-74, -34], [-34.8, 5.3]], fitBoundsOptions: { padding: { top: 40, bottom: 40, left: 20, right: innerWidth > 700 ? 370 : 20 } },
    maxBounds: [[-110, -60], [0, 25]], dragRotate: false, pitchWithRotate: false,
  });
  mapa.touchZoomRotate.disableRotation();
  mapa.on("load", () => {
    mapa.addSource("viz", { type: "geojson", data: viz });
    mapa.addLayer({ id: "viz", type: "fill", source: "viz", paint: { "fill-color": "#161a1e" } });
    mapa.addLayer({ id: "viz-linha", type: "line", source: "viz", paint: { "line-color": "#232b32", "line-width": 0.6 } });
    mapa.addSource("pais", { type: "geojson", data: pais });
    mapa.addSource("uf", { type: "geojson", data: uf });
    mapa.addSource("mun", { type: "geojson", data: munGeo });
    mapa.addSource("pontos", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    mapa.addLayer({ id: "pais", type: "fill", source: "pais", paint: { "fill-color": "#222c35" } });
    mapa.addLayer({ id: "mun", type: "fill", source: "mun", paint: { "fill-color": "#ffffff", "fill-opacity": ["case", ["boolean", ["feature-state", "h"], false], 0.07, 0] } });
    mapa.addLayer({ id: "mun-h", type: "line", source: "mun", paint: { "line-color": "#ffd2ad", "line-width": 1.2,
      "line-opacity": ["case", ["boolean", ["feature-state", "h"], false], 0.9, 0] } });
    mapa.addLayer({ id: "mun-linha", type: "line", source: "mun", minzoom: 6, paint: { "line-color": "#2b3640", "line-width": 0.5 } });
    mapa.addLayer({ id: "uf", type: "line", source: "uf", paint: { "line-color": "#34414d", "line-width": 0.8 } });
    mapa.addLayer({ id: "brilho", type: "circle", source: "pontos", paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 3, 2.5, 7, 6, 10, 10], "circle-color": "#ff7a1f", "circle-stroke-width": 0,
      "circle-opacity": ["interpolate", ["linear"], ["zoom"], 4, ["*", 0.09, ["get", "a"], ["get", "b"]], 7, 0], "circle-blur": 1 } });
    mapa.addLayer({ id: "pontos", type: "circle", source: "pontos", paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 3, 0.8, 5, 1.2, 8, 2.2, 11, 3.5], "circle-color": ["case", ["==", ["get", "a"], 1], "#ffa463", "#9aa9b5"],
      "circle-opacity": ["*", 0.85, ["get", "b"]], "circle-blur": 0.2 } });
    ficha();
    mapa.on("move", desenhaRotulos);
    // API para o tour (tour-trampos.js): escolher a vista e ler o estado
    window.mapa = mapa;
    window.trampos = {
      estado: () => ({ ...estado }),
      carregaCubo,
      async escolhe(s) {
        Object.assign(estado, s);
        aplicaModo(); preencheCats(); preencheOcup();
        await atualiza();
      },
    };
    window.__estado = () => JSON.stringify({ ...estado, maos: mapa.dragPan.isEnabled(), cam: [mapa.getCenter().lng, mapa.getCenter().lat, mapa.getZoom()] });
    mudou();
    document.dispatchEvent(new Event("mapa-pronto"));
  });
}
inicia().catch((e) => { console.error(e); $("leg-txt").textContent = "erro ao carregar os dados"; });
if ("serviceWorker" in navigator && !/^(localhost|127\.)/.test(location.hostname)) navigator.serviceWorker.register("sw.js");
