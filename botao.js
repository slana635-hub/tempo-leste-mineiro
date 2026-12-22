// Botão "Atualizar dados": só funciona quando a página é aberta pelo abrir.cmd (servidor local).
(() => {
  const local = location.protocol === "http:" && ["localhost", "127.0.0.1"].includes(location.hostname);
  const botao = document.getElementById("atualizarDados"), caixa = document.getElementById("caixaDados");
  const aviso = caixa.querySelector("output");
  if (location.protocol === "https:") { botao.hidden = true; return; } // na versão online a coleta é automática
  botao.onclick = () => caixa.showModal();
  caixa.querySelector(".fechar").onclick = () => caixa.close();
  if (!local) {
    caixa.querySelector(".acoes").hidden = true;
    aviso.textContent = "Para usar este botão, abra a página com dois cliques em abrir.cmd, na pasta TempoLesteMineiro.";
    return;
  }
  async function agir(acao, corpo, depois) {
    const botoes = caixa.querySelectorAll(".acoes button");
    botoes.forEach((b) => (b.disabled = true));
    aviso.textContent = "Trabalhando… pode levar alguns minutos.";
    try {
      const r = await fetch("/api/" + acao, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
      aviso.textContent = (await r.json()).mensagem;
      if (r.ok && depois) setTimeout(() => location.reload(), 2500);
    } catch {
      aviso.textContent = "O programa local não respondeu. Abra de novo pelo abrir.cmd.";
    }
    botoes.forEach((b) => (b.disabled = false));
  }
  caixa.querySelector("#agora").onclick = () => agir("atualizar", {}, true);
  caixa.querySelector("#fPedir").onsubmit = (e) => { e.preventDefault(); agir("pedir", { email: e.target.email.value }); };
  caixa.querySelector("#fBaixar").onsubmit = (e) => { e.preventDefault(); agir("baixar", { link: e.target.link.value }, true); };
})();
