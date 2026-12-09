#!/usr/bin/env python3
"""Converte `pipeline/bruto/*.csv` nos arquivos estáticos de `dados/`.

  dados/municipios.json  [[id, nome, uf, total, lon, lat, capital, total_m], ...]  (total_m = meses no ano; ÷12 = média)
                          (índice = posição; total = vínculos ativos do município; lon/lat da sede, null se não há)
  dados/vizinhos.geojson países vizinhos (Natural Earth 1:50m), fundo do mapa
  dados/cbo.json         {"ano", "total", "total_m", "cats": [{cod, nome, oficial, total, total_m,
                          ocup: [[cod, nome_curto, total_31dez, max_31dez, total_media, max_media, nome_oficial], ...]}]}
  dados/cubo/<cat>.bin   u32 linhas | u16 mun[linhas] | u16 ocup[linhas] | u32 n[linhas] | u32 m[linhas]
                          (n = vínculos ativos em 31/12; m = meses trabalhados no ano, média mensal = m/12)
                          (ocup = posição da ocupação em cats[i].ocup; linhas ordenadas por ocupação)
"""

import json
import re
import shutil
from pathlib import Path

import numpy as np
import polars as pl

RAIZ = Path(__file__).parent
BRUTO = RAIZ / "bruto"
SAIDA = RAIZ.parent / "dados"
TOPO = RAIZ.parent / "dados" / "brasil.topo.json"
ANO = 2025
TOTAL_ESPERADO = 60_691_770  # vínculos ativos em 31/12/2025 (conferido nos microdados)

MINUSC = {"a", "à", "ao", "aos", "as", "às", "com", "da", "das", "de", "do", "dos", "e", "em", "na", "nas",
          "no", "nos", "o", "os", "ou", "para", "por", "sem"}


def nome_bonito(s: str) -> str:
    """'Oficial General Da Aeronáutica' -> 'Oficial general da aeronáutica'."""
    s = re.sub(r"\s+", " ", s.strip())
    palavras = s.split(" ")
    out = []
    for i, p in enumerate(palavras):
        if i == 0:
            out.append(p[:1].upper() + p[1:].lower() if not p.isupper() or len(p) > 4 else p)
        elif p.isupper() and len(p) <= 4 and p.isalpha() and p.lower() not in MINUSC:
            out.append(p)  # siglas: SUS, TI, CNC
        else:
            out.append(p.lower())
    return " ".join(out)


# Nomes curtos: categorias escritas à mão, ocupações geradas por nomes_curtos.py (oficial fica para busca e ficha)
CATS = json.loads((RAIZ / "categorias.json").read_text())
CURTOS = {}
if (RAIZ / "nomes_curtos.jsonl").exists():
    for _l in (RAIZ / "nomes_curtos.jsonl").read_text().splitlines():
        _d = json.loads(_l)
        CURTOS[_d["cbo"]] = _d["curto"][:1].upper() + _d["curto"][1:]
CURTOS["XXXXXX"] = "Não identificada"


