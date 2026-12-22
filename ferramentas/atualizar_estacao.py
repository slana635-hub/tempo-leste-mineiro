"""Coleta a última hora da estação A554 e atualiza o histórico. Roda sozinho pelo Agendador de Tarefas.
Uso: python -I ferramentas/atualizar_estacao.py <pasta dos CSVs> <pasta do projeto>
O INMET só entrega a hora mais recente sem código de acesso: o que passar com o computador
desligado chega depois, no arquivo mensal."""
import csv, datetime, json, os, subprocess, sys, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bdmep, estacao

NAVEGADOR = {"User-Agent": "Mozilla/5.0"}
AGORA = "https://apiprevmet3.inmet.gov.br/estacao/proxima/3113404"  # Caratinga
CAMPOS = {"Chuva (mm)": "CHUVA", "Temp. Ins. (C)": "TEM_INS", "Temp. Max. (C)": "TEM_MAX",
          "Temp. Min. (C)": "TEM_MIN", "Umi. Ins. (%)": "UMD_INS"}


def linha(d):
    if d.get("CD_ESTACAO") != "A554" or all(d.get(c) is None for c in ("CHUVA", "TEM_INS", "TEM_MAX", "TEM_MIN")):
        return None
    a, m, dia = d["DT_MEDICAO"].split("-")
    return {"Data": f"{dia}/{m}/{a}", "Hora (UTC)": d["HR_MEDICAO"].zfill(4),
            **{nome: "" if d.get(c) is None else str(d[c]) for nome, c in CAMPOS.items()}}


def guardar(projeto, nova):
    """Acrescenta a hora ao arquivo do mês. Devolve False se ela já estava lá."""
    _, mes, ano = nova["Data"].split("/")
    arq = os.path.join(projeto, "dados-inmet", f"A554-coletado-{ano}-{mes}.csv")
    os.makedirs(os.path.dirname(arq), exist_ok=True)
    existe = os.path.exists(arq)
    if existe:
        with open(arq, encoding="utf-8", newline="") as f:
            if any((r["Data"], r["Hora (UTC)"]) == (nova["Data"], nova["Hora (UTC)"]) for r in csv.DictReader(f, delimiter=";")):
                return False
    with open(arq, "a", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(nova), delimiter=";")
        if not existe:
            w.writeheader()
        w.writerow(nova)
    return True


def anos(ano, mes):
    """Dezembro só é publicado em janeiro, no arquivo do ano anterior."""
    return [ano - 1, ano] if mes == 1 else [ano]


def rodar(script, *args):
    aqui = os.path.dirname(os.path.abspath(__file__))
    r = subprocess.run([sys.executable, "-I", os.path.join(aqui, script), *args], capture_output=True, text=True,
                       errors="replace", creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if r.returncode:
        raise RuntimeError(f"{script}: {r.stderr.strip()[-300:]}")


def mensal(projeto):
    """Baixa o arquivo anual (90 MB) só quando o INMET publica uma versão nova."""
    hoje = datetime.date.today()
    novidade = False
    for ano in anos(hoje.year, hoje.month):
        marca = os.path.join(projeto, "dados-inmet", f"versao-{ano}.txt")
        pedido = urllib.request.Request(f"https://portal.inmet.gov.br/uploads/dadoshistoricos/{ano}.zip",
                                        headers=NAVEGADOR, method="HEAD")
        try:
            with urllib.request.urlopen(pedido, timeout=60) as r:
                versao = r.headers.get("Last-Modified", "")
        except urllib.error.HTTPError as e:
            if e.code == 404:  # o ano ainda não foi publicado
                continue
            raise
        antiga = open(marca, encoding="utf-8").read() if os.path.exists(marca) else ""
        if versao != antiga:
            rodar("baixar_inmet.py", projeto, "--ano", str(ano))
            with open(marca, "w", encoding="utf-8") as f:
                f.write(versao)
            novidade = True
    return novidade


def main(pasta, projeto):
    registro = os.path.join(projeto, "dados-inmet", "coletor.log")
    os.makedirs(os.path.dirname(registro), exist_ok=True)
    notas, mudou, fechou_mes = [], False, False
    try:
        with urllib.request.urlopen(urllib.request.Request(AGORA, headers=NAVEGADOR), timeout=60) as r:
            nova = linha(json.load(r)["dados"])
        if nova and guardar(projeto, nova):
            mudou = True
            notas.append(f"nova hora {nova['Data']} {nova['Hora (UTC)']} UTC")
    except Exception as e:  # sem internet ou INMET fora: tenta de novo na próxima vez
        notas.append(f"falha na leitura: {e}")
    try:
        if bdmep.importar(os.path.join(os.path.expanduser("~"), "Downloads"), projeto):
            mudou = True
            notas.append("arquivo do BDMEP incluído")
    except Exception as e:
        notas.append(f"falha ao ler o arquivo do BDMEP: {e}")
    try:
        fechou_mes = mensal(projeto)
    except Exception as e:
        notas.append(f"falha no arquivo mensal: {e}")
    try:
        if mudou or fechou_mes:
            rodar("gerar_historico.py", pasta, projeto)
        if fechou_mes:
            rodar("gerar_comparacao.py", pasta, projeto)
            notas.append("arquivo mensal do INMET incluído")
    except Exception as e:
        notas.append(f"falha ao atualizar a página: {e}")
    anteriores = open(registro, encoding="utf-8").read().splitlines()[-200:] if os.path.exists(registro) else []
    with open(registro, "w", encoding="utf-8") as f:
        f.write("\n".join(anteriores + [f"{datetime.datetime.now():%d/%m/%Y %H:%M} · {'; '.join(notas) or 'sem novidade'}"]) + "\n")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
