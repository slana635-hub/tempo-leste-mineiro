"""Compara previsões antigas e a estimativa histórica com a estação de Caratinga.
Uso: python -I ferramentas/gerar_comparacao.py <pasta dos CSVs> <pasta do projeto>
Grava comparacao.js e estimativas.js (histórico estimado de Imbé e da estação)."""
import datetime, json, os, sys, urllib.parse, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import estacao as estacao_csv

ESTACAO = {"latitude": -19.7358, "longitude": -42.1372, "elevation": 609}  # INMET A554
MODELOS = ["best_match", "ecmwf_ifs025", "gfs_seamless", "icon_seamless"]
INICIO = "2024-01-01"
HORA = datetime.timedelta(hours=1)
HORAS_DIA = 22


def media(v):
    return sum(v) / len(v)


def temperatura(pares):
    """pares (medido, previsto) -> erro médio e para que lado puxa, em graus."""
    return {"erro": round(media([abs(p - m) for m, p in pares]), 1),
            "tendencia": round(media([p - m for m, p in pares]), 1)}


def chuva(pares):
    return {"diasChuva": sum(m >= 1 for m, _ in pares),
            "avisou": sum(m >= 1 and p >= 1 for m, p in pares),
            "avisos": sum(p >= 1 for _, p in pares),
            "confirmados": sum(m >= 1 and p >= 1 for m, p in pares),
            "medido": round(sum(m for m, _ in pares), 1),
            "previsto": round(sum(p for _, p in pares), 1)}


def num(t):
    try:
        v = float((t or "").strip().replace(",", "."))
    except ValueError:
        return None
    return v if v > -9000 else None


def total(horas):
    """Chuva do dia, arredondada: sem isso, dez horas de 0,1 mm somam 0,999 e não contam como chuva."""
    return round(sum(horas), 1)


def serie(chuva_dias, temp_dias):
    """{dia: [chuva medida, chuva prevista, máxima medida, máxima prevista]}"""
    return {d: [*chuva_dias.get(d, (None, None)), *temp_dias.get(d, (None, None))]
            for d in sorted(set(chuva_dias) | set(temp_dias))}


def ler_estacao(pasta, projeto):
    """{hora UTC 'AAAA-MM-DDTHH:00': (temp instantânea, chuva)}"""
    horas = {}
    for r in estacao_csv.ler(pasta, projeto):
        quando = datetime.datetime.strptime(r["Data"], "%d/%m/%Y") + int(r["Hora (UTC)"]) // 100 * HORA
        horas[quando.strftime("%Y-%m-%dT%H:00")] = (num(r.get("Temp. Ins. (C)")), num(r.get("Chuva (mm)")))
    return horas


def pedir(url, params):
    with urllib.request.urlopen(url + "?" + urllib.parse.urlencode(params), timeout=120) as r:
        return json.load(r)


def dia_local(h):
    return (datetime.datetime.fromisoformat(h) - 3 * HORA).date().isoformat()


def comparar(estacao, prev, antes):
    """Só entram horas em que a estação e todos os modelos têm o dado; todos usam os mesmos dias."""
    h = prev["hourly"]
    res = {}
    for k, (col, nome) in enumerate((("temp", "temperature_2m"), ("chuva", "precipitation"))):
        dias = {}
        for i, hora in enumerate(h["time"]):
            medido = estacao.get(hora, (None, None))[k]
            vals = [h[f"{nome}_previous_day{antes}_{m}"][i] for m in MODELOS]
            if medido is None or None in vals:
                continue
            dias.setdefault(dia_local(hora), []).append([medido] + vals)
        res[col] = {d: list(zip(*l)) for d, l in dias.items() if len(l) >= HORAS_DIA}
    saida = {"diasTemp": len(res["temp"]), "diasChuva": len(res["chuva"]), "modelos": {}, "meses": {}}
    maiores = sorted(res["chuva"].items(), key=lambda x: -sum(x[1][0]))[:8]
    saida["maiores"] = [[d, round(sum(v[0]), 1)] + [round(sum(v[n]), 1) for n in range(1, len(MODELOS) + 1)] for d, v in maiores]
    saida["erroMes"] = {}
    for n, modelo in enumerate(MODELOS, start=1):
        por_mes = [[] for _ in range(12)]
        for d, v in res["temp"].items():
            por_mes[int(d[5:7]) - 1].append(abs(max(v[n]) - max(v[0])))
        saida["erroMes"][modelo] = [round(media(x), 2) if x else None for x in por_mes]
    for n, modelo in enumerate(MODELOS, start=1):
        t = list(res["temp"].values())
        c = {d: (total(v[0]), total(v[n])) for d, v in res["chuva"].items()}
        saida["modelos"][modelo] = {
            "max": temperatura([(max(v[0]), max(v[n])) for v in t]),
            "min": temperatura([(min(v[0]), min(v[n])) for v in t]),
            "chuva": chuva(list(c.values()))}
        for d, (m, p) in c.items():
            mes = saida["meses"].setdefault(d[:7], {"dias": 0})
            mes[modelo] = round(mes.get(modelo, 0) + p, 1)
            if n == 1:
                mes["dias"] += 1
                mes["medido"] = round(mes.get("medido", 0) + m, 1)
    # o que a página usa: chuva do ECMWF e temperatura do ICON
    e, i = MODELOS.index("ecmwf_ifs025") + 1, MODELOS.index("icon_seamless") + 1
    saida["dias"] = serie({d: (total(v[0]), total(v[e])) for d, v in res["chuva"].items()},
                          {d: (round(max(v[0]), 1), round(max(v[i]), 1)) for d, v in res["temp"].items()})
    return saida


