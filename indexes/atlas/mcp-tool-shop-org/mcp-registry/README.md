# mcp-registry: how it works

Mapped at 2026-12-28 from commit 15b1d95 by Atlas 1.29.0.

## What this is

10 parts, mostly Go (38 files) and shell (7). Work enters through 7 doors; the busiest is Auto-merge Pin Upgrade PRs, which reaches 1 part.

## What changed since 2026-12-05 (21fcda0)

- Update MCP Server Version Pins's schedule trigger now also names `0 6 * * 1` and no longer names `0 5 * * *`.
- 2 files changed content, across 1 part.

## What comes in

1. **Auto-merge Pin Upgrade PRs.** On a `check_run` event; or by hand. Runs .github/pin-upgrade-auto-merge-helper-scripts/comment-pr.sh, .github/pin-upgrade-auto-merge-helper-scripts/extract-server.sh, .github/pin-upgrade-auto-merge-helper-scripts/get-pr-details.sh and 3 more.
2. **Atlas.** On a pull request to main except when only **/*.md changes; on a push to main except when only **/*.md changes; or by hand. Runs no file this map can see.
3. **Security Review Trigger.** On a pull request except when only **/*.md or docs/** change; or by hand. Runs no file this map can see.
4. **ci.** On a pull request except when only **/*.md or docs/** change; or by hand. Runs no file this map can see.
5. **Security Review (Changes).** By hand. Runs no file this map can see.
6. **Security Review (Manual).** By hand. Runs no file this map can see.
7. **Update MCP Server Version Pins.** On a schedule (`0 6 * * 1`), Monday at 06:00 UTC; or by hand. Runs no file this map can see.

## What happens through Auto-merge Pin Upgrade PRs

1. The workflow runs 6 files in .github.

## Who reads the results

Auto-merge Pin Upgrade PRs writes nothing this map can see.

## The other doors

**Atlas** runs no file this map can see.

**Security Review Trigger** runs no file this map can see.

**ci** runs no file this map can see.

**Security Review (Changes)** runs no file this map can see.

**Security Review (Manual)** runs no file this map can see.

**Update MCP Server Version Pins** runs no file this map can see, commits a path set at run time and pushes to a branch for review, never to main, and opens a pull request.

## What breaks what

No part is imported by another part, and no part sits on the path of two doors.

cmd, internal, pkg, scripts and security-reviewer hold only Go and shell files, which this map does not read, so what uses them cannot be seen.

## What tends to change together

No two source files changed together often enough to name.

Window: 180 days; a pair counts from 3 shared commits, since the window holds fewer than 30 qualifying commits.

## What no test touches

No test files were found by name.

## Written but never read

No place this map can see is written, so none goes unread.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

Nothing in this repository writes to a tracked place this map can see.

## Hand-authored

People write .github/, assets/, docs/ and the repository root. Nothing in this repository writes to them. The data in servers/ is written by no code in this repository.

## Where to start

Auto-merge Pin Upgrade PRs runs no code this map can follow, so there is no path of files to read in order.

## What this map cannot see

- There are a Dockerfile at agents/security-reviewer/Dockerfile that a workflow builds and none pushes and Docker MCP Catalog entries at servers/SQLite/server.yaml, servers/airtable-mcp-server/server.yaml, servers/aks/server.yaml, servers/alfresco/server.yaml, servers/amazon-bedrock-agentcore/server.yaml, servers/amazon-kendra-index/server.yaml, servers/amazon-neptune/server.yaml, servers/amazon-qbusiness-anonymous/server.yaml, servers/apify-mcp-server/server.yaml, servers/apollo-mcp-server/server.yaml, servers/arm-mcp/server.yaml, servers/arxiv-mcp-server/server.yaml, servers/ast-grep/server.yaml, servers/astra-db/server.yaml, servers/atlan/server.yaml, servers/atlas-docs/server.yaml, servers/atlassian/server.yaml, servers/audiense-insights/server.yaml, servers/aws-api/server.yaml, servers/aws-appsync/server.yaml, servers/aws-bedrock-custom-model-import/server.yaml, servers/aws-bedrock-data-automation/server.yaml, servers/aws-cdk-mcp-server/server.yaml, servers/aws-core-mcp-server/server.yaml, servers/aws-dataprocessing/server.yaml, servers/aws-diagram/server.yaml, servers/aws-documentation/server.yaml, servers/aws-healthomics/server.yaml, servers/aws-iot-sitewise/server.yaml, servers/aws-kb-retrieval-server/server.yaml, servers/aws-location/server.yaml, servers/aws-msk/server.yaml, servers/aws-pricing/server.yaml, servers/aws-terraform/server.yaml, servers/awslabs-billing-cost-management/server.yaml, servers/awslabs-ccapi/server.yaml, servers/awslabs-cfn/server.yaml, servers/awslabs-cloudtrail/server.yaml, servers/awslabs-cloudwatch-appsignals/server.yaml, servers/awslabs-cloudwatch/server.yaml, servers/awslabs-cost-explorer/server.yaml, servers/awslabs-dynamodb/server.yaml, servers/awslabs-elasticache/server.yaml, servers/awslabs-iam/server.yaml, servers/awslabs-memcached/server.yaml, servers/awslabs-nova-canvas/server.yaml, servers/awslabs-redshift/server.yaml, servers/awslabs-s3-tables/server.yaml, servers/awslabs-timestream-for-influxdb/server.yaml, servers/awslabs-valkey/server.yaml, servers/azure/server.yaml, servers/beagle-security/server.yaml, servers/bitrefill/server.yaml, servers/box/server.yaml, servers/brave/server.yaml, servers/browserbase/server.yaml, servers/buildkite/server.yaml, servers/camunda/server.yaml, servers/cdata-connectcloud/server.yaml, servers/charmhealth-mcp-server/server.yaml, servers/chroma/server.yaml, servers/clickhouse/server.yaml, servers/cloud-run-mcp/server.yaml, servers/cockroachdb/server.yaml, servers/couchbase/server.yaml, servers/cylera-mcp-server/server.yaml, servers/cyreslab-ai-shodan/server.yaml, servers/dappier/server.yaml, servers/dart/server.yaml, servers/database-server/server.yaml, servers/databutton/server.yaml, servers/descope/server.yaml, servers/desktop-commander/server.yaml, servers/devhub-cms/server.yaml, servers/dockerhub/server.yaml, servers/dotnet-types-explorer/server.yaml, servers/dreamfactory-mcp/server.yaml, servers/duckduckgo/server.yaml, servers/dynatrace-mcp-server/server.yaml, servers/e2b/server.yaml, servers/edubase/server.yaml, servers/effect-mcp/server.yaml, servers/elasticsearch/server.yaml, servers/elevenlabs/server.yaml, servers/everart/server.yaml, servers/exa/server.yaml, servers/explorium/server.yaml, servers/fetch/server.yaml, servers/fibery/server.yaml, servers/filesystem/server.yaml, servers/firecrawl/server.yaml, servers/firewalla-mcp-server/server.yaml, servers/flexprice/server.yaml, servers/gemini-api-docs/server.yaml, servers/git/server.yaml, servers/github-chat/server.yaml, servers/github-official/server.yaml, servers/github/server.yaml, servers/gitlab/server.yaml, servers/glif/server.yaml, servers/gmail-mcp/server.yaml, servers/google-flights/server.yaml, servers/google-maps-comprehensive/server.yaml, servers/google-maps/server.yaml, servers/grafana/server.yaml, servers/gyazo/server.yaml, servers/hackle/server.yaml, servers/handwriting-ocr/server.yaml, servers/hdx/server.yaml, servers/heroku/server.yaml, servers/hostinger-mcp-server/server.yaml, servers/hoverfly-mcp-server/server.yaml, servers/hummingbot-mcp/server.yaml, servers/husqvarna-automower/server.yaml, servers/hyperbrowser/server.yaml, servers/hyperspell/server.yaml, servers/iaptic/server.yaml, servers/inspektor-gadget/server.yaml, servers/jetbrains/server.yaml, servers/kafka-schema-reg-mcp/server.yaml, servers/kagisearch/server.yaml, servers/keboola-mcp/server.yaml, servers/kgrag-mcp-server/server.yaml, servers/kong/server.yaml, servers/kubectl-mcp-server/server.yaml, servers/kubernetes/server.yaml, servers/lara/server.yaml, servers/line/server.yaml, servers/linkedin-mcp-server/server.yaml, servers/maestro-mcp-server/server.yaml, servers/mapbox-devkit/server.yaml, servers/mapbox/server.yaml, servers/markdownify/server.yaml, servers/markitdown/server.yaml, servers/maven-tools-mcp/server.yaml, servers/mcp-api-gateway/server.yaml, servers/mcp-code-interpreter/server.yaml, servers/mcp-discord/server.yaml, servers/mcp-github-pr-issue-analyser/server.yaml, servers/mcp-hackernews/server.yaml, servers/mcp-python-refactoring/server.yaml, servers/mcp-reddit/server.yaml, servers/memory/server.yaml, servers/metabase/server.yaml, servers/minecraft-wiki/server.yaml, servers/mongodb/server.yaml, servers/multiversx-mx/server.yaml, servers/n8n/server.yaml, servers/nasdaq-data-link/server.yaml, servers/needle-mcp/server.yaml, servers/neo4j-cloud-aura-api/server.yaml, servers/neo4j-cypher/server.yaml, servers/neo4j-data-modeling/server.yaml, servers/neo4j-memory/server.yaml, servers/neo4j/server.yaml, servers/neon/server.yaml, servers/next-devtools-mcp/server.yaml, servers/node-code-sandbox/server.yaml, servers/notion/server.yaml, servers/novita/server.yaml, servers/npm-sentinel/server.yaml, servers/obsidian/server.yaml, servers/okta-mcp-fctr/server.yaml, servers/okta-mcp-server/server.yaml, servers/omi/server.yaml, servers/onlyoffice-docspace/server.yaml, servers/openapi-schema/server.yaml, servers/openapi/server.yaml, servers/openbnb-airbnb/server.yaml, servers/openweather/server.yaml, servers/opik/server.yaml, servers/opine-mcp-server/server.yaml, servers/oracle/server.yaml, servers/osp_marketing_tools/server.yaml, servers/oxylabs/server.yaml, servers/paper-search/server.yaml, servers/perplexity-ask/server.yaml, servers/pia/server.yaml, servers/pica/server.yaml, servers/pinecone/server.yaml, servers/playwright-mcp-server/server.yaml, servers/playwright/server.yaml, servers/pluggedin-mcp-proxy/server.yaml, servers/pomodash/server.yaml, servers/postman/server.yaml, servers/pref-editor/server.yaml, servers/prometheus/server.yaml, servers/proxmox/server.yaml, servers/pulumi/server.yaml, servers/puppeteer/server.yaml, servers/quantconnect/server.yaml, servers/ramparts/server.yaml, servers/razorpay/server.yaml, servers/redis-cloud/server.yaml, servers/redis/server.yaml, servers/ref/server.yaml, servers/render/server.yaml, servers/resend/server.yaml, servers/risken/server.yaml, servers/ros2/server.yaml, servers/rust-mcp-filesystem/server.yaml, servers/schemacrawler-ai/server.yaml, servers/schogini-mcp-image-border/server.yaml, servers/scrapegraph/server.yaml, servers/scrapezy/server.yaml, servers/securenote-link-mcp-server/server.yaml, servers/sentry/server.yaml, servers/sequa/server.yaml, servers/sequentialthinking/server.yaml, servers/simplechecklist/server.yaml, servers/singlestore/server.yaml, servers/slack/server.yaml, servers/smartbear/server.yaml, servers/sonarqube/server.yaml, servers/sqlite-mcp-server/server.yaml, servers/stackgen/server.yaml, servers/stackhawk/server.yaml, servers/stripe/server.yaml, servers/supadata/server.yaml, servers/suzieq/server.yaml, servers/task-orchestrator/server.yaml, servers/tavily/server.yaml, servers/teamwork/server.yaml, servers/tembo/server.yaml, servers/temporal/server.yaml, servers/terraform/server.yaml, servers/testkube/server.yaml, servers/text-to-graphql/server.yaml, servers/thingsboard/server.yaml, servers/tigris/server.yaml, servers/time/server.yaml, servers/triplewhale/server.yaml, servers/uberall/server.yaml, servers/unreal-engine-mcp-server/server.yaml, servers/vectra-ai-rux-mcp-server/server.yaml, servers/veyrax/server.yaml, servers/victorialogs/server.yaml, servers/victoriametrics/server.yaml, servers/victoriatraces/server.yaml, servers/vizro/server.yaml, servers/vuln-nist-mcp-server/server.yaml, servers/webflow/server.yaml, servers/wikipedia-mcp/server.yaml, servers/wolfram-alpha/server.yaml, servers/youtube_transcript/server.yaml, servers/zen/server.yaml, servers/zerodha-kite/server.yaml and servers/zscaler-mcp-server/server.yaml; what ships from them goes from outside this repository, and is not on this page.
- Statistics confidence is low: fewer than 30 qualifying commits in the window, and fewer than 25 source files reach 10 revisions.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
