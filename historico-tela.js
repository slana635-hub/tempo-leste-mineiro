const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const $ = (id) => document.getElementById(id);
// preenchidos quando a fonte é escolhida
let DADOS = [], ULTIMO = "", ANOS = [], POR_MES = {}, estimado = false;
let FALTAS = [], FIM = ""; // dias sem medição, preenchidos com estimativa, e o último dia coberto
const recentes = new Map();
const filtro = { ano: "", mes: "" };
const VALIDADE = 30 * 86400000;

const num = (v, casas = 1) => v.toLocaleString("pt-BR", { maximumFractionDigits: casas });
const data = (iso) => iso.split("-").reverse().join("/");
const doAno = (ano) => DADOS.filter((d) => d[0].startsWith(ano));

function no(pai, tipo, attrs, texto) {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tipo);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (texto !== undefined) e.textContent = texto;
  return pai.appendChild(e);
}

// desenha no tamanho real do quadro, para a letra não encolher
function tela(id) {
  const svg = $(id);
  svg.replaceChildren();
  // escondido numa aba não tem tamanho: desenha num provisório e refaz ao aparecer
  const r = svg.getBoundingClientRect(), L = r.width || 360, A = r.height || 240;
  svg.setAttribute("viewBox", `0 0 ${L} ${A}`);
  return { svg, L, A, x0: 40, x1: L - 8, y0: 18, y1: A - 20 };
}

function eixo(t, min, max, passos = 4) {
  const y = (v) => t.y1 - ((v - min) / (max - min || 1)) * (t.y1 - t.y0);
  const cabem = Math.max(1, Math.floor((t.y1 - t.y0) / 16));
  if (passos > cabem) { let n = cabem; while (passos % n) n--; passos = n; }
  for (let k = 0; k <= passos; k++) {
    const v = min + ((max - min) * k) / passos;
    no(t.svg, "line", { x1: t.x0, x2: t.x1, y1: y(v), y2: y(v), class: "grade" });
    no(t.svg, "text", { x: t.x0 - 6, y: y(v) + 4, "text-anchor": "end" }, num(v, 1));
  }
  return y;
}

const teto = (v) => { const p = 10 ** Math.floor(Math.log10(v || 1)); return Math.ceil(v / p) * p || 10; };

// barras com uma marca opcional da média
function barras(t, itens) {
  if (itens.every((i) => i.v === null && !i.est)) return no(t.svg, "text", { x: t.L / 2, y: t.A / 2, "text-anchor": "middle" }, "Sem medição no período");
  const max = teto(Math.max(5, ...itens.map((i) => Math.max(i.v || 0, i.media || 0, i.est || 0))));
  const y = eixo(t, 0, max);
  const passo = (t.x1 - t.x0) / itens.length;
  const cabeValor = itens.every((i) => i.v === null || passo >= num(i.v, 0).length * 7 + 4);
  itens.forEach((i, k) => {
    const x = t.x0 + k * passo;
    const g = no(t.svg, "g", i.aoClicar ? { class: "clica" } : {});
    no(g, "rect", { x, y: t.y0, width: passo, height: t.y1 - t.y0, fill: "transparent" });
    if (i.est) no(g, "rect", { x: x + passo * 0.15, y: y(i.est), width: passo * 0.7, height: t.y1 - y(i.est), rx: 2, class: "barra estimada" });
    if (i.v !== null) no(g, "rect", { x: x + passo * 0.15, y: y(i.v), width: passo * 0.7, height: t.y1 - y(i.v), rx: 2, class: i.classe || "barra" });
    if (i.media !== null && i.media !== undefined) no(g, "line", { x1: x + passo * 0.08, x2: x + passo * 0.92, y1: y(i.media), y2: y(i.media), class: "media" });
    no(g, "title", {}, i.dica);
    if (i.rotulo) no(g, "text", { x: x + passo / 2, y: t.A - 6, "text-anchor": "middle" }, i.rotulo);
    if (i.topo && i.v !== null && cabeValor) no(g, "text", { x: x + passo / 2, y: y(i.v) - 4, "text-anchor": "middle", class: "valor" }, num(i.v, 0));
    if (i.aoClicar) g.onclick = i.aoClicar;
  });
}

