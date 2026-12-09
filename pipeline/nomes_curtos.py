#!/usr/bin/env python3
"""Gera nomes curtos para as ocupações da CBO com o opencode (modelo gratuito), em lotes paralelos.

Saída: pipeline/nomes_curtos.jsonl, uma linha {"cbo", "curto"} por ocupação; rodar de novo só
completa o que falta. Depois, constroi.py usa o nome curto e guarda o oficial para busca e ficha.

Uso: python3 pipeline/nomes_curtos.py [modelo] [--teste]
"""

import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import polars as pl

RAIZ = Path(__file__).parent
SAIDA = RAIZ / "nomes_curtos.jsonl"
MODELO = next((a for a in sys.argv[1:] if not a.startswith("--")), "opencode/deepseek-v4.1-flash-free")
LOTE = 25
PARALELO = 6
TIMEOUT = 240

PROMPT = """Você reescreve nomes oficiais de ocupações da CBO (Classificação Brasileira de Ocupações) em versões curtas e simples, em português do Brasil, para um menu de site.
Regras:
- Máximo de 40 caracteres; quanto mais curto, melhor, sem perder o que distingue a ocupação das outras da mesma categoria.
- Use a palavra que as pessoas usam no dia a dia (ex.: "Motorista de caminhão", "Professor de ensino fundamental", "Caixa de loja").
- Mantenha o detalhe que diferencia ocupações parecidas (ex.: "(bovinos corte)" vira "Pecuária de corte"; "primeira a quarta série" vira "1º ao 5º ano").
- Não invente informação. Não use siglas obscuras. Primeira letra maiúscula, o resto minúsculo (exceto nomes próprios e siglas comuns como TI, SUS).
- Masculino genérico como no original.
Não use ferramentas. Responda SOMENTE com JSONL, uma linha por ocupação, no formato {{"cbo": "<código>", "curto": "<nome curto>"}}, sem texto antes ou depois.

Categoria: {categoria}
Ocupações:
{itens}"""


def feitos() -> dict:
    if not SAIDA.exists():
        return {}
    out = {}
    for linha in SAIDA.read_text().splitlines():
        try:
            d = json.loads(linha)
            out[d["cbo"]] = d["curto"]
        except (json.JSONDecodeError, KeyError):
            pass
    return out


def lote(categoria: str, itens: list[tuple[str, str]]) -> dict:
    texto = "\n".join(f'{c}: {n}' for c, n in itens)
    ids = {c for c, _ in itens}
    for _ in range(3):
        try:
            r = subprocess.run(["opencode", "run", "-m", MODELO, PROMPT.format(categoria=categoria, itens=texto)],
                               capture_output=True, text=True, timeout=TIMEOUT)
        except subprocess.TimeoutExpired:
            continue
        got = {}
        for linha in r.stdout.splitlines():
            m = re.search(r"\{.*\}", linha)
            if not m:
                continue
            try:
                d = json.loads(m.group(0))
            except json.JSONDecodeError:
                continue
            if d.get("cbo") in ids and isinstance(d.get("curto"), str) and 2 < len(d["curto"]) <= 60:
                got[d["cbo"]] = d["curto"].strip()
        if len(got) >= 0.8 * len(ids):
            return got
    return {}


def main() -> None:
    cbo = pl.read_csv(RAIZ / "bruto" / "cbo.csv", schema_overrides={"cbo": pl.Utf8, "cat": pl.Utf8})
    usados = set(pl.read_csv(RAIZ / "bruto" / "cubo.csv", columns=["cbo"], schema_overrides={"cbo": pl.Utf8})["cbo"].unique())
    cbo = cbo.filter(pl.col("cbo").is_in(list(usados)))
    ja = feitos()
    falta = cbo.filter(~pl.col("cbo").is_in(list(ja)))
    lotes = []
    for (cat, nome_cat), g in falta.group_by(["cat", "nome_cat"], maintain_order=True):
        rows = list(zip(g["cbo"], g["nome"]))
        lotes += [(nome_cat, rows[i:i + LOTE]) for i in range(0, len(rows), LOTE)]
    if "--teste" in sys.argv:
        lotes = lotes[:1]
    print(f"{len(ja)} feitos, {falta.height} faltam em {len(lotes)} lotes ({MODELO})", flush=True)
    with ThreadPoolExecutor(PARALELO) as ex, SAIDA.open("a") as f:
        futs = {ex.submit(lote, c, it): (c, it) for c, it in lotes}
        for k, fu in enumerate(as_completed(futs), 1):
            got = fu.result()
            for c, n in got.items():
                f.write(json.dumps({"cbo": c, "curto": n}, ensure_ascii=False) + "\n")
            f.flush()
            print(f"[{k}/{len(lotes)}] {len(got)}/{len(futs[fu][1])} · {futs[fu][0][:40]}", flush=True)


if __name__ == "__main__":
    main()
