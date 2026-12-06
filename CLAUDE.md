import { locale, ord, t } from './lib/i18n'
# F1 Interactive Race Visualization

Projeto pessoal e **gratuito** de visualização de corridas, treinos e classificações de Fórmula 1: telemetria, mapa da pista, standings de pilotos e equipes e, opcionalmente, dados ao vivo.

Leia `INICIO.md` para o guia completo (arquitetura, setup, roadmap e riscos).

## Stack
- **Pipeline:** Python 3.10+ com FastF1 e Jolpica-F1 (`pipeline/`)
- **Frontend:** Vite + React + TypeScript, D3 (mapa da pista) e uPlot (telemetria) (`web/`)
- **Ao vivo (fase 6):** LiveF1 + FastAPI + WebSocket (`live/`)
- **Hospedagem:** site estático no GitHub Pages ou Vercel (planos gratuitos)

## Estrutura
- `pipeline/` coleta e exporta os dados; `pipeline/cache/` é o cache do FastF1 (ignorado no git)
- `data/{ano}/{gp}/{sessao}/` saída dos scripts, consumida pelo frontend
- `web/` frontend; `live/` backend ao vivo; `docs/` documentação (incluindo `docs/data-format.md`)

## Convenções
- Tempos em **segundos (float)**, distância em **metros**, velocidade em **km/h**.
- Pilotos identificados pela **abreviação de 3 letras** (`VER`, `HAM`).
- Um arquivo por sessão e tipo de dado: `results.json`, `laps.json`, `meta.json`, `telemetry/{DRV}.json.gz`.
- Todo `meta.json` traz ano, GP, tipo de sessão, data de geração e versão do FastF1.
- Telemetria é pesada: exportar por piloto, com downsampling (~4–10 Hz) e compressão.
- Mudou o formato dos dados? Atualize `docs/data-format.md` e os tipos em `web/src/types/`.
- O site tem português e inglês: todo texto novo da interface vai em par, `t('Texto', 'Text')` de `web/src/lib/i18n.ts` (posição: `ord(n)`; datas e números: `locale()`). Textos do Guia em inglês: `web/src/guide/topics.en.tsx` e `wheel.en.ts`.

## Comandos
- Pipeline: `cd pipeline && source .venv/bin/activate` (Windows: `.venv\Scripts\activate`), depois `python export_session.py 2024 Monza R` (sessão, exige login F1 TV) ou `python export_standings.py 2026` (calendário e classificação) ou `python export_drivers.py 2026` (carreira dos pilotos, para a tela Pilotos) ou `python export_circuits.py 2026` (traçado geográfico dos circuitos, para o globo do Calendário; rodar quando o calendário mudar) ou `python export_season.py 2024 2025 2026` (temporadas inteiras, só corridas). Imagens da tela H2H: `python prepare_images.py 2026 --drivers PASTA --teams PASTA` (fotos dos pilotos e logotipos das equipes, fornecidos à mão)
- Bolão (palpites no site): robô `cd pipeline && python bolao.py sync` (precisa do Secret `FIREBASE_SERVICE_ACCOUNT`), agendado em `.github/workflows/bolao.yml`; rodadas de teste e passo a passo em `docs/bolao.md`
- Publicação automática na nuvem: `.github/workflows/publish-data.yml` (GitHub Actions, a cada 30 min, todos os dias) roda `auto_publish.py --ci` com o login F1 TV nos Secrets `F1_USERNAME`/`F1_PASSWORD`
- Publicação automática (macOS, reserva): `cd pipeline && ./install_auto_publish.sh` liga o `auto_publish.py` a cada 30 min. Ele exporta cada sessão que acabou, commita só `data/` e faz push para o `main`, a partir da pasta `../apexView-publish`. Log em `~/Library/Logs/apexView/auto_publish.log`
- Frontend: `cd web && npm install && npm run dev`
- Ao vivo: `cd live && source .venv/bin/activate`, depois `python server.py` (automático: ao vivo no horário das sessões do `calendar.json`; fora delas, o site escolhe a sessão a simular). Forçar: `python server.py live` ou `python server.py replay [ARQUIVO]`
- Testes do pipeline: `cd pipeline && pytest`; do ao vivo: `cd live && pytest`
- Testes do frontend (lógica em `web/src/lib`): `cd web && npm test`

## Regras do projeto
- Manter tudo **gratuito**. Avise antes de propor qualquer serviço pago.
- O feed de live timing não é documentado e pode mudar sem aviso. Uso apenas pessoal e não comercial. Isole o acesso ao LiveF1 em um único módulo.
- Respeite o rate limit do Jolpica e use sempre o cache do FastF1.
- Comece com 1–2 corridas antes de exportar uma temporada inteira.
- Cada fase do roadmap termina com algo **visível e funcionando no navegador**.
- Não faça push, force push, deploy ou publique dados sem confirmação do usuário.
- Nunca versione segredos, `pipeline/cache/`, `.venv/` ou `node_modules/`.
- Idioma: responda e documente em **português do Brasil**; nomes de código em inglês.

## Agents (`.claude/agents/`)
- `f1-planner`: quebra fases em tarefas e mantém o roadmap
- `f1-data-engineer`: scripts de exportação e formato dos dados
- `f1-viz-frontend`: componentes React, mapa da pista e gráficos
- `f1-live-stream`: modo ao vivo (LiveF1, FastAPI, WebSocket)
- `f1-qa-reviewer`: revisão de código, validação de dados e testes
- `f1-devops`: deploy gratuito e GitHub Actions
