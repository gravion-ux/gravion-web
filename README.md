# Gravion Web — an open agentic website

By Priyanshu Kumar Thakur. Built for the Open Agentic Web Challenge
(deadline 11 Jan 2027). Not submitted yet.

A small agent network runs entirely in the visitor's browser:
**gravion_assistant** (front) delegates to **planner** (goal → ordered
steps), **memory_keeper** (notes in the visitor's browser only) and
**safety_gate** (the only agent that can delete, after the visitor
confirms). Other agentic sites can discover it from `agent-manifest.json`
and call the network; the bridge shares only the public capability read —
a visitor's notes never leave their page.

## Files

- `index.html` — page + assistant mount (works without the assistant)
- `agent-manifest.json` — public manifest (network, capabilities, actions)
- `gravion_web.hocon` → `gravion_web.network.json` — agent network (JSON)
- `runtime/` — browser runtime (official skill copy, unchanged, Apache-2.0)
- `site-actions.js` — website actions: `get_site_state` (read),
  `make_plan` (read), `save_note` (write), `clear_notes` (irreversible,
  confirmation dialog)
- `bridge/` — what other agent sites may call
- `.well-known/nsdeploy*.json`, `agent-mcp.json` — discovery files

## Run locally

```bash
node <skill>/scripts/serve_site.mjs . --port 8091
# open http://127.0.0.1:8091/ and add your own LLM key in AI model settings
```

## Build + test

```bash
node <skill>/scripts/build_network.mjs gravion_web.hocon --manifest agent-manifest.json --check
node --test "tests/*.test.mjs"   # 4/4 pass, 19 Dec 2026
```

## Hosting

Live free on GitHub Pages: https://gravion-ux.github.io/gravion-web/
(19 Dec 2026, 3D modern redesign: tilt cards, parallax Gravion AI core, glow/depth; Gravion AI assistant prominent, BYOK). Public files
(`agent-manifest.json`, `gravion_web.network.json`, `links.json`,
`.well-known/*`, `bridge/*`) are served from the same origin.

## Honest limits

- Chat needs the visitor's own LLM key (BYOK); the page tools work without it.
- Notes are per-browser localStorage, max 50, not synced anywhere.
- No email, payments, booking or buying — the assistant says so plainly.
- Hosted on GitHub Pages; no Devpost submission made yet.
