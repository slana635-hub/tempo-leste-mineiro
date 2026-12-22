"""Leitura da estação A554 (Caratinga): os CSVs do usuário mais o que há em dados-inmet/."""
import csv, glob, os

COLUNAS = {"Chuva (mm)": 2, "Temp. Ins. (C)": 7, "Temp. Max. (C)": 9, "Temp. Min. (C)": 10, "Umi. Ins. (%)": 15}


def vazio(v):
    v = (v or "").strip()
    return not v or v.startswith("-9999")


def do_anual(texto):
    """Arquivo anual do portal do INMET -> linhas no mesmo formato da tabela do site."""
    linhas = texto.splitlines()
    inicio = next(i for i, l in enumerate(linhas) if l.startswith("Data;")) + 1
    saida = []
    for l in linhas[inicio:]:
        c = l.split(";")
        if len(c) <= max(COLUNAS.values()):
            continue
        a, m, d = c[0].split("/")
        saida.append({"Data": f"{d}/{m}/{a}", "Hora (UTC)": c[1][:4], **{n: c[i] for n, i in COLUNAS.items()}})
    return saida


def juntar(fontes):
    """Uma linha por hora. As primeiras fontes mandam; as seguintes só preenchem o que estiver vazio."""
    horas = {}
    for linhas in fontes:
        for r in linhas:
            atual = horas.setdefault((r["Data"], int(r["Hora (UTC)"])), {})
            for k, v in r.items():
                if vazio(atual.get(k)):
                    atual[k] = v
    return list(horas.values())


def ler(pasta, projeto):
    fontes = []
    for diretorio in (pasta, os.path.join(projeto, "dados-inmet")):
        for arq in sorted(glob.glob(os.path.join(diretorio, "*.csv"))):
            with open(arq, encoding="utf-8-sig", errors="replace", newline="") as f:
                fontes.append(list(csv.DictReader(f, delimiter=";")))
    return juntar(fontes)
