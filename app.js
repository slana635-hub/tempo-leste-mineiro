// a previsão da região é buscada pelo GitHub (ferramentas/gerar_previsao.py). Quando ela passa de 1 hora,
// a página busca direto na Open-Meteo só o lugar que está na tela
const SITE = location.protocol === "https:" ? "" : "https://slana635-hub.github.io/tempo-leste-mineiro/";
const FUSO = "America/Sao_Paulo";
const CACHE = "tempo-leste-v5";
const MODELO_TEMP = "icon_seamless", MODELO_CHUVA = "ecmwf_ifs025"; // vencedores na estação de Caratinga
const MODELOS = [
  { id: "combinado", nome: "Melhor para a região" },
  { id: "best_match", nome: "Automático (recomendado)" },
  { id: "ecmwf_ifs025", nome: "ECMWF (europeu)" },
  { id: "gfs_seamless", nome: "GFS (americano)" },
  { id: "icon_seamless", nome: "ICON (alemão)" },
];
const VALIDADE = 10 * 60 * 1000; // de quanto em quanto tempo a página olha se há arquivo novo
const DIAS = 7;
const IDADE_MAXIMA = 60 * 60 * 1000; // depois disso o lugar na tela é buscado direto
const CORES = ["var(--verde)", "var(--amarelo)", "var(--vermelho)"];
const AZUIS = ["var(--c0)", "var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)"];
const IMBE = MUNICIPIOS.findIndex((m) => m.nome === "Imbé de Minas");

// municípios primeiro (os mesmos índices do mapa) e depois os distritos, cada um apontando para o seu município
const N = MUNICIPIOS.length;
const LUGARES = [...MUNICIPIOS, ...DISTRITOS.map((d) => ({ ...d, sede: MUNICIPIOS.findIndex((m) => m.cod === d.mun) }))];
const pai = (n) => (n < N ? n : LUGARES[n].sede);

const PERGUNTAS = [
  { id: "guarda", titulo: "Levo guarda-chuva?", regra: Regras.guardaChuva,
    legenda: ["não precisa", "talvez", "leve"],
    frase: (r) => `${["Não precisa", "Talvez: vale levar", "Leve o guarda-chuva"][r.nivel]} (${mm(r.mm)}, ${r.prob}% de chance)`,
    criterio: "Olha as 6 horas depois da hora escolhida. Leve: 2 mm ou 70% de chance. Talvez: 0,2 mm ou 40%." },
  { id: "roupa", titulo: "Dá para lavar roupa?", regra: Regras.roupa,
    legenda: ["pode lavar", "arriscado", "melhor não"],
    frase: (r) => r.tarde ? "Já é tarde para secar hoje: escolha outra hora ou dia"
      : `${["Pode lavar", "Arriscado", "Melhor não"][r.nivel]} (${mm(r.mm)}, ${r.prob}% de chance, umidade ${r.umid}%)`,
    criterio: "Olha da hora escolhida até as 18h. Melhor não: 1 mm ou 60% de chance. Arriscado: 0,2 mm, 35% ou umidade de 80%." },
  { id: "estrada", titulo: "A estrada de terra vai ficar ruim?", regra: Regras.estrada,
    legenda: ["deve estar boa", "atenção", "deve ficar ruim"],
    frase: (r) => `${["Deve estar boa", "Atenção ao barro", "Deve ficar ruim"][r.nivel]} (${mm(r.mm)} acumulados)`,
    criterio: "Soma a chuva das 48 horas antes e 12 depois. Ruim: 30 mm. Atenção: 10 mm. Não considera o tipo de solo nem a manutenção." },
  { id: "frio", titulo: "Vai esfriar à noite?", regra: Regras.frio,
    legenda: ["noite amena", "leve um agasalho", "noite fria"],
    frase: (r) => `${["Noite amena", "Leve um agasalho", "Noite fria"][r.nivel]} (mínima de ${Math.round(r.graus)}°)`,
    criterio: "Menor temperatura das 18h do dia escolhido às 6h do dia seguinte. Fria: 12° ou menos. Agasalho: até 16°." },
];

const ROCA = [
  { id: "cafe", titulo: "Dá para secar café no terreiro?", regra: Regras.cafe,
    legenda: ["pode estender", "fique de olho", "não estenda"],
    frase: (r) => r.tarde ? "Já é tarde para o terreiro hoje: escolha outra hora ou dia"
      : `${["Pode estender o café", "Estenda, mas fique de olho", "Melhor não estender"][r.nivel]} (${mm(r.mm)}, ${r.prob}% de chance, umidade ${r.umid}%)`,
    criterio: "Olha da hora escolhida até as 18h. Não estenda: 1 mm ou 50% de chance. Atenção: 0,2 mm, 30% ou umidade de 70%." },
  { id: "pulverizar", titulo: "Dá para pulverizar?", regra: Regras.pulverizar,
    legenda: ["condição boa", "com cuidado", "não pulverize"],
    frase: (r) => `${["Condição boa", "Com cuidado", "Não pulverize"][r.nivel]} (vento ${r.vento} km/h, ${r.graus}°, umidade ${r.umid}%, ${mm(r.mm)} em 6 h)`,
    criterio: "Vento, calor e umidade são os da hora escolhida. Não pulverize: vento acima de 15 km/h, ou 0,5 mm ou 60% de chance nas 6 horas seguintes. Cuidado: vento abaixo de 3 ou acima de 10, calor acima de 30°, umidade abaixo de 55% ou 35% de chance. É um guia geral: siga a bula e o agrônomo." },
  { id: "regar", titulo: "Preciso regar?", regra: Regras.regar,
    legenda: ["não precisa", "olhe a terra", "regue"],
    frase: (r) => `${["Não precisa regar", "Olhe a terra antes", "Vale regar"][r.nivel]} (${mm(r.mm)} nas 48 h antes e 24 h depois)`,
    criterio: "Soma a chuva prevista nas 48 horas antes e 24 depois. Não precisa: 10 mm. Olhe a terra: 3 mm. Não considera o tipo de planta." },
];

