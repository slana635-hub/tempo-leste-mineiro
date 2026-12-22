const NOMES = { best_match: "Automático", ecmwf_ifs025: "ECMWF (europeu)", gfs_seamless: "GFS (americano)", icon_seamless: "ICON (alemão)" };
const MES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const $ = (id) => document.getElementById(id);
const num = (v, c = 1) => v.toLocaleString("pt-BR", { maximumFractionDigits: c });
const data = (iso) => iso.split("-").reverse().join("/");
let antes = "1";

const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
const tabela = (id, cab, linhas) => {
  $(id).innerHTML = `<tr>${cab.map((c) => `<th>${c}</th>`).join("")}</tr>`
    + linhas.map((l) => `<tr>${l.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("");
};
const diasDe = () => Object.entries(COMPARACAO.antes[antes].dias);

function respostas() {
  const chuva = diasDe().filter(([, d]) => d[0] !== null);
  const avisou = chuva.filter(([, d]) => d[1] >= 1), calado = chuva.filter(([, d]) => d[1] < 1);
  const sim = avisou.filter(([, d]) => d[0] >= 1).length, seco = calado.filter(([, d]) => d[0] < 1).length;
  const temp = diasDe().filter(([, d]) => d[2] !== null);
  const media = (f) => temp.reduce((a, [, d]) => a + f(d), 0) / temp.length;
  const erro = media((d) => Math.abs(d[3] - d[2])), diferenca = media((d) => d[2] - d[3]);
  const antesTxt = antes === "1" ? "na véspera" : "3 dias antes";
  const cartoes = [
    [`Se avisou chuva ${antesTxt}`, `choveu ${pct(sim, avisou.length)} em cada 100 vezes`, `${sim} de ${avisou.length} avisos. Vale se prevenir, mas pode falhar.`],
    [`Se não avisou chuva ${antesTxt}`, `ficou seco ${pct(seco, calado.length)} em cada 100 vezes`, `${seco} de ${calado.length} dias. Pode confiar mais nesta.`],
    ["Temperatura máxima", `erra ${num(erro)}° em média`, diferenca > 0.3 ? `Costuma fazer ${num(diferenca)}° a mais que o previsto.` : diferenca < -0.3 ? `Costuma fazer ${num(-diferenca)}° a menos.` : "Sem tendência clara."],
  ];
  $("respostas").innerHTML = cartoes.map(([t, v, s]) => `<div class="indicador"><span>${t}</span><b>${v}</b><small>${s}</small></div>`).join("");
  $("fraseDia").textContent = seco / calado.length > 0.9
    ? "Quando diz que não chove, pode confiar. Quando avisa chuva, fique atento."
    : "Use a previsão como indicação, não como certeza.";
}

function faixas() {
  const todos = diasDe().map(([, d]) => d).filter((d) => d[0] !== null);
  const linhas = [["Menos de 1 mm", 0, 1], ["1 a 5 mm", 1, 5], ["5 a 15 mm", 5, 15], ["15 a 30 mm", 15, 30], ["30 mm ou mais", 30, Infinity]].map(([nome, de, ate]) => {
    const g = todos.filter((d) => d[1] >= de && d[1] < ate).map((d) => d[0]).sort((a, b) => a - b);
    if (!g.length) return [nome, "–", "–", "–"];
    return [`<b>${nome}</b>`, `${pct(g.filter((v) => v >= 1).length, g.length)}%`, `${num(g[Math.floor(g.length / 2)])} mm`, `${num(g[g.length - 1])} mm`];
  });
  tabela("tFaixas", ["Previu", "Choveu", "O mais comum", "O máximo"], linhas);
  const temporais = todos.filter((d) => d[0] >= 30);
  const subestimou = temporais.filter((d) => d[1] < d[0] / 2).length;
  $("nFaixas").textContent = `"O mais comum" é o valor do meio dos dias da faixa. Nos ${temporais.length} dias em que caíram 30 mm ou mais, a previsão deu menos da metade em ${subestimou}.`;
}

function tela(id) {
  const svg = $(id);
  svg.replaceChildren();
  // escondido numa aba não tem tamanho: desenha num provisório e refaz ao aparecer
  const r = svg.getBoundingClientRect(), L = r.width || 360, A = r.height || 240;
  svg.setAttribute("viewBox", `0 0 ${L} ${A}`);
  const no = (tipo, attrs, texto) => {
    const e = document.createElementNS("http://www.w3.org/2000/svg", tipo);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (texto !== undefined) e.textContent = texto;
    return svg.appendChild(e);
  };
  return { L, A, no };
}

function graficos() {
  const ano = $("ano").value, mes = $("mes").value;
  const total = new Date(Date.UTC(+ano, +mes, 0)).getUTCDate();
  const dias = COMPARACAO.antes[antes].dias;
  const lista = Array.from({ length: total }, (_, k) => dias[`${ano}-${mes}-${String(k + 1).padStart(2, "0")}`] || [null, null, null, null]);
  $("tDias").textContent = `Dia a dia em ${MES[mes - 1]} de ${ano}`;

  const c = tela("gChuva");
  const max = Math.ceil(Math.max(10, ...lista.flatMap((d) => [d[0] || 0, d[1] || 0])) / 10) * 10;
  const passo = (c.L - 40) / total;
  const y = (v) => c.A - 34 - (v / max) * (c.A - 42);
  for (let k = 0; k <= 2; k++) {
    c.no("line", { x1: 36, x2: c.L - 4, y1: y((max * k) / 2), y2: y((max * k) / 2), class: "grade" });
    c.no("text", { x: 30, y: y((max * k) / 2) + 4, "text-anchor": "end" }, `${(max * k) / 2}`);
  }
  lista.forEach((d, k) => {
    const x = 36 + k * passo;
    const dica = `${k + 1}/${mes}: ${d[0] === null ? "sem medição" : `choveu ${num(d[0])} mm, previsto ${num(d[1])} mm`}`;
    c.no("rect", { x, y: 0, width: passo, height: c.A, fill: "transparent" }).innerHTML = `<title>${dica}</title>`;
    if (d[0] !== null) {
      [[d[0], "barra", 0.08], [d[1], "barra atual", 0.52]].forEach(([v, classe, p]) =>
        c.no("rect", { x: x + passo * p, y: y(v), width: passo * 0.4, height: y(0) - y(v), class: classe }).innerHTML = `<title>${dica}</title>`);
      const marca = d[0] >= 1 && d[1] >= 1 ? ["✓", "bom"] : d[0] >= 1 ? ["✕", "ruim"] : d[1] >= 1 ? ["○", "falso"] : null;
      if (marca) c.no("text", { x: x + passo / 2, y: c.A - 17, "text-anchor": "middle", class: "marca " + marca[1] }, marca[0]);
    }
    if (k % 2 === 0) c.no("text", { x: x + passo / 2, y: c.A - 3, "text-anchor": "middle" }, k + 1);
  });
  if (lista.every((d) => d[0] === null)) {
    c.no("text", { x: c.L / 2, y: c.A / 2, "text-anchor": "middle" }, `Sem medição neste mês. A estação vai até ${data(COMPARACAO.fim)}.`);
  }

  const t = tela("gTemp");
  const valores = lista.flatMap((d) => [d[2], d[3]]).filter((v) => v !== null);
  if (!valores.length) return t.no("text", { x: t.L / 2, y: t.A / 2, "text-anchor": "middle" }, "Sem medição neste mês");
  const lo = Math.floor(Math.min(...valores) / 5) * 5, hi = Math.ceil(Math.max(...valores) / 5) * 5;
  const yt = (v) => t.A - 8 - ((v - lo) / (hi - lo || 1)) * (t.A - 18);
  [lo, hi].forEach((v) => {
    t.no("line", { x1: 36, x2: t.L - 4, y1: yt(v), y2: yt(v), class: "grade" });
    t.no("text", { x: 30, y: yt(v) + 4, "text-anchor": "end" }, `${v}°`);
  });
  [[2, "frio"], [3, "quente"]].forEach(([col, classe]) => {
    let d = "", solto = true;
    lista.forEach((v, k) => {
      if (v[col] === null) { solto = true; return; }
      d += `${solto ? "M" : "L"}${36 + (k + 0.5) * passo} ${yt(v[col])}`;
      solto = false;
    });
    t.no("path", { d, class: "linha " + classe });
  });
}

function modelos() {
  const m = COMPARACAO.antes[antes].modelos;
  tabela("tChuva", ["Modelo", "Dias de chuva que avisou", "Avisos que se confirmaram"],
    Object.entries(m).map(([id, v]) => [NOMES[id], `${v.chuva.avisou} de ${v.chuva.diasChuva} (${pct(v.chuva.avisou, v.chuva.diasChuva)}%)`,
      `${v.chuva.confirmados} de ${v.chuva.avisos} (${pct(v.chuva.confirmados, v.chuva.avisos)}%)`]));
  tabela("tTemp", ["Modelo", "Erro na máxima", "Erro na mínima"],
    Object.entries(m).map(([id, v]) => [NOMES[id], `${num(v.max.erro)}°`, `${num(v.min.erro)}°`]));
}

function desenhar() {
  document.querySelectorAll("#antes button").forEach((b) => b.setAttribute("aria-pressed", b.value === antes));
  const chaves = Object.keys(COMPARACAO.antes[antes].dias);
  $("status").textContent = `Comparado com a estação de Caratinga, de ${data(chaves[0])} a ${data(chaves[chaves.length - 1])}`;
  respostas();
  faixas();
  modelos();
  if (!$("principal").hidden) graficos();
}

const chaves = Object.keys(COMPARACAO.antes[1].dias);
const ultimo = chaves[chaves.length - 1];
[...new Set(chaves.map((k) => k.slice(0, 4)))].reverse().forEach((a) => $("ano").add(new Option(a, a)));
MES.forEach((n, k) => $("mes").add(new Option(n, String(k + 1).padStart(2, "0"))));
$("ano").value = ultimo.slice(0, 4);
// abre no último mês com chuva para mostrar
$("mes").value = ([...chaves].reverse().find((k) => k.slice(0, 4) === ultimo.slice(0, 4) && COMPARACAO.antes[1].dias[k][0] >= 10) || ultimo).slice(5, 7);
$("ano").onchange = $("mes").onchange = desenhar;
document.querySelectorAll("#antes button").forEach((b) => { b.onclick = () => { antes = b.value; desenhar(); }; });
$("modelos").onclick = () => {
  const mostrar = $("detalhes").hidden;
  $("detalhes").hidden = !mostrar;
  $("principal").hidden = mostrar;
  $("modelos").setAttribute("aria-pressed", mostrar);
  desenhar();
};
let espera;
addEventListener("resize", () => { clearTimeout(espera); espera = setTimeout(desenhar, 150); });
desenhar();
