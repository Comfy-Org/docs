---
name: docs-whats-new
description: >-
  Write the weekly editions of the What's New page (whats-new/index.mdx):
  collect the Comfy-Org/docs PRs merged each week and the Comfy Router models
  added or removed, classify pages as New or Updated, sort them into ComfyUI,
  Comfy Desktop, Comfy Cloud and Comfy Router, write Mintlify <Update> blocks,
  verify links and dates, then hand the draft to Joshua. Use when asked to
  update What's New, write an edition, or run `pnpm whats-new:collect`. Not for
  the ComfyUI release Changelog (that is cms-changelog-sync).
---

# What's New upkeep

`whats-new/index.mdx` tells readers which guides are new or substantially
updated each week, grouped by product. It is separate from
`changelog/index.mdx`, which covers ComfyUI releases and feeds the Strapi
popup. Never edit the changelog from this skill.

The script does the deterministic work (weeks, dates, paths, tags, Router
model changes). You write the prose. Never assign dates or weeks by hand: a
manual dry run put six items in the wrong edition.

## Guardrails

- Never push, open a PR or post in Slack without Joshua's go-ahead in this conversation.
- Cloud and Router items come only from pages already on docs.comfy.org. Router
  pages are generated from the private `Comfy-Org/cloud` repo and land here
  through the `chore: sync` PRs: use the synced pages, never cloud PRs, commits
  or unreleased features.
- Never write `<Update` inside an MDX comment on the page: the translation
  parser does not skip comments and would pair it with the next `</Update>`.
- Never edit locale files by hand. `pnpm translate` and the sync-hash script own them.
- Base every sentence on the page's frontmatter and the PR diff, never on memory.

## Editions

- One edition per week, **Sunday to Saturday**, in Pacific time.
- Each edition has up to four `<Update>` blocks, in this order: ComfyUI,
  Comfy Desktop, Comfy Cloud, Comfy Router. Skip a product with nothing to list.
- Label: the week's Sunday plus a short product name: `ComfyUI`, `Desktop`,
  `Cloud`, `Router`. Labels become anchors, so they must stay unique.
- Description: `Week of November 22 to 28, 2026`, or across months
  `Week of November 29 to December 5, 2026`.
- A week published before Saturday is marked
  `Week of November 29, 2026 (in progress, through December 2)`. The next run
  collects that week again: replace its blocks, then add the following weeks.

```mdx
<Update label="Nov 22, 2026 · Cloud" description="Week of November 22 to 28, 2026" tags={["Comfy Cloud"]}>

* **New**: [API Keys & Secrets](/cloud/api-keys-and-secrets). Add provider API keys to Comfy Cloud secrets for partner nodes and private models.
* **Updated**: [Usage and Limits](/development/deploy/cloud-usage). The queue now holds 150 workflows per member.

</Update>
```

## Run (every week)

### 1. Collect

```bash
pnpm whats-new:collect --out /tmp/whats-new.json
# backfill or a fixed range (snapped to Sunday):
pnpm whats-new:collect --since 2026-11-01 --until 2026-12-02 --out /tmp/whats-new.json
```

With no `--since`, the run starts at the newest edition's week if it was in
progress, else the week after it, and goes to today.

Output:
- `weeks[]`: `start`, `end`, `inProgress`, the PR numbers merged that week, and
  `router.added[]` / `router.removed[]` (Router models whose code pages appeared
  or disappeared, with `provider`, `name`, `path` and `live`).
- `prs[]`: candidates. Each has `week`, `mergedOn`, `title` and `pages[]` with
  `path`, `status` (A, M, R), `lines`, `tag`, `section`, `inNav`, `gainedNav`,
  `firstAdded`, `suggested`, `title`, `description`.
- `skipped[]`: noise PRs with a reason.

Already excluded: locale folders, `snippets/`, `built-in-nodes/`,
`development/comfy-router/models/**` (reported per week instead),
`api-reference/`, `catalog/`, `changelog/`, and PRs whose titles mark them as
chore syncs, i18n, built-in node syncs, pricing-rate syncs, title and
description batches, CI, typo, anchor or link fixes. A noisy PR stays in only
if it adds a page to the nav.

### 2. Classify each page

- **New**: `suggested` is `New`. Confirm `firstAdded.date` is in the week
  (a page can look new but predate it, like `agent-tools/in-app-agent-skills.mdx`).
- **Updated**: the page now documents a new feature, option, model or limit.
  Read the PR diff (`git show <sha> -- <path>`). Judge by content, not line count.
- **Drop**: screenshots or clips only, wording, reorganizations with no new
  facts, small fixes, and pages a later PR deleted.
- Consolidation PRs touching ten or more files: one line per page that changed meaningfully.

### 3. Products

The script sets `tag` by path. Anything not listed is ComfyUI.

| Tag | Paths |
| --- | --- |
| `Comfy Desktop` | `installation/desktop/` |
| `Comfy Cloud` | `cloud/`, `get_started/cloud`, `development/deploy\|serverless\|cloud\|api-development\|comfy-api\|run-workflows/`, `interface/credits`, `agent-tools/`, `account/`, `support/` |
| `Comfy Router` | `development/comfy-router/` (guides here, models from `weeks[].router`), `rankings/` |
| `ComfyUI` | everything else: `interface/`, `basic-concepts/`, `installation/`, `tutorials/` (Partner Nodes and open models), `custom-nodes/`, `registry/`, `comfy-cli/`, `development/comfyui-server/` |

### 4. Write the blocks

Items: `**New**` or `**Updated**`, a root-relative link, then one sentence in
user terms, present tense. Follow [docs-prose](../../rules/docs-prose.mdc): no
em dashes, short sentences. Order New first, then Updated, alphabetical.

- **ComfyUI** block: bold sub-sections in this order, from the page's
  `section`: **Using ComfyUI**, **Partner Nodes**, **Open models**,
  **Custom nodes and tools**.
- **Comfy Router** block: the hand-written guide items first, then
  **New models on Comfy Router** with one bullet per provider linking each
  model's code page (`* **Kling**: [Kling 4.0 Flash](/development/comfy-router/models/kling/kling-4-0-flash/code)`),
  then **Removed from Comfy Router** as one plain bullet, without links.
  For additions only, skip models whose `live` is false (a later sync renamed
  or dropped the page). Never filter removals by `live`.
- Within one week, a page gets one item: New wins over Updated, and two Updated
  items merge into one sentence (drop facts a later PR superseded). When one PR
  adds the same change to three or more pages, write one bullet that links
  every page.

The entry format is provisional until Joshua's format from the November
entries doc is applied here.

### 5. Verify

1. Every link resolves to an existing `.mdx` file (`ls <path>.mdx`).
2. Every item's PR `mergedOn` falls in its edition's week.
3. `mint broken-links`
4. `bun .github/scripts/i18n/check-structure-parity.ts` and `pnpm translate:dry-run`

### 6. Hand off

1. Show Joshua the draft editions and the skipped list counts. Wait for approval.
2. Commit on a branch: `docs(whats-new): add the week of <Mon D, YYYY>`.
3. Run `pnpm translate -- whats-new/index.mdx` (translates new blocks only).
4. Draft the PR. Ask Joshua before pushing or opening it.