function linhas(t, series, rotulos) {
  const todos = series.flatMap((s) => s.v).filter((v) => v !== null && v !== undefined);
  if (!todos.length) return no(t.svg, "text", { x: t.L / 2, y: t.A / 2, "text-anchor": "middle" }, "Sem medição no período");
  const min = Math.floor(Math.min(...todos) / 5) * 5, max = Math.ceil(Math.max(...todos) / 5) * 5 || 5;
  const y = eixo(t, min, max, Math.max(1, (max - min) / 5));
  const passo = (t.x1 - t.x0) / rotulos.length;
  const x = (k) => t.x0 + passo * (k + 0.5);
  series.forEach((s) => {
    let d = "", solto = true;
    s.v.forEach((v, k) => {
      if (v === null || v === undefined) { solto = true; return; }
      d += `${solto ? "M" : "L"}${x(k)} ${y(v)}`;
      solto = false;
      no(no(t.svg, "circle", { cx: x(k), cy: y(v), r: 2.5, class: s.classe }), "title", {}, `${s.nome}: ${num(v)}°`);
    });
    no(t.svg, "path", { d, class: "linha " + s.classe });
  });
  rotulos.forEach((r, k) => r && no(t.svg, "text", { x: x(k), y: t.A - 6, "text-anchor": "middle" }, r));
}

function indicadores(dias) {
  const total = Hist.diasDoPeriodo(filtro.ano, filtro.mes, fimCoberto());
  const r = Hist.resumo(dias, total);
  const extra = faltasDoPeriodo();
  // período sem nenhuma medição (depois do último arquivo): os cartões mostram a estimativa, identificada
  const soEstimativa = !estimado && !dias.some((d) => d[5] >= 20) && extra.length > 0; // poucas horas não contam como dia medido
  const base = soEstimativa ? extra : dias;
  const v = soEstimativa ? Hist.resumo(extra, total) : r;
  const sem = "sem medição";
  const maior = v.maiorChuva && v.maiorChuva.v > 0 ? v.maiorChuva : null;
  const cartoes = [
    ["Chuva no período", v.chuva === null ? sem : `${num(v.chuva)} mm`, `${v.diasChuva} dias com 1 mm ou mais`],
    ["Maior chuva em um dia", maior ? `${num(maior.v)} mm` : "–", maior ? data(maior.data) : ""],
    ["Maior temperatura", v.maisQuente ? `${num(v.maisQuente.v)}°` : sem, v.maisQuente ? data(v.maisQuente.data) : ""],
    ["Menor temperatura", v.maisFrio ? `${num(v.maisFrio.v)}°` : sem, v.maisFrio ? data(v.maisFrio.data) : ""],
    ["Média das máximas e mínimas", v.max === null ? sem : `${num(v.max)}° / ${v.min === null ? "–" : num(v.min) + "°"}`, ""],
    ["Maior tempo sem chuva", v.chuva === null ? "–" : `${Hist.maiorSeca(base)} dias`, "seguidos com menos de 1 mm"],
    estimado ? ["Origem", "estimativa", "não é medição"]
      : ["Dias com medição", `${r.cobertura}%`, r.cobertura < 80 ? "período incompleto: os totais ficam menores" : ""],
  ];
  if (soEstimativa) {
    cartoes.slice(0, 6).forEach((c) => { c[3] = " estimado"; });
    cartoes[6][2] = "laranja: estimativa, não medição";
  } else if (!estimado && extra.length) {
    cartoes[0][2] = `com os ${extra.length} dia(s) sem medição estimados: ${num(Hist.totalCompletado(dias, extra))} mm`;
  }
  $("indicadores").innerHTML = cartoes.map(([t, valor, s, classe = ""]) => `<div class="indicador${classe}"><span>${t}</span><b>${valor}</b><small>${s}</small></div>`).join("");
  return r;
}

// último dia com dado, medido ou estimado: é até onde o período pode ser cobrado
const fimCoberto = () => [FIM, ULTIMO].sort()[1];
const faltasDoPeriodo = () => FALTAS.filter((d) => d[0].startsWith(filtro.mes ? `${filtro.ano}-${filtro.mes}` : filtro.ano));

