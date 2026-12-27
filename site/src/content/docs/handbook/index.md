---
title: Welcome
description: testing-os handbook — centralized dogfood governance for the Dogfood Lab and mcp-tool-shop-org orgs
sidebar:
  order: 0
---

testing-os is the centralized dogfood evidence system for the [Dogfood Lab](https://github.com/dogfood-lab) and [mcp-tool-shop-org](https://github.com/mcp-tool-shop-org) GitHub orgs — it accepts dispatched submissions from repos under `dogfood-lab/*` and `mcp-tool-shop-org/*` (per the [README threat model](https://github.com/dogfood-lab/testing-os#threat-model)). It proves, with auditable evidence, that each governed repo was actually exercised in a dogfood-worthy way.

<div class="to-cta-row">
  <a class="to-cta-primary" href="/testing-os/handbook/beginners/">Beginner's Guide →</a>
  <a class="to-cta-secondary" href="/testing-os/handbook/operating-guide/">Operating Guide</a>
  <a class="to-cta-secondary" href="/testing-os/dashboard/">Live Dashboard</a>
  <a class="to-cta-secondary" href="/testing-os/atlas/">Atlas</a>
  <a class="to-cta-link" href="/testing-os/">← testing-os Home</a>
</div>

## What This System Does

- **Source repos** define scenarios and run dogfood workflows
- **Central verifier** validates schema, provenance, and policy compliance
- **Accepted records** are persisted with full audit trail
- **Generated indexes** make dogfood status queryable across the org

## Key Concepts

| Concept | What It Means |
|---------|---------------|
| **Record** | A structured JSON document proving a dogfood run happened |
| **Scenario** | A YAML definition of what constitutes real exercise |
| **Policy** | Per-repo rules governing enforcement and freshness |
| **Surface** | The product type being dogfooded (CLI, desktop, web, etc.) |
| **Finding** | An evidence-bound lesson extracted from dogfood runs |
| **Pattern** | A repeated lesson cluster backed by 2+ accepted findings |
| **Doctrine** | A hardened portfolio rule earned from repeated patterns |

## Current Coverage

14 governed repos across 8 product surfaces (cli, web, mcp-server, desktop, plugin, npm-package, api, library); every latest accepted record is verified `pass`. 13 of the 14 are past the freshness window — only this repo's own self-dogfood is current — and [`indexes/stale.json`](https://github.com/dogfood-lab/testing-os/blob/main/indexes/stale.json) names them; [`indexes/latest-by-repo.json`](https://github.com/dogfood-lab/testing-os/blob/main/indexes/latest-by-repo.json) is the live verdict map. (Measured 2026-09-06 from those two files; an earlier version of this line counted a `dogfood-labs` legacy entry that the map no longer carries.)

## Getting Started

> **Start here →** [Beginner's Guide](./beginners/) walks you through testing-os end-to-end on your first repo, and [swarm CLI reference](./cli-reference/) provides a per-verb quick reference for all 33 `swarm` verbs.

<div class="to-dir-grid">
  <div class="to-dir-card">
    <div class="to-dir-head">
      <h3>Start &amp; Overview</h3>
      <span class="to-dir-pill">4 chapters</span>
    </div>
    <ul class="to-dir-list">
      <li><a href="./beginners/">Beginner's Guide</a> — End-to-end walkthrough for onboarding your first repo</li>
      <li><a href="./architecture/">Architecture</a> — How submissions, verification, and indexes fit together</li>
      <li><a href="./atlas/">Atlas</a> — Machine-readable repo topology map and boundary checks</li>
      <li><a href="./integration/">Integration</a> — How shipcheck Gate F and consumers read dogfood verdicts</li>
    </ul>
  </div>

  <div class="to-dir-card">
    <div class="to-dir-head">
      <h3>Governance &amp; Contracts</h3>
      <span class="to-dir-pill">4 chapters</span>
    </div>
    <ul class="to-dir-list">
      <li><a href="./contracts/">Contracts</a> — The seven defining schemas across records and intelligence</li>
      <li><a href="./policy-dsl/">Policy DSL</a> — Enforcement tiers, freshness windows, and review rules</li>
      <li><a href="./state-machines/">State Machines</a> — The four distinct status vocabularies (record classification, finding review, wave-finding classification, agent_run lifecycle)</li>
      <li><a href="./read-model/">Read Model Reference</a> — Queryable indexes and portfolio projection shapes</li>
    </ul>
  </div>

  <div class="to-dir-card">
    <div class="to-dir-head">
      <h3>Operations &amp; Recovery</h3>
      <span class="to-dir-pill">4 chapters</span>
    </div>
    <ul class="to-dir-list">
      <li><a href="./operating-guide/">Operating Guide</a> — Weekly freshness review, onboarding, and DB lock recovery</li>
      <li><a href="./recovery/">Recovery — The Three R's</a> — Lawful revalidate, rewind, and redrive contracts</li>
      <li><a href="./swarm-history/">swarm history</a> — Deep-audit the wave_state_events transition chain</li>
      <li><a href="./error-codes/">Error Code Reference</a> — Structured error codes surfaced by testing-os CLIs</li>
    </ul>
  </div>

  <div class="to-dir-card">
    <div class="to-dir-head">
      <h3>Intelligence, Swarm &amp; Reference</h3>
      <span class="to-dir-pill">4 chapters</span>
    </div>
    <ul class="to-dir-list">
      <li><a href="./intelligence-layer/">Intelligence Layer</a> — How evidence becomes reusable portfolio memory</li>
      <li><a href="./trajectory/">The trajectory layer</a> — Compiled roadmaps, drain queues, and operator notes</li>
      <li><a href="./cli-reference/">swarm CLI reference</a> — Per-verb quick reference for every swarm subcommand</li>
      <li><a href="/testing-os/dashboard/">Live Dashboard</a> &amp; <a href="/testing-os/atlas/">Interactive Atlas</a> — Live browser views of governed repos and boundaries</li>
    </ul>
  </div>
</div>
