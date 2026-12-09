#!/usr/bin/env python3
"""Extrai da RAIS 2025 (DuckDB com as tabelas da Base dos Dados, via SSH) os CSVs de `pipeline/bruto/`.

Consulta um DuckDB com as tabelas da Base dos Dados (br_me_rais, br_bd_diretorios_brasil, br_geobr_mapas); o resultado é pequeno (~1,5 mi de linhas)
e vem direto pelo stdout em CSV.

Uso: TRAMPOS_HOST=máquina TRAMPOS_DB=caminho.duckdb python3 pipeline/extrai.py [cubo|cbo|municipios]
"""

import os
import subprocess
from pathlib import Path

HOST = os.environ.get("TRAMPOS_HOST", "localhost")         # máquina com o espelho da Base dos Dados (via SSH)
DB = os.environ.get("TRAMPOS_DB", "basedosdados.duckdb")
DUCKDB = os.environ.get("TRAMPOS_DUCKDB", "duckdb")
ANO = 2025
BRUTO = Path(__file__).parent / "bruto"

# Estoque em 31/12 (linha da RAIS é vínculo que existiu no ano, não emprego).
# CBO fora do diretório (inválido, nulo, desativado) vira 'XXXXXX': nada some da soma.
CONSULTAS = {
    # n = estoque em 31/12; m = meses trabalhados no ano (soma; média mensal = m/12), que pega o
    # trabalho sazonal (colheita) que já acabou em dezembro. mes_* sem evento é 0 desde 2023.
    "cubo": f"""
        WITH v AS (
          SELECT id_municipio, cbo_2002,
                 count(*) FILTER (WHERE vinculo_ativo_3112 = '1') AS n,
                 sum(greatest(0, (CASE WHEN mes_desligamento BETWEEN 1 AND 12 THEN mes_desligamento ELSE 12 END)
                                - (CASE WHEN mes_admissao BETWEEN 1 AND 12 THEN mes_admissao ELSE 1 END) + 1)) AS m
          FROM br_me_rais.microdados_vinculos
          WHERE ano = {ANO}
          GROUP BY ALL)
        SELECT v.id_municipio AS mun,
               CASE WHEN c.cbo_2002 IS NULL THEN 'XXXXXX' ELSE v.cbo_2002 END AS cbo,
               sum(v.n) AS n, sum(v.m) AS m
        FROM v LEFT JOIN (SELECT DISTINCT cbo_2002 FROM br_bd_diretorios_brasil.cbo_2002) c USING (cbo_2002)
        GROUP BY ALL ORDER BY cbo, mun""",
    "cbo": """
        SELECT cbo_2002 AS cbo, any_value(descricao) AS nome,
               any_value(subgrupo_principal) AS cat, any_value(descricao_subgrupo_principal) AS nome_cat
        FROM br_bd_diretorios_brasil.cbo_2002 GROUP BY 1 ORDER BY 1""",
    # sede (2010) é onde fica a cidade; o centroide do polígono cai no mato em município grande
    "municipios": """
        SELECT m.id_municipio AS id, m.nome, m.sigla_uf AS uf, coalesce(m.capital_uf, 0) AS capital,
               round(ST_X(s.geometria), 4) AS lon, round(ST_Y(s.geometria), 4) AS lat
        FROM br_bd_diretorios_brasil.municipio m
        LEFT JOIN br_geobr_mapas.sede_municipal s ON s.id_municipio = m.id_municipio AND s.ano = 2010
        ORDER BY 1""",
}


def roda(nome: str, sql: str) -> None:
    script = f"SET enable_progress_bar=false;\nLOAD spatial;\n.output /dev/null\n.output\nCOPY ({sql}) TO '/dev/stdout' (HEADER, DELIMITER ',');\n"
    r = subprocess.run(["ssh", HOST, f"{DUCKDB} -readonly {DB}"], input=script,
                       capture_output=True, text=True, check=True)
    saida = BRUTO / f"{nome}.csv"
    saida.write_text(r.stdout)
    print(f"{nome}: {r.stdout.count(chr(10)) - 1} linhas → {saida}")


# Países vizinhos (Natural Earth 1:50m, domínio público), só para o fundo do mapa.
NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson"


if __name__ == "__main__":
    import sys
    BRUTO.mkdir(exist_ok=True)
    so = set(sys.argv[1:])
    for nome, sql in CONSULTAS.items():
        if not so or nome in so:
            roda(nome, sql)
    if not (BRUTO / "paises.geojson").exists():
        subprocess.run(["curl", "-sfL", "-o", str(BRUTO / "paises.geojson"), NE], check=True)
