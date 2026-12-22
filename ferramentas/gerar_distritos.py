"""Gera distritos.js com as vilas (sedes de distrito) dos municípios da página.

Fonte: IBGE, Localidades do Brasil 2022 (MG_localidades_2022.gpkg, em geoftp.ibge.gov.br).
Uso: python ferramentas/gerar_distritos.py <arquivo.gpkg>
"""
import json
import sqlite3
import sys
from pathlib import Path

PROJETO = Path(__file__).resolve().parent.parent


def main(gpkg):
    texto = (PROJETO / "municipios.js").read_text(encoding="utf-8")
    cidades = json.loads(texto[texto.index("[", texto.index("MUNICIPIOS")):texto.rindex("]") + 1])
    codigos = {c["cod"] for c in cidades}
    linhas = sqlite3.connect(gpkg).execute(
        "select CD_LOCALIDADE, NM_LOCALIDADE, CD_MUN, LAT_LOCALIDADE, LONG_LOCALIDADE "
        "from MG_localidades_2022 where CT_LOCALIDADE = 'Vila'").fetchall()
    distritos = sorted(({"cod": cod, "nome": nome, "mun": mun, "lat": round(lat, 4), "lon": round(lon, 4)}
                        for cod, nome, mun, lat, lon in linhas if mun in codigos),
                       key=lambda d: (d["nome"], d["mun"]))
    (PROJETO / "distritos.js").write_text(
        "// Gerado por ferramentas/gerar_distritos.py (IBGE, Localidades 2022: sedes de distrito)\n"
        f"const DISTRITOS = {json.dumps(distritos, ensure_ascii=False, separators=(',', ':'))};\n", encoding="utf-8")
    print(f"{len(distritos)} distritos em {len({d['mun'] for d in distritos})} municípios")


if __name__ == "__main__":
    main(sys.argv[1])
