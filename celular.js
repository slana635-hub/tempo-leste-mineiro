// no celular: barra de navegação embaixo e um assunto por vez (no computador nada muda)
(function () {
  const um = (s) => [...document.querySelectorAll(s)];
  const cartoes = um("#principal > .cartao, main.painel:not(.comparar):not(.confianca) > .cartao");
  const abas = $1("#mapa")
    ? [["Hoje", um("main > aside")], ["Mapa", um("main > section, body > nav[aria-label='O que ver no mapa']")]]
    : $1("#gCalor")
      ? [["Resumo", um("#indicadores")], ...["Chuva", "Temp.", "Anos", "Meses"].map((nome, k) => [nome, [cartoes[k]]])]
      : [["Resumo", um("#respostas")], ["Dia a dia", [cartoes[0]]], ["Quanto cai", [cartoes[1]]]];
  function $1(s) { return document.querySelector(s); }

  const barra = document.createElement("div");
  barra.className = "abas-celular";
  barra.setAttribute("role", "group");
  barra.setAttribute("aria-label", "O que mostrar");
  const escolher = (n) => {
    abas.forEach(([, blocos], k) => blocos.forEach((b) => b.classList.toggle("fora-da-aba", k !== n)));
    [...barra.children].forEach((b, k) => b.setAttribute("aria-pressed", k === n));
    if ($1("#mapa")) document.body.classList.toggle("tela-mapa", n === 1);
  };
  abas.forEach(([nome], n) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = nome;
    // o gráfico escondido não tem tamanho: ao aparecer, a página desenha de novo
    b.onclick = () => { escolher(n); dispatchEvent(new Event("resize")); };
    barra.appendChild(b);
  });
  // na previsão, "Hoje" e "Mapa" ficam na barra de baixo; nas outras páginas as abas ficam acima do conteúdo
  const inicio = !!$1("#mapa");
  if (!inicio) $1("#indicadores, #respostas").before(barra);
  escolher(inicio && location.hash === "#mapa" ? 1 : 0);

  const ICONES = {
    hoje: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10M12 1v3M12 20v3M1 12h3M20 12h3M4 4l2 2M18 18l2 2M20 4l-2 2M6 18l-2 2",
    mapa: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15",
    historico: "M4 20V10M10 20V4M16 20v-7M22 20H2",
    confiar: "M12 2l8 3v6c0 5-3.500 9-8 11-4.500-2-8-6-8-11V5zM8 12l3 3 5-6",
  };
  const rodape = document.createElement("nav");
  rodape.className = "barra-celular";
  rodape.setAttribute("aria-label", "Seções");
  const aqui = location.pathname.split("/").pop() || "index.html";
  [["Hoje", "hoje", "index.html", 0], ["Mapa", "mapa", "index.html#mapa", 1],
    ["Histórico", "historico", "historico.html"], ["Confiança", "confiar", "comparar.html"]].forEach(([nome, icone, destino, aba]) => {
    const a = document.createElement("a");
    a.href = destino;
    a.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONES[icone]}"/></svg><span>${nome}</span>`;
    if (inicio && aba !== undefined) {
      a.dataset.aba = aba;
      a.onclick = (e) => {
        e.preventDefault();
        history.replaceState(null, "", destino);
        escolher(aba);
        marcar();
        scrollTo(0, 0);
        dispatchEvent(new Event("resize"));
      };
    } else if (destino === aqui) a.setAttribute("aria-current", "page");
    rodape.appendChild(a);
  });
  function marcar() {
    const atual = location.hash === "#mapa" ? "1" : "0";
    rodape.querySelectorAll("[data-aba]").forEach((a) => a.toggleAttribute("aria-current", a.dataset.aba === atual));
  }
  marcar();
  document.body.appendChild(rodape);
})();
