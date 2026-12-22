"""Busca a previsão uma vez para todo mundo e grava os arquivos que a página lê.

Uso: python ferramentas/gerar_previsao.py <pasta de saída> [projeto]
Sai com 1 se a Open-Meteo recusar; nesse caso ficam os arquivos que já estavam no ar.
"""
import json
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

API = "https://api.open-meteo.com/v1/forecast"
SITE = "https://slana635-hub.github.io/tempo-leste-mineiro/"
FUSO = "America/Sao_Paulo"
MODELOS = ["best_match", "ecmwf_ifs025", "gfs_seamless", "icon_seamless"]
ARQUIVOS = [f"previsao-{m}.json" for m in MODELOS] + ["previsao-detalhes.json"]
DIAS = 7
VALIDADE = timedelta(hours=2, minutes=50)
VALIDADE_DISTRITOS = timedelta(hours=5, minutes=50)  # distritos a cada 6 h, pela cota
ARQUIVO_DISTRITOS = "previsao-distritos.json"
PAUSA = 65  # a cota por minuto não aguenta dois pedidos de 145 municípios seguidos
HORA = {"chuva": "precipitation", "prob": "precipitation_probability", "temp": "temperature_2m",
        "sens": "apparent_temperature", "umid": "relative_humidity_2m", "vento": "wind_speed_10m"}
AGORA = {"ceu": "weather_code", "dir": "wind_direction_10m", "dia": "is_day"}  # só no automático
DIARIO = ["precipitation_sum", "temperature_2m_max", "temperature_2m_min"]
DIARIO_AUTO = DIARIO + ["precipitation_probability_max", "uv_index_max", "sunrise", "sunset", "weather_code"]


def pedir_api(params):
    with urllib.request.urlopen(f"{API}?{urllib.parse.urlencode(params)}", timeout=120) as r:
        return json.load(r)


def baixar_site(nome):
    try:
        with urllib.request.urlopen(SITE + nome, timeout=60) as r:
            return json.load(r)
    except (OSError, ValueError):
        return None


