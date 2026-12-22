// Rede primeiro; sem internet, abre a última cópia da página (a previsão fica no localStorage).
const CASCA = "casca-v33";
const ARQUIVOS = ["./", "index.html", "historico.html", "historico.js", "historico-regras.js", "historico-tela.js", "botao.js", "busca.js", "distritos.js", "celular.js", "estimativas.js", "comparar.html", "comparar.js", "comparacao.js", "estilo.css", "app.js", "icones.js", "regras.js", "municipios.js", "manifest.webmanifest", "icone-192.png", "icone-512.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CASCA).then((c) => c.addAll(ARQUIVOS))));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((nomes) => Promise.all(nomes.filter((n) => n !== CASCA).map((n) => caches.delete(n))))));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) { const copia = r.clone(); caches.open(CASCA).then((c) => c.put(e.request, copia)); }
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