function graficos(dias) {
  const { ano, mes } = filtro;
  if (!mes) {
    $("tChuva").textContent = `Chuva por mês em ${ano} (mm)`;
    $("nChuva").textContent = "Traço: média histórica. Contorno laranja: total com os dias sem medição estimados. Toque num mês.";
    barras(tela("gChuva"), MESES.map((nome, k) => {
      const m = POR_MES[`${ano}-${String(k + 1).padStart(2, "0")}`];
      const media = Hist.mediaDoMes(POR_MES, k + 1, "chuva");
      const chave = `${ano}-${String(k + 1).padStart(2, "0")}`;
      const extra = estimado ? [] : FALTAS.filter((d) => d[0].startsWith(chave));
      const comEstimativa = extra.length ? Hist.totalCompletado(doAno(chave), extra) : 0;
      return { v: doAno(chave).some((d) => d[5] >= 20) ? m.chuva : null, est: comEstimativa, media, rotulo: nome, topo: true, classe: m && m.completo ? "barra" : "barra fraca",
        dica: `${nome}/${ano}: ${m && m.chuva !== null && doAno(chave).some((d) => d[5] >= 20) ? num(m.chuva) + " mm" : "sem medição"}${m && !m.completo ? " (incompleto)" : ""} · média ${media === null ? "–" : num(media) + " mm"}${comEstimativa ? ` · com estimativa dos dias que faltam: ${num(comEstimativa)} mm` : ""}`,
        aoClicar: () => escolher(ano, String(k + 1).padStart(2, "0")) };
    }));
    const valores = (campo) => MESES.map((_, k) => POR_MES[`${ano}-${String(k + 1).padStart(2, "0")}`]?.[campo] ?? null);
    const historico = (campo) => MESES.map((_, k) => Hist.mediaDoMes(POR_MES, k + 1, campo));
    $("tTemp").textContent = `Temperatura em ${ano} (°C)`;
    $("nTemp").textContent = "Vermelho: média das máximas. Azul: média das mínimas. Tracejado: média de todos os anos.";
    linhas(tela("gTemp"), [
      { nome: "Máxima média", v: valores("max"), classe: "quente" }, { nome: "Mínima média", v: valores("min"), classe: "frio" },
      { nome: "Máxima, todos os anos", v: historico("max"), classe: "quente ref" }, { nome: "Mínima, todos os anos", v: historico("min"), classe: "frio ref" },
    ], MESES);
  } else {
    const nome = `${MESES[mes - 1]}/${ano}`;
    const total = new Date(Date.UTC(+ano, +mes, 0)).getUTCDate();
    const porDia = Array.from({ length: total }, (_, k) => dias.find((d) => +d[0].slice(8) === k + 1));
    const rotulo = (k) => (k % 3 === 0 ? String(k + 1) : "");
    $("tChuva").textContent = `Chuva por dia em ${nome} (mm)`;
    $("nChuva").textContent = "Azul: medido. Contorno laranja: estimativa dos dias sem medição.";
    const extra = Array.from({ length: total }, (_, k) => FALTAS.find((d) => d[0] === `${ano}-${mes}-${String(k + 1).padStart(2, "0")}`));
    barras(tela("gChuva"), porDia.map((d, k) => ({ v: d ? d[1] : null, est: estimado ? 0 : extra[k]?.[1] || 0, rotulo: rotulo(k),
      dica: `${k + 1}/${mes}: ${d && d[1] !== null ? "medido " + num(d[1]) + " mm" : "sem medição"}${!estimado && extra[k] ? ` · estimativa ${num(extra[k][1] || 0)} mm` : ""}` })));
    $("tTemp").textContent = `Temperatura por dia em ${nome} (°C)`;
    $("nTemp").textContent = "Vermelho: máxima do dia. Azul: mínima do dia.";
    linhas(tela("gTemp"), [
      { nome: "Máxima", v: porDia.map((d) => d?.[2] ?? null), classe: "quente" },
      { nome: "Mínima", v: porDia.map((d) => d?.[3] ?? null), classe: "frio" },
      { nome: "Máxima estimada", v: porDia.map((d, k) => (d?.[2] != null ? null : extra[k]?.[2] ?? null)), classe: "quente ref est" },
      { nome: "Mínima estimada", v: porDia.map((d, k) => (d?.[3] != null ? null : extra[k]?.[3] ?? null)), classe: "frio ref est" },
    ], porDia.map((_, k) => rotulo(k)));
  }

  barras(tela("gAnos"), ANOS.map((a) => {
    const r = Hist.resumo(doAno(a), Hist.diasDoPeriodo(a, "", fimCoberto()));
    return { v: r.chuva, rotulo: "’" + a.slice(2), topo: true,
      classe: (r.cobertura < 80 ? "barra fraca" : "barra") + (a === ano ? " escolhida" : ""),
      dica: `${a}: ${r.chuva === null ? "sem medição" : num(r.chuva) + " mm"} · ${r.cobertura}% dos dias medidos`,
      aoClicar: () => escolher(a, "") };
  }));
  calor();
}

