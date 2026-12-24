# The hooks of Claude's sessions

These hooks belong to the sessions that work on Peras, not to Peras: they spend fewer tokens and bring a lesson of the findings at the moment it serves. The study that chose them, kept in git history (commits `0c982c9` to `1c9eacc`), was moved out of Peras's docs on 2026-12-09 at the owner's word.

- `session-start.sh`: the owner as git author, Node and Chromium on every command, the JavaScript dependencies installed when a manifest changed, the count of the ideas still alive.
- `lessons.mjs` (before `Bash`, `Write` and `Edit`): one line a moment (commit, push, measure, checks, script, test, decision, claim, finding, code), from `lessons.json`, once until the next summary of the context.
- `outputs.mjs` (after `Bash`): an output over 2,000 characters is cut to its ends, the whole kept in the file it names; the checks are never cut.
- `size.mjs` (after `Bash`): after a release build of the compiler into `target/`, one line gives `perasc`'s size against `scripts/compiler-size.json`, and says when the growth passes the 4 KiB the checks allow (M078): a growth is seen while its code is written, not at the commit (the owner, 2026-12-16).

## What was measured (2026-12-09)

- A replay of 64 moments where an error of method struck: `lessons.mjs` cited the right lesson at 97 % of them; a hook on every request cited it at 6 %, one showing three lessons at each moment was too noisy.
- The record of a week's sessions: a cap at 2,000 characters would have kept out 25 % of the bytes of long outputs, counting those read again from their file.
- Twelve sessions, three tasks, two runs each without and with the hooks: 11.0 M against 12.3 M tokens of context, traps alike; two runs of one task differ by up to 45 %, so neither a cost nor a gain is shown. Both hooks stay. A gain would need a task whose trap no skill holds already, five runs an option and an A/A.

## Ideas still open

- Aim the registers at a theme: what the session reads of decisions, findings and ideas is about 4 % of the context its calls read; narrower answers, read once.
- Whether the lines are heeded: measured only by a task whose trap no skill holds, its sessions' transcripts read with the owner's leave.
