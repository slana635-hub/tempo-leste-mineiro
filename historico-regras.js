// Contas do histórico. Cada dia: [data, chuva, tmax, tmin, umidade, horas com medição de chuva].
(function (global) {
  const HORAS_DIA = 20; // menos que isso, o dia não conta como medido
  const COMPLETO = 0.8; // fração de dias medidos para o mês entrar nas médias
  const arred = (v) => Math.round(v * 10) / 10;

  function extremo(dias, coluna, melhor) {
    let r = null;
    for (const d of dias) if (d[coluna] !== null && (!r || melhor(d[coluna], r.v))) r = { data: d[0], v: d[coluna] };
    return r;
  }
  const media = (v) => (v.length ? arred(v.reduce((a, b) => a + b, 0) / v.length) : null);
  const coluna = (dias, c) => dias.map((d) => d[c]).filter((v) => v !== null);

  function resumo(dias, totalDias) {
    const chuva = coluna(dias, 1);
    return {
      chuva: chuva.length ? arred(chuva.reduce((a, b) => a + b, 0)) : null,
      diasChuva: chuva.filter((v) => v >= 1).length,
      maiorChuva: extremo(dias, 1, (a, b) => a > b),
      maisQuente: extremo(dias, 2, (a, b) => a > b),
      maisFrio: extremo(dias, 3, (a, b) => a < b),
      max: media(coluna(dias, 2)),
      min: media(coluna(dias, 3)),
      cobertura: Math.round((100 * dias.filter((d) => d[5] >= HORAS_DIA).length) / totalDias),
    };
  }

  function diasDoPeriodo(ano, mes, ultimo) {
    const ini = new Date(Date.UTC(+ano, mes ? mes - 1 : 0, 1));
    let fim = new Date(Date.UTC(+ano, mes ? +mes : 12, 0));
    const limite = new Date(ultimo + "T00:00:00Z");
    if (fim > limite) fim = limite;
    return Math.max(1, Math.round((fim - ini) / 86400000) + 1);
  }

  // {"2020-06": {chuva, max, min, completo}}
  function porMes(dados) {
    const grupos = {};
    for (const d of dados) (grupos[d[0].slice(0, 7)] ||= []).push(d);
    const meses = {};
    for (const [chave, dias] of Object.entries(grupos)) {
      const [ano, mes] = chave.split("-");
      const total = new Date(Date.UTC(+ano, +mes, 0)).getUTCDate();
      const r = resumo(dias, total);
      meses[chave] = { chuva: r.chuva, max: r.max, min: r.min, completo: r.cobertura >= COMPLETO * 100 };
    }
    return meses;
  }

  function mediaDoMes(meses, mes, campo) {
    const sufixo = "-" + String(mes).padStart(2, "0");
    return media(Object.entries(meses)
      .filter(([k, m]) => k.endsWith(sufixo) && m.completo && m[campo] !== null)
      .map(([, m]) => m[campo]));
  }

  // maior número de dias seguidos, todos medidos, com menos de 1 mm
  function maiorSeca(dias) {
    let maior = 0, atual = 0, ontem = null;
    for (const d of dias) {
      const t = Date.parse(d[0]);
      const seco = d[1] !== null && d[1] < 1 && d[5] >= HORAS_DIA;
      atual = seco ? (ontem !== null && t - ontem === 86400000 ? atual + 1 : 1) : 0;
      ontem = seco ? t : null;
      maior = Math.max(maior, atual);
    }
    return maior;
  }

  // dias da estimativa que a estação não mediu (ou mediu poucas horas)
  function faltantes(medido, estimativa) {
    const ok = new Set(medido.filter((d) => d[5] >= HORAS_DIA && d[1] !== null).map((d) => d[0]));
    return estimativa.filter((d) => !ok.has(d[0]));
  }

  // medido nos dias completos + estimativa nos demais, sem contar o mesmo dia duas vezes
  function totalCompletado(medido, faltas) {
    const estimados = new Set(faltas.map((d) => d[0]));
    return arred([...medido.filter((d) => !estimados.has(d[0])), ...faltas].reduce((a, d) => a + (d[1] || 0), 0));
  }

  const Hist = { totalCompletado, faltantes, maiorSeca, resumo, diasDoPeriodo, porMes, mediaDoMes };
  if (typeof module !== "undefined") module.exports = Hist;
  else global.Hist = Hist;
})(this);
