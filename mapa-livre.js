// mapa de verdade: arrasta, aproxima, troca o fundo e toca para ver a previsão. Abre sozinho ou dentro da aba Mapa
(function () {
  const SITE = location.protocol === "https:" ? "" : "https://slana635-hub.github.io/tempo-leste-mineiro/";
  const $ = (s) => document.querySelector(s);

  // o desenho do app volta para latitude e longitude pela reta que liga as sedes mais distantes
  const reta = (grau, px) => {
    const ord = [...MUNICIPIOS].sort((a, b) => a[grau] - b[grau]);
    const a = ord[0], b = ord[ord.length - 1];
    return (v) => a[grau] + ((v - a[px]) * (b[grau] - a[grau])) / (b[px] - a[px]);
  };
  const lon = reta("lon", "x"), lat = reta("lat", "y");
  const aneis = (m) => m.d.split("Z").filter(Boolean)
    .map((r) => r.slice(1).split("L").map((s) => { const [x, y] = s.split(" ").map(Number); return [lat(y), lon(x)]; }));

  const mapa = L.map("mapa", { zoomControl: false });
  L.control.zoom({ position: "topright" }).addTo(mapa);
  L.control.scale({ imperial: false, position: "topleft" }).addTo(mapa);
  const FUNDOS = {
    ruas: L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }),
    satelite: L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 18, attribution: "Imagens © Esri, Maxar, Earthstar Geographics" }),
    relevo: L.tileLayer("https://tile.opentopomap.org/{z}/{x}/{y}.png", { maxZoom: 17, attribution: "© OpenStreetMap, SRTM · OpenTopoMap (CC-BY-SA)" }),
  };

  const formas = MUNICIPIOS.map((m) => L.polygon(aneis(m), { weight: 1, color: "#ffffff", fillOpacity: 0 }).addTo(mapa));
  const tudo = L.featureGroup(formas).getBounds();
  mapa.fitBounds(tudo, { padding: [10, 10] });
  const pontos = L.layerGroup(DISTRITOS.map((d) => L.circleMarker([d.lat, d.lon], { radius: 6, weight: 2, color: "#fff", fillColor: "#17232e", fillOpacity: 1 })));
  // os distritos só aparecem de perto, para não cobrir o mapa
  const verPontos = () => (mapa.getZoom() >= 9 ? pontos.addTo(mapa) : pontos.remove());
  mapa.on("zoomend", () => { verPontos(); pintar(); }); // de perto a cor fica leve, para o fundo aparecer
  verPontos();

  let cidades = null, distritos = null, cor = "temp";
  const hora = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date()).slice(0, 13).replace(" ", "T") + ":00";
  function numeros(dados, n) {
    const s = dados?.series[n];
    const i = dados ? dados.horas.indexOf(hora()) : -1;
    if (!s || i < 0 || s.temp[i] === null) return null;
    const dia = i - (i % 24), horas = (l) => l.slice(dia, dia + 24).filter((v) => v !== null);
    return { temp: s.temp[i], sens: s.sens[i], chuva: Math.round(horas(s.chuva).reduce((a, b) => a + b, 0) * 10) / 10,
      max: Math.max(...horas(s.temp)), min: Math.min(...horas(s.temp)) };
  }
  const CORES = {
    temp: [[16, "#2b5c9e"], [20, "#4f9bd0"], [24, "#8fd0c4"], [28, "#f2e08a"], [32, "#f4ae4b"], [36, "#e0663a"], [99, "#a8232b"]],
    chuva: [[0.2, "#dfe6ec"], [1, "#c6e3f3"], [5, "#8cc4e6"], [15, "#4a9bd0"], [30, "#2169a8"], [999, "#10355f"]],
  };
  const corDe = (v) => CORES[cor].find(([ate]) => v < ate)[1];
  function pintar() {
    formas.forEach((f, n) => {
      const d = numeros(cidades, n);
      f.setStyle(cor === "nada" || !d ? { fillOpacity: 0, color: "#176ea7" } : { fillOpacity: mapa.getZoom() >= 11 ? 0.25 : 0.55, color: "#ffffff", fillColor: corDe(d[cor]) });
    });
    document.querySelectorAll("[data-cor]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.cor === cor));
  }

  const dentro = window.parent !== window;
  document.documentElement.classList.toggle("dentro", dentro);
  // dentro do app, o balão leva para a previsão completa do lugar
  const ver = (n) => (dentro ? `<br><button type="button" data-lugar="${n}">Ver previsão ›</button>` : "");
  mapa.on("popupopen", (e) => {
    const b = e.popup.getElement().querySelector("[data-lugar]");
    if (b) b.onclick = () => window.parent.postMessage({ lugar: Number(b.dataset.lugar) }, "*");
  });
  const balao = (nome, d, detalhe) => `<b>${nome}</b><br>${detalhe}` + (d
    ? `<span class="grande">${Math.round(d.temp)}°</span>sensação ${Math.round(d.sens)}° · máx ${Math.round(d.max)}° · mín ${Math.round(d.min)}°<br>chuva hoje: ${d.chuva.toLocaleString("pt-BR")} mm`
    : "sem previsão agora");
  formas.forEach((f, n) => f.bindPopup(() => balao(MUNICIPIOS[n].nome, numeros(cidades, n), "") + ver(n)));
  pontos.getLayers().forEach((p, k) => p.bindPopup(() =>
    balao(DISTRITOS[k].nome, numeros(distritos, k), `Distrito de ${MUNICIPIOS.find((m) => m.cod === DISTRITOS[k].mun).nome}<br>`) + ver(MUNICIPIOS.length + k)));

  function fundo(nome) {
    Object.values(FUNDOS).forEach((c) => c.remove());
    FUNDOS[nome].addTo(mapa);
    document.querySelectorAll("[data-fundo]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.fundo === nome));
  }
  document.querySelectorAll("[data-fundo]").forEach((b) => { b.onclick = () => fundo(b.dataset.fundo); });
  document.querySelectorAll("[data-cor]").forEach((b) => { b.onclick = () => { cor = b.dataset.cor; pintar(); }; });

  let voce = null;
  $("#aqui").onclick = () => {
    $("#aviso").textContent = "Procurando…";
    mapa.locate({ setView: true, maxZoom: 13 });
  };
  mapa.on("locationfound", (e) => {
    $("#aviso").textContent = "";
    voce?.remove();
    voce = L.circleMarker(e.latlng, { radius: 9, weight: 3, color: "#fff", fillColor: "#1a73e8", fillOpacity: 1, interactive: false }).addTo(mapa);
  });
  mapa.on("locationerror", () => { $("#aviso").textContent = "Não consegui a localização. Confira a permissão do navegador."; });

  fundo("ruas");
  pintar();
  const ler = (nome) => fetch(SITE + nome, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
  Promise.all([ler("previsao-icon_seamless.json"), ler("previsao-ecmwf_ifs025.json")]).then(([t, c]) => {
    cidades = { horas: t.horas, series: t.series.map((s, n) => Regras.combinar(s, c.series[n])) };
    $("#aviso").textContent = "";
    pintar();
  }).catch(() => { $("#aviso").textContent = "Não consegui ler a previsão."; });
  ler("previsao-distritos.json").then((d) => { distritos = d; }).catch(() => {});
})();