const ESCALA_TEMP = ["#2b5c9e", "#4f9bd0", "#8fd0c4", "#f2e08a", "#f4ae4b", "#e0663a", "#a8232b"];
const ESCALA_AGUA = ["var(--c0)", "#c6e3f3", "#8cc4e6", "#4a9bd0", "#2169a8", "#10355f"];
const ESCALA_MES = ["var(--c0)", "#c6e3f3", "#8cc4e6", "#4a9bd0", "#2169a8", "#3b3f9e", "#6b2a8c"];
const CAMADAS = [
  ["temp", "Temperatura", "°", ESCALA_TEMP, "Temperatura na hora escolhida."],
  ["sens", "Sensação", "°", ESCALA_TEMP, "Sensação térmica na hora escolhida."],
  ["chuva", "Chuva na hora", " mm"],
  ["acum", "Acumulada hoje", " mm", ESCALA_AGUA, "Soma da chuva desde a 0h de hoje até a hora escolhida. Aperte ▶ para ver acumular."],
  ["mes", "Acumulada no mês", " mm", ESCALA_MES, "Chuva do dia 1 do mês até a hora escolhida. É estimativa do modelo, não pluviômetro."],
  ["passada", "Acumulada em 48 h", " mm", ESCALA_AGUA, "Soma das 48 horas até a hora escolhida. É estimativa do modelo, não pluviômetro."],
  ["prob", "Chance de chuva", "%", ESCALA_AGUA, "Chance de chover dentro da hora escolhida."],
  ["umid", "Umidade", "%", ESCALA_AGUA, "Umidade do ar na hora escolhida."],
  ["vento", "Vento", " km/h", ["#e6efe8", "#bfe0c6", "#8fcba0", "#e8d06a", "#e89a4a", "#c8503f"], "Vento a 10 m de altura na hora escolhida."],
].map(([id, titulo, unidade, cores, criterio]) => {
  if (id === "chuva") {
    return { id, titulo: "Chuva na hora", regra: Regras.chuvaNaHora, cores: AZUIS, unidade,
      legenda: ["sem chuva", "fraca", "moderada", "forte", "muito forte"],
      valor: (r) => r.mm, frase: (r) => mm(r.mm), criterio: "Chuva prevista dentro da hora escolhida." };
  }
  const f = Regras.FAIXAS[id];
  return { id, titulo, cores, unidade, criterio, camada: true,
    regra: id === "mes"
      ? (s, i, n) => Regras.doMes(s, i, inicioHoje(), inicioDoMes(), mesDe(n))
      : (s, i) => Regras.camada(id, s, i, inicioHoje()),
    legenda: [`abaixo de ${f[0]}${unidade}`, ...f.map((v, n) => n < f.length - 1 ? `${v} a ${f[n + 1]}` : `${v}${unidade} ou mais`)],
    valor: (r) => r.valor, frase: (r) => `${numero(r.valor)}${unidade}` };
});
const ROTULOS = ["Governador Valadares", "Ipatinga", "Teófilo Otoni", "Caratinga", "Manhuaçu"]
  .map((n) => MUNICIPIOS.findIndex((m) => m.nome === n));
const GRUPOS = { mapa: CAMADAS, dia: PERGUNTAS, roca: ROCA };
const NOMES_GRUPO = { mapa: "Mapa", dia: "Dia a dia", roca: "Roça" };
const YR_IMBE = "https://www.yr.no/nn/v%C3%AArvarsel/dagleg-tabell/2-3461381/Brasil/Minas%20Gerais/Imb%C3%A9%20de%20Minas/Imb%C3%A9%20de%20Minas";

const $ = (id) => document.getElementById(id);
const estado = { pergunta: CAMADAS[0], modelo: "combinado", dia: 0, hora: agoraSP().hora, cidade: IMBE, dados: null, tocando: null, seguir: true, grupo: "mapa", aba: "horas", abertos: new Set() };
const porModelo = {};
const buscando = new Set();
const detalhes = new Map();
const formas = [];
const rotulos = [];
const nomes = [];
let rotuloImbe;

function numero(v) { return v.toLocaleString("pt-BR", { maximumFractionDigits: 1 }); }
function mm(v) { return `${numero(v)} mm`; }
let base = 0; // posição da 0h de hoje, recalculada a cada desenho
function inicioHoje() { return base; }
function agoraSP() {
  const p = new Intl.DateTimeFormat("sv-SE", { timeZone: FUSO, dateStyle: "short", timeStyle: "short" }).format(new Date());
  return { data: p.slice(0, 10), hora: Number(p.slice(11, 13)) };
}
function dataDoDia(d) {
  const x = new Date(agoraSP().data + "T12:00:00Z");
  x.setUTCDate(x.getUTCDate() + d);
  return x.toISOString().slice(0, 10);
}
function nomeDia(iso, curto = true) {
  if (iso === agoraSP().data) return "Hoje";
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: curto ? "short" : "long", day: "2-digit" })
    .format(new Date(iso + "T12:00:00Z"));
}
// posição, nas listas por hora, do dia e hora escolhidos (-1 se o dado guardado não cobre)
function indice() {
  if (!estado.dados) return -1;
  const i = estado.dados.horas.indexOf(dataDoDia(estado.dia) + "T00:00");
  return i < 0 ? -1 : i + estado.hora;
}

const lidos = new Map();
function publicado(nome) {
  const l = lidos.get(nome);
  if (l && Date.now() - l.em < VALIDADE) return l.dados;
  const dados = fetch(SITE + nome, { cache: "no-cache" }).then((r) => {
    if (!r.ok) throw new Error(r.status === 404 ? "previsão ainda não publicada" : `erro ${r.status}`);
    return r.json();
  });
  lidos.set(nome, { em: Date.now(), dados });
  dados.catch(() => lidos.delete(nome)); // tenta de novo na próxima
  return dados;
}

// enquanto o usuário não mexer no tempo, o mapa acompanha o relógio
function acompanharHora() {
  if (!estado.seguir) return;
  estado.dia = 0;
  estado.hora = agoraSP().hora;
}
function fixarTempo() { estado.seguir = false; }
function esquecerFalhas() {
  for (const [n, d] of detalhes) if (d === null) detalhes.delete(n);
}

function lerCache(modelo) {
  try {
    const c = JSON.parse(localStorage.getItem(`${CACHE}-${modelo}`));
    return c && c.series.length === MUNICIPIOS.length ? c : null;
  } catch { return null; }
}

function guardar(modelo, dados) {
  const salvar = () => localStorage.setItem(`${CACHE}-${modelo}`, JSON.stringify(dados));
  try { salvar(); } catch {
    MODELOS.forEach((m) => localStorage.removeItem(`${CACHE}-${m.id}`));
    try { salvar(); } catch { /* sem espaço: segue sem guardar */ }
  }
}

async function buscarModelo(modelo) {
  if (modelo === "combinado") {
    const [t, c] = await Promise.all([buscarModelo(MODELO_TEMP), buscarModelo(MODELO_CHUVA)]);
    return { quando: t.quando, lido: Date.now(), horas: t.horas, series: t.series.map((s, n) => Regras.combinar(s, c.series[n])) };
  }
  const d = await publicado(`previsao-${modelo}.json`);
  if (d.series.length !== MUNICIPIOS.length) throw new Error("resposta incompleta");
  return { ...d, lido: Date.now() };
}

// chuva do dia 1 até ontem; só é buscada quando a camada do mês é aberta
const modeloDaChuva = () => (estado.modelo === "combinado" ? MODELO_CHUVA : estado.modelo);
const inicioDoMes = () => estado.dados.horas.indexOf(dataDoDia(estado.dia).slice(0, 7) + "-01T00:00");
const somaMm = (l) => Math.round(l.reduce((a, b) => a + (b || 0), 0) * 10) / 10;
const ontem = () => dataDoDia(-1);
let doMes = null, buscandoMes = false;

