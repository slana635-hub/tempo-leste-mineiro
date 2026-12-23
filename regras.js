// Regras das perguntas do mapa. Os limites são um critério inicial: ajuste em LIMITES.
// s = {chuva, prob, temp, umid}: listas por hora. i = posição da hora escolhida.
// A chuva de cada posição é a que caiu na hora ANTERIOR a ela.
// nivel: 0 verde, 1 amarelo, 2 vermelho. null = sem dado.
(function (global) {
  const LIMITES = {
    guarda: { horas: 6, mm: [0.2, 2], prob: [40, 70] },
    roupa: { inicio: 7, fim: 18, mm: [0.2, 1], prob: [35, 60], umid: 80 },
    estrada: { antes: 48, depois: 12, mm: [10, 30] },
    frio: { de: 18, ate: 30, graus: [16, 12] },
    cafe: { inicio: 7, fim: 18, mm: [0.2, 1], prob: [30, 50], umid: 70 },
    pulverizar: { horas: 6, vento: [10, 15], parado: 3, prob: [35, 60], mm: 0.5, calor: 30, umid: 55 },
    regar: { antes: 48, depois: 24, mm: [3, 10] },
  };

  function fatia(lista, de, ate) {
    if (de < 0 || ate >= lista.length || ate < de) return null;
    const f = lista.slice(de, ate + 1);
    return f.some((v) => v === null || v === undefined) ? null : f;
  }
  const soma = (l) => Math.round(l.reduce((a, b) => a + b, 0) * 10) / 10;
  const faixa = (v, [atencao, evite]) => (v >= evite ? 2 : v >= atencao ? 1 : 0);

  function guardaChuva(s, i) {
    const L = LIMITES.guarda;
    const c = fatia(s.chuva, i + 1, i + L.horas);
    const p = fatia(s.prob, i + 1, i + L.horas);
    if (!c || !p) return null;
    const mm = soma(c);
    const prob = Math.max(...p);
    return { nivel: Math.max(faixa(mm, L.mm), faixa(prob, L.prob)), mm, prob };
  }

  // quem chama as regras manda também o número do município: os limites não podem vir por ele
  const roupa = (s, i) => secagem(s, i, LIMITES.roupa);
  function secagem(s, i, L) {
    const dia = i - (i % 24);
    const de = Math.max(i, dia + L.inicio);
    const fim = dia + L.fim;
    if (fim - de < 2) return { nivel: 2, tarde: true };
    const c = fatia(s.chuva, de + 1, fim);
    const p = fatia(s.prob, de + 1, fim);
    const u = fatia(s.umid, de + 1, fim);
    if (!c || !p || !u) return null;
    const mm = soma(c);
    const prob = Math.max(...p);
    const umid = Math.round(soma(u) / u.length);
    const nivel = Math.max(faixa(mm, L.mm), faixa(prob, L.prob), umid >= L.umid ? 1 : 0);
    return { nivel, mm, prob, umid };
  }

  function estrada(s, i) {
    const L = LIMITES.estrada;
    const c = fatia(s.chuva, i - L.antes + 1, i + L.depois);
    if (!c) return null;
    const mm = soma(c);
    return { nivel: faixa(mm, L.mm), mm };
  }

  function frio(s, i) {
    const L = LIMITES.frio;
    const dia = i - (i % 24);
    const t = fatia(s.temp, dia + L.de, dia + L.ate);
    if (!t) return null;
    const graus = Math.min(...t);
    const [leve, forte] = L.graus;
    return { nivel: graus <= forte ? 2 : graus <= leve ? 1 : 0, graus };
  }

  function chuvaNaHora(s, i) {
    const c = fatia(s.chuva, i + 1, i + 1);
    if (!c) return null;
    const mm = c[0];
    return { nivel: mm < 0.1 ? 0 : mm < 1 ? 1 : mm < 4 ? 2 : mm < 10 ? 3 : 4, mm };
  }

  // mesma janela de sol da roupa, com os limites do terreiro
  function cafe(s, i) {
    return secagem(s, i, LIMITES.cafe);
  }

  function pulverizar(s, i) {
    const L = LIMITES.pulverizar;
    const c = fatia(s.chuva, i + 1, i + L.horas);
    const p = fatia(s.prob, i + 1, i + L.horas);
    const agora = [s.vento, s.temp, s.umid].map((l) => l && fatia(l, i, i));
    if (!c || !p || agora.includes(null) || agora.includes(undefined)) return null;
    const [vento, graus, umid] = agora.map((f) => f[0]);
    const mm = soma(c);
    const prob = Math.max(...p);
    const nivel = Math.max(
      faixa(prob, L.prob),
      mm >= L.mm ? 2 : mm > 0 ? 1 : 0,
      vento > L.vento[1] ? 2 : vento > L.vento[0] ? 1 : 0,
      graus > L.calor || umid < L.umid || vento < L.parado ? 1 : 0,
    );
    return { nivel, mm, prob, vento: Math.round(vento), graus: Math.round(graus), umid };
  }

  function regar(s, i) {
    const L = LIMITES.regar;
    const c = fatia(s.chuva, i - L.antes + 1, i + L.depois);
    if (!c) return null;
    const mm = soma(c);
    return { nivel: 2 - faixa(mm, L.mm), mm };
  }

  // máxima do dia e o que ainda falta chover a partir da hora escolhida
  function resumoDia(s, i) {
    const dia = i - (i % 24);
    const t = fatia(s.temp, dia, dia + 23);
    const c = fatia(s.chuva, i + 1, dia + 24);
    if (!t || !c) return null;
    const horas = c.map((mm, k) => ({ mm, h: (i % 24) + k })).filter((x) => x.mm >= 0.2);
    const chuva = horas.length
      ? { de: horas[0].h, ate: horas[horas.length - 1].h + 1, mm: soma(horas.map((x) => x.mm)) }
      : null;
    const p = fatia(s.prob, i + 1, dia + 24);
    return { max: Math.round(Math.max(...t)), min: Math.round(Math.min(...t)), chuva,
      total: soma(c), prob: p ? Math.max(...p) : null };
  }

  // camadas do mapa: cada faixa começa no número indicado
  const FAIXAS = {
    temp: [16, 20, 24, 28, 32, 36],
    sens: [16, 20, 24, 28, 32, 36],
    prob: [10, 30, 50, 70, 85],
    acum: [1, 5, 15, 30, 60],
    passada: [1, 5, 15, 30, 60],
    mes: [1, 25, 50, 100, 200, 300],
    umid: [30, 45, 60, 75, 90],
    vento: [5, 10, 15, 25, 40],
  };

  // inicioHoje = posição da 0h de hoje nas listas
  function camada(id, s, i, inicioHoje) {
    let f;
    if (id === "acum") f = i <= inicioHoje ? [0] : fatia(s.chuva, inicioHoje + 1, i);
    else if (id === "passada") f = fatia(s.chuva, i - 47, i);
    else if (id === "prob") f = fatia(s.prob, i + 1, i + 1);
    else f = s[id] ? fatia(s[id], i, i) : null;
    if (!f) return null;
    const valor = soma(f);
    return { nivel: FAIXAS[id].filter((v) => valor >= v).length, valor };
  }

  // série do Yr (MET Norway) agrupada por dia no horário de São Paulo (UTC-3)
  function yrPorDia(serie) {
    const dias = {};
    for (const { time, data } of serie) {
      const data_ = new Date(Date.parse(time) - 3 * 3600000).toISOString().slice(0, 10);
      const bloco = data.next_1_hours || data.next_6_hours;
      const d = (dias[data_] ||= { mm: 0, max: -99 });
      d.mm = soma([d.mm, bloco ? bloco.details.precipitation_amount : 0]);
      d.max = Math.max(d.max, data.instant.details.air_temperature);
    }
    return dias;
  }

  // temperatura, sensação, umidade e vento de um modelo; chuva e chance de outro
  function combinar(temp, chuva) {
    const reserva = (campo) => temp[campo].map((v, i) => v ?? chuva[campo][i]);
    return { temp: reserva("temp"), sens: reserva("sens"), umid: reserva("umid"), vento: reserva("vento"),
      chuva: chuva.chuva, prob: chuva.prob };
  }

  // novo recorte do mapa: aproxima em volta do ponto (px, py), entre 1x e 8x, sem sair do desenho
  function zoom(atual, base, fator, px, py) {
    const w = Math.min(base.w, Math.max(base.w / 8, atual.w / fator));
    const f = w / atual.w;
    const h = atual.h * f;
    const dentro = (v, min, max) => Math.min(max, Math.max(min, v));
    return { x: dentro(px - (px - atual.x) * f, base.x, base.x + base.w - w),
      y: dentro(py - (py - atual.y) * f, base.y, base.y + base.h - h), w, h };
  }

  // anterior = chuva do dia 1 até ontem; inicioMes = 0h do dia 1 do mês escolhido
  function doMes(s, i, inicioHoje, inicioMes, anterior) {
    const virou = inicioMes > inicioHoje;
    if (!virou && (anterior === null || anterior === undefined)) return null;
    const de = virou ? inicioMes : inicioHoje;
    const f = i <= de ? [0] : fatia(s.chuva, de + 1, i);
    if (!f) return null;
    const valor = soma([virou ? 0 : anterior, ...f]);
    return { nivel: FAIXAS.mes.filter((v) => valor >= v).length, valor };
  }

  // em que município está o ponto: converte para o desenho do mapa e testa o contorno. -1 = fora da região
  function municipioDe(lat, lon, lista) {
    // a escala do desenho sai das próprias sedes, usando o par mais distante para errar menos
    const reta = (grau, px) => {
      const ord = [...lista].sort((a, b) => a[grau] - b[grau]);
      const a = ord[0], b = ord[ord.length - 1];
      return (v) => a[px] + ((v - a[grau]) * (b[px] - a[px])) / (b[grau] - a[grau]);
    };
    const x = reta("lon", "x")(lon), y = reta("lat", "y")(lat);
    const aneis = lista.map((m) => m.d.split("Z").filter(Boolean)
      .map((anel) => anel.slice(1).split("L").map((s) => s.split(" ").map(Number))));
    const dentro = aneis.findIndex((contorno) => contorno.reduce((achou, p) => {
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [a, b] = p[i], [c, d] = p[j];
        if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) achou = !achou;
      }
      return achou;
    }, false));
    if (dentro >= 0) return dentro;
    // o contorno é simplificado: quem está colado na divisa ainda conta
    const perto = (contorno) => contorno.some((p) => p.some(([a, b], i) => {
      const [c, d] = p[(i + 1) % p.length];
      const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1)));
      return Math.hypot(a + t * (c - a) - x, b + t * (d - b) - y) < 0.5;
    }));
    return aneis.findIndex(perto);
  }

  // o quadro de uma cidade a partir dos arquivos prontos. "Agora" é a hora atual da previsão, não a hora da busca
  function detalhe(det, auto, n, agora, dias) {
    const k = det.dias.indexOf(agora.data);
    const i = auto.horas.indexOf(`${agora.data}T${String(agora.hora).padStart(2, "0")}:00`);
    if (k < 0 || i < 0) return null;
    const s = auto.series[n];
    const recortar = (o) => Object.fromEntries(Object.entries(o).map(([c, v]) => [c, v.slice(k, k + dias)]));
    const time = det.dias.slice(k, k + dias);
    return {
      current: { temperature_2m: s.temp[i], apparent_temperature: s.sens[i], relative_humidity_2m: s.umid[i],
        wind_speed_10m: s.vento[i], wind_direction_10m: s.dir[i], weather_code: s.ceu[i], is_day: s.dia[i] },
      daily: { time, ...recortar(det.daily[n]) },
      modelos: { daily: { time, ...recortar(det.modelos[n]) } },
      proximas: { ceu: s.ceu.slice(i, i + 24), dia: s.dia.slice(i, i + 24) },
    };
  }

  // a série do distrito pode ter sido buscada em outro horário: casa pela hora
  function alinhar(serie, de, para) {
    const onde = new Map(de.map((h, i) => [h, i]));
    return Object.fromEntries(Object.entries(serie).map(([c, v]) => [c, para.map((h) => v[onde.get(h)] ?? null)]));
  }

  // o quadro do distrito parte do da sede (UV, sol e ícone do dia) e troca o que é do próprio ponto
  function detalheDistrito(base, s, horas, agora) {
    const i = horas.indexOf(`${agora.data}T${String(agora.hora).padStart(2, "0")}:00`);
    if (i < 0 || s.temp[i] === null) return null;
    const doDia = (campo, k, conta) => {
      const v = s[campo].filter((x, j) => x !== null && horas[j].startsWith(base.daily.time[k]));
      return v.length ? conta(v) : base.daily[
        { temp: "temperature_2m_max", chuva: "precipitation_sum", prob: "precipitation_probability_max" }[campo]][k];
    };
    const por = (campo, conta) => base.daily.time.map((_, k) => doDia(campo, k, conta));
    return {
      ...base, distrito: true,
      current: { temperature_2m: s.temp[i], apparent_temperature: s.sens[i], relative_humidity_2m: s.umid[i],
        wind_speed_10m: s.vento[i], wind_direction_10m: s.dir[i], weather_code: s.ceu[i], is_day: s.dia[i] },
      daily: { ...base.daily,
        temperature_2m_max: por("temp", (v) => Math.max(...v)), temperature_2m_min: por("temp", (v) => Math.min(...v)),
        precipitation_sum: por("chuva", (v) => Math.round(v.reduce((a, b) => a + b, 0) * 10) / 10),
        precipitation_probability_max: por("prob", (v) => Math.max(...v)) },
      proximas: { ceu: s.ceu.slice(i, i + 24), dia: s.dia.slice(i, i + 24) },
    };
  }

  // dentro do município, o ponto mais perto: a sede (-1) ou um dos distritos dele
  function distritoPerto(lat, lon, sede, distritos) {
    const longe = (p) => Math.hypot(p.lat - lat, (p.lon - lon) * Math.cos((lat * Math.PI) / 180));
    let melhor = -1, menor = longe(sede);
    distritos.forEach((d, k) => {
      if (d.mun === sede.cod && longe(d) < menor) { melhor = k; menor = longe(d); }
    });
    return melhor;
  }

  // resposta da Open-Meteo para um lugar só, com os quatro modelos juntos, no formato dos arquivos publicados
  function doLugar(r, hoje, dias) {
    const HORA = { chuva: "precipitation", prob: "precipitation_probability", temp: "temperature_2m", sens: "apparent_temperature",
      umid: "relative_humidity_2m", vento: "wind_speed_10m", ceu: "weather_code", dir: "wind_direction_10m", dia: "is_day" };
    const COMPARA = ["precipitation_sum", "temperature_2m_max", "temperature_2m_min"];
    const DIARIO = [...COMPARA, "precipitation_probability_max", "uv_index_max", "sunrise", "sunset", "weather_code"];
    const MODELOS = ["best_match", "ecmwf_ifs025", "gfs_seamless", "icon_seamless"];
    const k = r?.daily?.time?.indexOf(hoje) ?? -1;
    if (k < 0 || !MODELOS.every((m) => r.hourly[`temperature_2m_${m}`] && r.daily[`temperature_2m_max_${m}`])) return null;
    const corte = (campo, m) => r.daily[`${campo}_${m}`].slice(k, k + dias);
    return {
      horas: r.hourly.time,
      series: Object.fromEntries(MODELOS.map((m) => [m,
        Object.fromEntries(Object.entries(HORA).map(([c, v]) => [c, r.hourly[`${v}_${m}`]]))])),
      det: {
        dias: r.daily.time.slice(k, k + dias),
        daily: [Object.fromEntries(DIARIO.map((c) => [c, corte(c, "best_match")]))],
        modelos: [Object.fromEntries(MODELOS.slice(1).flatMap((m) => COMPARA.map((c) => [`${c}_${m}`, corte(c, m)])))],
      },
    };
  }

  const Regras = { doLugar, alinhar, detalheDistrito, distritoPerto, detalhe, municipioDe, doMes, combinar, zoom, yrPorDia, LIMITES, FAIXAS, camada, guardaChuva, roupa, estrada, frio, chuvaNaHora, cafe, pulverizar, regar, resumoDia };
  if (typeof module !== "undefined") module.exports = Regras;
  else global.Regras = Regras;
})(this);
