import type { SiteConfig } from '@mcptoolshop/site-theme';

export const config: SiteConfig = {
  title: 'testing-os',
  description: 'Testing operating system — protocols, schemas, and centralized dogfood evidence for AI-augmented software.',
  logoBadge: 'TO',
  brandName: 'testing-os',
  repoUrl: 'https://github.com/dogfood-lab/testing-os',
  // d7-site-004: index.astro / 404.astro pass `npmUrl={config.npmUrl}` to
  // BaseLayout, which renders the npm link in nav + mobile + footer only when
  // truthy. Point at the flagship published package (`@dogfood-lab/dogfood-swarm`,
  // the one the hero `Install` preview advertises).
  npmUrl: 'https://www.npmjs.com/package/@dogfood-lab/dogfood-swarm',
  footerText: 'MIT Licensed — built by <a href="https://github.com/dogfood-lab" style="color:var(--color-muted);text-decoration:underline">dogfood-lab</a>',

  hero: {
    // Version-agnostic per R6 spirit (Phase 10 release-honesty sweep,
    // 2026-06-01): never stamp a release number here that drifts on bump.
    badge: 'Testing OS · 14 governed repos · 8 surfaces',
    headline: 'testing-os',
    headlineAccent: 'proves it ships.',
    description: 'Centralized dogfood evidence, schema governance, and learning-loop operating system across 14 governed repos and 8 product surfaces. Single canonical Ajv validator per schema with structured errors, a <code>Next:</code> hint on every failure path, and release notes in the <a href="https://github.com/dogfood-lab/testing-os/blob/main/CHANGELOG.md" style="color:var(--color-accent);text-decoration:underline">CHANGELOG</a>.',
    primaryCta: { href: '#architecture', label: 'How it works' },
    secondaryCta: { href: 'handbook/', label: 'Read the Handbook' },
    previews: [
      { label: 'Install', code: 'npm install -g @dogfood-lab/dogfood-swarm' },
      { label: 'Verify', code: 'npm run verify' },
      { label: 'Recover', code: 'swarm revalidate <run-id> --reason "<text>" --domain=<name>:<corrected.json> --apply' },
    ],
  },

  sections: [
    {
      kind: 'features',
      id: 'features',
      title: 'What It Does',
      subtitle: 'Auditable dogfood governance for the entire org.',
      features: [
        { title: 'Evidence-Based', desc: 'Every dogfood run produces a structured record with schema validation, provenance checks, and policy compliance.' },
        { title: 'Policy-Driven', desc: 'Per-repo enforcement tiers (required, warn-only, exempt) with promotion paths and review dates.' },
        { title: 'Full Coverage', desc: '14 governed repos across 8 product surfaces: CLI, desktop, web, API, MCP server, npm package, plugin, library — every latest record verified pass, 13 of 14 flagged stale by the freshness window (measured 2026-09-06).' },
      ],
    },
    {
      kind: 'code-cards',
      id: 'architecture',
      title: 'Architecture',
      cards: [
        { title: 'Seven Contracts', code: '# Foundational three\n# Record — what a dogfood run looks like\n# Scenario — what constitutes real exercise\n# Policy — what rules the verifier enforces\n\n# Intelligence layer four\n# Finding — a single learning from a run\n# Pattern — a reusable shape across findings\n# Recommendation — a candidate action derived from patterns\n# Doctrine — accepted recommendation, binding across the org\n\n# See: handbook/contracts/ for the full canonical model' },
        { title: 'Data Flow', code: 'Source repo → repository_dispatch\n  → Central verifier (schema + provenance + policy)\n  → Accepted record → records/<org>/<repo>/\n  → Rebuilt indexes → latest-by-repo.json' },
        { title: 'Consumers', code: 'shipcheck      → Gate F enforcement\nrepo-knowledge → SQLite mirror\norg audit      → Portfolio consumer' },
      ],
    },
  ],
};