def main() -> None:
    cubo = pl.read_csv(BRUTO / "cubo.csv", schema_overrides={"mun": pl.Utf8, "cbo": pl.Utf8, "n": pl.Int64, "m": pl.Int64})
    cbo = pl.read_csv(BRUTO / "cbo.csv", schema_overrides={"cbo": pl.Utf8, "cat": pl.Utf8})
    mun = pl.read_csv(BRUTO / "municipios.csv", schema_overrides={"id": pl.Utf8})

    total = cubo["n"].sum()
    assert total == TOTAL_ESPERADO, f"soma do cubo {total} != {TOTAL_ESPERADO}"

    # Municípios: o que não casa com o diretório não tem onde ir no mapa.
    mun = mun.with_row_index("idx")
    sem_mun = cubo.join(mun.select("id"), left_on="mun", right_on="id", how="anti")
    print(f"vínculos sem município válido: {sem_mun['n'].sum():,} ({sem_mun['mun'].n_unique()} códigos: "
          f"{sem_mun.group_by('mun').agg(pl.col('n').sum()).sort('n', descending=True).head(5).rows()})")
    cubo = cubo.join(mun.select("id", "idx"), left_on="mun", right_on="id", how="inner")

    tot_mun = cubo.group_by("idx").agg(pl.col("n").sum().alias("total"), pl.col("m").sum().alias("total_m"))
    mun = mun.join(tot_mun, on="idx", how="left").with_columns(pl.col("total").fill_null(0), pl.col("total_m").fill_null(0)).sort("idx")

    # Municípios sem polígono no topojson
    if TOPO.exists():
        topo = json.loads(TOPO.read_text())
        ids_geo = {str(g["properties"]["id"]) for g in topo["objects"]["mun"]["geometries"]}
        sem_geo = mun.filter(~pl.col("id").is_in(list(ids_geo)) & (pl.col("total") > 0))
        print(f"municípios com vínculo e sem polígono: {sem_geo.height} "
              f"({sem_geo['total'].sum():,} vínculos) {sem_geo.select('id', 'nome', 'uf', 'total').rows()}")

    # Ocupações: categoria = subgrupo principal (2 primeiros dígitos); fora do diretório = 'XX'.
    cbo = cbo.with_columns(pl.col("nome").map_elements(nome_bonito, return_dtype=pl.Utf8),
                           pl.col("nome_cat").map_elements(nome_bonito, return_dtype=pl.Utf8))
    extra = pl.DataFrame({"cbo": ["XXXXXX"], "nome": ["Ocupação não identificada (CBO inválida ou vazia)"],
                          "cat": ["XX"], "nome_cat": ["Ocupação não identificada"]})
    cbo = pl.concat([cbo, extra])
    cubo = cubo.join(cbo.select("cbo", "cat"), on="cbo", how="left")
    assert cubo["cat"].null_count() == 0

    por_ocup = (cubo.group_by("cbo").agg(pl.col("n").sum().alias("total"), pl.col("n").max().alias("max"),
                                         pl.col("m").sum().alias("total_m"), pl.col("m").max().alias("max_m"))
                .join(cbo, on="cbo").sort(["cat", "total"], descending=[False, True]))

    (SAIDA / "cubo").mkdir(parents=True, exist_ok=True)
    for f in (SAIDA / "cubo").glob("*.bin"):
        f.unlink()

    cats = []
    soma_bin = 0
    for (cat,), occ in por_ocup.group_by(["cat"], maintain_order=True):
        occ = occ.sort("total", descending=True).with_row_index("oi")
        cats.append({"cod": cat, "nome": CATS.get(cat, occ["nome_cat"][0]), "oficial": occ["nome_cat"][0],
                     "total": int(occ["total"].sum()),
                     "total_m": round(occ["total_m"].sum() / 12),
                     "ocup": [[r["cbo"], CURTOS.get(r["cbo"], r["nome"]), int(r["total"]), int(r["max"]),
                               round(r["total_m"] / 12), round(r["max_m"] / 12), r["nome"]]
                              for r in occ.iter_rows(named=True)]})
        linhas = (cubo.filter(pl.col("cat") == cat).join(occ.select("cbo", "oi"), on="cbo")
                  .sort(["oi", "idx"]))
        k = linhas.height
        buf = (np.array([k], np.uint32).tobytes()
               + linhas["idx"].cast(pl.UInt16).to_numpy().tobytes()
               + linhas["oi"].cast(pl.UInt16).to_numpy().tobytes()
               + linhas["n"].cast(pl.UInt32).to_numpy().tobytes()
               + linhas["m"].cast(pl.UInt32).to_numpy().tobytes())
        (SAIDA / "cubo" / f"{cat}.bin").write_bytes(buf)
        soma_bin += int(linhas["n"].sum())

    soma_mun = int(mun["total"].sum())
    assert soma_bin == soma_mun, (soma_bin, soma_mun)
    print(f"cubo: {soma_bin:,} vínculos em {len(cats)} categorias, {por_ocup.height} ocupações")

    (SAIDA / "cbo.json").write_text(json.dumps(
        {"ano": ANO, "total": soma_bin, "total_m": round(int(mun["total_m"].sum()) / 12), "cats": cats}, ensure_ascii=False, separators=(",", ":")))
    (SAIDA / "municipios.json").write_text(json.dumps(
        [[r["id"], r["nome"], r["uf"], int(r["total"]), r["lon"], r["lat"], int(r["capital"]), int(r["total_m"])]
         for r in mun.iter_rows(named=True)],
        ensure_ascii=False, separators=(",", ":")))


def vizinhos() -> None:
    """América do Sul sem o Brasil, mais a Guiana Francesa (que no Natural Earth é parte da França)."""
    d = json.loads((BRUTO / "paises.geojson").read_text())
    arred = lambda c: [arred(x) for x in c] if isinstance(c[0], list) else [round(c[0], 3), round(c[1], 3)]
    out = []
    for f in d["features"]:
        pr, g = f["properties"], f["geometry"]
        if pr.get("CONTINENT") == "South America" and pr["ADM0_A3"] != "BRA":
            out.append({"type": "Feature", "properties": {"nome": pr["NAME"]}, "geometry": {"type": g["type"], "coordinates": arred(g["coordinates"])}})
        elif pr["ADM0_A3"] == "FRA":
            partes = [p for p in g["coordinates"] if -56 < p[0][0][0] < -51 and 1 < p[0][0][1] < 7]
            out.append({"type": "Feature", "properties": {"nome": "Guiana Francesa"},
                        "geometry": {"type": "MultiPolygon", "coordinates": arred(partes)}})
    (SAIDA / "vizinhos.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": out}, separators=(",", ":")))
    print(f"vizinhos: {len(out)} países")


if __name__ == "__main__":
    if not TOPO.exists():
        shutil.copy(RAIZ.parent.parent / "rais" / "docs" / "data" / "brasil.topo.json", TOPO)
    main()
    vizinhos()
