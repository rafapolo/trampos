# trampos

**Onde cada ocupação está no Brasil.** Escolha uma categoria e uma ocupação: o mapa acende os municípios que passam do limite, com um ponto para cada N trabalhadores, no estilo dos mapas de densidade de pontos.

**→ [rafapolo.github.io/trampos](https://rafapolo.github.io/trampos/)** · tour de 2 minutos: [rafapolo.github.io/trampos/tour](https://rafapolo.github.io/trampos/tour/)

![Motoristas de caminhão no Brasil, RAIS 2025](docs/img/mapa.jpg)

## O que dá para fazer

- **Categoria → ocupação**: 46 categorias (subgrupos da CBO, com nomes simplificados) e 2.678 ocupações, em listas navegáveis pelas setas; a busca aceita o nome curto, o oficial ou o código CBO.
- **Contar**: *média do ano* (média dos vínculos ativos em cada mês, pega o trabalho de safra) ou *em 31/12* (o estoque oficial da RAIS).
- **Limite**: *nº* de trabalhadores (padrão 2.500) ou *concentração* (quociente locacional: a parte da ocupação no município dividida pela parte no país; padrão 2×, com piso de 100 trabalhadores).
- Municípios abaixo do limite ficam em cinza; acima, em laranja com três faixas de brilho. Ranking dos 10 maiores no painel, ficha ao passar o mouse, estado no endereço para compartilhar.
- **Tour** (▶ Tour): um filme de 1 min 33 s, com música gerada na hora do que está na tela (♪ liga o som também fora do tour; tecla M). `?lang=en` em inglês.

## Dados

RAIS 2025 (Ministério do Trabalho e Emprego), vínculos formais por município do estabelecimento e ocupação CBO 2002, via tabelas da [Base dos Dados](https://basedosdados.org); contornos municipais do IBGE (geobr) e países vizinhos do Natural Earth.

- 60.691.770 vínculos ativos em 31/12/2025; 3.066 sem município ficam fora dos pontos.
- A RAIS cobre só o emprego formal (CLT e estatutário): dono, autônomo e informal não aparecem.
- O vínculo conta no município de quem o declarou, que nem sempre é onde a pessoa trabalha.
- Os pontos são sorteados dentro do município: mostram quantidade, não endereço.

## Rodar

```
bun install
bun run dev      # http://localhost:8795/
bun run build    # dist/: HTML com CSS e JS embutidos e minificados, sw.js por commit
bun run test     # suíte do tour (Playwright), com TOUR_URL=http://localhost:8796/ e bun run dist
```

Refazer os dados (precisa de um DuckDB com as tabelas da Base dos Dados, acessível por SSH):

```
TRAMPOS_HOST=máquina TRAMPOS_DB=caminho.duckdb bun run dados
```

`pipeline/extrai.py` consulta, `constroi.py` gera `dados/` (cubos binários por categoria: `u32 k | u16 município[k] | u16 ocupação[k] | u32 31/12[k] | u32 meses[k]`), `fatos.py` conta os números do tour. Os nomes curtos das ocupações vêm de `pipeline/nomes_curtos.py`.

Deploy: GitHub Actions (`.github/workflows/pages.yml`) builda e publica no GitHub Pages a cada push na `main`.