function calor() {
  const t = tela("gCalor");
  const larg = (t.L - 36) / 12, alt = (t.A - 18) / ANOS.length;
  const max = Math.max(1, ...Object.values(POR_MES).filter((m) => m.completo).map((m) => m.chuva));
  MESES.forEach((m, k) => no(t.svg, "text", { x: 36 + larg * (k + 0.5), y: 12, "text-anchor": "middle" }, m));
  ANOS.forEach((a, i) => {
    if ((ANOS.length - 1 - i) % Math.ceil(11 / alt) === 0) no(t.svg, "text", { x: 0, y: 18 + alt * i + alt / 2 + 4, class: alt < 13 ? "miudo" : "" }, a);
    MESES.forEach((nome, k) => {
      const mes = String(k + 1).padStart(2, "0");
      const m = POR_MES[`${a}-${mes}`];
      const ok = m && m.completo && m.chuva !== null;
      const marcado = a === filtro.ano && mes === filtro.mes;
      const r = no(t.svg, "rect", { x: 36 + larg * k + 1, y: 18 + alt * i + 1, width: larg - 2, height: Math.max(1, alt - 2), rx: 2,
        class: "clica celula" + (ok ? "" : " vazia") + (marcado ? " sel" : "") });
      if (ok) r.style.fillOpacity = 0.08 + 0.92 * Math.sqrt(m.chuva / max);
      no(r, "title", {}, `${nome}/${a}: ${ok ? num(m.chuva) + " mm" : "sem medição suficiente"}`);
      r.onclick = () => escolher(a, mes);
    });
  });
}

function escolher(ano, mes) {
  filtro.ano = ano;
  filtro.mes = mes;
  desenhar();
}

function desenhar() {
  const { ano, mes } = filtro;
  const dias = doAno(mes ? `${ano}-${mes}` : ano);
  $("ano").value = ano;
  document.querySelectorAll("#meses button").forEach((b) => b.setAttribute("aria-pressed", b.value === mes));
  const r = indicadores(dias);
  const periodo = mes ? `${MESES[mes - 1]} de ${ano}` : String(ano);
  const fimMes = mes ? new Date(Date.UTC(+ano, +mes, 0)).toISOString().slice(0, 10) : "";
  const aberto = mes && fimCoberto() < fimMes; // mês em andamento não se compara com a média do mês inteiro
  const media = mes && !aberto ? Hist.mediaDoMes(POR_MES, +mes, "chuva") : null;
  const extra = faltasDoPeriodo();
  const somaExtra = extra.reduce((a, d) => a + (d[1] || 0), 0);
  const semDia = !estimado && !dias.some((d) => d[5] >= 20); // nenhum dia inteiro medido no período
  $("fraseDia").textContent = semDia || r.chuva === null ? `${periodo}: nenhum dia completo medido na estação.${extra.length ? ` Estimativa: ${num(somaExtra)} mm, de ${data(extra[0][0])} a ${data(extra[extra.length - 1][0])}.` : ""}`
    : `${periodo}: ${estimado ? "chuva estimada de" : "choveu"} ${num(r.chuva)} mm${aberto ? ` até ${data(fimCoberto()).slice(0, 5)}` : ""}${media === null || r.cobertura < 80 ? "" : `, ${r.chuva >= media ? "acima" : "abaixo"} da média do mês (${num(media)} mm)`}.`;
  if (!semDia && !estimado && r.chuva !== null && r.cobertura < 80 && extra.length) {
    $("fraseDia").textContent = `${periodo}: ${num(r.chuva)} mm medidos, mas faltam dias. Com a estimativa deles: ${num(Hist.totalCompletado(dias, extra))} mm.`;
  }
  graficos(dias);
}

