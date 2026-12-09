#!/usr/bin/env python3
"""Números do webdoc (design/achados.md), contados dos mesmos arquivos que a página carrega → dados/fatos.json.

Rodar depois de constroi.py. A conferência por outra via (SQL nos microdados) está em achados.md.
"""

import json
import struct
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

D = Path(__file__).parent.parent / "dados"
M = json.loads((D / "municipios.json").read_text())
C = json.loads((D / "cbo.json").read_text())
ID = {r[0]: i for i, r in enumerate(M)}

dez = defaultdict(dict)     # cbo -> {mun: vínculos em 31/12}
med = defaultdict(dict)     # cbo -> {mun: média do ano}
for cat in C["cats"]:
    b = (D / "cubo" / f"{cat['cod']}.bin").read_bytes()
    k = struct.unpack("<I", b[:4])[0]
    mu = np.frombuffer(b, np.uint16, k, 4); oc = np.frombuffer(b, np.uint16, k, 4 + 2 * k)
    n = np.frombuffer(b, np.uint32, k, 4 + 4 * k); m = np.frombuffer(b, np.uint32, k, 4 + 8 * k)
    for j in range(k):
        o = cat["ocup"][oc[j]][0]
        if n[j]: dez[o][int(mu[j])] = int(n[j])
        if m[j]: med[o][int(mu[j])] = m[j] / 12

tot = C["total"]
tot_mun = {i: r[3] for i, r in enumerate(M)}

# ocupação com mais vínculos em cada município (sem a "não identificada"; empate: menor código)
melhor = {}
for o in sorted(dez):
    if o == "XXXXXX":
        continue
    for i, v in dez[o].items():
        if i not in melhor or v > melhor[i][1]:
            melhor[i] = (o, v)
caras = Counter(o for o, _ in melhor.values())


def top_pct(o, k=5):
    v = sorted(dez[o].values(), reverse=True)
    return 100 * sum(v[:k]) / sum(v)


def pct(o, mun):
    i = ID[mun]
    return 100 * dez[o][i] / tot_mun[i]


SP, SG, HZ, IC, PAT = "3550308", "3546702", "2305233", "2305357", "3148103"
F = {
    "total_mi": tot / 1e6,
    "assist_mi": sum(dez["411010"].values()) / 1e6,
    "caras_escritorio": caras["411010"], "caras_fabrica": caras["784205"],
    "caras_escola": caras["231210"], "caras_campo": caras["621005"],
    "caminhao_munis": len(dez["782510"]), "caminhao_top5": top_pct("782510"),
    "analista_top5": top_pct("212405"),
    "sp_pct": 100 * tot_mun[ID[SP]] / tot, "sp_um_em": round(tot / tot_mun[ID[SP]]),
    "sg_pct": pct("752305", SG), "hz_um_em": round(100 / pct("764205", HZ)), "ic_pct": pct("622510", IC),
    "pat_dez": dez["622610"][ID[PAT]], "pat_med": round(med["622610"][ID[PAT]]),
    "cafe_mais": 100 * (sum(med["622610"].values()) / sum(dez["622610"].values()) - 1),
}
nomes = {SG: "Santa Gertrudes", HZ: "Horizonte", IC: "Icapuí", PAT: "Patrocínio"}
for mun, nome in nomes.items():
    assert M[ID[mun]][1] == nome, (mun, M[ID[mun]][1])
(D / "fatos.json").write_text(json.dumps({k: round(v, 4) for k, v in F.items()}, ensure_ascii=False, indent=1))
for k, v in F.items():
    print(f"{k:18} {v:,.3f}")
