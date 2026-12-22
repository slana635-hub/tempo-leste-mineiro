// lista de municípios com pesquisa: digita-se o nome (com ou sem acento) ou rola-se a lista.
// O <select> continua guardando a escolha; aqui só muda o jeito de escolher.
(function (global) {
  const simples = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  function filtrar(nomes, texto) {
    const t = simples(texto);
    const todos = nomes.map((n, i) => [simples(n), i]);
    const comeca = todos.filter(([n]) => n.startsWith(t));
    const contem = todos.filter(([n]) => !n.startsWith(t) && n.includes(t));
    return [...comeca, ...contem].map(([, i]) => i);
  }

  function comBusca(select) {
    const caixa = document.createElement("div");
    caixa.className = "busca";
    const campo = document.createElement("input");
    const lista = document.createElement("ul");
    lista.id = `${select.id}-opcoes`;
    lista.setAttribute("role", "listbox");
    lista.hidden = true;
    Object.entries({ type: "search", role: "combobox", autocomplete: "off", placeholder: select.id === "cidade" ? "Município ou distrito" : "Pesquisar município",
      "aria-label": "Pesquisar município", "aria-controls": lista.id, "aria-expanded": "false" })
      .forEach(([k, v]) => campo.setAttribute(k, v));
    // no celular a pesquisa toma a tela: o botão fecha sem escolher
    const cancelar = Object.assign(document.createElement("button"), { type: "button", className: "cancelar", textContent: "Cancelar" });
    cancelar.onmousedown = (e) => e.preventDefault();
    cancelar.onclick = () => campo.blur();
    select.before(caixa);
    caixa.append(campo, cancelar, lista, select);
    select.hidden = true;

    let achados = [], marcado = 0;
    const mostrar = () => { campo.value = select.options[select.selectedIndex]?.text || ""; };
    const fechar = () => { caixa.classList.remove("aberta"); lista.hidden = true; campo.setAttribute("aria-expanded", "false"); campo.removeAttribute("aria-activedescendant"); };
    const marcar = (k) => {
      marcado = Math.max(0, Math.min(k, achados.length - 1));
      [...lista.children].forEach((li, i) => li.setAttribute("aria-selected", i === marcado));
      const li = lista.children[marcado];
      if (li?.id) { campo.setAttribute("aria-activedescendant", li.id); li.scrollIntoView({ block: "nearest" }); }
    };
    const abrir = (texto) => {
      const nomes = [...select.options].map((o) => o.text);
      achados = filtrar(nomes, texto);
      lista.replaceChildren(...achados.map((i) => {
        const li = document.createElement("li");
        li.id = `${select.id}-opcao-${i}`;
        li.setAttribute("role", "option");
        li.textContent = nomes[i];
        li.onclick = () => escolher(i);
        return li;
      }));
      if (!achados.length) lista.append(Object.assign(document.createElement("li"), { textContent: "Nenhum município com esse nome", className: "nada" }));
      lista.hidden = false;
      caixa.classList.add("aberta");
      medir();
      campo.setAttribute("aria-expanded", "true");
      marcar(0);
      lista.scrollTop = 0;
    };
    const escolher = (i) => {
      select.selectedIndex = i;
      fechar();
      campo.blur();
      mostrar();
      select.dispatchEvent(new Event("change"));
    };

    campo.onfocus = () => { campo.value = ""; abrir(""); };
    campo.oninput = () => abrir(campo.value);
    campo.onblur = () => { fechar(); mostrar(); };
    lista.onmousedown = (e) => e.preventDefault(); // o toque na lista não pode tirar o foco antes de escolher
    campo.onkeydown = (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); marcar(marcado + (e.key === "ArrowDown" ? 1 : -1)); }
      else if (e.key === "Enter" && achados.length) { e.preventDefault(); escolher(achados[marcado]); }
      else if (e.key === "Escape") { e.preventDefault(); campo.blur(); }
    };
    // a página avisa quando troca a cidade por conta própria (mapa, localização)
    select.addEventListener("mostrar", () => { if (document.activeElement !== campo) mostrar(); });
    mostrar();
  }

  // a altura que sobra acima do teclado do celular
  function medir() {
    if (global.visualViewport) document.documentElement.style.setProperty("--visivel", `${global.visualViewport.height}px`);
  }
  global.visualViewport?.addEventListener("resize", medir);

  if (typeof module !== "undefined") module.exports = { filtrar };
  else global.comBusca = comBusca;
})(this);
