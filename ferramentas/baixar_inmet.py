"""Baixa o arquivo anual do INMET e guarda a estação A554 em dados-inmet/ (atualizado mês a mês).
Uso: python -I ferramentas/baixar_inmet.py <pasta do projeto> [zip já baixado | --ano AAAA]"""
import csv, datetime, io, os, sys, urllib.request, zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import estacao

projeto = sys.argv[1]
ano = int(sys.argv[3]) if sys.argv[2:3] == ["--ano"] else datetime.date.today().year
if len(sys.argv) > 2 and sys.argv[2] != "--ano":
    dados = open(sys.argv[2], "rb").read()
else:
    print("baixando o arquivo do INMET (cerca de 90 MB)...")
    pedido = urllib.request.Request(f"https://portal.inmet.gov.br/uploads/dadoshistoricos/{ano}.zip",
                                    headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(pedido, timeout=300) as r:
        dados = r.read()
z = zipfile.ZipFile(io.BytesIO(dados))
nome = next(n for n in z.namelist() if "_A554_" in n)
linhas = estacao.do_anual(z.read(nome).decode("latin-1"))
os.makedirs(os.path.join(projeto, "dados-inmet"), exist_ok=True)
with open(os.path.join(projeto, "dados-inmet", f"A554-{ano}.csv"), "w", encoding="utf-8", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(linhas[0]), delimiter=";")
    w.writeheader()
    w.writerows(linhas)
print(nome, "->", len(linhas), "horas")
