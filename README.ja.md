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
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/dogfood-lab/testing-os/badge)](https://scorecard.dev/viewer/?uri=github.com/dogfood-lab/testing-os)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/17848/badge)](https://www.bestpractices.dev/projects/17848)
[![dogfood](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/dogfood-lab/testing-os/main/indexes/badges/dogfood-lab--testing-os--cli.json)](https://dogfood-lab.github.io/testing-os/handbook/read-model/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D22-brightgreen)](package.json)

**AI時代におけるテスト用のオペレーティングシステム**

*AIによるソフトウェア支援のためのプロトコル、証拠ストア、および学習ループ。*

<!-- version:start -->
**v1.29.0** — 最新のリリース。変更点は[CHANGELOG.md](CHANGELOG.md)を参照。
<!-- version:end -->

📖 **[ハンドブックを読む →](https://dogfood-lab.github.io/testing-os/handbook/)**

</div>

---

## これは何ですか

`testing-os`は、AIネイティブなワークフローで、リポジトリの実際のテスト証拠を記録、検証し、そこから学習します。リポジトリを指し示すと、すべてのテスト実行は、信頼できるProvenance（来歴）が確認されたレコードとなり、自己申告による合格ではなくなります。

得られるもの：

- **Provenance（来歴）が確認されたレコード。** すべての送信は、受け入れられる前に、実際のCI実行にバインドされます（プロバイダー自身のIDによるキーレス）。その結果、改ざんが検知可能で、追記のみが許可された証拠ストアとなり、単なる形式的な緑色のチェックマークではありません。
- **制御可能なポリシー契約。** YAMLで「検証済み」と見なすものを宣言します。これは、境界が定められた、評価を含まない述語DSL（`field`/`op`/`value` + `all`/`any`/`not`/`implies`）であり、リポジトリ全体でそれを強制します。ポリシーをリリースする前に、`dogfood-verify lint`でポリシーをLint（静的解析）します。
- **並列エージェントスウォームプロトコル。** コードベースに対してマルチエージェント監査を実行し、次に生の調査結果を再利用可能なパターンと教義に変換します。
- **ライブステータスサーフェス。** リポジトリごとのレコード、インデックス、およびステータスバッジはすべて、1つの証拠ストアから提供されます。
- **リポジトリの動作を説明するページ。** Atlasは、リポジトリのワークフローとマニフェスト、実行するツール、インポート、書き込み、および履歴を読み取り、`atlas/README.md`を記述します。つまり、何が入力され、何が実行され、どこに保存され、誰が読み取り、何が何に影響を与え、前回から何が変更され、どこから開始するかです。そこに書かれた文は、人間によって書かれたものではありません。`atlas check`は、マップがコードと一致しなくなった場合にCIを失敗させ、`atlas explain`は、ファイル、ディレクトリ、またはシステム内の部分が何であるかを回答し、`atlas mcp`は、エージェントがセッション中に同じ質問をマップに尋ねることを可能にし、すべてのプルリクエストには、構造的なデルタがコメントとして追加されます。`atlas check`は、ジョブがツールが受け入れないNodeバージョンをピンした場合、またはジョブのプラットフォームにネイティブバインディングが含まれていないロックファイルから`npm ci`を実行した場合に、通知として表示します。また、そのアップストリームのクローンには、新しいマップが保存されているリファレンスが通知されます。

これは、[Dogfood Lab](https://github.com/dogfood-lab)組織の主要なモノリポジトリであり、1つの`swarm` CLIと1つの`atlas` CLIの背後には、8つの`@dogfood-lab/*`パッケージがあります。

## クイックスタート

```bash
npm install -g @dogfood-lab/dogfood-swarm
swarm --help
```

独自のリポジトリのテスト証拠をここに記録したいですか？ **[`examples/`スターターキット](examples/)**を使用すると、5分で開始できます（`dogfood-report`は送信をビルドし、`dogfood-init`はワークフローを構築します）。オペレーターガイド、CLIリファレンス、スキーマリファレンス、および統合レシピは、**[ハンドブック](https://dogfood-lab.github.io/testing-os/handbook/)**にあります。バージョンごとの詳細は、[CHANGELOG.md](CHANGELOG.md)にあります。

## プライベートな環境で実行する

パブリックサイトは、Atlasを採用したすべてのパブリックリポジトリをレンダリングします。マシンから出さない必要があるリポジトリの場合、同じエンジンは、永続的なメモリを持つコンテナとして提供されます。

```bash
mkdir -p atlas-data repos
cp docker/fleet.example.yml atlas-data/fleet.yml   # list your repositories, by mounted path or clone URL
docker compose -f docker/compose.example.yml up -d
```

`./atlas-data`はメモリです。具体的には、`fleet.yml`、レンダリングのたびに、各リポジトリの履歴と状態が保存されます。 このサービスは、起動時にメモリが空の状態であるときに一度マップを作成し、その後、`fleet.yml`でスケジュールに従って、艦隊リストを`http://127.0.0.1:8080/`、各ページを`/?repo=owner/name`、エージェントのインデックスを`/llms.txt`で提供します。 指定したリポジトリの Git による取得操作以外は、コンテナーから何も出力されません。したがって、`./atlas-data` を削除することだけが、それらを完全に削除する方法です。 同じイメージを使用して、あるリポジトリでCLIを実行します：`docker run --rm -v "$PWD:/repo" ghcr.io/dogfood-lab/atlas map`。 コマンドを実行すると、ファイルの構造が[`docker/README.md`](docker/README.md)に表示されます。

## 脅威モデル

testing-osは、`mcp-tool-shop-org/*`と`dogfood-lab/*`の下にある信頼できるGitHubリポジトリから、`repository_dispatch`を介して送信されたdogfood送信を処理します。検証者は、CIのProvenance（来歴）を必要とします。主張された実行IDは、プロバイダーのAPIを介して確認され、形状が不正、参照が欠落している、またはポリシーの主張が無効な送信は拒否されます。

**Provenance（来歴）が認証です。** `github`送信の場合、検証者は、主張されたGitHubActionsの実行が実際に存在すること（GitHubAPI）を確認し、送信の`repo`と`commit_sha`をその確認された実行にバインドします。これは、ライブでキーレスのチェックであり、GitHub自身のOIDC IDに根ざしているため、レコードは、実際には発生しなかった実行またはコミットを証明することはできません。**GitLabCI**は、オプションで有効にできます（`source.provider: gitlab`）。GitLab送信は、検証者が非GitHubホストを呼び出す唯一のケースであり、それは`gitlab.com/api`に対してのみ行われ、さらに`gitlab`送信に対してのみ行われます。

**記録の整合性は、改ざんが「検知可能」であり、「完全に改ざん防止」されているわけではありません。** 保存されたすべての記録には、改ざんを検知するための `integrity` ブロック（`submission_digest` + `prev_digest`）が含まれており、これは追記専用のハッシュチェーンを形成し、完全にオフラインで `node packages/ingest/run.js --verify-chain` によって検証されます。これにより、不正な改ざん、ディスクの破損、および部分的な復元を検知できます。 API呼び出しなしで任意の主張を検証する、スタブのプロビナンスは、ローカル開発でのみ存在します。CI環境では拒否され、明示的に指定された名前の`INGEST_REPO_ROOT`の下でのみレコードを書き込むため、スタブレコードはこのリポジトリ自身のチェーンに組み込むことはできません。 このチェーンは、記録やチェーン自体を書き換える可能性のある、認証情報の入力そのものに対する防御にはなりません。したがって、それを防ぐためには、書き込み操作を行う主体が制御できない外部の仕組みが必要です。 **オプションで、デフォルトでは無効になっているXRPLアンカー**（`node packages/ingest/run.js --anchor-*`）は、パブリックなXRP Ledgerにおけるチェーンの先頭を監視し、アンカーポイントより下でのいかなる切り捨てや書き換えも検知できるようにします。これは、GitHub以外の場所で公開された2番目の機能であり、オペレーターが有効にした場合にのみ機能します。

**testing-os が扱うもの:** 各 `repository_dispatch` ペイロード内の送信 JSON、このリポジトリ内の `policies/`、`fixtures/`、`records/`、`indexes/`、および `dogfood/roadmap/`（最後のものはオペレーターが呼び出した `swarm roadmap compile` によってのみ書き込まれ、自動化された取り込みパスでは決して書き込まれません）、信頼性検証のための `api.github.com` へのアウトバウンド呼び出し、および `github` の送信にのみ適用される、送信リポジトリのコミットハッシュにおける読み取り専用の `dogfood/scenarios/<scenario_id>.yaml` の取得（シナリオ定義は、必須ステップの強制に使用され、使用前にサイズ制限とスキーマ検証が行われ、`enforcement.mode: required` によって必要な場合にエラーを発生させ、それ以外の場合は目に見える警告を表示して受け入れます）。

**testing-os が扱わないもの:** 宣言された `dogfood/scenarios/` 定義ファイルを超えたコンシューマーのソースコード、コンシューマーリポジトリ内のディスパッチエンベロープを超えたシークレット、またはこのリポジトリのワーキングツリー外のすべてのもの。

**検出状態の移行は証拠となり、追加のみが可能です。** スウォームコントロールプレーンのクローズ動詞（`swarm reopen`、`swarm close`）には、明示的な理由、証拠、およびオペレーターによるクローズの場合は、宣言された検証モードが必要です。すべての移行は、実行権限を記録する不変の `finding_events` 行を書き込みます。自動化されたパスで、検出が古くなった場合にクローズしたり、予測によって再開したりすることはできません。また、どの動詞もイベント履歴を書き換えることはできません。誤って使用された認証情報は移行を追加できますが、各追加はそれ自体が記録されます。

**ネットワークの範囲。** デフォルトでは、唯一の送信先は `api.github.com` です（読み取り専用：信頼性の確認 + 上記のシナリオ定義の取得）。例外は 2 つあり、どちらもオプトインであり、上記で説明されています。それは、GitLab プロバイダーによる送信（`gitlab.com/api`）と、オペレーターが有効にした XRPL アンカーの実行です。**テレメトリも分析もありません。このコードベースは、決して「ホーム」に電話をかけません。上記の 2 つのオプトインパスがない場合、GitHub を超えるネットワークの範囲は存在しません。** 受信ワークフローは、このリポジトリにのみスコープされた `contents: write` で実行されます。

## パッケージ

| パッケージ | ソース | 目的 |
|---------|--------|---------|
| `@dogfood-lab/schemas` | TypeScript | 8 つの JSON スキーマ（レコード、検出、パターン、推奨事項、ドクトリン、ポリシー、シナリオ、送信）。 |
| `@dogfood-lab/verify` | JS | 中央の送信バリデーター。送信は、永続化される前にここを通過します。 |
| `@dogfood-lab/findings` | JS | 検出コントラクト + 派生/レビュー/合成/アドバイス パイプライン。 |
| `@dogfood-lab/ingest` | JS | パイプラインのグルー：ディスパッチ → 検証 → 永続化 → インデックス作成。 |
| `@dogfood-lab/report` | JS | ソースリポジトリの送信ビルダー。 |
| `@dogfood-lab/portfolio` | JS | クロスリポジトリのポートフォリオジェネレーター。 |
| `@dogfood-lab/dogfood-swarm` | JS | 10 段階の並列エージェントプロトコル + SQLite コントロールプレーン + `swarm` バイナリ。 |
| `@dogfood-lab/atlas` | JS | リポジトリを読み取り、その動作方法を記述したページを書き込みます（`atlas/README.md`）。`atlas check` は CI でマップをゲートし、`atlas mcp` はそれからエージェントに応答します。兄弟依存関係はありません。任意のレポジトリで実行できます。 |

公開 API を介して統合されるが、**独立性を維持する**兄弟テストツール：[`shipcheck`](https://github.com/mcp-tool-shop-org/shipcheck)、[`repo-knowledge`](https://github.com/mcp-tool-shop-org/repo-knowledge)、[`ai-eyes-mcp`](https://github.com/mcp-tool-shop-org/ai-eyes-mcp)、[`taste-engine`](https://github.com/mcp-tool-shop-org/taste-engine)、[`style-dataset-lab`](https://github.com/mcp-tool-shop-org/style-dataset-lab)。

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
└── .github/workflows/         # ci.yml, ingest.yml, pages.yml, release.yml, self-dogfood.yml, atlas-render.yml, scorecard.yml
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

Node ≥ 22 が必要です。CI マトリックスは、`ubuntu-latest` で Node 22 + 24 を実行し、ローカルで Node 25 で検証します。

**サポートされているファイルシステム:** APFS、HFS+、ext4（CI ベースライン）、NTFS — POSIX `link(2)` を実装するすべてのファイルシステム。**サポートされていません:** exFAT、FAT32。[`packages/findings/lib/file-lock.js`](packages/findings/lib/file-lock.js) のファイルロック CAS は、アトミックな公開のためにハードリンクセマンティクスを必要とします。exFAT では、`linkSync` が `ENOTSUP` をスローします（静かにではなく、大音量で）。一般的な落とし穴：クロスプラットフォームの外部 SSD は、多くの場合 exFAT でフォーマットされています。代わりに、リポジトリをローカルの APFS/HFS+ にクローンしてください。[`docs/m5-validation-2026-04-29.md`](docs/m5-validation-2026-04-29.md) を参照して、完全なセッション G 検証マトリックスを確認してください。

## バージョン管理

すべての `@dogfood-lab/*` パッケージはまとめて更新されます。つまり、モノリポジトリ全体で 1 つの番号が更新されます。7 つのパッケージは、v1.29.0 でロックステップで `@dogfood-lab` に公開されます（`schemas`、`verify`、`report`、`ingest`、`findings`、`dogfood-swarm`、`atlas`）。8 番目のパッケージである `@dogfood-lab/portfolio` は、内部で使用されます。この README の上部近くにあるバージョン行は、すべての `npm run build`（ローカライズされた `README.*.md` バリアントを含む）で、[`scripts/sync-version.mjs`](scripts/sync-version.mjs) を介して `package.json` から自動的にタイムスタンプが設定されます。

## ライセンス

[MIT](LICENSE) © 2026 mcp-tool-shop

---

<div align="center">

**[ハンドブック](https://dogfood-lab.github.io/testing-os/handbook/)** · **[すべてのリポジトリ](https://github.com/orgs/dogfood-lab/repositories)** · **[プロフィール](https://github.com/dogfood-lab)**

*まず食べて、次にリリースする。*

</div>
