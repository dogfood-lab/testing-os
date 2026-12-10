<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.zh.md">中文</a> | <a href="README.es.md">Español</a> | <a href="README.fr.md">Français</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.it.md">Italiano</a> | <a href="README.md">English</a>
</p>

<p align="center">
  <img src="./assets/logo.png" alt="testing-os" width="280">
</p>

<div align="center">

# testing-os

[![CI](https://github.com/dogfood-lab/testing-os/actions/workflows/ci.yml/badge.svg)](https://github.com/dogfood-lab/testing-os/actions/workflows/ci.yml)
[![codecov](https://codecov.io/gh/dogfood-lab/testing-os/graph/badge.svg)](https://codecov.io/gh/dogfood-lab/testing-os)
[![Pages](https://github.com/dogfood-lab/testing-os/actions/workflows/pages.yml/badge.svg)](https://dogfood-lab.github.io/testing-os/)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/dogfood-lab/testing-os/badge)](https://scorecard.dev/viewer/?uri=github.com/dogfood-lab/testing-os)
[![OpenSSF Melhores Práticas](https://www.bestpractices.dev/projects/17848/badge)](https://www.bestpractices.dev/projects/17848)
[![dogfood](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/dogfood-lab/testing-os/main/indexes/badges/dogfood-lab--testing-os--cli.json)](https://dogfood-lab.github.io/testing-os/handbook/read-model/)
[![Licença: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D22-brightgreen)](package.json)

**Sistema operacional para testes na era da IA**

*Protocolos, repositórios de evidências e ciclos de aprendizado para software assistido por IA.*

<!-- version:start -->
**v1.29.0** — versão atual. Consulte [CHANGELOG.md](CHANGELOG.md) para ver o que foi incluído.
<!-- version:end -->

📖 **[Leia o manual →](https://dogfood-lab.github.io/testing-os/handbook/)**

</div>

---

## O que é isso

`testing-os` registra, verifica e aprende a partir das evidências reais de teste do seu repositório em um fluxo de trabalho nativo de IA. Aponte-o para um repositório e cada execução de teste se torna um registro com confirmação de procedência no qual você pode confiar — não apenas uma aprovação auto-relatada.

O que você obtém:

- **Registros com confirmação de procedência.** Cada envio está vinculado a uma execução real de CI — sem necessidade de chaves, por meio da própria identidade do provedor — antes de ser aceito. O resultado é um repositório de evidências à prova de adulteração e com apenas adições, e não apenas uma marcação verde baseada na confiança.
- **Um contrato de política que você controla.** Declare o que conta como "verificado" em YAML — um DSL de predicados limitado e sem avaliação (`field`/`op`/`value` + `all`/`any`/`not`/`implies`) — e aplique-o em todos os seus repositórios. Valide uma política antes de enviá-la com `dogfood-verify lint`.
- **Um protocolo de enxame de agentes paralelos.** Execute auditorias multiagente em uma base de código e, em seguida, transforme os resultados brutos em padrões e doutrinas reutilizáveis.
- **Uma superfície de status em tempo real.** Registros por repositório, índices e um selo de status, tudo servido a partir de um único repositório de evidências.
- **Uma página que mostra como um repositório funciona.** O Atlas lê os fluxos de trabalho e os manifestos de um repositório, as ferramentas que ele executa, suas importações, gravações e histórico, e escreve `atlas/README.md`: o que entra, o que é executado, onde é armazenado, quem o lê, o que causa falhas, o que mudou desde o último mapa e por onde começar. Nenhuma frase é escrita por uma pessoa; `atlas check` falha no CI quando o mapa para de corresponder ao código, `atlas explain` responde o que um arquivo, diretório ou parte é no sistema, `atlas mcp` permite que um agente faça as mesmas perguntas ao mapa durante uma sessão e cada solicitação de pull recebe o delta estrutural como um comentário. `atlas check` também informa, como avisos, quando um trabalho define uma versão do Node que a ferramenta que ele executa não aceita ou executa `npm ci` de um arquivo de bloqueio que não contém nenhum vínculo nativo para a plataforma do trabalho; e um clone de seu repositório upstream é informado sobre qual referência contém o mapa mais recente.

É o principal monorepos do [Dogfood Lab](https://github.com/dogfood-lab) — oito pacotes `@dogfood-lab/*` por trás de uma CLI `swarm` e uma CLI `atlas`.

## Início Rápido

```bash
npm install -g @dogfood-lab/dogfood-swarm
swarm --help
```

Gostaria de que os resultados dos testes do seu repositório fossem registados aqui? O **[kit inicial `examples/`](examples/)** permite que comece a utilizá-lo em cinco minutos (`dogfood-report` cria o envio; `dogfood-init` define a estrutura do fluxo de trabalho). O guia do operador, a referência da CLI, a referência do esquema e as receitas de integração estão disponíveis no **[manual](https://dogfood-lab.github.io/testing-os/handbook/)**. Os detalhes de cada versão estão em [CHANGELOG.md](CHANGELOG.md).

## Execute-o para uma frota privada

O site público renderiza todos os repositórios públicos que adotaram o Atlas. Para repositórios que não devem deixar sua máquina, o mesmo mecanismo é fornecido como um contêiner com memória persistente:

```bash
mkdir -p atlas-data repos
cp docker/fleet.example.yml atlas-data/fleet.yml   # list your repositories, by mounted path or clone URL
docker compose -f docker/compose.example.yml up -d
```

`./atlas-data` é a memória: `fleet.yml`, cada renderização, o histórico de cada repositório e o estado. O serviço é mapeado uma vez no início, quando a memória está vazia, e depois de acordo com o cronograma em `fleet.yml`, e serve a lista da frota em `http://127.0.0.1:8080/`, cada página em `/?repo=owner/name` e um índice para agentes em `/llms.txt`. Nada sai do contêiner, exceto as buscas de repositórios que você listou; excluir `./atlas-data` é a única maneira de esquecer. A mesma imagem executa a CLI em um repositório: `docker run --rm -v "$PWD:/repo" ghcr.io/dogfood-lab/atlas map`. Os comandos e as formas dos arquivos estão em [`docker/README.md`](docker/README.md).

## Modelo de Ameaças

testing-os processa envios de dogfood enviados por meio de `repository_dispatch` de repositórios GitHub confiáveis sob `mcp-tool-shop-org/*` e `dogfood-lab/*`. O verificador requer a comprovação de CI — os IDs de execução reivindicados são confirmados por meio da API do provedor, e os envios com formas malformadas, referências ausentes ou reivindicações de política inválidas são rejeitados.

**A comprovação é a atestação.** Para um envio `github`, o verificador confirma que a execução GitHub do Actions reivindicada realmente existe (API GitHub) e vincula o `repo` e o `commit_sha` do envio a essa execução confirmada — uma verificação ao vivo e sem necessidade de chaves, enraizada na própria identidade OIDC do GitHub, para que um registro não possa atestar uma execução ou um commit que não ocorreu. O **GitLab CI** é suportado opcionalmente (`source.provider: gitlab`); um envio GitLab é o único caso em que o verificador chama um host que não é do GitHub (`gitlab.com/api`), e apenas para envios `gitlab`.

**A integridade do registro é à prova de adulteração, não à prova de adulteração.** Cada registro persistido carrega um bloco `integrity` (`submission_digest` + `prev_digest`) formando uma cadeia de hash com apenas adições que `node packages/ingest/run.js --verify-chain` valida completamente offline — detectando adulterações externas, corrupção de disco e restaurações parciais. A comprovação de amostra, que confirma qualquer reivindicação sem uma chamada de API, existe apenas para desenvolvimento local: ela é recusada no CI e grava um registro apenas sob um `INGEST_REPO_ROOT` explicitamente nomeado, para que um registro de amostra não possa entrar na própria cadeia deste repositório. A cadeia **não** se defende contra a credencial de ingestão em si, que pode reescrever tanto um registro quanto a cadeia; fechar isso requer uma âncora fora do controle do escritor. Uma âncora **opcional, desativada por padrão do XRPL** (`node packages/ingest/run.js --anchor-*`) testemunha o cabeçalho da cadeia no XRP Ledger público, tornando qualquer truncamento ou reescrita abaixo de um ponto ancorado detectável — a segunda chamada divulgada para um host que não é do GitHub, e apenas quando um operador a habilita.

**O que o testing-os afeta:** o JSON de envio em cada carga útil `repository_dispatch`; `policies/`, `fixtures/`, `records/`, `indexes/` e `dogfood/roadmap/` neste repositório (o último é escrito apenas por um `swarm roadmap compile` invocado por um operador — nunca pelo caminho automatizado de ingestão); chamadas de saída para `api.github.com` para verificação de proveniência; e — apenas para envios `github` — uma recuperação somente leitura do `dogfood/scenarios/<scenario_id>.yaml` do repositório de envio no commit comprovado (a definição de cenário que impulsiona a aplicação de etapas obrigatórias; com tamanho limitado e validado por esquema antes do uso, rejeitando quando necessário por `enforcement.mode: required` e aceitando com um aviso visível, caso contrário).

**O que o testing-os NÃO afeta:** código-fonte do consumidor além dos arquivos de definição `dogfood/scenarios/` declarados, segredos em repositórios do consumidor além do envelope de envio ou qualquer coisa fora da árvore de trabalho deste repositório.

**As transições de estado de descoberta são evidências e são apenas de adição.** Os verbos de fechamento do plano de controle do enxame (`swarm reopen`, `swarm close`) exigem uma razão explícita, evidências e — para fechamentos de operador — um modo de verificação declarado; cada transição grava uma linha `finding_events` imutável, registrando a autoridade que age. Nenhum caminho automatizado pode fechar uma descoberta com base na falta de atualização ou reabri-la por previsão, e nenhum verbo pode reescrever o histórico de eventos — credenciais usadas incorretamente podem adicionar transições, mas cada adição é, em si, registrada.

**Superfície de rede.** Por padrão, a única saída é `api.github.com` (somente leitura: confirmação de proveniência + a recuperação da definição de cenário acima). As duas exceções são opcionais e divulgadas acima: um envio de provedor GitLab (`gitlab.com/api`) e uma execução de âncora XRPL habilitada por um operador. **Sem telemetria, sem análise — esta base de código nunca se conecta; na ausência desses dois caminhos opcionais, ela não expõe nenhuma superfície de rede além de GitHub.** O fluxo de trabalho do receptor é executado com `contents: write`, restrito apenas a este repositório.

## Pacotes

| Pacote | Origem | Propósito |
|---------|--------|---------|
| `@dogfood-lab/schemas` | TypeScript | Os 8 esquemas JSON (registro, descoberta, padrão, recomendação, doutrina, política, cenário, envio). |
| `@dogfood-lab/verify` | JS | Validador central de envio. Os envios passam por aqui antes de serem persistidos. |
| `@dogfood-lab/findings` | JS | Contrato de descoberta + pipelines de derivação/revisão/síntese/aconselhamento. |
| `@dogfood-lab/ingest` | JS | Cola do pipeline: envio → verificação → persistência → indexação. |
| `@dogfood-lab/report` | JS | Construtor de envio para repositórios de origem. |
| `@dogfood-lab/portfolio` | JS | Gerador de portfólio entre repositórios. |
| `@dogfood-lab/dogfood-swarm` | JS | O protocolo paralelo de 10 fases + SQLite plano de controle + `swarm` binário. |
| `@dogfood-lab/atlas` | JS | Lê um repositório e grava a página que diz como ele funciona (`atlas/README.md`); `atlas check` controla o mapa no CI e `atlas mcp` responde aos agentes a partir dele. Sem dependências entre os componentes; executa em qualquer repositório. |

Ferramentas de teste independentes que **permanecem independentes**, mas se integram por meio de APIs publicadas: [`shipcheck`](https://github.com/mcp-tool-shop-org/shipcheck), [`repo-knowledge`](https://github.com/mcp-tool-shop-org/repo-knowledge), [`ai-eyes-mcp`](https://github.com/mcp-tool-shop-org/ai-eyes-mcp), [`taste-engine`](https://github.com/mcp-tool-shop-org/taste-engine), [`style-dataset-lab`](https://github.com/mcp-tool-shop-org/style-dataset-lab).

## Layout

```
testing-os/
├── packages/                  # 8 workspace packages (@dogfood-lab/*)
├── atlas/                     # This repository's own Atlas page and map, written by `atlas map`
├── site/                      # Astro Starlight handbook → dogfood-lab.github.io/testing-os/handbook/
├── swarms/                    # Swarm-run artifacts + control-plane.db
├── indexes/                   # Generated read API: latest-by-repo.json, failing.json, stale.json, trends.json, badges/ (shields.io endpoints)
├── policies/                  # Policy YAML by repo
├── records/                   # Submission landing pad (ingest.yml writes here)
├── fixtures/                  # Test/example fixtures
├── docs/                      # Contract docs + architecture notes
├── examples/                  # Copy-paste consumer starter kit (dogfood.yml + scenario + policy)
├── scripts/                   # Repo-level utilities (sync-version, build)
└── .github/workflows/         # ci.yml, ingest.yml, pages.yml, release.yml, self-dogfood.yml, atlas-render.yml, scorecard.yml
```

## Desenvolvimento local

```bash
git clone https://github.com/dogfood-lab/testing-os.git
cd testing-os
npm install
npm run build       # tsc --build across all packages
npm test            # vitest for schemas, node --test for the rest
npm run verify      # version-sync + doc-drift + regression-pin gates + build + tests (canonical pre-commit check — NOT the same as build && test)
```

Requer Node ≥ 22. A matriz CI executa Node 22 + 24 em `ubuntu-latest`; validado localmente em Node 25.

**Sistemas de arquivos suportados:** APFS, HFS+, ext4 (linha de base do CI), NTFS — qualquer sistema que implemente POSIX `link(2)`. **Não suportado:** exFAT, FAT32. O CAS de bloqueio de arquivo em [`packages/findings/lib/file-lock.js`](packages/findings/lib/file-lock.js) requer semântica de link rígido para publicação atômica; em exFAT, `linkSync` lança `ENOTSUP` (alto, não silencioso). Problema comum: SSDs externos multiplataforma geralmente são formatados em exFAT — clone o repositório para APFS/HFS+ local em vez disso. Consulte [`docs/m5-validation-2026-04-29.md`](docs/m5-validation-2026-04-29.md) para a matriz de validação completa da Sessão G.

## Versionamento

Todos os pacotes `@dogfood-lab/*` são atualizados juntos — um número em todo o monorepositório. Sete pacotes são publicados no npm sob `@dogfood-lab` em v1.29.0 em sincronia (`schemas`, `verify`, `report`, `ingest`, `findings`, `dogfood-swarm`, `atlas`); o oitavo, `@dogfood-lab/portfolio`, permanece interno. A linha de versão perto do topo deste README é carimbada automaticamente a partir de `package.json` por meio de [`scripts/sync-version.mjs`](scripts/sync-version.mjs) em cada `npm run build` (incluindo variantes localizadas `README.*.md`).

## Licença

[MIT](LICENSE) © 2026 mcp-tool-shop

---

<div align="center">

**[Manual](https://dogfood-lab.github.io/testing-os/handbook/)** · **[Todos os Repositórios](https://github.com/orgs/dogfood-lab/repositories)** · **[Perfil](https://github.com/dogfood-lab)**

*Coma primeiro. Envie depois.*

</div>
