<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.zh.md">中文</a> | <a href="README.md">English</a> | <a href="README.fr.md">Français</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.it.md">Italiano</a> | <a href="README.pt-BR.md">Português (BR)</a>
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
[![OpenSSF Mejores prácticas](https://www.bestpractices.dev/projects/17848/badge)](https://www.bestpractices.dev/projects/17848)
[![dogfood](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/dogfood-lab/testing-os/main/indexes/badges/dogfood-lab--testing-os--cli.json)](https://dogfood-lab.github.io/testing-os/handbook/read-model/)
[![Licencia: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D22-brightgreen)](package.json)

**Sistema operativo para pruebas en la era de la IA**

*Protocolos, almacenes de pruebas y ciclos de aprendizaje para software asistido por IA.*

<!-- version:start -->
**v1.29.0** — versión actual. Consulte [CHANGELOG.md](CHANGELOG.md) para ver qué se ha incluido.
<!-- version:end -->

📖 **[Lea el manual →](https://dogfood-lab.github.io/testing-os/handbook/)**

</div>

---

## ¿Qué es esto?

`testing-os` registra, verifica y aprende de las pruebas reales de su repositorio en un flujo de trabajo nativo de IA. Apúntelo a un repositorio y cada ejecución de prueba se convierte en un registro confirmado de procedencia en el que puede confiar, y no en un resultado autoinformado.

Lo que obtendrá:

- **Registros con confirmación de procedencia.** Cada envío está vinculado a una ejecución de CI real, sin necesidad de claves, a través de la identidad del propio proveedor, antes de ser aceptado. El resultado es un almacén de pruebas inmutable y de solo anexión, no una simple marca de verificación basada en la confianza.
- **Un contrato de políticas que usted controla.** Declare qué cuenta como "verificado" en YAML: un DSL de predicados delimitado y sin evaluación (`field`/`op`/`value` + `all`/`any`/`not`/`implies`) y aplíquelo en todos sus repositorios. Analice una política antes de implementarla con `dogfood-verify lint`.
- **Un protocolo de enjambre de agentes paralelos.** Ejecute auditorías multiagente en una base de código y, a continuación, convierta los resultados brutos en patrones y doctrinas reutilizables.
- **Una superficie de estado en vivo.** Registros por repositorio, índices y una insignia de estado, todo servido desde un único almacén de pruebas.
- **Una página que indica cómo funciona un repositorio.** Atlas lee los flujos de trabajo y los manifiestos de un repositorio, las herramientas que ejecuta, sus importaciones, sus escrituras y su historial, y escribe `atlas/README.md`: qué entra, qué se ejecuta, dónde termina, quién lo lee, qué causa qué, qué ha cambiado desde el último mapa y por dónde empezar. Ninguna frase está escrita por una persona; `atlas check` hace que la CI falle cuando el mapa deja de coincidir con el código, `atlas explain` responde a qué es un archivo, directorio o parte en el sistema, `atlas mcp` permite a un agente hacer las mismas preguntas al mapa durante una sesión y cada solicitud de extracción obtiene el delta estructural como comentario. `atlas check` también indica, como avisos, cuándo un trabajo especifica una versión de Node que la herramienta que ejecuta no acepta, o ejecuta `npm ci` desde un archivo de bloqueo que no contiene ninguna vinculación nativa para la plataforma del trabajo; y a un clon detrás de su repositorio principal se le indica qué referencia contiene el mapa más reciente.

Es el repositorio principal de la organización [Dogfood Lab](https://github.com/dogfood-lab): ocho paquetes `@dogfood-lab/*` detrás de una CLI `swarm` y una CLI `atlas`.

## Comienzo rápido

```bash
npm install -g @dogfood-lab/dogfood-swarm
swarm --help
```

¿Quiere que se registren las pruebas de su propio repositorio aquí? El **[kit de inicio `examples/`](examples/)** le permite empezar en cinco minutos (`dogfood-report` crea el envío; `dogfood-init` crea el flujo de trabajo). La guía del operador, la referencia de la CLI, la referencia del esquema y las recetas de integración se encuentran en el **[manual](https://dogfood-lab.github.io/testing-os/handbook/)**. Los detalles por versión se encuentran en [CHANGELOG.md](CHANGELOG.md).

## Ejecútelo para una flota privada

El sitio público renderiza todos los repositorios públicos que han adoptado Atlas. Para los repositorios que no deben salir de su máquina, el mismo motor se envía como un contenedor con memoria persistente:

```bash
mkdir -p atlas-data repos
cp docker/fleet.example.yml atlas-data/fleet.yml   # list your repositories, by mounted path or clone URL
docker compose -f docker/compose.example.yml up -d
```

`./atlas-data` es la memoria: `fleet.yml`, cada renderizado, el historial de cada repositorio y el estado. El servicio se asigna una vez al inicio, cuando la memoria está vacía, luego según el programa en `fleet.yml` y sirve la lista de la flota en `http://127.0.0.1:8080/`, cada página en `/?repo=owner/name` y un índice para los agentes en `/llms.txt`. Nada sale del contenedor excepto las recuperaciones de Git de los repositorios que ha enumerado; eliminar `./atlas-data` es la única forma de olvidar. La misma imagen ejecuta la CLI en un repositorio: `docker run --rm -v "$PWD:/repo" ghcr.io/dogfood-lab/atlas map`. Los comandos y las formas de los archivos se encuentran en [`docker/README.md`](docker/README.md).

## Modelo de amenazas

testing-os procesa los envíos de dogfood enviados a través de `repository_dispatch` desde repositorios GitHub de confianza bajo `mcp-tool-shop-org/*` y `dogfood-lab/*`. El verificador requiere una procedencia de CI: los ID de ejecución declarados se confirman a través de la API del proveedor, y los envíos con formas incorrectas, referencias faltantes o reclamaciones de políticas no válidas se rechazan.

**La procedencia es la atestación.** Para un envío `github`, el verificador confirma que la ejecución GitHub de Actions declarada realmente existe (API GitHub) y vincula el `repo` y el `commit_sha` del envío a esa ejecución confirmada: una comprobación en vivo y sin claves basada en la identidad OIDC de GitHub, por lo que un registro no puede atestiguar una ejecución o un commit que no se produjo. **GitLab CI** se admite de forma opcional (`source.provider: gitlab`); un envío GitLab es el único caso en el que el verificador llama a un host que no es de GitHub (`gitlab.com/api`), y solo para los envíos `gitlab`.

**La integridad del registro es inmutable, no a prueba de manipulaciones.** Cada registro persistente lleva un bloque `integrity` (`submission_digest` + `prev_digest`) que forma una cadena hash de solo anexión que `node packages/ingest/run.js --verify-chain` valida por completo fuera de línea, detectando manipulaciones externas, corrupción de disco y restauraciones parciales. La procedencia simulada, que confirma cualquier afirmación sin una llamada a la API, existe solo para el desarrollo local: se rechaza en la CI y escribe un registro solo bajo un nombre `INGEST_REPO_ROOT` explícito, por lo que un registro simulado no puede entrar en la propia cadena de este repositorio. La cadena **no** protege contra la credencial de ingestión en sí, que puede reescribir tanto un registro como la cadena; para evitarlo, se necesita un ancla fuera del control del escritor. Un **ancla XRPL opcional y desactivada por defecto** (`node packages/ingest/run.js --anchor-*`) da testimonio del encabezado de la cadena en el libro mayor público de XRP, lo que hace que cualquier truncamiento o reescritura por debajo de un punto anclado sea detectable: la segunda llamada divulgada a un host que no es de GitHub, y solo cuando un operador la habilita.

**Qué toca testing-os:** el JSON del envío en cada carga útil `repository_dispatch`; `policies/`, `fixtures/`, `records/`, `indexes/` y `dogfood/roadmap/` en este repositorio (el último escrito solo por un `swarm roadmap compile` invocado por el operador, nunca por la ruta de ingestión automatizada); llamadas salientes a `api.github.com` para la verificación de la procedencia; y, solo para los envíos `github`, una recuperación de solo lectura del `dogfood/scenarios/<scenario_id>.yaml` del repositorio que envía en el commit atestiguado (la definición del escenario que impulsa la aplicación de los pasos obligatorios; con un tamaño limitado y validada por esquema antes de su uso, rechazando si es necesario según `enforcement.mode: required` y aceptando con una advertencia visible en caso contrario).

**Qué no examina testing-os:** código fuente del consumidor más allá de los archivos de definición `dogfood/scenarios/` declarados, secretos en los repositorios del consumidor más allá del ámbito de envío, o cualquier cosa fuera del árbol de trabajo de este repositorio.

**Las transiciones de estado de "hallazgo" son evidencia y solo se pueden añadir.** Los verbos de cierre del plano de control del enjambre (`swarm reopen`, `swarm close`) requieren una razón explícita, evidencia y, para los cierres de operador, un modo de verificación declarado; cada transición escribe una fila `finding_events` inmutable que registra la autoridad que actúa. Ningún proceso automatizado puede cerrar un hallazgo por obsolescencia o reabrirlo mediante predicción, y ningún verbo puede reescribir el historial de eventos; una credencial utilizada incorrectamente puede añadir transiciones, pero cada adición queda registrada.

**Superficie de red.** De forma predeterminada, la única salida es `api.github.com` (solo lectura: confirmación de procedencia + la obtención de la definición del escenario mencionada anteriormente). Las dos excepciones son opcionales y se describen anteriormente: un envío de GitLab (`gitlab.com/api`) y una ejecución de anclaje XRPL habilitada por el operador. **No hay telemetría, no hay análisis: esta base de código nunca se comunica con un servidor externo; sin esos dos procesos opcionales, no expone ninguna superficie de red más allá de GitHub.** El flujo de trabajo del receptor se ejecuta con `contents: write`, que solo se aplica a este repositorio.

## Paquetes

| Paquete | Origen | Propósito |
|---------|--------|---------|
| `@dogfood-lab/schemas` | TypeScript | Los 8 esquemas JSON (registro, hallazgo, patrón, recomendación, doctrina, política, escenario, envío). |
| `@dogfood-lab/verify` | JS | Validador central de envíos. Los envíos pasan por aquí antes de ser almacenados. |
| `@dogfood-lab/findings` | JS | Contrato de hallazgo + canalizaciones de derivación/revisión/síntesis/asesoramiento. |
| `@dogfood-lab/ingest` | JS | Conexión de canalización: envío → verificación → almacenamiento → indexación. |
| `@dogfood-lab/report` | JS | Generador de envíos para repositorios de origen. |
| `@dogfood-lab/portfolio` | JS | Generador de cartera entre repositorios. |
| `@dogfood-lab/dogfood-swarm` | JS | El protocolo de agente paralelo de 10 fases + SQLite plano de control + `swarm` binario. |
| `@dogfood-lab/atlas` | JS | Lee un repositorio y escribe la página que indica cómo funciona (`atlas/README.md`); `atlas check` controla el mapa en CI, y `atlas mcp` responde a los agentes. No hay dependencias entre componentes; se ejecuta en cualquier repositorio. |

Herramientas de prueba complementarias que **permanecen independientes** pero se integran a través de API publicadas: [`shipcheck`](https://github.com/mcp-tool-shop-org/shipcheck), [`repo-knowledge`](https://github.com/mcp-tool-shop-org/repo-knowledge), [`ai-eyes-mcp`](https://github.com/mcp-tool-shop-org/ai-eyes-mcp), [`taste-engine`](https://github.com/mcp-tool-shop-org/taste-engine), [`style-dataset-lab`](https://github.com/mcp-tool-shop-org/style-dataset-lab).

## Diseño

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

## Desarrollo local

```bash
git clone https://github.com/dogfood-lab/testing-os.git
cd testing-os
npm install
npm run build       # tsc --build across all packages
npm test            # vitest for schemas, node --test for the rest
npm run verify      # version-sync + doc-drift + regression-pin gates + build + tests (canonical pre-commit check — NOT the same as build && test)
```

Requiere Node ≥ 22. La matriz de CI ejecuta Node 22 + 24 en `ubuntu-latest`; se valida localmente en Node 25.

**Sistemas de archivos compatibles:** APFS, HFS+, ext4 (línea de base de CI), NTFS: cualquier sistema que implemente POSIX `link(2)`. **No compatibles:** exFAT, FAT32. El CAS de bloqueo de archivos en [`packages/findings/lib/file-lock.js`](packages/findings/lib/file-lock.js) requiere semántica de enlace duro para la publicación atómica; en exFAT, `linkSync` lanza `ENOTSUP` (ruidoso, no silencioso). Un error común: los SSD externos multiplataforma a menudo están formateados con exFAT; en su lugar, clone el repositorio en APFS/HFS+ local. Consulte [`docs/m5-validation-2026-04-29.md`](docs/m5-validation-2026-04-29.md) para obtener la matriz de validación completa de Session G.

## Control de versiones

Todos los paquetes `@dogfood-lab/*` se actualizan juntos: un solo número en todo el monorepositorio. Siete paquetes se publican en npm bajo `@dogfood-lab` en v1.29.0 de forma sincronizada (`schemas`, `verify`, `report`, `ingest`, `findings`, `dogfood-swarm`, `atlas`); el octavo, `@dogfood-lab/portfolio`, permanece interno. La línea de versión cerca de la parte superior de este archivo README se estampa automáticamente desde `package.json` a través de [`scripts/sync-version.mjs`](scripts/sync-version.mjs) en cada `npm run build` (incluidas las variantes localizadas `README.*.md`).

## Licencia

[MIT](LICENSE) © 2026 mcp-tool-shop

---

<div align="center">

**[Manual](https://dogfood-lab.github.io/testing-os/handbook/)** · **[Todos los repositorios](https://github.com/orgs/dogfood-lab/repositories)** · **[Perfil](https://github.com/dogfood-lab)**

*Primero, come. Luego, envía.*

</div>
