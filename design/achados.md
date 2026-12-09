# Achados para o webdoc

Pesquisa de 2026-12-09. Fonte de todos: RAIS 2025 (MTE), vínculos ativos em 31/12 por município do estabelecimento, salvo onde diz "média do ano" (média dos vínculos ativos em cada mês). Primeira via: os arquivos que a página carrega (`dados/cubo/*.bin`). Segunda via: SQL independente nos microdados.

| # | fato (frase) | valor | fonte | esperado (antes) | conferência (outra via) | busca (pt e en) | forma | por que contar |
|---|---|---|---|---|---|---|---|---|
| 1 | A ocupação mais comum do país é assistente administrativo | 2.815.325 | RAIS 2025, 31/12 | 2 a 3 mi, entre escritório, faxina e vendas | SQL: 2.815.325 (0%) | — (é dado do MTE) | típico | abre o filme no Brasil comum, de escritório |
| 2 | Em cada cidade, a ocupação mais comum se divide entre 4 caras: escritório (475 municípios), linha de produção (463), professor (445) e campo (434) | 475 · 463 · 445 · 434 | RAIS 2025, ocupação com mais vínculos em cada município | escritório na maioria, centenas para professor | SQL: 475 · 463 · 445 · 434 (igual, com desempate pelo menor código) | "ocupação mais comum por município RAIS": não achei publicado | contraste | o Brasil não tem uma cara de trabalho só |
| 3 | Motorista de caminhão está em 5.293 municípios; os 5 maiores têm 8% deles | 5.293 · 7,8% | RAIS 2025 | quase todos os municípios | SQL: 5.293 municípios | — | típico | a ocupação espalhada, ao lado da concentrada |
| 4 | Analista de sistemas: 5 cidades têm 53% de todos do país | 52,6% | RAIS 2025, CBO 212405 | 40% a 60% | SQL: 52,6% | "software developers five cities share Brazil": não achei publicado (só estudos por estado) | contraste | a mesma tela, o oposto do caminhão |
| 5 | A cidade de São Paulo sozinha tem 9,1% de todo o emprego formal do país | 9,09% | RAIS 2025 | 8% a 10% | SQL: 9,09% | — | extremo | escala: um em cada 11 empregos formais |
| 6 | Santa Gertrudes (SP): 22% dos empregos formais são de ceramista | 2.490 · 22,4% | RAIS 2025, CBO 752305 | 10% a 25% (polo cerâmico) | SQL: 2.490 · 22,4% | polo cerâmico de Santa Gertrudes: associações falam em ~10,7 mil empregos diretos na região, sem a parcela por ocupação | personagem | cidade inteira feita de uma profissão |
| 7 | Horizonte (CE): 1 em cada 5 empregos formais é costurador de calçados | 5.448 · 20,0% | RAIS 2025, CBO 764205 | 10% a 25% | SQL: 5.448 · 20,0% | não achei publicado | personagem | o polo calçadista migrou do Sul para o Ceará |
| 8 | Icapuí (CE): 27% dos empregos formais estão no cultivo de melão | 1.149 · 26,9% | RAIS 2025, CBO 622510 | 15% a 30% | SQL: 1.149 · 26,9% | **contexto**: perfil do Caravela mostra o cultivo de melão como maior empregador de Icapuí (1.898 vínculos, por atividade CNAE, ano não informado) | extremo | a maior especialização entre municípios com mais de mil vínculos numa ocupação |
| 9 | Café: em 31/12, Patrocínio (MG) tem 335 trabalhadores da cultura de café; na média do ano, 640 | 335 → 640 | RAIS 2025, CBO 622610 | o dobro na safra | SQL: 335 ativos em 31/12; 2.007 vínculos no ano | não achei publicado | tempo (safra) | o dia 31/12 esconde a colheita: virada |
| 10 | No país, o café tem 47% mais gente na média do ano do que em 31/12 | 14.807 → 21.797 | RAIS 2025 | 30% a 80% | soma de meses no SQL: 21.817 (0,1%) | — | tempo | a ocupação mais sazonal entre as que têm mais de 5 mil vínculos |
| 11 | Holambra (SP): 12% dos empregos formais no cultivo de flores | 1.654 · 11,8% | RAIS 2025, CBO 622425 | 10% a 20% | SQL: 1.654 · 11,8% | — | personagem | reserva |
| 12 | Município mediano tem 1.641 empregos formais | 1.641 | RAIS 2025 | 1 a 3 mil | SQL: 1.641 | — | típico | escala humana: o tamanho de uma escola grande |

## Descartados
| fato | motivo |
|---|---|
| Tijucas (SC), preparador de esmaltes, QL 1.682 | QL alto por ocupação rara no país; só 5% dos empregos da cidade: impressiona no número, não na tela |
| Tailândia (PA), dendê, 19,7% | bom, mas repete a forma de Icapuí; fica para outro filme |
| Professor de deficientes múltiplos, 1,32× na média do ano | sazonalidade do ano letivo misturada com contratos temporários; precisa de explicação longa |
