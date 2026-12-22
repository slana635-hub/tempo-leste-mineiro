"""Resume os CSVs anuais da estação (um valor por dia) em historico.js.
Uso: python -I ferramentas/gerar_historico.py <pasta dos CSVs> <pasta do projeto>"""
import datetime, json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import estacao

pasta, projeto = sys.argv[1], sys.argv[2]
HORA = datetime.timedelta(hours=1)


def num(t):
    t = (t or "").strip().replace(",", ".")
    try:
        v = float(t)
    except ValueError:
        return None
    return v if v > -9000 else None  # -9999 = falha do sensor


dias = {}
for r in estacao.ler(pasta, projeto):
    # a hora vem em UTC: o dia é contado no horário de Brasília
    quando = datetime.datetime.strptime(r["Data"], "%d/%m/%Y") + int(r["Hora (UTC)"]) // 100 * HORA - 3 * HORA
    d = dias.setdefault(quando.date().isoformat(), {"chuva": [], "max": [], "min": [], "umid": []})
    for chave, coluna in (("chuva", "Chuva (mm)"), ("max", "Temp. Max. (C)"), ("min", "Temp. Min. (C)"), ("umid", "Umi. Ins. (%)")):
        v = num(r.get(coluna))
        if v is not None:
            d[chave].append(v)

linhas = []
inicio = min(a for a in dias if a.endswith("-01-01"))
for data in sorted(x for x in dias if x >= inicio):  # descarta a sobra do fuso antes do primeiro ano
    d = dias[data]
    # [data, chuva mm, temp máx, temp mín, umidade média, horas com medição de chuva]
    linha = [data,
             round(sum(d["chuva"]), 1) if d["chuva"] else None,
             max(d["max"]) if len(d["max"]) >= 18 else None,
             min(d["min"]) if len(d["min"]) >= 18 else None,
             round(sum(d["umid"]) / len(d["umid"])) if len(d["umid"]) >= 18 else None,
             len(d["chuva"])]
    if any(v is not None for v in linha[1:5]):
        linhas.append(linha)

with open(os.path.join(projeto, "historico.js"), "w", encoding="utf-8") as f:
    f.write("// Gerado por ferramentas/gerar_historico.py a partir dos CSVs da estação\n")
    f.write("const HISTORICO = " + json.dumps(linhas, separators=(",", ":")) + ";\n")
print(len(linhas), "dias, de", linhas[0][0], "a", linhas[-1][0])
