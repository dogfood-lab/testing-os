<p align="center">
  <a href="README.md">English</a> | <a href="README.zh.md">中文</a> | <a href="README.es.md">Español</a> | <a href="README.fr.md">Français</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.it.md">Italiano</a> | <a href="README.pt-BR.md">Português (BR)</a>
</p>

<p align="center">
  <img src="./assets/logo.png" alt="testing-os" width="280">
</p>

<div align="center">

# testing-os

[![CI](https://github.com/dogfood-lab/testing-os/actions/workflows/ci.yml/badge.svg)](https://github.com/dogfood-lab/testing-os/actions/workflows/ci.yml)
[![codecov](https://codecov.io/gh/dogfood-lab/testing-os/graph/badge.svg)](https://codecov.io/gh/dogfood-lab/testing-os)
[![Pages](https://github.com/dogfood-lab/testing-os/actions/workflows/pages.yml/badge.svg)](https://dogfood-lab.github.io/testing-os/)
[![dogfood](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/dogfood-lab/testing-os/main/indexes/badges/dogfood-lab--testing-os--cli.json)](https://dogfood-lab.github.io/testing-os/handbook/read-model/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D22-brightgreen)](package.json)

**AI時代におけるテスト用のオペレーティングシステム**

*AIによる支援を受けたソフトウェアのためのプロトコル、証拠ストア、および学習ループ。*

<!-- version:start -->
**v1.27.0** — 最新のリリース。変更点は[CHANGELOG.md](CHANGELOG.md)を参照。
<!-- version:end -->

📖 **[ハンドブックを読む →](https://dogfood-lab.github.io/testing-os/handbook/)**

</div>

---

## これは何ですか

`testing-os`は、AIネイティブなワークフローで、リポジトリの実際のテスト証拠を記録、検証し、そこから学習します。リポジトリを指し示すと、すべてのテスト実行は、信頼できるProvenance（来歴）が確認されたレコードになります。これは、自己申告による合格ではありません。

得られるもの：

- **Provenance（来歴）が確認されたレコード。**すべての提出物は、受け入れられる前に、実際のCI実行にバインドされます（プロバイダー自身のIDによる、キーレス）。その結果、改ざんが検知可能な、追記専用の証拠ストアとなり、単なる「合格」のチェックマークではありません。
- **制御可能なポリシー契約。**YAMLで「検証済み」と見なすものを宣言します。これは、境界が定められた、評価を含まない述語DSL（`field`/`op`/`value` + `all`/`any`/`not`/`implies`）であり、リポジトリ全体でそれを強制します。ポリシーをリリースする前に、`dogfood-verify lint`でポリシーをLint（静的解析）します。
- **並列エージェントスウォームプロトコル。**コードベースに対してマルチエージェント監査を実行し、次に生の調査結果を再利用可能なパターンと教義に変換します。
- **ライブステータスサーフェス。**リポジトリごとのレコード、インデックス、およびステータスバッジはすべて、1つの証拠ストアから提供されます。
- **リポジトリの動作を説明するページ。**Atlasは、リポジトリのワークフローとマニフェスト、実行するツール、インポート、書き込み、および履歴を読み取り、`atlas/README.md`を書き込みます。つまり、何が入力され、何が実行され、どこに保存され、誰が読み取り、何が何に影響を与え、前回から何が変更され、どこから開始するかです。そこに書かれた文は、誰かが書いたものではありません。`atlas check`は、マップがコードと一致しなくなった場合にCIを失敗させます。`atlas explain`は、ファイル、ディレクトリ、またはパーツがシステム内で何であるかを回答します。`atlas mcp`は、エージェントがセッション中に同じ質問をマップに尋ねることを可能にし、すべてのプルリクエストには、構造的なデルタがコメントとして追加されます。`atlas check`は、ジョブがツールが受け入れないNodeバージョンをピン留めした場合、またはジョブのプラットフォームにネイティブバインディングが含まれていないロックファイルから`npm ci`を実行した場合に、通知として伝えます。また、そのアップストリームの背後にあるクローンには、新しいマップが含まれているrefが通知されます。

これは、[Dogfood Lab](https://github.com/dogfood-lab)組織の主要なモノリポジトリであり、1つの`swarm` CLIと1つの`atlas` CLIの背後には、8つの`@dogfood-lab/*`パッケージがあります。

## クイックスタート

```bash
npm install -g @dogfood-lab/dogfood-swarm
swarm --help
```

独自のリポジトリのテスト証拠をここに記録したいですか？**[`examples/`スターターキット](examples/)**を使用すると、5分で開始できます（`dogfood-report`は提出物をビルドし、`dogfood-init`はワークフローを構築します）。オペレーターガイド、CLIリファレンス、スキーマリファレンス、および統合レシピは、**[ハンドブック](https://dogfood-lab.github.io/testing-os/handbook/)**にあります。バージョンごとの詳細は、[CHANGELOG.md](CHANGELOG.md)にあります。

## プライベート環境で実行する

パブリックサイトは、Atlasを採用したすべてのパブリックリポジトリをレンダリングします。マシンから出さない必要があるリポジトリの場合、同じエンジンは、永続的なメモリを持つコンテナとして提供されます。

```bash
mkdir -p atlas-data repos
cp docker/fleet.example.yml atlas-data/fleet.yml   # list your repositories, by mounted path or clone URL
docker compose -f docker/compose.example.yml up -d
```

`./atlas-data`はメモリです。具体的には、`fleet.yml`、レンダリングのたびに、各リポジトリの履歴と状態が保存されます。 このサービスは、起動時にメモリが空の状態であるときに一度マップを作成し、その後、`fleet.yml`でスケジュールに従って、艦隊リストを`http://127.0.0.1:8080/`、各ページを`/?repo=owner/name`、エージェントのインデックスを`/llms.txt`で提供します。 指定したリポジトリに対する Git のフェッチ操作以外は、コンテナから何も出力されません。したがって、`./atlas-data` を削除することだけが、それらを完全に削除する方法です。 同じイメージを使用して、あるリポジトリ上でCLIを実行します：`docker run --rm -v "$PWD:/repo" ghcr.io/dogfood-lab/atlas map`。 コマンドを実行すると、ファイルの構造が[`docker/README.md`](docker/README.md)に表示されます。

## 脅威モデル

testing-osは、`mcp-tool-shop-org/*`と`dogfood-lab/*`の下にある信頼できるGitHubリポジトリから、`repository_dispatch`を介して送信されたdogfood提出物を処理します。検証者は、CIのProvenance（来歴）を必要とします。主張された実行IDは、プロバイダーのAPIを介して確認され、形状が正しくない、参照が欠落している、またはポリシーの主張が無効な提出物は拒否されます。

**Provenance（来歴）は、認証です。**`github`提出物について、検証者は、主張されたGitHubActionsの実行が実際に存在すること（GitHubAPI）を確認し、提出物の`repo`と`commit_sha`をその確認された実行にバインドします。これは、ライブでキーレスのチェックであり、GitHub自身のOIDC IDに根ざしているため、レコードは、実際には発生しなかった実行またはコミットを証明することはできません。**GitLabCI**は、オプションで有効にできます（`source.provider: gitlab`）。GitLab提出物は、検証者が非GitHubホストを呼び出す唯一のケースであり、それは`gitlab.com/api`に対してのみであり、また`gitlab`提出物に対してのみです。

**レコードの整合性は、改ざんが検知可能であり、改ざんが不可能ではありません。**永続化されたすべてのレコードには、`integrity`ブロック（`submission_digest` + `prev_digest`）が含まれており、これは追記専用のハッシュチェーンを形成し、`node packages/ingest/run.js --verify-chain`はオフラインで完全に検証します。これにより、外部からの改ざん、ディスクの破損、および部分的な復元が検出されます。ローカル開発でのみ、API呼び出しなしで任意の主張を検証する、スタブProvenanceが存在します。これはCIでは拒否され、明示的に名前が付けられた`INGEST_REPO_ROOT`の下でのみレコードを書き込むため、スタブレコードはこのリポジトリ自体のチェーンに入ることができません。チェーンは、レコードとチェーンの両方を書き換えることができるインジェスト資格情報自体に対しては防御しません。それを閉じるには、書き込み者の制御外にあるアンカーが必要です。**オプションで、デフォルトでは無効になっているXRPLアンカー**（`node packages/ingest/run.js --anchor-*`）は、チェーンのヘッダーをパブリックXRP Ledgerに記録し、アンカーポイントより下の任意の切り捨てまたは書き換えを検出できるようにします。これは、開示された2番目の非GitHub呼び出しであり、オペレーターがそれを有効にした場合にのみ行われます。

**テスト対象となるもの：** 各ペイロードに含まれる送信JSON、このリポジトリ内の`repository_dispatch`、`policies/`、`fixtures/`、`records/`、`indexes/`、および`dogfood/roadmap/`（最後のものは、オペレーターが呼び出した`swarm roadmap compile`によってのみ書き込まれ、自動化された取り込みパスによって書き込まれることはありません）。また、信頼性検証のために`api.github.com`に送信されるリクエスト、および（`github`の送信の場合のみ）送信リポジトリの、検証済みのコミットにおける`dogfood/scenarios/<scenario_id>.yaml`の読み取り専用での取得（これは、必須ステップの強制に使用されるシナリオ定義であり、使用前にサイズ制限とスキーマ検証が行われ、ファイルが存在しない場合は、そのチェックが実行されず、警告が表示されます）。

**testing-os が対象としないもの:** 宣言された `dogfood/scenarios/` 定義ファイルを超えた、消費者のソースコード、送信エンベロープを超えた、消費者のリポジトリ内の機密情報、またはこのリポジトリのワーキングツリー外のあらゆるもの。

**検出状態の遷移は証拠となるものであり、追加のみが可能です。** スウォーム制御プレーンのクローズ動詞（`swarm reopen`、`swarm close`）には、明示的な理由、証拠、および（オペレーターのクローズの場合）宣言された検証モードが必要です。すべての遷移は、実行主体を記録する不変の `finding_events` 行を書き込みます。自動化されたパスで、検出が古くなった場合にクローズしたり、予測によって再開したりすることはできません。また、どの動詞もイベント履歴を書き換えることはできません。誤って使用された認証情報は遷移を追加できますが、各追加はそれ自体が記録されます。

**ネットワークの露出範囲。** デフォルトでは、唯一の送信先は `api.github.com` です（読み取り専用：プロビナンスの確認 + 上記のシナリオ定義の取得）。例外は2つあり、どちらもオプトインであり、上記で説明されています。それは、GitLab プロバイダーからの送信（`gitlab.com/api`）、およびオペレーターによって有効化された XRPL アンカーの実行です。**テレメトリや分析は行いません。このコードベースは、外部に情報を送信しません。上記の2つのオプトインパスがない場合、GitHub を超えるネットワークの露出範囲はありません。** 受信ワークフローは、このリポジトリのみにスコープされた `contents: write` で実行されます。

## パッケージ

| パッケージ | ソース | 目的 |
|---------|--------|---------|
| `@dogfood-lab/schemas` | TypeScript | 8つのJSONスキーマ（レコード、検出、パターン、推奨事項、ドクトリン、ポリシー、シナリオ、送信）。 |
| `@dogfood-lab/verify` | JS | 中央の送信バリデーター。送信は、永続化される前にここを通過します。 |
| `@dogfood-lab/findings` | JS | 検出コントラクト + 派生/レビュー/合成/アドバイスのパイプライン。 |
| `@dogfood-lab/ingest` | JS | パイプラインの連携：送信 → 検証 → 永続化 → インデックス作成。 |
| `@dogfood-lab/report` | JS | ソースリポジトリの送信ビルダー。 |
| `@dogfood-lab/portfolio` | JS | クロスリポジトリのポートフォリオジェネレーター。 |
| `@dogfood-lab/dogfood-swarm` | JS | 10段階の並列エージェントプロトコル + SQLite 制御プレーン + `swarm` バイナリ。 |
| `@dogfood-lab/atlas` | JS | リポジトリを読み取り、その動作方法を記述したページを書き込みます（`atlas/README.md`）。`atlas check` は、CIでマップをゲートし、`atlas mcp` はそれからエージェントに応答します。相互依存関係はありません。任意のレポジトリで実行できます。 |

公開されたAPIを介して統合されるが、独立性を維持する、関連するテストツール：[`shipcheck`](https://github.com/mcp-tool-shop-org/shipcheck)、[`repo-knowledge`](https://github.com/mcp-tool-shop-org/repo-knowledge)、[`ai-eyes-mcp`](https://github.com/mcp-tool-shop-org/ai-eyes-mcp)、[`taste-engine`](https://github.com/mcp-tool-shop-org/taste-engine)、[`style-dataset-lab`](https://github.com/mcp-tool-shop-org/style-dataset-lab)。

## レイアウト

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
└── .github/workflows/         # ci.yml, ingest.yml, pages.yml, release.yml, self-dogfood.yml, atlas-render.yml
```

## ローカル開発

```bash
git clone https://github.com/dogfood-lab/testing-os.git
cd testing-os
npm install
npm run build       # tsc --build across all packages
npm test            # vitest for schemas, node --test for the rest
npm run verify      # version-sync + doc-drift + regression-pin gates + build + tests (canonical pre-commit check — NOT the same as build && test)
```

Node ≥ 22 が必要です。CIマトリックスは、Node 22 + 24 を `ubuntu-latest` で実行し、ローカルでは Node 25 で検証します。

**サポートされているファイルシステム:** APFS、HFS+、ext4（CIのベースライン）、NTFS — POSIX `link(2)` を実装しているもの。**サポート対象外:** exFAT、FAT32。[`packages/findings/lib/file-lock.js`](packages/findings/lib/file-lock.js) のファイルロックCASは、アトミックな公開のためにハードリンクセマンティクスを必要とします。exFAT では、`linkSync` が `ENOTSUP` をスローします（静かにではなく、大音量で）。一般的な落とし穴：クロスプラットフォームの外部SSDは、多くの場合 exFAT でフォーマットされています。代わりに、リポジトリをローカルのAPFS/HFS+にクローンしてください。[`docs/m5-validation-2026-04-29.md`](docs/m5-validation-2026-04-29.md) を参照して、完全なSession G検証マトリックスを確認してください。

## バージョン管理

すべての `@dogfood-lab/*` パッケージは、まとめてバージョンアップされます。つまり、モノリポジトリ全体で1つの番号が変更されます。7つのパッケージは、v1.27.0 でロックステップで `@dogfood-lab` に公開されます（`schemas`、`verify`、`report`、`ingest`、`findings`、`dogfood-swarm`、`atlas`）。8番目のパッケージである `@dogfood-lab/portfolio` は、内部で使用されます。このREADMEの最上部近くにあるバージョン行は、すべての `npm run build` で [`scripts/sync-version.mjs`](scripts/sync-version.mjs) を介して `package.json` から自動的にタイムスタンプされます。

## ライセンス

[MIT](LICENSE) © 2026 mcp-tool-shop

---

<div align="center">

**[ハンドブック](https://dogfood-lab.github.io/testing-os/handbook/)** · **[すべてのリポジトリ](https://github.com/orgs/dogfood-lab/repositories)** · **[プロフィール](https://github.com/dogfood-lab)**

*まず食べる。次にリリースする。*

</div>
