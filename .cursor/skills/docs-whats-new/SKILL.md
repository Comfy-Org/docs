---
name: docs-whats-new
description: >-
  Write the next edition of the What's New page (whats-new/index.mdx): collect
  the Comfy-Org/docs PRs merged in the two-week window, classify pages as New
  or Updated, tag them by product area, write Mintlify <Update> blocks, verify
  links and dates, then hand the draft to Joshua. Use when asked to update
  What's New, write an edition, or run `pnpm whats-new:collect`. Not for the
  ComfyUI release Changelog (that is cms-changelog-sync).
---

# What's New upkeep

`whats-new/index.mdx` tells readers which guides are new or substantially
updated, grouped by product. It is separate from `changelog/index.mdx`, which
covers ComfyUI releases and feeds the Strapi popup. Never edit the changelog
from this skill.

The script does the deterministic work (window, dates, paths, tags). You write
the prose. Never assign dates or windows by hand: a manual dry run put six
items in the wrong edition.

## Guardrails

- Never push, open a PR or post in Slack without Joshua's go-ahead in this conversation.
- Cloud items come only from pages already on docs.comfy.org. Never mention
  unreleased features or link private `Comfy-Org/cloud` PRs.
- Never edit locale files by hand. `pnpm translate` and the sync-hash script own them.
- Base every sentence on the page's frontmatter and the PR diff, never on memory.

## Run (every two weeks)

### 1. Collect

```bash
pnpm whats-new:collect --out /tmp/whats-new.json
# or, before the first edition exists:
pnpm whats-new:collect --since 2026-11-18 --until 2026-12-02 --out /tmp/whats-new.json
```

The window starts the day after the newest edition date on the page and ends
today, both in Pacific time. Each first-parent commit on main is one
squash-merged PR, and its commit date is the merge date.

Output: `window`, `counts`, `prs[]` (candidates) and `skipped[]` (noise, with a
reason). Each page in `prs[].pages[]` carries `path`, `url`, `status` (A, M,
R), `lines`, `tag`, `inNav`, `gainedNav`, `firstAdded`, `suggested`, `title`
and `description`.

Already excluded: locale folders, `snippets/`, `built-in-nodes/`,
`development/comfy-router/models/**`, `api-reference/`, `catalog/`,
`changelog/`, and PRs whose titles mark them as chore syncs, i18n, built-in
node syncs, pricing-rate syncs, title and description batches, CI, typo,
anchor or link fixes. A noisy PR stays in only if it adds a page to the nav.

### 2. Classify each page

- **New**: `suggested` is `New`. Confirm `firstAdded.date` is inside the window
  (a page can look new but predate it, like `agent-tools/in-app-agent-skills.mdx`).
- **Updated**: the page now documents a new feature, option, model or limit.
  Read the PR diff (`git show <sha> -- <path>`). Judge by content, not line count.
- **Drop**: screenshots or clips only, wording, reorganizations with no new
  facts, small fixes to existing instructions.
- Consolidation PRs touching ten or more files: one line per page that changed meaningfully.

### 3. Tag

Use the page's `tag`. If it is `null`, pick one of the five tags by what the
page is about (support and billing pages are `Comfy Cloud`).

| Tag | Paths |
| --- | --- |
| `Comfy Desktop` | `installation/desktop/` |
| `Comfy Cloud` | `cloud/`, `get_started/cloud`, `development/deploy\|serverless\|cloud/`, `interface/credits`, `agent-tools/in-app-agent*` |
| `ComfyUI` | `interface/`, `basic-concepts/`, `tutorials/basic/`, other `installation/` pages |
| `Models` | `tutorials/partner-nodes/`, `tutorials/image\|video\|audio\|3d\|utility/` |
| `Developers` | `development/comfy-router\|api-development\|comfyui-server/`, `agent-tools/mcp`, `rankings/`, `comfy-cli/`, `registry/`, `custom-nodes/` |

### 4. Write the blocks

Insert above the previous edition, newest first. One `<Update>` per product
area that has something worth listing; skip empty areas. Label date is the
window's last day. Order: ComfyUI, Comfy Desktop, Comfy Cloud, Models, Developers.

```mdx
<Update label="Dec 16, 2026 · Cloud" description="December 3 to December 16, 2026" tags={["Comfy Cloud"]}>

* **New**: [Workspace roles](/cloud/workspace-roles). Invite teammates and set who can run, edit or bill.
* **Updated**: [Queue limits](/cloud/queue). The queue now holds 150 jobs per member.

</Update>
```

Short labels: `ComfyUI`, `Desktop`, `Cloud`, `Models`, `Developers`. Labels
must stay unique, because they become anchors.

Items: `**New**` or `**Updated**`, a root-relative link, then one sentence in
user terms, present tense. Group Partner Node and open model launches into one
item per provider family when there are several. Follow
[docs-prose](../../rules/docs-prose.mdc): no em dashes, short sentences.

Within one edition, a page gets one item: New wins over Updated, and two
Updated items merge into one sentence (drop facts a later PR superseded). When
one PR adds the same change to three or more pages, write one bullet that
links every page. In the Models block, group a family under a bold family name
when it has two or more items, then a **More models** group for the rest.

The entry format is provisional until Joshua's format from the November
entries doc is applied here.

### 5. Verify

1. Every link resolves to an existing `.mdx` file (`ls <path>.mdx`).
2. Every item's PR `mergedOn` is inside the window.
3. `mint broken-links`
4. `bun .github/scripts/i18n/check-structure-parity.ts` and `pnpm translate:dry-run`

### 6. Hand off

1. Show Joshua the draft edition and the skipped list counts. Wait for approval.
2. Commit on a branch: `docs(whats-new): add the <Mon D, YYYY> edition`.
3. Run `pnpm translate -- whats-new/index.mdx` (translates new blocks only).
4. Draft the PR. Ask Joshua before pushing or opening it.