// banco do navegador: cada cidade é baixada uma vez
function banco(modo, acao) {
  return new Promise((ok) => {
    const abre = indexedDB.open("tempo-historico", 1);
    abre.onupgradeneeded = () => abre.result.createObjectStore("cidades");
    abre.onerror = () => ok(null);
    abre.onsuccess = () => {
      const req = acao(abre.result.transaction("cidades", modo).objectStore("cidades"));
      req.onsuccess = () => ok(req.result ?? null);
      req.onerror = () => ok(null);
    };
  });
}

async function baixar(m) {
  const fim = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const r = await fetch(`https://archive-api.open-meteo.com/v1/archive?${new URLSearchParams({
    latitude: m.lat, longitude: m.lon, timezone: "America/Sao_Paulo", start_date: "2008-01-01", end_date: fim,
    models: "era5_seamless", daily: "precipitation_sum,temperature_2m_max,temperature_2m_min" })}`);
  if (!r.ok) throw new Error(r.status === 429 ? "limite gratuito atingido: espere 1 minuto e escolha de novo (cerca de 20 cidades novas por dia)" : `erro ${r.status}`);
  const d = (await r.json()).daily;
  return d.time.map((t, k) => [t, d.precipitation_sum[k], d.temperature_2m_max[k], d.temperature_2m_min[k], null, 24])
    .filter((l) => l[1] !== null || l[2] !== null);
}

