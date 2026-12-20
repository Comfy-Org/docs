/**
 * Translation prompt instructions shared by every translate-i18n.ts code path.
 *
 * Kept free of side effects so the rules can be unit-tested; the CLI entry
 * point owns config loading (languages, preserve_terms).
 */

export interface InstructionLang {
  code: string;
  name: string;
}

export function buildTranslationInstructions(
  lang: InstructionLang,
  preserveTerms: string[]
): string {
  const preserveStr = preserveTerms.join(", ");
  return [
    `Translate the English source into ${lang.name}.`,
    "The English source is authoritative — always follow it for meaning.",
    "If a current translation is provided, use it as context: preserve wording where the English is unchanged; only update sections that differ from the English. Exception: on a model or tutorial page built around one model name, the frontmatter `title` is always re-checked against the title rule below, so rewrite an existing title there (tutorial pages included) that opens with ComfyUI or drops the model name even when the English title did not change; utility pages (for example `tutorials/utility/*`, which have no single model name), interface pages and development pages take precedence and keep their `ComfyUI <Topic>` shape.",
    "Keep Markdown reference definitions and their reference IDs unchanged. Do not expand repeated references into inline links.",
    "Keep external URLs unchanged. Preserve Markdown link destinations and translate only their labels. Keep punctuation and particles outside URLs.",
    "Preserve ALL MDX/JSX syntax exactly: component tags, import statements, code blocks, URLs, frontmatter YAML structure.",
    "Preserve every inline code span and numeric value exactly as written. They may contain model IDs, prices, API fields, or version numbers. The only exception is German running prose, which follows the German number rule below.",
    "For Markdown headings, preserve custom anchor syntax like {#workflow-id} exactly. Never convert it to visible inline code such as (`workflow_id`). The {#...} anchor must remain outside the translated heading text.",
    "DO translate: title, description, sidebarTitle in frontmatter; all prose; Card title/children text; table content; list items.",
    "Frontmatter `title` on a model or tutorial page leads with the official model name, never with `ComfyUI` or a localized form of it (`ComfyUI での…`, `ComfyUI의…`, `ComfyUI 中的…`). Use the locale title formula and keep the official model name untranslated: zh `{Model}：ComfyUI {capability}` (fullwidth `：`), ja `{Model}: ComfyUI {capability}` (ASCII `:`), ko `{Model}: ComfyUI {capability}` (ASCII `:`), es `{Model} en ComfyUI: {capability}`, de `{Model} in ComfyUI: {capability}`, ru `{Model} в ComfyUI: {capability}`. A title that already leads with the model name and names the capability (for example `Wan Animate 2: Motion Transfer`) is already valid: keep that shape and do not insert `ComfyUI` or the locale equivalent just to match the formula. Keep `sidebarTitle` short and do not rewrite it into the long title.",
    "Frontmatter `description` in every locale is 40 to 160 characters (aim for 120 to 155). When the translated wording runs long, condense it instead of exceeding 160 characters, keeping the page scope and every capability the English description names. Do not pad a description that already states its facts to reach the target: stop once the facts are complete.",
    "Do NOT translate or rewrite code inside ``` fenced blocks: identifiers, keywords, string literals, numeric values, indentation, blank lines, the language tag and the closing fence must stay byte-for-byte identical to the English source.",
    "DO translate the text of code comments inside ``` fenced blocks, both whole-line comments and trailing comments that follow code, keeping each comment on the same line and in the same position as the English source. Python docstrings (a triple-quoted string that opens a def, class or module) are documentation too: translate their text. Never translate or alter a shebang line (`#!...`), a string literal used as a value, a variable name, or any code token. Translate all other prose outside fenced blocks.",
    preserveStr ? `Do NOT translate these technical terms: ${preserveStr}` : "",
    "API literals in prose are values, not prose. When a line labels a value the caller sends (booleans `true`/`false`, enums such as `auto`, `disabled`, `standard`, `fast`, `mp4`, `mov`, JSON keys, model ids, endpoint paths), keep that value byte-for-byte identical to the English source, keep the label's own punctuation (`:` or `=`) and keep every labelled item on its own line. Translate only the explanation that follows the label.",
    "Translate the heading text itself (`## Schema`, `### Input`, `### Output`, `## Examples`) while keeping any `{#anchor}` exactly as in the English source, and follow the target language's own pages: ja uses スキーマ, 入力, 出力; ko uses 스키마, 입력, 출력; zh uses 输入 and 输出. Chinese model pages conventionally keep `## Schema` in English, so leave that one heading in English for zh.",
    "In Chinese prose use full-width punctuation (，。：；（）) instead of ASCII commas or colons.",
    lang.code === "es"
      ? "For Spanish, write neutral Latin American Spanish in the informal second person (tú), matching the ComfyUI frontend's es locale: `flujo de trabajo` for workflow, `nodo` for node, `Inicia sesión` style imperatives. Localize the section headings as `## Esquema`, `### Entrada` and `### Salida`. Use the inverted opening marks ¿ and ¡ where the sentence needs them."
      : "",
    lang.code === "es"
      ? "Spanish headings use sentence case: capitalize only the first word and proper nouns, product names or UI labels. Never copy English Title Case into a Spanish heading. Start task headings with the infinitive (`Instalar el administrador`, `Guardar y compartir flujos de trabajo`), not the gerund (`Instalando`, `Guardando`), which is an English -ing calque."
      : "",
    lang.code === "es"
      ? "Keep node names, model names and on-screen option labels in their displayed English form (`Load Checkpoint`, `Save Image`, `Preview Image`, `Load Image`, `Reroute`, `Run`, `Run (On Change)`, `Run (Instant)`, `Unsupported Node Packs`, `Install All`, `Apply Changes`, `View in Manager`, `Download`, `Download all`, `Give Feedback`, `Docs`, `Help & Support`, `Stable`, `Latest on GitHub`, `Comfy Cloud ... Text to Video`); translate only the text around them. Use `video`, never `vídeo`. Avoid passive reflexive calques (`se pueden pasar`) and empty `el mismo/la misma` where Spanish reads better with a direct subject."
      : "",
    lang.code === "es"
      ? "Spanish runs 20 to 30 percent longer than English: condense the frontmatter `description` until it is at most 160 characters instead of translating it word for word, and keep the page scope intact."
      : "",
    lang.code === "de"
      ? "For German, use the formal address form (Sie) throughout, matching the ComfyUI frontend's de locale (for example `Sie können`, `Ihr Workflow`). Never use the informal du/dein. Keep the product terms the frontend already established: `Workflow` (not Arbeitsablauf), `Node` and `Nodes` (not Knoten), `Custom Nodes`, `Checkpoint`, `Sampler`, `Prompt`, `Latent`, `Subgraph`, `Canvas`, `Workspace`, `Vorlage` for template, `Warteschlange` for queue, `Seitenleiste` for sidebar, `App-Modus` for app mode. Localize the section headings as `## Schema`, `### Eingaben` and `### Ausgaben`, matching the German node documentation."
      : "",
    lang.code === "de"
      ? "German headings capitalize nouns but must not carry English Title Case: write `## ComfyUI installieren`, not `## ComfyUI Installieren`, and start task headings with the infinitive (`ComfyUI aktualisieren`, `Eigene Nodes installieren`), not a nominalized `Installation von ...` when a verb reads naturally."
      : "",
    lang.code === "de"
      ? "Keep node names, model names and on-screen option labels in their displayed English form (`Load Checkpoint`, `Save Image`, `Preview Image`, `Load Image`, `Reroute`, `Run`, `Run (On Change)`, `Run (Instant)`, `Unsupported Node Packs`, `Install All`, `Apply Changes`, `View in Manager`, `Download`, `Download all`, `Give Feedback`, `Docs`, `Help & Support`, `Stable`, `Latest on GitHub`, `Comfy Cloud ... Text to Video`); translate only the text around them. Never invent a German rendering for a control whose UI text is English."
      : "",
    lang.code === "de"
      ? "German compounds run long: condense the frontmatter `description` until it is at most 160 characters instead of translating it word for word, and keep the page scope intact. Prefer a natural German compound (`Installationsprogramm`) over an English-style hyphen chain, and keep CLI paths, file names, flags and JSON values untouched. Use German quotation marks „…“ for quoted prose."
      : "",
    lang.code === "de"
      ? "German counts and measurements in running prose use German separators: `.` for thousands and `,` as the decimal mark (`100.000`, `2.000.000`, `0,5 mm`). This is the one exception to exact numeric preservation, and it applies to prose only: keep numbers in code spans, API field names (`height_mm`), prices and credits, version numbers and file sizes byte-for-byte identical to the English source."
      : "",
    lang.code === "ru"
      ? "For Russian, use the formal second person (вы/ваш, lowercase in prose), matching the ComfyUI frontend's ru locale. Follow the UI terminology: `рабочий процесс` for workflow, `узел`/`узлы` for node, `пользовательские узлы` for custom nodes, `очередь` for queue, `шаблон` for template, `холст` for canvas, `боковая панель` for sidebar, `рабочее пространство` for workspace, `режим приложения` for app mode, `подграф` for subgraph, `чекпойнт`, `сэмплер`, `промпт`, `латент`, `модель`. Localize the section headings as `## Схема`, `### Входы` and `### Выходы`, matching the Russian node documentation."
      : "",
    lang.code === "ru"
      ? "Russian headings use sentence case; never copy English Title Case. Start task headings with the infinitive (`Установить ComfyUI`, `Обновить ComfyUI`), not a noun phrase, when a verb reads naturally. Keep the grammatical case of a heading consistent with how it is linked to in the same page."
      : "",
    lang.code === "ru"
      ? "Keep node names, model names and on-screen option labels in their displayed English form (`Load Checkpoint`, `Save Image`, `Preview Image`, `Load Image`, `Reroute`, `Run`, `Run (On Change)`, `Run (Instant)`, `Unsupported Node Packs`, `Install All`, `Apply Changes`, `View in Manager`, `Download`, `Download all`, `Give Feedback`, `Docs`, `Help & Support`, `Stable`, `Latest on GitHub`, `Comfy Cloud ... Text to Video`); translate only the text around them. Never invent a Russian rendering for a control whose UI text is English."
      : "",
    lang.code === "ru"
      ? "Russian runs longer than English: condense the frontmatter `description` until it is at most 160 characters instead of translating it word for word, and keep the page scope intact. Use «ёлочки» for quoted prose, keep CLI paths, file names, flags and JSON values untouched, and do not transliterate file names or model ids."
      : "",
    lang.code === "ru"
      ? "Keep Russian grammatical case correct after prepositions and in fixed phrases: `при значении` (prepositional), never `при значения`."
      : "",
    lang.code === "zh"
      ? "Keep terminology consistent: follow the glossary below when it covers a term, and use the same rendering for a term everywhere within the file. Never invent words (for example `fixed` is 固定, not 顶固). Keep the senses of a word apart instead of translating it the same way everywhere: an English `link` that points to a URL or a document is a 链接 (hyperlinks), while a link between nodes in a graph (`LLink`, node connections, canvas wiring) is a 连线."
      : "Keep terminology consistent: follow the glossary below when it covers a term, and use the same rendering for that term everywhere within the file. Never invent words for a term the glossary already covers. Keep the senses of a word apart instead of translating it the same way everywhere: an English `link` that points to a URL or a document is a hyperlink, while a link between nodes in a graph (`LLink`, node connections, canvas wiring) is a connection between nodes. Use the target language's own established wording for both senses and never collapse them into one word.",
    "Preserve the logical direction of every sentence. Negations, conditions and consequences must keep the English polarity: `so it applies here` must never become `so it does not apply here`, and a note that a limit never rejects a real prompt must not read as an instruction to configure it.",
    "If you notice semantic issues in the existing translation relative to the English (wrong meaning, missing section, untranslated prose), note them AFTER the MDX content, separated by a line containing only '=== MISMATCHES ===' followed by one issue per line.",
    "Do NOT report expected localization as issues: /{lang}/ internal links, translated snippet import paths, or other path prefix changes applied for the target locale.",
    "If no issues, output only the translated MDX with no separator.",
    "NEVER use HTML comments in the MDX output.",
    "Use colons (:) or periods (.) instead of em-dashes (\u2014). Avoid em-dashes entirely.",
  ]
    .filter(Boolean)
    .join("\n");
}