def estimativa(lat, lon, fim):
    d = pedir("https://archive-api.open-meteo.com/v1/archive", {
        "latitude": lat, "longitude": lon, "timezone": "America/Sao_Paulo", "start_date": "2008-01-01",
        "end_date": fim, "models": "era5_seamless",
        "daily": "precipitation_sum,temperature_2m_max,temperature_2m_min"})["daily"]
    # mesmo formato do histórico da estação
    return [[t, c, x, n, None, 24] for t, c, x, n in zip(d["time"], d["precipitation_sum"],
            d["temperature_2m_max"], d["temperature_2m_min"]) if not (c is None and x is None)]


def sede(projeto, cod):
    texto = open(os.path.join(projeto, "municipios.js"), encoding="utf-8").read()
    m = next(x for x in json.loads(texto.split("const MUNICIPIOS = ")[1].rstrip().rstrip(";")) if x["cod"] == cod)
    return m["lat"], m["lon"]


def main(pasta, projeto):
    estacao = ler_estacao(pasta, projeto)
    ultima = max(h for h, (t, c) in estacao.items() if t is not None or c is not None)[:10]
    prev = pedir("https://previous-runs-api.open-meteo.com/v1/forecast", {
        **ESTACAO, "timezone": "GMT", "start_date": INICIO, "end_date": ultima, "models": ",".join(MODELOS),
        "hourly": ",".join(f"{v}_previous_day{a}" for v in ("temperature_2m", "precipitation") for a in (1, 3))})
    # conferência do fuso: o menor erro de temperatura tem de cair no deslocamento zero
    serie = prev["hourly"]["temperature_2m_previous_day1_best_match"]
    erro = {}
    for desloca in range(-3, 4):
        d = [abs(serie[i + desloca] - estacao[h][0]) for i, h in enumerate(prev["hourly"]["time"])
             if 0 <= i + desloca < len(serie) and serie[i + desloca] is not None and estacao.get(h, (None,))[0] is not None]
        erro[desloca] = round(media(d), 2)
    print("erro por deslocamento de hora:", erro)
    saida = {"gerado": datetime.date.today().isoformat(), "inicio": INICIO, "fim": ultima,
             "antes": {a: comparar(estacao, prev, a) for a in (1, 3)}}
    with open(os.path.join(projeto, "comparacao.js"), "w", encoding="utf-8") as f:
        f.write("const COMPARACAO = " + json.dumps(saida, separators=(",", ":")) + ";\n")
    # estimativa histórica: Imbé pronta para abrir sem internet e a estação para conferir a qualidade
    fim = min(datetime.date.today() - datetime.timedelta(days=7), datetime.date.today()).isoformat()
    with open(os.path.join(projeto, "estimativas.js"), "w", encoding="utf-8") as f:
        f.write("const ESTIMATIVAS = " + json.dumps({
            "3130556": estimativa(*sede(projeto, "3130556"), fim),
            "estacao": estimativa(ESTACAO["latitude"], ESTACAO["longitude"], fim)}, separators=(",", ":")) + ";\n")
    for a, r in saida["antes"].items():
        print(a, "dia(s) antes:", r["diasTemp"], "dias de temperatura,", r["diasChuva"], "de chuva")
        for m, v in r["modelos"].items():
            print("  ", m, v)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