// últimos meses até ontem, para os dias que os arquivos ainda não cobrem
async function diasRecentes(chave, lat, lon) {
  if (recentes.has(chave)) return recentes.get(chave);
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?${new URLSearchParams({ latitude: lat, longitude: lon,
    timezone: "America/Sao_Paulo", past_days: 92, forecast_days: 1, models: "best_match",
    daily: "precipitation_sum,temperature_2m_max,temperature_2m_min" })}`);
  if (!r.ok) throw new Error(`erro ${r.status}`);
  const d = (await r.json()).daily;
  const linhas = d.time.slice(0, -1).map((t, k) => [t, d.precipitation_sum[k], d.temperature_2m_max[k], d.temperature_2m_min[k], null, 24]);
  recentes.set(chave, linhas);
  return linhas;
}

async function completar(local, meu) {
  const m = MUNICIPIOS.find((x) => x.cod === local);
  const ponto = m ? [m.lat, m.lon] : [-19.7358, -42.1372];
  let novos = [];
  try { novos = await diasRecentes(m ? local : "estacao", ...ponto); } catch { /* sem conexão: fica só o que há em arquivo */ }
  if (meu !== pedido) return;
  if (local === "estacao") {
    const base = new Map(ESTIMATIVAS.estacao.map((d) => [d[0], d]));
    novos.forEach((d) => d[1] !== null && base.set(d[0], d));
    FALTAS = Hist.faltantes(HISTORICO, [...base.values()].sort((a, b) => a[0].localeCompare(b[0])));
    FIM = FALTAS.length ? [FALTAS[FALTAS.length - 1][0], ULTIMO].sort()[1] : ULTIMO;
    desenhar();
  } else {
    const depois = novos.filter((d) => d[0] > ULTIMO && d[1] !== null);
    if (!depois.length) return;
    DADOS = [...DADOS, ...depois];
    ULTIMO = FIM = DADOS[DADOS.length - 1][0];
    montarPeriodos(local);
  }
}

async function linhasDe(local) {
  if (local === "estacao") return HISTORICO;
  if (ESTIMATIVAS[local === "estimativa-estacao" ? "estacao" : local]) return ESTIMATIVAS[local === "estimativa-estacao" ? "estacao" : local];
  const guardado = await banco("readonly", (b) => b.get(local));
  if (guardado && Date.now() - guardado.quando < VALIDADE) return guardado.linhas;
  try {
    const linhas = await baixar(MUNICIPIOS.find((m) => m.cod === local));
    await banco("readwrite", (b) => b.put({ quando: Date.now(), linhas }, local));
    return linhas;
  } catch (e) {
    if (guardado) return guardado.linhas;
    throw e;
  }
}

// quanto a estimativa difere da estação, nos meses completos das duas
function qualidade() {
  const m = Hist.porMes(HISTORICO), e = Hist.porMes(ESTIMATIVAS.estacao);
  const k = Object.keys(m).filter((c) => m[c].completo && e[c]?.completo);
  const media = (o) => num(k.reduce((a, c) => a + o[c].chuva, 0) / k.length, 0);
  return `Em Caratinga ela dá ${media(e)} mm de chuva por mês, contra ${media(m)} mm medidos.`;
}

let pedido = 0;
async function usar(local) {
  const meu = ++pedido;
  const nome = local === "estacao" ? "Estação de Caratinga"
    : local === "estimativa-estacao" ? "Ponto da estação de Caratinga" : MUNICIPIOS.find((m) => m.cod === local).nome;
  $("local").value = local;
  $("local").dispatchEvent(new Event("mostrar"));
  $("status").textContent = `${nome} · carregando…`;
  let linhas;
  try {
    linhas = await linhasDe(local);
  } catch (e) {
    if (meu !== pedido) return;
    DADOS = [];
    $("status").textContent = `${nome}: não foi possível buscar (${e.message === "Failed to fetch" ? "sem conexão" : e.message}).`;
    document.body.classList.add("vazio");
    $("fraseDia").textContent = "";
    return;
  }
  if (meu !== pedido) return; // o usuário já escolheu outra cidade
  document.body.classList.remove("vazio");
  DADOS = linhas;
  estimado = local !== "estacao";
  ULTIMO = DADOS[DADOS.length - 1][0];
  FALTAS = [];
  FIM = "";
  completar(local, meu);
  montarPeriodos(local);
}

function montarPeriodos(local) {
  const nome = local === "estacao" ? "Estação de Caratinga"
    : local === "estimativa-estacao" ? "Ponto da estação de Caratinga" : MUNICIPIOS.find((m) => m.cod === local).nome;
  ANOS = [...new Set(DADOS.map((d) => d[0].slice(0, 4)))];
  POR_MES = Hist.porMes(DADOS);
  if (!ANOS.includes(filtro.ano)) filtro.ano = ANOS[ANOS.length - 1];
  $("ano").replaceChildren(...[...ANOS].reverse().map((a) => new Option(a, a)));
  $("status").textContent = `${nome} · ${estimado ? "ESTIMATIVA, não é medição" : "medido"} · até ${data(ULTIMO)}`;
  $("rodape").textContent = estimado
    ? `Estimativa (ERA5; dias recentes pelo modelo de previsão). ${qualidade()} Cidades vizinhas podem ter números quase iguais.`
    : "Fonte: INMET, estação A554 de Caratinga, horário de Brasília. Laranja: estimativa (ERA5; nos últimos meses, o modelo de previsão).";
  desenhar();
}

$("local").add(new Option("Estação de Caratinga (medido)", "estacao"));
$("local").add(new Option("Ponto da estação (estimativa)", "estimativa-estacao"));
MUNICIPIOS.forEach((m) => $("local").add(new Option(m.nome, m.cod)));
["", ...MESES].forEach((nome, k) => {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = nome || "Ano todo";
  b.value = k ? String(k).padStart(2, "0") : "";
  b.onclick = () => DADOS.length && escolher(filtro.ano, b.value);
  $("meses").appendChild(b);
});
$("local").onchange = (e) => usar(e.target.value);
comBusca($("local"));
$("ano").onchange = (e) => escolher(e.target.value, filtro.mes);
let espera;
addEventListener("resize", () => { clearTimeout(espera); espera = setTimeout(() => DADOS.length && desenhar(), 150); });
const inicial = new URLSearchParams(location.search).get("cidade");
usar(MUNICIPIOS.some((m) => m.cod === inicial) ? inicial : "estacao");