def gerar(saida, cidades, pedir=pedir_api, baixar=baixar_site, agora=None, esperar=time.sleep, distritos=()):
    # o Brasil não tem horário de verão desde 2019: UTC-3 basta
    agora = agora or datetime.now(timezone(timedelta(hours=-3))).replace(tzinfo=None)
    hoje = agora.date().isoformat()
    ontem = (agora.date() - timedelta(1)).isoformat()
    onde = {"latitude": ",".join(str(c["lat"]) for c in cidades),
            "longitude": ",".join(str(c["lon"]) for c in cidades), "timezone": FUSO}
    antes = {n: baixar(n) for n in ARQUIVOS}
    if any(a is None for a in antes.values()) or any(
            len(antes[n]["series"]) != len(cidades) for n in ARQUIVOS[:-1]):
        reserva, antes = {n: a for n, a in antes.items() if a is not None}, {}
    else:
        reserva = {}
    det = antes.get("previsao-detalhes.json", {})
    novos = dict(antes or reserva)
    feitos = 0

    def buscar(params, locais=cidades):
        nonlocal feitos
        if feitos:
            esperar(PAUSA)
        feitos += 1
        resp = pedir({**onde, "latitude": ",".join(str(c["lat"]) for c in locais),
                      "longitude": ",".join(str(c["lon"]) for c in locais), **params})
        if not isinstance(resp, list) or len(resp) != len(locais):
            raise ValueError("resposta incompleta")
        return resp

    def somar_mes(params, chave, locais):
        resp = buscar({**params, "daily": "precipitation_sum", "past_days": agora.day - 1, "forecast_days": 1}, locais)
        return [round(sum(x or 0 for x in r["daily"][chave][:-1]), 1) for r in resp]

    # os distritos vêm num arquivo à parte: falha aqui não mexe na previsão dos municípios
    def gerar_distritos(consultar):
        antigo = baixar(ARQUIVO_DISTRITOS)
        if antigo and len(antigo["series"]) != len(distritos):
            antigo = None
        atual = antigo
        try:
            velho = not antigo or quando - antigo["quando"] >= VALIDADE_DISTRITOS.total_seconds() * 1000 \
                or antigo["horas"][48][:10] != hoje
            if consultar and velho:
                campos = {**HORA, **AGORA}
                resp = buscar({"hourly": ",".join(campos.values()), "past_days": 2, "forecast_days": DIAS + 1,
                               "models": "ecmwf_ifs025,icon_seamless"}, distritos)
                series = []
                for r in resp:
                    h = r["hourly"]
                    serie = {}
                    for k, v in campos.items():
                        ecmwf, icon = h[f"{v}_ecmwf_ifs025"], h[f"{v}_icon_seamless"]
                        # chuva do ECMWF e o resto do ICON, como no "Melhor para a região"
                        serie[k] = ecmwf if k in ("chuva", "prob") else [a if a is not None else b for a, b in zip(icon, ecmwf)]
                    series.append(serie)
                atual = {"quando": quando, "horas": resp[0]["hourly"]["time"], "series": series,
                         "mes": (antigo or {}).get("mes"), "mesAte": (antigo or {}).get("mesAte")}
            if consultar and atual and atual.get("mesAte") != ontem:
                mes = somar_mes({"models": "ecmwf_ifs025"}, "precipitation_sum", distritos) if agora.day > 1 else [0] * len(distritos)
                atual = {**atual, "mes": mes, "mesAte": ontem}
        except (OSError, ValueError, KeyError) as e:
            print(f"falha nos distritos: {e}")
        if atual:
            (Path(saida) / ARQUIVO_DISTRITOS).write_text(json.dumps(atual, separators=(",", ":")), encoding="utf-8")

    def salvar():
        Path(saida).mkdir(parents=True, exist_ok=True)
        for nome, dados in novos.items():
            (Path(saida) / nome).write_text(json.dumps(dados, separators=(",", ":")), encoding="utf-8")

    quando = int(agora.replace(tzinfo=timezone(timedelta(hours=-3))).timestamp() * 1000)
    fresca = det and quando - det["quando"] < VALIDADE.total_seconds() * 1000 and det["dias"][0] == hoje
    try:
        if not fresca:
            previsao, diarios = {}, {}
            for m in MODELOS:
                campos = {**HORA, **(AGORA if m == "best_match" else {})}
                resp = buscar({"hourly": ",".join(campos.values()),
                               "daily": ",".join(DIARIO_AUTO if m == "best_match" else DIARIO),
                               "past_days": 2, "forecast_days": DIAS + 1, "models": m})
                previsao[f"previsao-{m}.json"] = {
                    "quando": quando, "horas": resp[0]["hourly"]["time"],
                    "series": [{k: r["hourly"][v] for k, v in campos.items()} for r in resp]}
                k = resp[0]["daily"]["time"].index(hoje)
                diarios[m] = [{n: v[k:k + DIAS] for n, v in r["daily"].items()} for r in resp]
            novos.update(previsao)
            novos["previsao-detalhes.json"] = {
                "quando": quando, "dias": diarios["best_match"][0]["time"],
                "daily": [{n: d[n] for n in DIARIO_AUTO} for d in diarios["best_match"]],
                "modelos": [{f"{n}_{m}": diarios[m][c][n] for m in MODELOS[1:] for n in DIARIO}
                            for c in range(len(cidades))],
                "mes": det.get("mes"), "mesAte": det.get("mesAte")}
        atual = novos["previsao-detalhes.json"]
        if atual.get("mesAte") != ontem:
            passados = agora.day - 1
            if passados:
                resp = buscar({"daily": "precipitation_sum", "past_days": passados, "forecast_days": 1,
                               "models": ",".join(MODELOS)})
                mes = {m: [round(sum(x or 0 for x in r["daily"][f"precipitation_sum_{m}"][:-1]), 1) for r in resp]
                       for m in MODELOS}
            else:
                mes = {m: [0] * len(cidades) for m in MODELOS}
            novos["previsao-detalhes.json"] = {**atual, "mes": mes, "mesAte": ontem}
    except (OSError, ValueError, KeyError) as e:
        print(f"falha na previsão: {e}")
        salvar()
        if distritos:
            gerar_distritos(consultar=False)
        return False
    salvar()
    if distritos:
        gerar_distritos(consultar=True)
    print("previsão buscada" if not fresca else "previsão do ar ainda vale")
    return True


if __name__ == "__main__":
    projeto = Path(sys.argv[2] if len(sys.argv) > 2 else ".")
    def lista(arquivo, nome):
        texto = (projeto / arquivo).read_text(encoding="utf-8")
        return json.loads(texto[texto.index("[", texto.index(nome)):texto.rindex("]") + 1])

    ok = gerar(Path(sys.argv[1]), lista("municipios.js", "MUNICIPIOS"), distritos=lista("distritos.js", "DISTRITOS"))
    sys.exit(0 if ok else 1)
