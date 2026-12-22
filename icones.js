// ícone e nome do céu a partir do código de tempo (WMO)
const CEU = [[0, "Céu limpo", "sol"], [2, "Sol entre nuvens", "parcial"], [3, "Nublado", "nuvem"], [48, "Neblina", "neblina"],
  [57, "Garoa", "chuva"], [67, "Chuva", "chuva"], [82, "Pancadas de chuva", "chuva"], [99, "Temporal", "raio"]];
const tipo = (c) => CEU.find(([ate]) => c <= ate) || CEU[CEU.length - 1];
function ceu(c) { return tipo(c)[1]; }
function icone(c, dia = true, t = 24) {
  const astro = (x, y, r) => dia
    ? `<circle cx="${x}" cy="${y}" r="${r}" fill="#f7b733"/>`
    : `<path d="M${x + r * 0.4} ${y - r}a${r} ${r} 0 1 0 ${r * 0.6} ${r * 1.4}a${r * 0.8} ${r * 0.8} 0 0 1 ${-r * 0.6} ${-r * 1.4}z" fill="#c9d6ea"/>`;
  const nuvem = `<path d="M7 19a4 4 0 0 1 .5-8 5.500 5.500 0 0 1 10.5 1.2A3.400 3.400 0 0 1 17.500 19z" fill="#9fb3c8"/>`;
  const desenho = {
    sol: astro(12, 12, 6),
    parcial: astro(16, 8, 5) + nuvem,
    nuvem,
    neblina: `<path d="M4 9h16M3 13h18M5 17h14" stroke="#9fb3c8" stroke-width="2" stroke-linecap="round"/>`,
    chuva: `<g transform="translate(0 -3)">${nuvem}</g><path d="M9 18l-1 3M13 18l-1 3M17 18l-1 3" stroke="#4aa3d9" stroke-width="2" stroke-linecap="round"/>`,
    raio: `<g transform="translate(0 -3)">${nuvem}</g><path d="M12 15l-3 5h3l-1 3 4-5h-3l2-3z" fill="#f7b733"/>`,
  }[tipo(c)[2]];
  return `<svg class="icone" width="${t}" height="${t}" viewBox="0 0 24 24" aria-label="${ceu(c)}">${desenho}</svg>`;
}
