"""BDMEP (bdmep.inmet.gov.br): faz o pedido de um período da estação A554 e lê o arquivo que o INMET devolve.
Pedir:    python -I ferramentas/bdmep.py <pasta do projeto> [--simular]
O e-mail vem da variável BDMEP_EMAIL ou é digitado na hora; não fica gravado.
O INMET manda um link para confirmar e, depois da fila, outro para baixar (vale 48 h).
O arquivo baixado em Downloads é lido sozinho pelo coletor."""
import csv, datetime, glob, io, json, os, sys, urllib.parse, urllib.request, zipfile

API = "https://apibdmep.inmet.gov.br"
CAB = {"User-Agent": "Mozilla/5.0", "Origin": "https://bdmep.inmet.gov.br", "Referer": "https://bdmep.inmet.gov.br/"}
# nome usado no projeto -> começo do nome da coluna no arquivo do BDMEP
COLUNAS = {"Chuva (mm)": "PRECIPITACAO TOTAL", "Temp. Ins. (C)": "TEMPERATURA DO AR - BULBO SECO",
           "Temp. Max. (C)": "TEMPERATURA MAXIMA NA HORA", "Temp. Min. (C)": "TEMPERATURA MINIMA NA HORA",
           "Umi. Ins. (%)": "UMIDADE RELATIVA DO AR"}
VARIAVEIS = ["I175", "I101", "I611", "I612"]  # chuva, temperatura, máxima, mínima; a umidade vem da lista do INMET


def ler_texto(texto):
    """Linhas no formato do projeto. Lista vazia se não for um arquivo da A554."""
    linhas = texto.splitlines()
    inicio = next((i for i, l in enumerate(linhas) if l.startswith("Data Medicao;")), None)
    if inicio is None or not any("A554" in l for l in linhas[:inicio]):
        return []
    cabecalho = linhas[inicio].split(";")
    posicao = {nome: next((i for i, c in enumerate(cabecalho) if c.startswith(comeco)), None)
               for nome, comeco in COLUNAS.items()}
    saida = []
    for l in linhas[inicio + 1:]:
        c = l.split(";")
        valores = {n: "" if i is None or i >= len(c) or c[i] == "null" else c[i] for n, i in posicao.items()}
        if any(valores.values()):
            a, m, d = c[0].split("-")
            saida.append({"Data": f"{d}/{m}/{a}", "Hora (UTC)": c[1][:4], **valores})
    return saida


def textos(arquivo):
    if arquivo.lower().endswith(".zip"):
        with zipfile.ZipFile(arquivo) as z:
            for nome in z.namelist():
                if nome.lower().endswith(".csv") and z.getinfo(nome).file_size < 20_000_000:
                    yield z.read(nome).decode("utf-8", "replace")
    elif os.path.getsize(arquivo) < 20_000_000:
        with open(arquivo, encoding="utf-8", errors="replace") as f:
            yield f.read()


def importar(baixados, projeto):
    """Procura em Downloads os arquivos do BDMEP e grava em dados-inmet/. True se algo mudou."""
    nomes = ("dados*.zip", "dados*.csv", "*A554*.zip", "*A554*.csv")
    arquivos = sorted({a for n in nomes for a in glob.glob(os.path.join(baixados, n))}, key=os.path.getmtime)
    horas = {}
    for arq in arquivos:
        try:
            for texto in textos(arq):
                for r in ler_texto(texto):
                    horas[(r["Data"], r["Hora (UTC)"])] = r  # o arquivo mais novo vale
        except (OSError, ValueError, IndexError, zipfile.BadZipFile):
            continue  # download incompleto ou outro tipo de arquivo
    if not horas:
        return False
    destino = os.path.join(projeto, "dados-inmet", "A554-bdmep.csv")
    os.makedirs(os.path.dirname(destino), exist_ok=True)
    if os.path.exists(destino):  # mantém o que já foi importado, mesmo que o download seja apagado
        with open(destino, encoding="utf-8", newline="") as f:
            horas = {**{(r["Data"], r["Hora (UTC)"]): r for r in csv.DictReader(f, delimiter=";")}, **horas}
    novo = io.StringIO()
    w = csv.DictWriter(novo, fieldnames=["Data", "Hora (UTC)", *COLUNAS], delimiter=";", lineterminator="\n")
    w.writeheader()
    w.writerows(horas[k] for k in sorted(horas, key=lambda k: (k[0].split("/")[::-1], k[1])))
    if os.path.exists(destino) and open(destino, encoding="utf-8").read() == novo.getvalue():
        return False
    with open(destino, "w", encoding="utf-8", newline="") as f:
        f.write(novo.getvalue())
    return True


def periodo(projeto, hoje):
    """Do dia seguinte ao fim do arquivo anual (ou 1º do mês) até hoje."""
    ultimo = None
    for arq in glob.glob(os.path.join(projeto, "dados-inmet", "A554-[0-9][0-9][0-9][0-9].csv")):
        with open(arq, encoding="utf-8", newline="") as f:
            for r in csv.DictReader(f, delimiter=";"):
                if (r.get("Chuva (mm)") or "").strip():
                    d = datetime.datetime.strptime(r["Data"], "%d/%m/%Y").date()
                    ultimo = max(ultimo or d, d)
    inicio = ultimo + datetime.timedelta(days=1) if ultimo else hoje.replace(day=1)
    return min(inicio, hoje).isoformat(), hoje.isoformat()


def chamar(url, dados=None):
    corpo = urllib.parse.urlencode(dados, doseq=True).encode() if dados else None
    with urllib.request.urlopen(urllib.request.Request(url, data=corpo, headers=CAB), timeout=90) as r:
        return r.read().decode("utf-8", "replace")


def montar(projeto):
    inicio, fim = periodo(projeto, datetime.date.today())
    atributos = json.loads(chamar("https://apitempo.inmet.gov.br/BNDMET/atributos/A301/H"))
    umidade = next(a["CODIGO"] for a in atributos if a["DESCRICAO"].startswith("UMIDADE RELATIVA DO AR"))
    return {"tipo_dados": "H", "tipo_estacao": "T", "variaveis[]": VARIAVEIS + [umidade], "estacoes[]": ["A554"],
            "data_inicio": inicio, "data_fim": fim, "tipo_pontuacao": "V"}


def pedir(projeto, email):
    """Envia o pedido ao INMET. Devolve o que o usuário precisa fazer em seguida."""
    if "@" not in email:
        raise ValueError("E-mail inválido. Nada foi enviado.")
    if json.loads(chamar(API + "/requisicao/count", {"email": email})):
        raise ValueError("O INMET já tem um pedido seu em andamento. Confira o seu e-mail e espere terminar.")
    pedido = montar(projeto)
    chamar(API + "/requisicao", {"email": email, **pedido})
    if not json.loads(chamar(API + "/requisicao/count", {"email": email})):
        raise ValueError("O pedido não apareceu no INMET. Tente pelo site.")
    return (f"Pedido de {pedido['data_inicio']} a {pedido['data_fim']} enviado. Clique no link de confirmação "
            "que o INMET mandar; quando vier o aviso de conclusão, cole o link do arquivo aqui.")


def main(projeto, simular):
    if simular:
        print("Simulação, nada foi enviado:", montar(projeto))
        return
    email = os.environ.get("BDMEP_EMAIL") or input("Seu e-mail para receber os dados: ").strip()
    try:
        print(pedir(projeto, email))
    except ValueError as e:
        sys.exit(str(e))


if __name__ == "__main__":
    main(sys.argv[1], "--simular" in sys.argv[2:])
