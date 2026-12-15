---
name: peras-ideas
description: Keep the owner's ideas for Peras - record in docs/*/ideas.md, the same turn, every proposal, test, evolution of the language or question to settle that Peras does not do yet, and ask the register before proposing work. Load when the owner proposes or asks about something not yet in Peras, when a conversation reaches such an idea, when an idea's state changes, and before answering "what next".
---

# The owner's ideas

The owner, 2026-12-07: the ideas of a long conversation were lost when its context was summarized. An idea is therefore written in the repository the turn it is said, never kept in a conversation alone.

## What is an idea

Anything Peras does not do yet that the owner proposes or a conversation reaches: a test or a benchmark to run, a part of the language to grow, a tool, a question for the owner to settle, a step offered and not yet answered. A bug, a slowness or an error of method is a finding (`docs/en/findings.md`), not an idea. Something about money, funding or a person stays out of this public repository: ask the owner where it goes. `node scripts/ideas.mjs --check` fails on a word of money in either page (the owner, 2026-12-07).

## The procedure

1. Ask first: `node scripts/ideas.mjs <words>` (`--all` for the done and dropped ones). If the idea is there, update its state; never write it twice.
2. Otherwise add a row to `docs/en/ideas.md`, in the section it belongs to, with the next free id (`I` and three digits): the date it was said, the idea in a sentence or two as the owner put it, who it is from, its state. Then the same row in `docs/fr/ideas.md`, same id, same place.
3. The state opens with one word: **Open**, **Waiting** (for the owner's answer or go), **Planned** (the decision that holds it, linked), **Done** (where), **Dropped** (why, by whom); in French **Ouverte**, **En attente**, **Prévue**, **Faite**, **Abandonnée**. A part done and a part open: "Done for …; open for …".
4. Check what an idea says about the repository before writing its state (M049, M057): a decision, a benchmark or a file that already holds it is named.
5. `node scripts/ideas.mjs --check` (in `pnpm run check`) fails on a repeated id, a state with no known word, or two languages that disagree.
6. An idea the owner chooses becomes a decision (skill `peras-decision`); its row then says **Planned** with the decision's link.
7. Commit with the skill `peras-commit`: a register changed alone is Markdown alone.

## Before answering "what next"

Run `node scripts/ideas.mjs` and `node scripts/findings.mjs`: the work waiting is there, not in what the session remembers. What a TypeScript developer still misses is `node scripts/gaps.mjs`, asked of the compiler (idea I038); a gap closed or added changes its probe there.