// soma do dia 1 até ontem; na virada do dia, fica sem dado até o GitHub somar de novo
function chuvaDoMes() {
  if (doMes?.mesAte === ontem()) return doMes.mes?.[modeloDaChuva()] ?? null;
  if (!buscandoMes) {
    buscandoMes = true;
    publicado("previsao-detalhes.json").then((d) => {
      doMes = d;
      if (d.mesAte === ontem()) desenhar();
    }).catch(() => {}).finally(() => setTimeout(() => { buscandoMes = false; }, 60000));
  }
  return null;
}

async function carregar(forcar = false) {
  const modelo = estado.modelo;
  esquecerFalhas();
  acompanharHora();
  const guardado = porModelo[modelo] || lerCache(modelo);
  estado.dados = guardado || null;
  if (guardado) porModelo[modelo] = guardado;
  desenhar();
  if (forcar) lidos.clear();
  else if (guardado && Date.now() - guardado.lido < VALIDADE) return mostrarStatus();
  if (buscando.has(modelo)) return;
  buscando.add(modelo);
  $("status").textContent = "Buscando a previsão…";
  try {
    const dados = await buscarModelo(modelo);
    porModelo[modelo] = dados;
    guardar(modelo, dados);
    for (const [n, f] of frescos) if (f.quando < dados.quando) frescos.delete(n);
    detalhes.clear();
    if (estado.modelo !== modelo) return;
    estado.dados = dados;
    mostrarStatus();
    desenhar();
  } catch (e) {
    if (estado.modelo !== modelo) return;
    mostrarStatus(e.message === "Failed to fetch" ? "sem conexão" : e.message);
    desenhar();
  } finally {
    buscando.delete(modelo);
  }
}

