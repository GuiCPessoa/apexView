# Bolão

Palpites de cada GP no site (`#/bolao`), com login Google e dados no Firestore do projeto
Firebase "apexView" (plano gratuito Spark). Só diversão: sem dinheiro e sem prêmios.

## Peças

| Peça | Onde | O que faz |
| --- | --- | --- |
| Tela | `web/src/views/BolaoView.tsx`, `BolaoPanels.tsx`, `bolao.css` | Palpite, Ranking, Resultados, Campeões e Carreira |
| Regras e tipos | `web/src/lib/bolao.ts` | pontuação, capacetes, estado do palpite (testado em `bolao.test.ts`) |
| Acesso ao banco | `web/src/lib/bolaoStore.ts` | lê corridas e pontos; grava perfil, apelido e palpites |
| Regras do Firestore | `firebase/firestore.rules` | quem lê e grava o quê (publicar no console ao mudar) |
| Robô | `pipeline/bolao.py` | abre corridas, fecha palpites e calcula pontos, ranking e capacetes |
| Agendamento | `.github/workflows/bolao.yml` | roda o robô a cada 30 min (aos 20 e 50) |
| Imagens | `web/public/bolao/` | capacetes de nível e especiais |

A pontuação existe em dois lugares (Python no robô e TypeScript na tela, para explicar os
pontos). Mudou uma regra? Mude as duas e os testes (`pipeline/tests/test_bolao.py` e
`web/src/lib/bolao.test.ts` conferem o mesmo palpite de 21 pontos e o máximo de 88).

## Pontuação (por GP, máximo 88)

| Acerto | Pontos |
| --- | --- |
| Posição exata no pódio | 10 cada |
| No pódio, outra posição | 5 |
| Pódio na ordem exata | +10 |
| Piloto certo entre os 10 | 2 cada |
| … e na posição exata | +1 |
| Safety car (o virtual não conta) | 3 |
| Pole position | 5 |
| Volta mais rápida | 3 |
| Abandonos (0, 1, 2 ou 3+) | 3 |
| Equipe que mais pontua (empate: vale qualquer uma) | 4 |
| Campeão de pilotos / de construtores | 50 cada |

O resultado vem de `data/`: top 10 e abandonos de `R/results.json`, pole de `Q/results.json`,
volta mais rápida de `R/laps.json` (sem voltas apagadas) e safety car de `R/track_status.json`
(código 4). Se a corrida mudar depois (punição), o robô pontua de novo.

## Firestore

| Documento | Quem grava | Conteúdo |
| --- | --- | --- |
| `races/{id}` | robô | corrida (`2027-01` ou `teste-2026-21`), `lockAt`, grid, equipes e resultado |
| `races/{id}/picks/{uid}` | jogador | palpite; só até `lockAt` |
| `seasons/{escopo}` e `.../champs/{uid}` | robô / jogador | palpite de campeões |
| `profiles/{uid}`, `nicks/{apelido}` | jogador | apelido único, cor e foto (256 × 256) |
| `scores/meta` | robô | temporada mostrada (`{"scope": "2027"}` ou `"teste"`) |
| `scores/{escopo}` e `.../rounds/{id}` | robô | ranking e pontos de cada corrida |
| `scores/career`, `scores/career-teste` | robô | pontos da conta e capacetes especiais |

## Ligar o robô (uma vez)

O robô grava no Firestore com uma **conta de serviço** do Firebase. A chave é um segredo: ela
nunca entra no repositório.

1. Console do Firebase › projeto apexView › engrenagem › **Configurações do projeto** ›
   aba **Contas de serviço** › **Gerar nova chave privada**. Baixa um arquivo `.json`.
2. GitHub › repositório › **Settings › Secrets and variables › Actions › New repository
   secret**. Nome `FIREBASE_SERVICE_ACCOUNT`; valor: o conteúdo inteiro do `.json`.
3. Apague o `.json` do computador.
4. Aba **Actions › Bolão › Run workflow** com a ação `sync` para conferir (o log mostra o que
   foi aberto ou pontuado).

Sem o Secret, o robô só avisa no log e não faz nada.

## Rodadas de teste

Para testar com amigos antes de 2027, reabrindo corridas de 2026 já disputadas:

- **Actions › Bolão › Run workflow**, ação `test-open`, ano `2026`, a rodada e por quantas
  horas os palpites ficam abertos. A pontuação sai na primeira execução depois do fechamento.
- `test-champs` abre o palpite de campeões de 2026 (só depois da classificação final).
- `test-reset` apaga corridas, palpites, ranking e carreira de teste. Rode antes de 2027.

Na linha de comando (com a chave no ambiente): `python bolao.py test-open 2026 21 --hours 48`,
`python bolao.py sync --dry-run` (mostra o que faria, sem gravar).

## Custo

Tudo cabe no plano Spark: leituras na casa das centenas por visita de cada jogador e por
execução do robô, contra 50 mil grátis por dia.
