// no celular, um assunto por vez: abas no lugar de tudo empilhado (no computador nada muda)
(function () {
  const um = (s) => [...document.querySelectorAll(s)];
  const cartoes = um("#principal > .cartao, main.painel:not(.comparar):not(.confianca) > .cartao");
  const abas = $1("#mapa")
    ? [["Minha cidade", um("main > aside")], ["Região", um("main > section, body > nav[aria-label='O que ver no mapa']")]]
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
  };
  abas.forEach(([nome], n) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = nome;
    // o gráfico escondido não tem tamanho: ao aparecer, a página desenha de novo
    b.onclick = () => { escolher(n); dispatchEvent(new Event("resize")); };
    barra.appendChild(b);
  });
  // as abas ficam logo acima do que elas trocam
  const alvo = $1("body > nav[aria-label='O que ver no mapa'], #indicadores, #respostas");
  alvo.before(barra);
  escolher(0);
})();
