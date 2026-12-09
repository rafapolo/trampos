# Tour do trampos

Webdoc de 93 s (teto 120 s), motor `tour.js` + `som.js` copiados da skill webdoc sem mudança; roteiro, adaptador e tema em `tour-trampos.js`. Números em `dados/fatos.json` (`pipeline/fatos.py`), conferidos por outra via em `achados.md`.

## Cenas
| # | id | câmera | vista | frase (pt) |
|---|---|---|---|---|
| 1 | abertura | Brasil z3,35 | assistente administrativo, 31/12 | {total_mi} milhões de empregos formais; o mais comum: assistente administrativo |
| 2 | caras | Brasil z3,85, `fase` 0→4 troca a ocupação | escritório → linha de produção → professor → campo | a ocupação mais comum por município |
| 3 | caminhao | Brasil | motorista de caminhão | {caminhao_munis} municípios; 5 maiores = {caminhao_top5}% |
| 4 | analista | Sudeste z5,3 | analista de sistemas | 5 cidades = {analista_top5}% |
| 5 | sp | São Paulo z8,6 | escritório (todas) | {sp_pct}% do emprego formal, 1 em cada {sp_um_em} |
| 6 | ceramica | Santa Gertrudes z9,4 | ceramista, QL | {sg_pct}% dos empregos |
| 7 | calcados | Horizonte z9,1 | costurador de calçados, QL | 1 em cada {hz_um_em} |
| 8 | melao | Icapuí z9,4 | frutíferas rasteiras, QL | {ic_pct}% |
| 9 | safra | Patrocínio z7,2, `med` 0→1 troca 31/12 por média | café | {pat_dez} → {pat_med} |
| 10 | fecho | Sudeste z4,6 | café, média do ano | +{cafe_mais}% na média do ano |

## Som: relógio de ponto
Lá, pentatônica maior, 92 bpm. Tique seco a cada tempo (o relógio), golpe grave no compasso onde há laranja (o ponto batido), contratempo em tela densa. Timbre pelo grupo da ocupação à vista: escritório = teclas (quadrada curta), escola = sino, serviço = triângulo, campo = madeira, fábrica = metal inarmônico; cinza (abaixo do limite) = seno baixinho. De ouvido ninguém conferiu ainda.

## Testes
`tour.test.ts` (12 testes, chromium do Playwright com WebGL por software): convite, fim em pt e en, canto, trava, som, ♪ fora do tour, música por vista, movimento reduzido, celular.