function mostrarStatus(erro) {
  estado.erro = erro;
  const fresco = !erro && frescos.get(estado.cidade);
  const quando = estado.dados && new Date(fresco?.quando ?? estado.dados.quando)
    .toLocaleString("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  $("status").textContent = erro
    ? `Não foi possível atualizar (${erro}).${quando ? " Mostrando a previsão de " + quando + "." : ""}`
    : `Previsão ${fresco ? "de " + LUGARES[estado.cidade].nome + " " : ""}obtida em ${quando}`;
}

// a previsão própria do distrito vem num arquivo à parte, baixado só quando um distrito é escolhido
let doDistrito = null;
const alinhadas = new Map();
function serieDe(n) {
  const f = frescos.get(n);
  if (f) {
    const chave = `${n}|${f.quando}|${estado.modelo}|${estado.dados.horas[0]}`;
    if (!alinhadas.has(chave)) alinhadas.set(chave, Regras.alinhar(serieFresca(f, estado.modelo), f.horas, estado.dados.horas));
    return alinhadas.get(chave);
  }
  if (n < N) return estado.dados.series[n];
  const s = doDistrito?.series[n - N];
  if (!s) return estado.dados.series[pai(n)]; // enquanto não chega (ou se faltar), vale a sede, com aviso
  const chave = `${n}|${doDistrito.quando}|${estado.dados.horas[0]}`;
  if (!alinhadas.has(chave)) alinhadas.set(chave, Regras.alinhar(s, doDistrito.horas, estado.dados.horas));
  return alinhadas.get(chave);
}
// o lugar na tela, buscado direto: os quatro modelos num pedido só
const frescos = new Map();
const tentados = new Map(); // para não repetir o pedido a cada desenho quando falha
function serieFresca(f, modelo) {
  if (modelo !== "combinado") return f.series[modelo];
  return { ...f.series[MODELO_TEMP], ...Regras.combinar(f.series[MODELO_TEMP], f.series[MODELO_CHUVA]) };
}
async function atualizarLugar(n, forcar = false) {
  if (!estado.dados) return;
  const publicada = n < N ? estado.dados.quando : doDistrito?.quando ?? estado.dados.quando;
  const quando = frescos.get(n)?.quando ?? publicada;
  if (!forcar && Date.now() - quando < IDADE_MAXIMA) return;
  if (Date.now() - (tentados.get(n) || 0) < VALIDADE) return;
  tentados.set(n, Date.now());
  const m = LUGARES[n];
  const hora = "precipitation,precipitation_probability,temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,wind_direction_10m,is_day";
  const dia = "precipitation_sum,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset,weather_code";
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${m.lat}&longitude=${m.lon}&timezone=${FUSO}` +
      `&models=best_match,ecmwf_ifs025,gfs_seamless,icon_seamless&past_days=2&forecast_days=${DIAS + 1}&hourly=${hora}&daily=${dia}`);
    if (!r.ok) return;
    const f = Regras.doLugar(await r.json(), agoraSP().data, DIAS);
    if (!f) return;
    frescos.set(n, { ...f, quando: Date.now() });
    detalhes.delete(n);
    desenhar();
  } catch { /* sem internet ou cota esgotada: fica a previsão publicada */ }
}
const mesDe = (n) => {
  if (n < N) return chuvaDoMes()?.[n];
  return doDistrito?.mesAte === ontem() ? doDistrito.mes?.[n - N] : undefined;
};

const resposta = (n, i = indice()) =>
  estado.dados && i >= 0 ? estado.pergunta.regra(serieDe(n), i, n) : null;
const corDe = (r) => (r ? (estado.pergunta.cores || CORES)[r.nivel] : "var(--sem)");

function desenhar() {
  const p = estado.pergunta;
  const i = indice();
  base = estado.dados ? estado.dados.horas.indexOf(agoraSP().data + "T00:00") : 0;
  const conta = p.legenda.map(() => 0);
  let semDado = 0;
  MUNICIPIOS.forEach((m, n) => {
    const r = resposta(n, i);
    formas[n].style.fill = corDe(r);
    formas[n].firstChild.textContent = `${m.nome}: ${r ? p.frase(r) : "sem dado"}`;
    formas[n].classList.toggle("sel", n === pai(estado.cidade));
    r ? conta[r.nivel]++ : semDado++;
  });
  formas[pai(estado.cidade)].parentNode.appendChild(formas[pai(estado.cidade)]); // contorno por cima dos vizinhos
  const imbe = resposta(IMBE, i);
  $("resumo").textContent = `Imbé de Minas: ${imbe ? p.frase(imbe) : "sem dado"}`;
  ranking(p, i);
  const valorDe = (n) => {
    const r = resposta(n, i);
    return r && p.unidade ? `${numero(p.valor(r))}${p.unidade}` : "";
  };
  nomes.forEach((t, n) => t && escrever(t, MUNICIPIOS[n].nome, valorDe(n)));
  ROTULOS.forEach((n, k) => escrever(rotulos[k], MUNICIPIOS[n].nome.replace("Governador", "Gov."), valorDe(n)));
  escrever(rotuloImbe, "Imbé de Minas", valorDe(IMBE));
  ajustarRotulos();
  const outro = resposta(estado.cidade, i);
  $("escolhido").textContent = estado.cidade === IMBE ? "" : `${LUGARES[estado.cidade].nome}: ${outro ? p.frase(outro) : "sem dado"}`;
  $("agora").setAttribute("aria-pressed", estado.seguir);
  $("legenda").innerHTML = p.legenda
    .map((t, n) => `<span><i style="background:${(p.cores || CORES)[n]}"></i>${t} (${conta[n]})</span>`).join("")
    + (semDado ? `<span><i style="background:var(--sem)"></i>sem dado (${semDado})</span>` : "");
  $("criterio").textContent = p.criterio;
  $("origem").textContent = estado.modelo === "combinado"
    ? "Temperatura, sensação, umidade e vento do ICON; chuva do ECMWF, que avisa mais e também dá mais alarme falso." : "";
  const h = String(estado.hora).padStart(2, "0");
  $("rotuloHora").textContent = p.id === "chuva" || p.id === "prob" ? `${h}h–${String((estado.hora + 1) % 24).padStart(2, "0")}h` : `${h}h`;
  $("hora").value = estado.hora;
  document.querySelectorAll("#dias button").forEach((b, n) => {
    b.setAttribute("aria-pressed", n === estado.dia);
    b.textContent = nomeDia(dataDoDia(n));
  });
  $("fraseDia").textContent = fraseDoDia(i);
  // no celular, o que se toca no mapa aparece num cartão sobre ele
  const r = resposta(estado.cidade, i);
  $("cartaoMapa").innerHTML = `<span><b>${LUGARES[estado.cidade].nome}</b>${r ? estado.pergunta.frase(r) : "Sem dado para essa hora"}</span><em style="background:${corDe(r)}"></em><strong>Ver previsão ›</strong>`;
  desenharDetalhe();
}

// nas camadas, mostra onde o valor é maior e menor
function ranking(p, i) {
  const itens = p.unidade ? MUNICIPIOS.map((m, n) => [m.nome, resposta(n, i)])
    .filter(([, r]) => r).map(([nome, r]) => [nome, p.valor(r)]).sort((a, b) => b[1] - a[1]) : [];
  const linha = (l) => l.map(([nome, v]) => `${nome} ${numero(v)}${p.unidade}`).join(" · ");
  $("ranking").textContent = !itens.length ? ""
    : itens[0][1] === itens[itens.length - 1][1] ? `Toda a região: ${numero(itens[0][1])}${p.unidade}`
    : `Maiores: ${linha(itens.slice(0, 3))}  |  Menor: ${linha(itens.slice(-1))}`;
}

function fraseDoDia(i, hora = estado.hora) {
  const r = estado.dados && i >= 0 ? Regras.resumoDia(serieDe(estado.cidade), i) : null;
  if (!r) return "";
  const nome = LUGARES[estado.cidade].nome;
  const dia = estado.dia === 0 ? "hoje" : nomeDia(dataDoDia(estado.dia), false);
  const calor = r.max >= 32 ? "calor, " : "";
  let chuva = r.prob >= 40 ? `chance de pancada (${r.prob}%)`
    : r.total >= 0.1 ? `chuvisco possível (${mm(r.total)})` : "sem chuva prevista no resto do dia";
  if (r.chuva) {
    const { de, ate, mm: total } = r.chuva;
    const forca = total < 2 ? "chuva fraca" : total < 10 ? "chuva moderada" : "muita chuva";
    chuva = `${forca} entre ${de}h e ${ate}h (${mm(total)})`;
    if (de > hora) chuva += `; tempo seco até ${de}h`;
  }
  return `${nome}, ${dia}: ${calor}máxima de ${r.max}° e mínima de ${r.min}°, ${chuva}.`;
}

const celula = (c, t) => (c === null || t === null || c === undefined ? "–" : `${numero(c)} mm · ${Math.round(t)}°`);

// temperatura em linha e chuva em barras, hora a hora
function abaHoras(n, i) {
  if (i < 0) return "<p>Sem dado para essa hora.</p>";
  const s = serieDe(n);
  const horas = [...Array(24).keys()].map((k) => i + k).filter((k) => k + 1 < s.temp.length && s.temp[k] !== null);
  if (horas.length < 2) return "<p>Sem dado para essa hora.</p>";
  const temps = horas.map((k) => s.temp[k]);
  const min = Math.min(...temps), max = Math.max(...temps);
  const chuvas = horas.map((k) => s.chuva[k + 1] || 0);
  const teto = Math.max(4, ...chuvas);
  const x = (j) => 14 + j * (348 / 23);
  const y = (t) => 70 - ((t - min) / (max - min || 1)) * 46;
  const linha = temps.map((t, j) => `${j ? "L" : "M"}${x(j)} ${y(t)}`).join("");
  return `<svg class="curva" viewBox="0 0 376 150" role="img" aria-label="Temperatura e chuva nas próximas 24 horas">
    <path class="area" d="${linha}L${x(temps.length - 1)} 80L${x(0)} 80Z"/><path class="temp" d="${linha}"/>
    ${horas.map((k, j) => (j % 3 === 0 ? `<text x="${x(j)}" y="${y(temps[j]) - 7}">${Math.round(temps[j])}°</text><text class="eixo" x="${x(j)}" y="146">${estado.dados.horas[k].slice(11, 13)}h</text>` : "")).join("")}
    ${chuvas.map((c, j) => (c >= 0.1 ? `<rect x="${x(j) - 5}" y="${130 - (c / teto) * 40}" width="10" height="${(c / teto) * 40}" rx="2"><title>${mm(c)}</title></rect>` : "")).join("")}
    <line x1="8" x2="370" y1="130" y2="130"/></svg>
    <p class="nota">Linha: temperatura. Barras azuis: chuva por hora (total de ${mm(Math.round(chuvas.reduce((a, b) => a + b, 0) * 10) / 10)} em 24 h).</p>`;
}

// no modelo combinado, máxima e mínima vêm de um modelo e a chuva de outro
function diaDoModelo(d, k, campo) {
  if (d.distrito) return d.daily[campo][k]; // o distrito já vem com o "Melhor para a região"
  const fonte = campo === "precipitation_sum" ? MODELO_CHUVA : MODELO_TEMP;
  const v = estado.modelo === "best_match" ? d.daily[campo][k]
    : d.modelos.daily[`${campo}_${estado.modelo === "combinado" ? fonte : estado.modelo}`]?.[k];
  return v ?? d.daily[campo][k];
}

function abaDias(d) {
  const dia = d.daily;
  return `<table><tr><th>Dia</th><th></th><th>mín</th><th>máx</th><th>chuva</th><th>UV</th></tr>${dia.time.map((t, k) => {
    const c = diaDoModelo(d, k, "precipitation_sum");
    return `<tr><td>${nomeDia(t)}</td><td>${icone(dia.weather_code[k], true, 20)}</td><td>${Math.round(diaDoModelo(d, k, "temperature_2m_min"))}°</td><td><b>${Math.round(diaDoModelo(d, k, "temperature_2m_max"))}°</b></td><td>${mm(c)}</td><td>${Math.round(dia.uv_index_max[k])}</td></tr>`;
  }).join("")}</table><p class="nota">Máxima, mínima e chuva do modelo escolhido; ícone e UV do automático.</p>`;
}

const RUMOS = ["norte", "nordeste", "leste", "sudeste", "sul", "sudoeste", "oeste", "noroeste"];
const hhmm = (iso) => iso.slice(11, 16);

function chanceHoje(n, dia) {
  const p = (estado.dados && serieDe(n))?.prob.slice(inicioHoje() + 1, inicioHoje() + 25).filter((v) => v !== null);
  return p?.length ? Math.max(...p) : dia.precipitation_probability_max[0];
}

function quadroAgora(d, n) {
  const c = d.current, dia = d.daily;
  const itens = [
    ["Chance de chuva hoje", `${chanceHoje(n, dia)}%`],
    ["Umidade", `${c.relative_humidity_2m}%`],
    ["Vento", `${Math.round(c.wind_speed_10m)} km/h do ${RUMOS[Math.round(c.wind_direction_10m / 45) % 8]}`],
    ["Índice UV", `${Math.round(dia.uv_index_max[0])}${dia.uv_index_max[0] >= 8 ? " · muito alto" : ""}`],
    ["Nascer do sol", hhmm(dia.sunrise[0])],
    ["Pôr do sol", hhmm(dia.sunset[0])],
  ];
  if (d.mes !== null && estado.dados) {
    const s = serieDe(n);
    const hojeAte = s.chuva.slice(inicioHoje() + 1, inicioHoje() + agoraSP().hora + 1);
    const nomeMes = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, month: "long" }).format(new Date());
    itens.splice(1, 0, [`Chuva em ${nomeMes}`, mm(somaMm([d.mes, ...hojeAte]))]);
    itens.splice(itens.findIndex(([t]) => t === "Nascer do sol"), 2, ["Sol", `${hhmm(dia.sunrise[0])} – ${hhmm(dia.sunset[0])}`]);
  }
  return `<div class="atual">${icone(c.weather_code, c.is_day, 56)}<span class="agora">${Math.round(c.temperature_2m)}°</span>
    <span><b>${ceu(c.weather_code)}</b><br>sensação ${Math.round(c.apparent_temperature)}°<br><small>agora, modelo automático</small></span></div>
    <div class="itens">${itens.map(([t, v]) => `<div><span>${t}</span><b>${v}</b></div>`).join("")}</div>`;
}

// diz de onde é o número quando o lugar escolhido é um distrito
function avisoDistrito(d, n) {
  if (n < N) return "";
  const cidade = MUNICIPIOS[pai(n)].nome;
  return `<small class="distrito">Distrito de ${cidade}${d.distrito ? "" : " · mostrando a previsão da sede"}</small>`;
}

function abaModelos(d, n) {
  const comp = d.modelos.daily;
  const datas = comp.time.slice(0, 3);
  const linhas = MODELOS.slice(2).map((mo) => [mo.nome, datas.map((_, k) =>
    celula(comp[`precipitation_sum_${mo.id}`][k], comp[`temperature_2m_max_${mo.id}`][k]))]);
  if (d.yr) linhas.push(["Yr (Noruega) *", datas.map((t) => celula(d.yr[t]?.mm ?? null, d.yr[t]?.max ?? null))]);
  return `${n < N || d.fresco ? "" : `<p class="nota">Comparação da sede de ${MUNICIPIOS[pai(n)].nome}.</p>`}<table><tr><th>Chuva · máx</th>${datas.map((t) => `<th>${nomeDia(t)}</th>`).join("")}</tr>${linhas.map(([nome, c]) =>
    `<tr><td>${nome}</td>${c.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</table>
    <p class="nota">Quanto mais parecidos, mais confiável. ${d.yr ? "* Yr: hoje só conta as horas que faltam. Dados do MET Norway." : "O Yr não respondeu agora."}</p>
    ${n === IMBE ? `<p class="nota"><a href="${YR_IMBE}" target="_blank" rel="noopener">Abrir Imbé de Minas no Yr</a></p>` : ""}`;
}

async function yr(m) {
  try {
    const r = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${m.lat}&lon=${m.lon}`);
    return r.ok ? Regras.yrPorDia((await r.json()).properties.timeseries) : null;
  } catch { return null; }
}

// no celular, a cidade aparece como num aplicativo de tempo: agora, próximas horas, semana e detalhes
const noCelular = matchMedia("(max-width: 900px)");
noCelular.addEventListener("change", () => desenhar());

// as perguntas do "Dia a dia" e da "Roça", respondidas para a cidade, a partir de agora
const CARTOES = {
  guarda: ["Guarda-chuva", "M12 3a9 9 0 0 1 9 9H3a9 9 0 0 1 9-9zM12 12v6a2 2 0 0 0 4 0"],
  roupa: ["Lavar roupa", "M8 3l-5 4 3 4 2-1v11h8V10l2 1 3-4-5-4a4 4 0 0 1-8 0z"],
  estrada: ["Estrada de terra", "M8 3L4 21M16 3l4 18M12 4v3M12 11v3M12 18v3"],
  frio: ["Frio à noite", "M10 13V5a2 2 0 0 1 4 0v8a4 4 0 1 1-4 0zM12 9v7"],
  cafe: ["Secar café", "M12 3c4 0 7 4 7 9s-3 9-7 9-7-4-7-9 3-9 7-9zM12 3c-3 5 3 12 0 18"],
  pulverizar: ["Pulverizar", "M7 10h6v11H7zM8 10V6h4v4M12 6h3M18 4v0M19 7v0M18 10v0M21 5v0M21 9v0"],
  regar: ["Regar", "M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"],
};

function perguntasNoCelular(n, i) {
  return [...PERGUNTAS, ...ROCA].map((p) => {
    const r = p.regra(serieDe(n), i, n);
    const [nome, desenho] = CARTOES[p.id];
    const veredito = !r ? "Sem dado" : r.tarde ? "Já é tarde hoje" : p.legenda[r.nivel];
    const cor = r && !r.tarde ? CORES[r.nivel] : "var(--sem)";
    return `<details class="pergunta" data-id="${p.id}" style="--cor:${cor};view-transition-name:cartao-${p.id}"${estado.abertos.has(p.id) ? " open" : ""}>
      <summary><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${desenho}"/></svg></i>
        <span>${nome}<b>${veredito.charAt(0).toUpperCase() + veredito.slice(1)}</b></span></summary>
      ${r ? `<p>${p.frase(r)}</p>` : ""}<small>${p.criterio}</small></details>`;
  }).join("");
}

function cidadeNoCelular(d, n) {
  const c = d.current, s = serieDe(n);
  const i = inicioHoje() + agoraSP().hora;
  // só a parte da chuva: máxima e mínima já estão logo acima
  const chuvaHoje = fraseDoDia(i, agoraSP().hora).replace(/^.*mínima de -?\d+°, /, "");
  const frase = chuvaHoje.charAt(0).toUpperCase() + chuvaHoje.slice(1);
  const clima = !c.is_day ? "noite" : c.weather_code > 48 ? "chuvoso" : c.weather_code > 2 ? "nublado" : "limpo";
  const max = (k) => Math.round(diaDoModelo(d, k, "temperature_2m_max"));
  const min = (k) => Math.round(diaDoModelo(d, k, "temperature_2m_min"));
  const horas = d.proximas.ceu.map((codigo, k) => {
    const chuva = s.chuva[i + k + 1], chance = s.prob[i + k + 1], temp = s.temp[i + k];
    if (temp === null || temp === undefined) return "";
    return `<li><span>${k ? estado.dados.horas[i + k].slice(11, 13) + "h" : "Agora"}</span>${icone(codigo, d.proximas.dia[k], 28)}
      <b>${Math.round(temp)}°</b><small>${chuva >= 0.1 ? mm(chuva) : chance ? chance + "%" : "&nbsp;"}</small></li>`;
  }).join("");
  const dias = d.daily.time.map((_, k) => k);
  const fundo = Math.min(...dias.map(min)), topo = Math.max(...dias.map(max));
  const pos = (v) => ((v - fundo) / (topo - fundo || 1)) * 100;
  const semana = d.daily.time.map((t, k) => {
    const chuva = diaDoModelo(d, k, "precipitation_sum");
    return `<li><span>${nomeDia(t)}</span>${icone(d.daily.weather_code[k], true, 26)}<small>${chuva >= 0.1 ? mm(chuva) : ""}</small>
      <span class="grau">${min(k)}°</span><i><em style="left:${pos(min(k))}%;right:${100 - pos(max(k))}%"></em></i><b class="grau">${max(k)}°</b></li>`;
  }).join("");
  return `<section class="heroi ${clima}">
      <h2>${LUGARES[n].nome}</h2><p>${avisoDistrito(d, n)}${ceu(c.weather_code)}</p>
      <div class="heroi-temp">${icone(c.weather_code, c.is_day, 72)}<span>${Math.round(s.temp[i] ?? c.temperature_2m)}°</span></div>
      <p>Máx ${max(0)}° · Mín ${min(0)}° · sensação ${Math.round(s.sens[i] ?? c.apparent_temperature)}°</p>
      <p class="heroi-frase">${frase}</p>
      <p class="heroi-quando">Atualizado às ${new Date(frescos.get(n)?.quando ?? estado.dados.quando).toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" })}</p>
    </section>
    <section class="bloco"><h3>Próximas 24 horas</h3><ul class="faixa-horas">${horas}</ul></section>
    <section class="bloco"><h3>7 dias</h3><ul class="semana">${semana}</ul></section>
    <section class="bloco"><h3>Agora</h3>${quadroAgora(d, n)}</section>
    <section class="bloco"><h3>No seu dia e na roça</h3><div class="perguntas">${perguntasNoCelular(n, i)}</div></section>
    <details class="bloco"${estado.verModelos ? " open" : ""}><summary>Comparar os modelos</summary>${abaModelos(d, n)}</details>
    <p class="nota"><a href="historico.html?cidade=${MUNICIPIOS[pai(n)].cod}">Ver o histórico de ${MUNICIPIOS[pai(n)].nome}</a></p>`;
}

async function desenharDetalhe() {
  const n = estado.cidade;
  const m = LUGARES[n];
  const i = indice();
  const r = resposta(n, i);
  const d = detalhes.get(n);
  const pronto = d && d !== "buscando";
  if (!buscando.size && estado.dados) mostrarStatus(estado.erro);
  let html = `<h2>${m.nome}</h2>${pronto ? avisoDistrito(d, n) : ""}
    <div class="resposta" style="border-color:${corDe(r)}">${r ? estado.pergunta.frase(r) : "Sem dado para essa hora"}</div>`;
  if (pronto) html += quadroAgora(d, n);
  html += `<div class="abas">${[["horas", "24 horas"], ["dias", "7 dias"], ["modelos", "Modelos"]].map(([id, t]) =>
    `<button type="button" data-aba="${id}" aria-pressed="${estado.aba === id}">${t}</button>`).join("")}</div>`;
  if (estado.aba === "horas") html += abaHoras(n, i);
  else if (pronto) html += estado.aba === "dias" ? abaDias(d) : abaModelos(d, n);
  else html += `<p>${d === null ? "Detalhes indisponíveis agora." : "Buscando detalhes…"}</p>`;
  html += `<p class="nota"><a href="historico.html?cidade=${MUNICIPIOS[pai(n)].cod}">Ver o histórico de ${MUNICIPIOS[pai(n)].nome}</a></p>`;
  // no celular nunca aparece o quadro do computador: enquanto atualiza, fica o que já estava na tela
  if (noCelular.matches && !(pronto && estado.dados)) {
    const jaMostra = $("detalhe").dataset.cidade === String(n) && $("detalhe").querySelector(".heroi");
    if (!jaMostra) $("detalhe").innerHTML = `<p class="carregando">${d === null ? "Previsão indisponível agora." : "Carregando a previsão…"}</p>`;
  } else if (noCelular.matches) {
    $("detalhe").dataset.cidade = n;
    const rolado = $("detalhe").querySelector(".faixa-horas")?.scrollLeft || 0;
    $("detalhe").innerHTML = cidadeNoCelular(d, n);
    $("detalhe").querySelector(".faixa-horas").scrollLeft = rolado;
    $("detalhe").querySelector("details.bloco").ontoggle = (e) => { estado.verModelos = e.target.open; };
    $("detalhe").querySelectorAll(".pergunta").forEach((c) => {
      c.ontoggle = () => estado.abertos[c.open ? "add" : "delete"](c.dataset.id);
      // o navegador desliza os cartões de onde estavam para onde vão, em vez de saltarem
      c.querySelector("summary").onclick = (e) => {
        e.preventDefault();
        const trocar = () => { c.open = !c.open; };
        if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return trocar();
        document.startViewTransition(trocar);
      };
    });
  } else $("detalhe").innerHTML = html;
  $("cidade").value = n;
  $("cidade").dispatchEvent(new Event("mostrar"));

  if (detalhes.has(n)) return atualizarLugar(n);
  detalhes.set(n, "buscando");
  try {
    const c = pai(n); // o município: o do próprio lugar ou o do distrito
    const [det, auto, noruega, dist] = await Promise.all([publicado("previsao-detalhes.json"), publicado("previsao-best_match.json"),
      yr(MUNICIPIOS[c]), n < N ? null : publicado("previsao-distritos.json").catch(() => null)]);
    const agora = agoraSP();
    let d = Regras.detalhe(det, auto, c, agora, DIAS);
    if (!d) throw new Error("previsão velha demais");
    d.mes = agora.data.endsWith("-01") ? 0 : det.mesAte === ontem() ? det.mes?.[modeloDaChuva()]?.[c] ?? null : null;
    if (dist && dist.series.length === DISTRITOS.length) {
      doDistrito = dist;
      const proprio = Regras.detalheDistrito(d, dist.series[n - N], dist.horas, agora);
      if (proprio) d = { ...proprio, mes: agora.data.endsWith("-01") ? 0 : dist.mesAte === ontem() ? dist.mes?.[n - N] ?? null : null };
    }
    const f = frescos.get(n);
    if (f) {
      // mesmo quadro, montado com o que acabou de ser buscado no próprio ponto
      let novo = Regras.detalhe(f.det, { horas: f.horas, series: [f.series.best_match] }, 0, agora, DIAS);
      if (novo && n >= N) novo = Regras.detalheDistrito(novo, serieFresca(f, "combinado"), f.horas, agora) || novo;
      if (novo) d = { ...novo, mes: d.mes };
    }
    detalhes.set(n, { ...d, yr: noruega, fresco: !!f });
    atualizarLugar(n);
    if (n >= N && estado.cidade === n) return desenhar(); // mapa, frase e perguntas passam a usar o ponto do distrito
  } catch {
    detalhes.set(n, null); // tenta de novo na próxima atualização
  }
  if (estado.cidade === n) desenharDetalhe();
}

function parar() {
  clearInterval(estado.tocando);
  estado.tocando = null;
  $("play").textContent = "▶";
}

function avancar() {
  if (estado.hora < 23) estado.hora++;
  else if (estado.dia < DIAS - 1) { estado.hora = 0; estado.dia++; }
  else return parar();
  desenhar();
}

// zoom e arrasto do mapa
const INTEIRO = { x: 0, y: 0, w: MAPA.largura, h: MAPA.altura };
let visao = { ...INTEIRO };
let ultimoZoom = 0;
function verMapa(nova) {
  visao = nova;
  const svg = $("mapa");
  const z = INTEIRO.w / visao.w;
  svg.setAttribute("viewBox", `${visao.x} ${visao.y} ${visao.w} ${visao.h}`);
  svg.style.setProperty("--z", z);
  svg.style.touchAction = z > 1.01 ? "none" : "pan-y";
  svg.classList.toggle("perto", z >= 2);
  if (z !== ultimoZoom) { ultimoZoom = z; ajustarRotulos(); } // arrastar não muda o tamanho dos nomes
}

// quantas unidades do desenho valem 1 px na tela: letras e pontos ficam do mesmo tamanho em qualquer zoom
function ajustarRotulos() {
  const svg = $("mapa");
  const ctm = svg.getScreenCTM();
  if (!ctm || !ctm.a) return;
  const px = 1 / ctm.a;
  svg.style.setProperty("--px", `${px}px`);
  svg.querySelectorAll("circle").forEach((c) => c.setAttribute("r", (c.dataset.r || 3) * px));
  svg.querySelectorAll("text").forEach((t) => {
    const linhas = t.childElementCount > 1;
    t.setAttribute("y", t.dataset.centro
      ? +t.dataset.y + (linhas ? -3 : 5) * px
      : t.dataset.y - 9 * px - (linhas ? 15 * px : 0));
  });
  esconderSobrepostos();
}

// mostra os nomes por ordem de importância; o que bater em outro fica escondido
function esconderSobrepostos() {
  const svg = $("mapa");
  const ordem = [rotuloImbe, nomes[pai(estado.cidade)], ...rotulos, ...nomes].filter(Boolean);
  const perto = svg.classList.contains("perto");
  ordem.forEach((t) => t.classList.remove("oculto"));
  nomes.forEach((t, n) => t && t.classList.toggle("escolhido", n === pai(estado.cidade)));
  // primeiro lê todos os retângulos, depois muda as classes: evita recalcular a tela a cada nome
  const caixas = [...new Set(ordem)]
    .filter((t) => perto || !t.parentNode.classList.contains("nomes") || t === nomes[pai(estado.cidade)])
    .map((t) => [t, t.getBoundingClientRect()]);
  const usados = [];
  caixas.forEach(([t, c]) => {
    const bate = usados.some((u) => c.left < u.right + 4 && c.right > u.left - 4 && c.top < u.bottom + 2 && c.bottom > u.top - 2);
    if (bate) t.classList.add("oculto");
    else usados.push(c);
  });
}

// nome em cima e valor embaixo
function escrever(t, nome, valor) {
  t.replaceChildren(...[nome, valor].filter(Boolean).map((texto, k) => {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "tspan");
    s.setAttribute("x", t.getAttribute("x"));
    if (k) s.setAttribute("dy", "1.15em");
    s.textContent = texto;
    return s;
  }));
}
const noDesenho = (x, y) => new DOMPoint(x, y).matrixTransform($("mapa").getScreenCTM().inverse());
function aproximar(fator, x, y) {
  const p = x === undefined ? { x: visao.x + visao.w / 2, y: visao.y + visao.h / 2 } : noDesenho(x, y);
  verMapa(Regras.zoom(visao, INTEIRO, fator, p.x, p.y));
}

function ligarGestos() {
  const svg = $("mapa");
  const dedos = new Map();
  let arrastou = false, inicio = null;
  svg.addEventListener("wheel", (e) => { e.preventDefault(); aproximar(e.deltaY < 0 ? 1.25 : 0.8, e.clientX, e.clientY); }, { passive: false });
  svg.addEventListener("pointerdown", (e) => {
    dedos.set(e.pointerId, e);
    if (dedos.size === 1) { arrastou = false; inicio = { x: e.clientX, y: e.clientY }; }
  });
  const mover = (e) => {
    const antes = dedos.get(e.pointerId);
    if (!antes) return;
    const outro = [...dedos.values()].find((d) => d.pointerId !== e.pointerId);
    dedos.set(e.pointerId, e);
    if (outro) {
      const dist = (a) => Math.hypot(a.clientX - outro.clientX, a.clientY - outro.clientY);
      arrastou = true;
      return aproximar(dist(e) / (dist(antes) || 1), (e.clientX + outro.clientX) / 2, (e.clientY + outro.clientY) / 2);
    }
    if (Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > 5) arrastou = true;
    if (!arrastou) return;
    const a = noDesenho(antes.clientX, antes.clientY), b = noDesenho(e.clientX, e.clientY);
    const dentro = (v, max) => Math.min(max, Math.max(0, v));
    verMapa({ ...visao, x: dentro(visao.x - (b.x - a.x), INTEIRO.w - visao.w), y: dentro(visao.y - (b.y - a.y), INTEIRO.h - visao.h) });
  };
  addEventListener("pointermove", mover);
  ["pointerup", "pointercancel"].forEach((t) => addEventListener(t, (e) => { if (dedos.delete(e.pointerId) && arrastou) esconderSobrepostos(); }));
  // depois de arrastar, soltar não seleciona o município
  svg.addEventListener("click", (e) => { if (arrastou) e.stopPropagation(); }, true);
  $("mais").onclick = () => aproximar(1.5);
  $("menos").onclick = () => aproximar(1 / 1.5);
  $("inteiro").onclick = () => verMapa({ ...INTEIRO });
}

function botoesDoGrupo() {
  document.querySelectorAll("#grupos button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.grupo === estado.grupo));
  $("opcoes").replaceChildren(...GRUPOS[estado.grupo].map((p) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = p.titulo;
    b.setAttribute("aria-pressed", p === estado.pergunta);
    b.onclick = () => { estado.pergunta = p; botoesDoGrupo(); desenhar(); };
    return b;
  }));
}

function montar() {
  const svg = $("mapa");
  const no = (tipo, attrs) => {
    const e = document.createElementNS("http://www.w3.org/2000/svg", tipo);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  };
  verMapa({ ...INTEIRO });
  MUNICIPIOS.forEach((m, n) => {
    const p = no("path", { d: m.d });
    p.appendChild(no("title", {}));
    p.onclick = () => { esquecerFalhas(); escolheu = true; estado.cidade = n; desenhar(); };
    formas.push(svg.appendChild(p));
    $("cidade").add(new Option(m.nome, n));
  });
  const camada = svg.appendChild(no("g", {}));
  const sede = MUNICIPIOS[IMBE];
  const ponto = camada.appendChild(no("circle", { cx: sede.x, cy: sede.y, r: 5 }));
  ponto.dataset.r = 6;
  rotuloImbe = camada.appendChild(no("text", { x: sede.x, y: sede.y, class: "sede" }));
  rotuloImbe.dataset.y = sede.y;
  // os contornos precisam ficar sempre abaixo do marcador
  const contornos = svg.insertBefore(no("g", {}), camada);
  formas.forEach((p) => contornos.appendChild(p));

  // nomes de todos os municípios, visíveis só de perto
  const perto = svg.insertBefore(no("g", { class: "nomes" }), camada);
  MUNICIPIOS.forEach((m, n) => {
    if (n === IMBE || ROTULOS.includes(n)) return;
    nomes[n] = perto.appendChild(no("text", { x: m.cx, y: m.cy }));
    nomes[n].dataset.y = m.cy;
    nomes[n].dataset.centro = 1; // sem bolinha: o nome fica no meio do município
  });
  ligarGestos();
  ROTULOS.forEach((n) => {
    const m = MUNICIPIOS[n];
    camada.appendChild(no("circle", { cx: m.x, cy: m.y, r: 2.5 }));
    const t = camada.appendChild(no("text", { x: m.x, y: m.y, class: "menor" }));
    t.dataset.y = m.y;
    rotulos.push(t);
  });
  MODELOS.forEach((m) => $("modelo").add(new Option(m.nome, m.id)));
  $("modelo").onchange = (e) => { parar(); estado.modelo = e.target.value; detalhes.clear(); carregar(); };
  Object.keys(GRUPOS).forEach((g) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = NOMES_GRUPO[g];
    b.dataset.grupo = g;
    b.onclick = () => { estado.grupo = g; estado.pergunta = GRUPOS[g][0]; botoesDoGrupo(); desenhar(); };
    $("grupos").appendChild(b);
  });
  botoesDoGrupo();
  $("detalhe").onclick = (e) => {
    const aba = e.target.dataset?.aba;
    if (aba) { estado.aba = aba; desenharDetalhe(); }
  };
  for (let d = 0; d < DIAS; d++) {
    const b = document.createElement("button");
    b.type = "button";
    b.onclick = () => { parar(); fixarTempo(); estado.dia = d; desenhar(); };
    $("dias").appendChild(b);
  }
  $("hora").oninput = (e) => { parar(); fixarTempo(); estado.hora = Number(e.target.value); desenhar(); };
  $("play").onclick = () => {
    if (estado.tocando) return parar();
    fixarTempo();
    $("play").textContent = "❚❚";
    estado.tocando = setInterval(avancar, 500);
  };
  $("aqui").onclick = () => localizar(true);
  ligarMapaLivre();
  $("cartaoMapa").onclick = () => document.querySelector('.barra-celular [data-aba="0"]')?.click();
  $("cidade").onchange = (e) => { esquecerFalhas(); escolheu = true; estado.cidade = Number(e.target.value); desenhar(); };
  $("agora").onclick = () => { parar(); estado.seguir = true; acompanharHora(); desenhar(); carregar(); };
  $("atualizar").onclick = () => { tentados.clear(); carregar(true).then(() => atualizarLugar(estado.cidade, true)); };
  setInterval(() => { if (!document.hidden) { carregar(); desenhar(); } }, 60 * 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) carregar(); });
}

// o mapa de ruas e satélite é uma página à parte, carregada só quando é escolhida
function ligarMapaLivre() {
  let quadro = null;
  $("tipoMapa").onclick = (e) => {
    const tipo = e.target.dataset.tipo;
    if (!tipo) return;
    parar();
    if (tipo === "livre" && !quadro) {
      quadro = Object.assign(document.createElement("iframe"), { id: "livre", src: "mapa-livre.html", title: "Mapa livre", allow: "geolocation" });
      $("mapa").closest("section").appendChild(quadro);
    }
    document.body.classList.toggle("mapa-livre", tipo === "livre");
    $("tipoMapa").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.tipo === tipo));
  };
  addEventListener("message", (e) => {
    const n = e.data?.lugar;
    if (e.source !== quadro?.contentWindow || !LUGARES[n]) return;
    esquecerFalhas();
    escolheu = true;
    estado.cidade = n;
    desenhar();
    document.querySelector('.barra-celular [data-aba="0"]')?.click(); // no celular, vai para a tela Hoje
  });
}

// abre na cidade onde a pessoa está. A conta é feita aqui no aparelho: a localização não é enviada a lugar nenhum
let escolheu = false; // quem já escolheu uma cidade não é trocado quando a localização chega
function localizar(pedido) {
  const avisar = (t) => { $("localAviso").textContent = t; };
  if (!navigator.geolocation) return avisar(pedido ? "Este navegador não informa a localização." : "");
  if (pedido) avisar("Procurando…");
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    const n = Regras.municipioDe(coords.latitude, coords.longitude, MUNICIPIOS);
    if (n < 0) return avisar(`Você está fora do Leste Mineiro; mostrando ${LUGARES[estado.cidade].nome}.`);
    if (escolheu && !pedido) return;
    // o município sai do contorno; o distrito, pelo ponto mais perto (o IBGE não dá o limite aqui)
    const k = Regras.distritoPerto(coords.latitude, coords.longitude, MUNICIPIOS[n], DISTRITOS);
    avisar(k < 0 ? `Você está em ${MUNICIPIOS[n].nome}.` : `Você está perto de ${DISTRITOS[k].nome}, ${MUNICIPIOS[n].nome}.`);
    esquecerFalhas();
    estado.cidade = k < 0 ? n : N + k;
    desenhar();
  }, () => { if (pedido) avisar("Não consegui a localização. Confira a permissão do navegador."); },
  { timeout: 15000, maximumAge: 600000 });
}

montar();
LUGARES.slice(N).forEach((d, k) => $("cidade").add(new Option(`${d.nome} · ${MUNICIPIOS[d.sede].nome}`, N + k)));
comBusca($("cidade"));
new ResizeObserver(() => ajustarRotulos()).observe($("mapa"));
desenhar();
carregar();
localizar(false);
// o que as versões antigas guardaram só ocupa espaço
Object.keys(localStorage).filter((k) => /^tempo-leste-v[1-4]/.test(k)).forEach((k) => localStorage.removeItem(k));
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js");
