/**
 * Fixed chrome strings for Router model code pages (`…/models/<p>/<m>/code.mdx`).
 *
 * Localized pages are rendered by `gen-code-pages.ts` with these strings; the LLM
 * never emits MDX for them. Wording is taken from the dominant form already live
 * on origin/main locale pages (see counts in the PR / brief report), not invented.
 *
 * Locale codes come from `translation-config.json` (`languages[].code`); `en` is
 * included so the dictionary is the single source for every fixed label.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "../../..");

/** `{name}` → value; unmatched tokens are left as-is. */
export function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g, (all, key: string) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? vars[key]! : all
  );
}

export type ModalityKey = "text" | "image" | "video" | "audio" | "3d";

/**
 * Every fixed string the code-page generator emits for a model page.
 * Parameterized templates use `{name}`-style tokens (see `fill`).
 */
export type CodePageChrome = {
  /** Frontmatter title: `Use {name} with Comfy Router` */
  titleUse: string;
  /** Derived-page description: `Call {model} through Comfy Router: …` */
  descriptionDerived: string;
  /** Curated-page generated-file comment (no schema path). */
  genCommentCurated: string;
  /** Derived: `… from router-schemas/{schemaRel} by …` */
  genCommentDerived: string;
  /** `API Reference for `{model}`, served by Comfy Router from {provider}.` */
  introDerived: string;
  modalityInput: string;
  modalityOutput: string;
  modalities: Record<ModalityKey, string>;
  quickStart: string;
  requestSetup: string;
  schema: string;
  examples: string;
  servingProviders: string;
  modelIdLabel: string;
  endpointLabel: string;
  /** Colon after bold labels (`:**` vs full-width `：**` for zh). */
  labelColon: string;
  possibleValues: string;
  /** `Range: `{min}` to `{max}`` */
  range: string;
  formatLabel: string;
  tabWait: string;
  tabQueue: string;
  /** Key-export sentence only (no SDK/snippet clause). */
  setupKeyExport: string;
  /** Full setup paragraph when request snippets are present. */
  setupWithSnippets: string;
  /** Clients sentence when there is no runnable example. */
  setupNoExampleClients: string;
  /** Queued-only warning subject: one model / many models. */
  queuedOnlySubjectOne: string;
  queuedOnlySubjectMany: string;
  /**
   * Body after the subject. Tokens: `{routes}`, `{snippetsClause}`, `{sync}`,
   * `{queueLink}` (already a markdown link).
   */
  queuedOnlyBody: string;
  queuedOnlySnippetsClause: string;
  queueLinkText: string;
  /** Lead-in inside the "Queue and collect later" tab (before snippets). */
  queueTabLead: string;
  /** Queued-only page: the 201 paragraph above the snippets. */
  answers201: string;
  noNamedProperties: string;
  binaryBody: string;
  /** `Non-JSON body: `{type}` content rather than a JSON document` */
  nonJsonBody: string;
  /**
   * Suffix after binary/non-json lead. Tokens: `{mediaType}`.
   * Full opaque example = `${lead}, ${opaqueExampleTail}`.
   */
  opaqueExampleTail: string;
  /** Tokens: `{getPath}` e.g. `GET /v2/models/x/openapi.json` */
  generatedFromSchema: string;
  noOutputSchema: string;
  /** Unauthored input Note (derived). Tokens: `{provider}`, `{providerDocs}` */
  noAuthoredInputNote: string;
  /** Fallback when provider has no API docs URL: plain `{providerPossessive} own API documentation` */
  providerDocsFallback: string;
  providerDocsLinked: string;
  /** No runnable example, authored schema. Tokens: `{sendWith}` */
  noExampleAuthored: string;
  /** No runnable example, unauthored. Tokens: `{provider}`, `{providerDocs}`, `{sendWith}` */
  noExampleUnauthored: string;
  sendWithQueued: string;
  sendWithQuickstart: string;
  queuedDeliveryLinkText: string;
  routerQuickstartLinkText: string;
  pickModelShared: string;
  pickModelDifferent: string;
  servingIntro: string;
  servingStrict: string;
  comfyDefault: string;
  /** Parenthetical after Comfy in the serving-provider row, e.g. `(default)`. */
  defaultParen: string;
  /** `, as `{id}`` fragment after the provider name */
  asAlias: string;
  // ---- serving-provider limit bullets (numbers/units stay verbatim)
  limitsLabel: string;
  secondsUnit: string;
  /** Parenthetical default for a duration, e.g. `(default {n})`. */
  durationDefaultParen: string;
  aspectRatioLabel: string;
  orWord: string;
  /** Conjunction in routing-param link lists (`and` / `y` / `und` / …). */
  andWord: string;
  /**
   * Rejected-input "other than" clause. Tokens: `{field}` (already code-formatted),
   * `{values}` (already an or-list of code spans).
   */
  rejectedOtherThan: string;
  /** Parenthetical example after a rejected-input clause. Token: `{example}`. */
  rejectedEgParen: string;
  /** `Rejected with `{code}`` */
  rejectedWith: string;
  rejected: string;
  /**
   * Fallback when the leg retries on the default provider.
   * Tokens: `{label}`, `{target}`, `{optOut}` (already localized clause or "").
   */
  fallbackRetry: string;
  /** Fallback when the leg does not retry. Tokens: `{label}`, `{target}`. */
  fallbackNoRetry: string;
  /** Opt-out clause for fallbackRetry. Tokens: `{opt_out}`. */
  fallbackOptOut: string;
  variantHeading: string;
  fieldsFollowProvider: string;
  routerReturnsNative: string;
  routerReturnsNativeNoSchema: string;
  notPublishedChecked: string;
  notPublishedNote: string;

  // ---- catalog index (models.mdx) + serving providers (providers.mdx)
  // Counts change with every catalog update. Keep them out of the prose cache.
  catalogTotal: string;
  catalogOutputs: string;
  catalogOverlap: string;
  catalogUnknown: string;
  modelsTitle: string;
  modelsSidebar: string;
  modelsDescription: string;
  modelsGenComment: string;
  modelsIntro: string;
  modelsApiLinkText: string;
  /** Blurb linking to providers; `{providersLink}` is a full markdown link. */
  modelsProvidersBlurb: string;
  findByOutput: string;
  tableModel: string;
  tableId: string;
  tableInput: string;
  tableOutput: string;
  providersTitle: string;
  providersSidebar: string;
  providersDescription: string;
  providersGenComment: string;
  /** Intro; `{routingParams}` is already a markdown link fragment. */
  providersIntro: string;
  providerCoverage: string;
  providerMatrixHeader: string;
  providerComfyDefault: string;
  providersLimitedNote: string;
  providersStrict: string;
};

export type LocaleCode = string;

type TranslationConfig = {
  languages: { code: string }[];
};

export function translationLocaleCodes(root = ROOT): string[] {
  const cfg = JSON.parse(
    readFileSync(join(root, ".github/scripts/i18n/translation-config.json"), "utf8")
  ) as TranslationConfig;
  return cfg.languages.map((l) => l.code);
}

const EN: CodePageChrome = {
  titleUse: "Use {name} with Comfy Router",
  descriptionDerived:
    "Call {model} through Comfy Router: endpoint, request shape and the response Router returns.",
  genCommentCurated:
    "{/* GENERATED FILE. Edit code.yaml in this directory and run `pnpm code-pages:gen`. */}",
  genCommentDerived:
    "{/* GENERATED FILE. Generated from router-schemas/{schemaRel} by `pnpm code-pages:gen`. */}",
  introDerived: "API Reference for `{model}`, served by Comfy Router from {provider}.",
  modalityInput: "Input",
  modalityOutput: "Output",
  modalities: { text: "Text", image: "Image", video: "Video", audio: "Audio", "3d": "3D" },
  quickStart: "Quick start",
  requestSetup: "Request setup",
  schema: "Schema",
  examples: "Examples",
  servingProviders: "Serving providers",
  modelIdLabel: "Model ID",
  endpointLabel: "Endpoint",
  labelColon: ":",
  possibleValues: "Possible values:",
  range: "Range: `{min}` to `{max}`",
  formatLabel: "Format:",
  tabWait: "Wait for the result",
  tabQueue: "Queue and collect later",
  setupKeyExport:
    "Create a key in [your Comfy workspace](https://platform.comfy.org/profile/api-keys?onboarding=router) and export it as `COMFY_API_KEY`.",
  setupWithSnippets:
    "Create a key in [your Comfy workspace](https://platform.comfy.org/profile/api-keys?onboarding=router) and export it as `COMFY_API_KEY`. The Python and TypeScript snippets use the Comfy SDKs (`pip install comfy-sdk` and `npm install @comfyorg/sdk`); the cURL snippet is the same call over raw HTTP.",
  setupNoExampleClients:
    "For Python, run `pip install comfy-sdk`. For TypeScript, run `npm install @comfyorg/sdk`. cURL uses raw HTTP.",
  queuedOnlySubjectOne: "This model is",
  queuedOnlySubjectMany: "These models are",
  queuedOnlyBody:
    "queued-only. Submit the request to {routes} and poll for the result{snippetsClause}. The synchronous route ({sync}) answers `403` / `not_enabled`. {queueLink} walks through status, cancellation and collection.",
  queuedOnlySnippetsClause: ", as the snippets below do",
  queueLinkText: "Queued delivery",
  queueTabLead:
    "The same body, sent to `POST {endpoint}`. Router answers `201` with a `request_id` as soon as the run is admitted, and the result is collected once it is ready, from this process or another one. {queueLink} walks through status, cancellation and collection.",
  answers201:
    "Router answers `201` with a `request_id` as soon as the run is admitted, and the result is collected once it is ready, from this process or another one.",
  noNamedProperties: "_This schema does not declare named properties._",
  binaryBody: "Binary body: raw bytes rather than a JSON document",
  nonJsonBody: "Non-JSON body: `{type}` content rather than a JSON document",
  opaqueExampleTail:
    "returned as `{mediaType}`, so there is no JSON example to show. The response `Content-Type` and encoding follow the request, as the Output schema above describes.",
  generatedFromSchema:
    "Generated from the schema Router serves at `{getPath}`, the same document it validates a call against before the request reaches the provider.",
  noOutputSchema: "Router does not publish an output schema for this model.",
  noAuthoredInputNote:
    "Router has not published an authored input schema for this model yet: `GET {route}/{model}/openapi.json` returns an open object with `x-comfy-input-schema-authored: false`. Router forwards the body to {provider} unchanged, so {providerDocs} is authoritative for the request fields, and Router does not perform model-specific input validation. Provider validation still applies.",
  providerDocsFallback: "{possessive} own API documentation",
  providerDocsLinked: "[{possessive} own API reference]({url})",
  noExampleAuthored:
    "This model has no runnable request example. Build the body from the input documentation below, then use it with {sendWith}.",
  noExampleUnauthored:
    "Router has not published an authored input schema for this model, so there is no request example to generate a snippet from. Router forwards the body to {provider} unchanged: build it from {providerDocs}, then send it with {sendWith}.",
  sendWithQueued: "[{text}]({href})",
  sendWithQuickstart: "the [{text}]({href})",
  queuedDeliveryLinkText: "queued delivery",
  routerQuickstartLinkText: "Router quickstart",
  pickModelShared:
    "Pick the model you want to call. The models share one request and response shape, documented once below.",
  pickModelDifferent:
    "Pick the model you want to call. Everything below, from the snippets to the schema and examples, follows your choice.",
  servingIntro:
    "This model is served by Comfy Router directly unless the request names another provider. The providers below serve it too, on the same endpoint and with the same model ID, selected with the `model_provider` query parameter.",
  servingStrict:
    "`strict_mode` defaults to false, so Router translates the native request body documented on this page into the provider's own schema and translates the response back. See {routingParams} in the API reference, and [Serving providers]({providersUrl}) for every model routed this way.",
  comfyDefault: "Comfy",
  defaultParen: "(default)",
  asAlias: ", as `{id}`",
  limitsLabel: "Limits",
  secondsUnit: "seconds",
  durationDefaultParen: "(default {n})",
  aspectRatioLabel: "aspect ratio",
  orWord: "or",
  andWord: "and",
  rejectedOtherThan: "{field} other than {values}",
  rejectedEgParen: " (e.g. {example})",
  rejectedWith: "Rejected with `{code}`",
  rejected: "Rejected",
  fallbackRetry:
    "Fallback: if {label} fails, the request retries once on {target} (the default provider).{optOut} Rejected inputs and BYOK requests don't fall back.",
  fallbackNoRetry: "Fallback: if {label} fails, the request is not retried on {target}.",
  fallbackOptOut: " Send `{opt_out}` to opt out.",
  variantHeading: "#### `{name}` variant",
  fieldsFollowProvider:
    "_Fields follow {possessive} published API specification and are checked against it in CI. Router's own schema for this model is not published yet, so requests are forwarded to the provider unvalidated._",
  routerReturnsNative:
    "Router returns {possessive} native response unchanged. The {label} is at `{path}`.",
  routerReturnsNativeNoSchema:
    "Router returns {possessive} native output unchanged and does not publish an output schema for this model. The {label} is at `{path}`; the example below is representative of the provider's response.",
  notPublishedChecked:
    "_Fields follow {possessive} published API specification and are checked against it in CI. Router's own schema for this model is not published yet, so requests are forwarded to the provider unvalidated._",
  notPublishedNote:
    "Router has not published an authored input schema for this model yet: `GET {route}/{model}/openapi.json` returns an open object with `x-comfy-input-schema-authored: false`. The fields below follow the provider's own API documentation and are not yet validated server side.",
  catalogTotal: "Total models on this page: {total}.",
  catalogOutputs: "By output: {counts}.",
  catalogOverlap: "Models with multiple outputs count once in the total and once per output.",
  catalogUnknown: "Models without a published output modality, excluded from output counts: {unknown}.",
  modelsTitle: "Comfy Router models",
  modelsSidebar: "All models",
  modelsDescription:
    "Every model available through Comfy Router, grouped by provider, with the input and output modality of each.",
  modelsGenComment:
    "{/* GENERATED FILE. Generated from the Router catalog by `pnpm code-pages:gen`. */}",
  modelsIntro:
    "Every model below is served by the same route, `POST /v2/models/{provider}/{model}`, with the model's own JSON body. Each page shows a working request in Python, TypeScript, and cURL. For discovery, schemas, errors, retries, and billing, see [{apiLinkText}]({apiHref}).",
  modelsApiLinkText: "Using the Comfy Router API",
  modelsProvidersBlurb:
    "Some of these models can also be served by an aggregator on the same route and the same model ID. {providersLink} lists which provider covers which model, and how to select one.",
  findByOutput: "Find by output",
  tableModel: "Model",
  tableId: "ID",
  tableInput: "Input",
  tableOutput: "Output",
  providersTitle: "Comfy Router serving providers",
  providersSidebar: "Serving providers",
  providersDescription:
    "See which providers can serve each Comfy Router model and how to select an alternate provider.",
  providersGenComment:
    "{/* GENERATED FILE. Generated from the Router catalog by `pnpm code-pages:gen`. */}",
  providersIntro:
    "Every model uses `POST /v2/models/{provider}/{model}`. Comfy is the default provider. For models with alternate coverage, `model_provider` selects another provider without changing the model ID or request body. See {routingParams} in the API reference.",
  providerCoverage: "Provider coverage",
  providerMatrixHeader: "Model / provider",
  providerComfyDefault: "**Comfy (default)**",
  providersLimitedNote:
    "This provider serves the model with narrower limits than the default; see the model page.",
  providersStrict:
    "`strict_mode=false` (the default) translates the native request and response for the selected provider. Fields that cannot be translated are listed in the `X-Comfy-Router-Dropped-Params` response header.",
};


/** Counts from sampling ~40–354 live pages per locale (dominant form wins). */
export const CHROME_DOMINANT_COUNTS: Record<string, Record<string, string>> = {
  es: {
    "Inicio rápido / Esquema / Ejemplos / Entrada / Salida": "40/40 sample",
    "ID del modelo": "72 vs Model ID 8",
    "Esperar el resultado": "40",
    "Encolar y recoger más tarde": "30 vs other queue-tab phrasings",
    "Posibles valores: / Rango:": "from embroidery + schema pages when present",
  },
  de: {
    "Schnellstart / Schema / Beispiele": "38–40",
    "### Eingaben / ### Ausgaben": "694/700 vs singular 2",
    "Auf das Ergebnis warten": "40",
    "In die Warteschlange stellen und später abholen": "16 (dominant queue tab)",
    "Mögliche Werte:": "dominant where present",
  },
  ru: {
    "Быстрый старт / Схема / Примеры": "40",
    "### Входы / ### Выходы": "602/607 vs singular ~94",
    "Дождаться результата": "40",
    "Поставить в очередь и забрать позже": "28",
    "Возможные значения:": "dominant where present",
  },
  ja: {
    "クイックスタート / スキーマ / 例 / 入力 / 出力": "39–40",
    "結果を待つ": "40",
    "キューに送信して後で収集する": "15 (dominant queue tab)",
    "可能な値:": "dominant where present",
  },
  zh: {
    "快速开始 / Schema / 示例 / 输入 / 输出": "40; Schema stays English",
    "等待结果": "40",
    "排队并稍后收集": "24",
  },
  ko: {
    "빠른 시작 / 스키마 / 예시": "39–40; 예시 303 vs 예제 40",
    "결과 기다리기": "201 (dominant wait tab)",
    "대기열에 넣고 나중에 수집": "159",
    "가능한 값:": "dominant where present",
  },
};

const ES: CodePageChrome = {
  ...EN,
  titleUse: "Usa {name} con Comfy Router",
  descriptionDerived:
    "Llama a {model} mediante Comfy Router: endpoint, forma de la solicitud y la respuesta que devuelve Router.",
  genCommentCurated:
    "{/* ARCHIVO GENERADO. Edita code.yaml en este directorio y ejecuta `pnpm code-pages:gen`. */}",
  genCommentDerived:
    "{/* ARCHIVO GENERADO. Generado desde router-schemas/{schemaRel} por `pnpm code-pages:gen`. */}",
  introDerived: "Referencia de API para `{model}`, ofrecida por Comfy Router desde {provider}.",
  modalityInput: "Entrada",
  modalityOutput: "Salida",
  modalities: { text: "Texto", image: "Imagen", video: "Video", audio: "Audio", "3d": "3D" },
  quickStart: "Inicio rápido",
  requestSetup: "Configuración de la solicitud",
  schema: "Esquema",
  examples: "Ejemplos",
  servingProviders: "Proveedores de servicio",
  modelIdLabel: "ID del modelo",
  endpointLabel: "Endpoint",
  labelColon: ":",
  possibleValues: "Posibles valores:",
  range: "Rango: `{min}` a `{max}`",
  formatLabel: "Formato:",
  tabWait: "Esperar el resultado",
  tabQueue: "Encolar y recoger más tarde",
  setupKeyExport:
    "Crea una clave en [tu espacio de trabajo de Comfy](https://platform.comfy.org/profile/api-keys?onboarding=router) y expórtala como `COMFY_API_KEY`.",
  setupWithSnippets:
    "Crea una clave en [tu espacio de trabajo de Comfy](https://platform.comfy.org/profile/api-keys?onboarding=router) y expórtala como `COMFY_API_KEY`. Los fragmentos de Python y TypeScript usan los SDK de Comfy (`pip install comfy-sdk` y `npm install @comfyorg/sdk`); el fragmento de cURL es la misma llamada mediante HTTP sin procesar.",
  setupNoExampleClients:
    "Para Python, ejecuta `pip install comfy-sdk`. Para TypeScript, ejecuta `npm install @comfyorg/sdk`. cURL usa HTTP sin procesar.",
  queuedOnlySubjectOne: "Este modelo solo está disponible en cola.",
  queuedOnlySubjectMany: "Estos modelos solo están disponibles en cola.",
  queuedOnlyBody:
    "Envía la solicitud a {routes} y consulta el resultado periódicamente{snippetsClause}. La ruta síncrona ({sync}) responde `403` / `not_enabled`. {queueLink} explica el estado, la cancelación y la recolección del resultado.",
  queuedOnlySnippetsClause: ", como hacen los fragmentos de código de abajo",
  queueLinkText: "Entrega en cola",
  queueTabLead:
    "El mismo cuerpo, enviado a `POST {endpoint}`. Router responde `201` con un `request_id` en cuanto se admite la ejecución, y el resultado se recoge cuando está listo, desde este proceso o desde otro. {queueLink} explica el estado, la cancelación y la recolección del resultado.",
  answers201:
    "Router responde `201` con un `request_id` en cuanto se admite la ejecución, y el resultado se recoge cuando está listo, desde este proceso o desde otro.",
  noNamedProperties: "_Este esquema no declara propiedades con nombre._",
  binaryBody: "Cuerpo binario: bytes sin procesar en lugar de un documento JSON",
  nonJsonBody: "Cuerpo no JSON: contenido `{type}` en lugar de un documento JSON",
  opaqueExampleTail:
    "devuelto como `{mediaType}`, por lo que no hay un ejemplo JSON que mostrar. El `Content-Type` y la codificación de la respuesta siguen la solicitud, como describe el esquema de Salida anterior.",
  generatedFromSchema:
    "Generado a partir del esquema que el Router sirve en `{getPath}`, el mismo documento contra el que valida una llamada antes de que la solicitud llegue al proveedor.",
  noOutputSchema: "Router no publica un esquema de salida para este modelo.",
  noAuthoredInputNote:
    "Router aún no ha publicado un esquema de entrada autorado para este modelo: `GET {route}/{model}/openapi.json` devuelve un objeto abierto con `x-comfy-input-schema-authored: false`. Router reenvía el cuerpo a {provider} sin cambios, así que {providerDocs} es la fuente de autoridad para los campos de la solicitud, y Router no valida la entrada específica del modelo. La validación del proveedor sigue aplicando.",
  providerDocsFallback: "la documentación de API propia de {possessive}",
  providerDocsLinked: "[la referencia de API propia de {possessive}]({url})",
  noExampleAuthored:
    "Este modelo no tiene un ejemplo de solicitud ejecutable. Construye el cuerpo a partir de la documentación de entrada de abajo y úsalo con {sendWith}.",
  noExampleUnauthored:
    "Router no ha publicado un esquema de entrada autorado para este modelo, así que no hay un ejemplo de solicitud del que generar un fragmento. Router reenvía el cuerpo a {provider} sin cambios: constrúyelo a partir de {providerDocs} y envíalo con {sendWith}.",
  queuedDeliveryLinkText: "entrega en cola",
  routerQuickstartLinkText: "inicio rápido de Router",
  pickModelShared:
    "Elige el modelo que quieres invocar. Los modelos comparten una misma forma de solicitud y respuesta, documentada una sola vez abajo.",
  pickModelDifferent:
    "Elige el modelo que quieres invocar. Todo lo que aparece a continuación, desde los fragmentos hasta el esquema y los ejemplos, depende de tu elección.",
  servingIntro:
    "Este modelo lo sirve Comfy Router directamente, salvo que la solicitud nombre otro proveedor. Los proveedores de abajo también lo sirven, en el mismo endpoint y con el mismo ID de modelo, seleccionados con el parámetro de consulta `model_provider`.",
  servingStrict:
    "`strict_mode` vale false por defecto, así que Router traduce el cuerpo de solicitud nativo documentado en esta página al esquema propio del proveedor y traduce la respuesta de vuelta. Consulta {routingParams} en la referencia de API, y [Proveedores de servicio]({providersUrl}) para cada modelo enrutado de esta forma.",
  defaultParen: "(predeterminado)",
  asAlias: ", como `{id}`",
  limitsLabel: "Límites",
  secondsUnit: "segundos",
  durationDefaultParen: "({n} de forma predeterminada)",
  aspectRatioLabel: "relación de aspecto",
  orWord: "o",
  andWord: "y",
  rejectedOtherThan: "{field} distinto de {values}",
  rejectedEgParen: " (p. ej. {example})",
  rejectedWith: "Rechazado con `{code}`",
  rejected: "Rechazado",
  fallbackRetry:
    "Respaldo: si {label} falla, la solicitud se reintenta una vez en {target} (el proveedor predeterminado).{optOut} Las entradas rechazadas y las solicitudes BYOK no recurren al respaldo.",
  fallbackNoRetry: "Respaldo: si {label} falla, la solicitud no se reintenta en {target}.",
  fallbackOptOut: " Envía `{opt_out}` para desactivarlo.",
  variantHeading: "#### Variante `{name}`",
  fieldsFollowProvider:
    "_Los campos siguen la especificación de API publicada de {possessive} y se comprueban contra ella en CI. El esquema propio de Router para este modelo aún no está publicado, así que las solicitudes se reenvían al proveedor sin validar._",
  routerReturnsNative:
    "Router devuelve la respuesta nativa de {possessive} sin cambios. El {label} está en `{path}`.",
  routerReturnsNativeNoSchema:
    "Router devuelve la salida nativa de {possessive} sin cambios y no publica un esquema de salida para este modelo. El {label} está en `{path}`; el ejemplo de abajo es representativo de la respuesta del proveedor.",
  notPublishedChecked:
    "_Los campos siguen la especificación de API publicada de {possessive} y se comprueban contra ella en CI. El esquema propio de Router para este modelo aún no está publicado, así que las solicitudes se reenvían al proveedor sin validar._",
  notPublishedNote:
    "Router aún no ha publicado un esquema de entrada autorado para este modelo: `GET {route}/{model}/openapi.json` devuelve un objeto abierto con `x-comfy-input-schema-authored: false`. Los campos de abajo siguen la documentación de API del proveedor y aún no se validan en el servidor.",
  catalogTotal: "Total de modelos en esta página: {total}.",
  catalogOutputs: "Por salida: {counts}.",
  catalogOverlap: "Los modelos con varias salidas se cuentan una vez en el total y una vez por cada salida.",
  catalogUnknown: "Modelos sin modalidad de salida publicada, excluidos del recuento por salida: {unknown}.",
  modelsTitle: "Modelos de Comfy Router",
  modelsSidebar: "Todos los modelos",
  modelsDescription: "Todos los modelos disponibles en Comfy Router, agrupados por proveedor, con su modalidad de entrada y salida.",
  modelsGenComment: "{/* ARCHIVO GENERADO. Generado a partir del catálogo del Router por `pnpm code-pages:gen`. */}",
  modelsIntro: "Todos los modelos que aparecen a continuación se sirven por la misma ruta, `POST /v2/models/{provider}/{model}`, con el cuerpo JSON propio del modelo. Cada página muestra una solicitud funcional en Python, TypeScript y cURL. Para descubrimiento, esquemas, errores, reintentos y facturación, consulta [{apiLinkText}]({apiHref}).",
  modelsApiLinkText: "Usar la API de Comfy Router",
  modelsProvidersBlurb: "Algunos de estos modelos también los puede servir un agregador en la misma ruta y con el mismo ID de modelo. {providersLink} indica qué proveedor cubre cada modelo y cómo seleccionar uno.",
  findByOutput: "Buscar por salida",
  tableModel: "Modelo",
  tableId: "ID",
  tableInput: "Entrada",
  tableOutput: "Salida",
  providersTitle: "Proveedores de servicio de Comfy Router",
  providersSidebar: "Proveedores de servicio",
  providersDescription: "Consulta qué proveedores pueden servir cada modelo de Comfy Router y cómo elegir un proveedor alternativo.",
  providersGenComment: "{/* ARCHIVO GENERADO. Generado a partir del catálogo del Router por `pnpm code-pages:gen`. */}",
  providersIntro: "Todos los modelos usan `POST /v2/models/{provider}/{model}`. Comfy es el proveedor predeterminado. Para los modelos con cobertura alternativa, `model_provider` selecciona otro proveedor sin cambiar el ID del modelo ni el cuerpo de la solicitud. Consulta {routingParams} en la referencia de la API.",
  providerCoverage: "Cobertura de proveedores",
  providerMatrixHeader: "Modelo / proveedor",
  providerComfyDefault: "**Comfy (predeterminado)**",
  providersLimitedNote: "Este proveedor sirve el modelo con límites más restringidos que el predeterminado; consulta la página del modelo.",
  providersStrict: "`strict_mode=false` (el valor predeterminado) traduce la solicitud y la respuesta nativas para el proveedor seleccionado. Los campos que no se pueden traducir aparecen en la cabecera de respuesta `X-Comfy-Router-Dropped-Params`.",
};

const DE: CodePageChrome = {
  ...EN,
  titleUse: "{name} mit Comfy Router verwenden",
  descriptionDerived:
    "Rufen Sie {model} über Comfy Router auf: Endpunkt, Anfrageform und die Antwort, die Router zurückgibt.",
  genCommentCurated:
    "{/* GENERIERTE DATEI. Bearbeiten Sie code.yaml in diesem Verzeichnis und führen Sie `pnpm code-pages:gen` aus. */}",
  genCommentDerived:
    "{/* GENERIERTE DATEI. Generiert aus router-schemas/{schemaRel} durch `pnpm code-pages:gen`. */}",
  introDerived: "API-Referenz für `{model}`, bereitgestellt über Comfy Router von {provider}.",
  modalityInput: "Eingabe",
  modalityOutput: "Ausgabe",
  modalities: { text: "Text", image: "Bild", video: "Video", audio: "Audio", "3d": "3D" },
  quickStart: "Schnellstart",
  requestSetup: "Anfrageeinrichtung",
  schema: "Schema",
  examples: "Beispiele",
  servingProviders: "Anbieter",
  modelIdLabel: "Modell-ID",
  endpointLabel: "Endpunkt",
  labelColon: ":",
  possibleValues: "Mögliche Werte:",
  range: "Bereich: `{min}` bis `{max}`",
  formatLabel: "Format:",
  tabWait: "Auf das Ergebnis warten",
  tabQueue: "In die Warteschlange stellen und später abholen",
  setupKeyExport:
    "Erstellen Sie einen Schlüssel in [Ihrem Comfy-Workspace](https://platform.comfy.org/profile/api-keys?onboarding=router) und exportieren Sie ihn als `COMFY_API_KEY`.",
  setupWithSnippets:
    "Erstellen Sie einen Schlüssel in [Ihrem Comfy-Workspace](https://platform.comfy.org/profile/api-keys?onboarding=router) und exportieren Sie ihn als `COMFY_API_KEY`. Die Python- und TypeScript-Snippets verwenden die Comfy SDKs (`pip install comfy-sdk` und `npm install @comfyorg/sdk`); das cURL-Snippet ist derselbe Aufruf über reines HTTP.",
  setupNoExampleClients:
    "Für Python: `pip install comfy-sdk`. Für TypeScript: `npm install @comfyorg/sdk`. cURL verwendet reines HTTP.",
  queuedOnlySubjectOne: "Dieses Modell ist nur über die Warteschlange verfügbar.",
  queuedOnlySubjectMany: "Diese Modelle sind nur über die Warteschlange verfügbar.",
  queuedOnlyBody:
    "Senden Sie die Anfrage an {routes} ab und fragen Sie das Ergebnis ab{snippetsClause}. Die synchrone Route ({sync}) antwortet mit `403` / `not_enabled`. {queueLink} erläutert Status, Abbruch und Abruf.",
  queuedOnlySnippetsClause: ", wie die Snippets unten zeigen",
  queueLinkText: "Lieferung über die Warteschlange",
  queueTabLead:
    "Derselbe Body, gesendet an `POST {endpoint}`. Router antwortet mit `201` und einer `request_id`, sobald die Ausführung angenommen wurde, und das Ergebnis wird, sobald es bereit ist, von diesem oder einem anderen Prozess abgeholt. {queueLink} erläutert Status, Abbruch und Abruf.",
  answers201:
    "Router antwortet mit `201` und einer `request_id`, sobald die Ausführung angenommen wurde, und das Ergebnis wird, sobald es bereit ist, von diesem oder einem anderen Prozess abgeholt.",
  noNamedProperties: "_Dieses Schema deklariert keine benannten Eigenschaften._",
  binaryBody: "Binärer Body: Rohbytes statt eines JSON-Dokuments",
  nonJsonBody: "Nicht-JSON-Body: `{type}`-Inhalt statt eines JSON-Dokuments",
  opaqueExampleTail:
    "zurückgegeben als `{mediaType}`, daher gibt es kein JSON-Beispiel. Der Antwort-`Content-Type` und die Kodierung folgen der Anfrage, wie das Ausgabe-Schema oben beschreibt.",
  generatedFromSchema:
    "Generiert aus dem Schema, das Router unter `{getPath}` bereitstellt, demselben Dokument, gegen das Router einen Aufruf validiert, bevor die Anfrage den Anbieter erreicht.",
  noOutputSchema: "Router veröffentlicht für dieses Modell kein Ausgabe-Schema.",
  noAuthoredInputNote:
    "Router hat für dieses Modell noch kein autorisiertes Eingabe-Schema veröffentlicht: `GET {route}/{model}/openapi.json` gibt ein offenes Objekt mit `x-comfy-input-schema-authored: false` zurück. Router leitet den Body unverändert an {provider} weiter, daher ist {providerDocs} maßgeblich für die Anfragefelder, und Router führt keine modellspezifische Eingabevalidierung durch. Die Validierung des Anbieters gilt weiterhin.",
  providerDocsFallback: "der eigenen API-Dokumentation von {possessive}",
  providerDocsLinked: "[der eigenen API-Referenz von {possessive}]({url})",
  noExampleAuthored:
    "Dieses Modell hat kein ausführbares Anfragebeispiel. Bauen Sie den Body aus der Eingabedokumentation unten und verwenden Sie ihn mit {sendWith}.",
  noExampleUnauthored:
    "Router hat für dieses Modell kein autorisiertes Eingabe-Schema veröffentlicht, daher gibt es kein Anfragebeispiel für ein Snippet. Router leitet den Body unverändert an {provider} weiter: bauen Sie ihn aus {providerDocs} und senden Sie ihn mit {sendWith}.",
  queuedDeliveryLinkText: "Lieferung über die Warteschlange",
  routerQuickstartLinkText: "Router-Schnellstart",
  pickModelShared:
    "Wählen Sie das Modell, das Sie aufrufen möchten. Die Modelle teilen sich eine Anfrage- und Antwortform, die unten einmal dokumentiert ist.",
  pickModelDifferent:
    "Wählen Sie das Modell, das Sie aufrufen möchten. Alles Folgende, von den Snippets bis zu Schema und Beispielen, richtet sich nach dieser Wahl.",
  servingIntro:
    "Dieses Modell wird von Comfy Router direkt bedient, sofern die Anfrage keinen anderen Anbieter nennt. Die Anbieter unten bedienen es ebenfalls, auf demselben Endpunkt und mit derselben Modell-ID, ausgewählt über den Query-Parameter `model_provider`.",
  servingStrict:
    "`strict_mode` ist standardmäßig false, sodass Router den auf dieser Seite dokumentierten nativen Anfragebody in das Schema des Anbieters übersetzt und die Antwort zurückübersetzt. Siehe {routingParams} in der API-Referenz und [Anbieter]({providersUrl}) für jedes so geroutete Modell.",
  defaultParen: "(Standard)",
  asAlias: ", als `{id}`",
  limitsLabel: "Grenzen",
  secondsUnit: "Sekunden",
  durationDefaultParen: "(Standard {n})",
  aspectRatioLabel: "Seitenverhältnis",
  orWord: "oder",
  andWord: "und",
  rejectedOtherThan: "{field} außer {values}",
  rejectedEgParen: " (z. B. {example})",
  rejectedWith: "Abgelehnt mit `{code}`",
  rejected: "Abgelehnt",
  fallbackRetry:
    "Fallback: Wenn {label} fehlschlägt, wird die Anfrage einmal auf {target} (dem Standardanbieter) wiederholt.{optOut} Bei abgelehnten Eingängen und BYOK-Anfragen greift kein Fallback.",
  fallbackNoRetry: "Fallback: Wenn {label} fehlschlägt, wird die Anfrage nicht auf {target} wiederholt.",
  fallbackOptOut: " Senden Sie `{opt_out}`, um dies zu deaktivieren.",
  variantHeading: "#### Variante `{name}`",
  fieldsFollowProvider:
    "_Die Felder folgen der veröffentlichten API-Spezifikation von {possessive} und werden in CI dagegen geprüft. Routers eigenes Schema für dieses Modell ist noch nicht veröffentlicht, daher werden Anfragen ungeprüft an den Anbieter weitergeleitet._",
  routerReturnsNative:
    "Router gibt die native Antwort von {possessive} unverändert zurück. Der {label} liegt unter `{path}`.",
  routerReturnsNativeNoSchema:
    "Router gibt die native Ausgabe von {possessive} unverändert zurück und veröffentlicht kein Ausgabe-Schema für dieses Modell. Der {label} liegt unter `{path}`; das Beispiel unten ist repräsentativ für die Antwort des Anbieters.",
  notPublishedChecked:
    "_Die Felder folgen der veröffentlichten API-Spezifikation von {possessive} und werden in CI dagegen geprüft. Routers eigenes Schema für dieses Modell ist noch nicht veröffentlicht, daher werden Anfragen ungeprüft an den Anbieter weitergeleitet._",
  notPublishedNote:
    "Router hat für dieses Modell noch kein autorisiertes Eingabe-Schema veröffentlicht: `GET {route}/{model}/openapi.json` gibt ein offenes Objekt mit `x-comfy-input-schema-authored: false` zurück. Die Felder unten folgen der API-Dokumentation des Anbieters und werden serverseitig noch nicht validiert.",
  catalogTotal: "Modelle auf dieser Seite insgesamt: {total}.",
  catalogOutputs: "Nach Ausgabe: {counts}.",
  catalogOverlap: "Modelle mit mehreren Ausgaben zählen insgesamt einmal und pro Ausgabe jeweils einmal.",
  catalogUnknown: "Modelle ohne veröffentlichte Ausgabemodalität, die in der Aufschlüsselung fehlen: {unknown}.",
  modelsTitle: "Comfy Router-Modelle",
  modelsSidebar: "Alle Modelle",
  modelsDescription: "Alle über Comfy Router verfügbaren Modelle, nach Anbieter gruppiert, mit Eingabe- und Ausgabemodalität.",
  modelsGenComment: "{/* GENERIERTE DATEI. Generiert aus dem Router-Katalog durch `pnpm code-pages:gen`. */}",
  modelsIntro: "Jedes Modell unten wird über dieselbe Route bedient, `POST /v2/models/{provider}/{model}`, mit dem eigenen JSON-Body des Modells. Jede Seite zeigt eine funktionierende Anfrage in Python, TypeScript und cURL. Zu Discovery, Schemas, Fehlern, Retries und Abrechnung siehe [{apiLinkText}]({apiHref}).",
  modelsApiLinkText: "Die Comfy Router API verwenden",
  modelsProvidersBlurb: "Einige dieser Modelle können auch von einem Aggregator auf derselben Route und derselben Modell-ID bedient werden. {providersLink} listet, welcher Anbieter welches Modell abdeckt und wie man eines auswählt.",
  findByOutput: "Nach Ausgabe suchen",
  tableModel: "Modell",
  tableId: "ID",
  tableInput: "Eingabe",
  tableOutput: "Ausgabe",
  providersTitle: "Serving-Anbieter im Comfy Router",
  providersSidebar: "Serving-Anbieter",
  providersDescription: "Sehen Sie, welche Anbieter jedes Comfy Router-Modell bedienen können und wie Sie einen alternativen Anbieter auswählen.",
  providersGenComment: "{/* GENERIERTE DATEI. Generiert aus dem Router-Katalog durch `pnpm code-pages:gen`. */}",
  providersIntro: "Jedes Modell verwendet `POST /v2/models/{provider}/{model}`. Comfy ist der Standardanbieter. Bei Modellen mit alternativer Abdeckung wählt `model_provider` einen anderen Anbieter, ohne Modell-ID oder Anfragebody zu ändern. Siehe {routingParams} in der API-Referenz.",
  providerCoverage: "Anbieterabdeckung",
  providerMatrixHeader: "Modell / Anbieter",
  providerComfyDefault: "**Comfy (Standard)**",
  providersLimitedNote: "Dieser Anbieter bedient das Modell mit engeren Limits als der Standard; siehe die Modellseite.",
  providersStrict: "`strict_mode=false` (der Standard) übersetzt Anfrage und Antwort für den gewählten Anbieter. Felder, die nicht übersetzt werden können, stehen im Antwort-Header `X-Comfy-Router-Dropped-Params`.",
};

const RU: CodePageChrome = {
  ...EN,
  titleUse: "Использовать {name} с Comfy Router",
  descriptionDerived:
    "Вызов {model} через Comfy Router: эндпоинт, форма запроса и ответ, который возвращает Router.",
  genCommentCurated:
    "{/* СГЕНЕРИРОВАННЫЙ ФАЙЛ. Отредактируйте code.yaml в этом каталоге и выполните `pnpm code-pages:gen`. */}",
  genCommentDerived:
    "{/* СГЕНЕРИРОВАННЫЙ ФАЙЛ. Создан из router-schemas/{schemaRel} командой `pnpm code-pages:gen`. */}",
  introDerived: "Справочник по API для `{model}`, предоставляемой Comfy Router от {provider}.",
  modalityInput: "Вход",
  modalityOutput: "Выход",
  modalities: {
    text: "Текст",
    image: "Изображение",
    video: "Видео",
    audio: "Аудио",
    "3d": "3D",
  },
  quickStart: "Быстрый старт",
  requestSetup: "Настройка запроса",
  schema: "Схема",
  examples: "Примеры",
  servingProviders: "Провайдеры обслуживания",
  modelIdLabel: "ID модели",
  endpointLabel: "Эндпоинт",
  labelColon: ":",
  possibleValues: "Возможные значения:",
  range: "Диапазон: `{min}`–`{max}`",
  formatLabel: "Формат:",
  tabWait: "Дождаться результата",
  tabQueue: "Поставить в очередь и забрать позже",
  setupKeyExport:
    "Создайте ключ в [вашем рабочем пространстве Comfy](https://platform.comfy.org/profile/api-keys?onboarding=router) и экспортируйте его как `COMFY_API_KEY`.",
  setupWithSnippets:
    "Создайте ключ в [вашем рабочем пространстве Comfy](https://platform.comfy.org/profile/api-keys?onboarding=router) и экспортируйте его как `COMFY_API_KEY`. Фрагменты кода на Python и TypeScript используют Comfy SDK (`pip install comfy-sdk` и `npm install @comfyorg/sdk`); фрагмент cURL выполняет тот же вызов через обычный HTTP.",
  setupNoExampleClients:
    "Для Python выполните `pip install comfy-sdk`. Для TypeScript — `npm install @comfyorg/sdk`. cURL использует обычный HTTP.",
  queuedOnlySubjectOne: "Эта модель работает только через очередь.",
  queuedOnlySubjectMany: "Эти модели работают только через очередь.",
  queuedOnlyBody:
    "Отправьте запрос на {routes} и опрашивайте результат{snippetsClause}. Синхронный маршрут ({sync}) возвращает `403` / `not_enabled`. {queueLink} описывает статус, отмену и получение результатов.",
  queuedOnlySnippetsClause: ", как показано во фрагментах ниже",
  queueLinkText: "Доставка через очередь",
  queueTabLead:
    "То же тело запроса, отправленное на `POST {endpoint}`. Router возвращает `201` с `request_id`, как только запуск принят, а результат можно получить, когда он будет готов, из этого процесса или из другого. {queueLink} описывает статус, отмену и получение результатов.",
  answers201:
    "Router возвращает `201` с `request_id`, как только запуск принят, а результат можно получить, когда он будет готов, из этого процесса или из другого.",
  noNamedProperties: "_Эта схема не объявляет именованных свойств._",
  binaryBody: "Двоичное тело: необработанные байты, а не JSON-документ",
  nonJsonBody: "Не-JSON тело: содержимое `{type}`, а не JSON-документ",
  opaqueExampleTail:
    "возвращается как `{mediaType}`, поэтому JSON-примера нет. `Content-Type` и кодировка ответа следуют запросу, как описано в схеме Выхода выше.",
  generatedFromSchema:
    "Сгенерировано из схемы, которую Router предоставляет по `{getPath}`; это тот же документ, по которому он проверяет вызов до того, как запрос достигнет провайдера.",
  noOutputSchema: "Router не публикует схему выхода для этой модели.",
  noAuthoredInputNote:
    "Router ещё не опубликовал авторскую схему входа для этой модели: `GET {route}/{model}/openapi.json` возвращает открытый объект с `x-comfy-input-schema-authored: false`. Router пересылает тело в {provider} без изменений, поэтому {providerDocs} является авторитетным источником для полей запроса, и Router не выполняет проверку входа для конкретной модели. Проверка провайдера по-прежнему применяется.",
  providerDocsFallback: "собственной API-документации {possessive}",
  providerDocsLinked: "[собственному API-справочнику {possessive}]({url})",
  noExampleAuthored:
    "У этой модели нет исполняемого примера запроса. Соберите тело по документации входа ниже, затем используйте его с {sendWith}.",
  noExampleUnauthored:
    "Router не опубликовал авторскую схему входа для этой модели, поэтому нет примера запроса для генерации сниппета. Router пересылает тело в {provider} без изменений: соберите его из {providerDocs}, затем отправьте с {sendWith}.",
  queuedDeliveryLinkText: "доставкой через очередь",
  routerQuickstartLinkText: "быстрым стартом Router",
  pickModelShared:
    "Выберите модель, которую хотите вызвать. Модели используют одну форму запроса и ответа, документированную один раз ниже.",
  pickModelDifferent:
    "Выберите модель, которую хотите вызвать. Всё ниже, от сниппетов до схемы и примеров, зависит от вашего выбора.",
  servingIntro:
    "Эту модель обслуживает Comfy Router напрямую, если в запросе не указан другой провайдер. Провайдеры ниже тоже обслуживают её, на том же эндпоинте и с тем же ID модели, выбираемым параметром запроса `model_provider`.",
  servingStrict:
    "`strict_mode` по умолчанию false, поэтому Router переводит нативное тело запроса с этой страницы в схему провайдера и переводит ответ обратно. См. {routingParams} в справочнике API и [Провайдеры обслуживания]({providersUrl}) для каждой модели с таким маршрутом.",
  defaultParen: "(по умолчанию)",
  asAlias: ", как `{id}`",
  limitsLabel: "Ограничения",
  secondsUnit: "секунд",
  durationDefaultParen: "(по умолчанию {n})",
  aspectRatioLabel: "соотношение сторон",
  orWord: "или",
  andWord: "и",
  rejectedOtherThan: "{field} кроме {values}",
  rejectedEgParen: " (напр. {example})",
  rejectedWith: "Отклонено с `{code}`",
  rejected: "Отклонено",
  fallbackRetry:
    "Резервный провайдер: если {label} завершается ошибкой, запрос один раз повторяется на {target} (провайдер по умолчанию).{optOut} Для отклонённых входов и запросов BYOK переход на резервный провайдер не выполняется.",
  fallbackNoRetry: "Резервный провайдер: если {label} завершается ошибкой, запрос на {target} не повторяется.",
  fallbackOptOut: " Чтобы отказаться, отправьте `{opt_out}`.",
  variantHeading: "#### Вариант `{name}`",
  fieldsFollowProvider:
    "_Поля следуют опубликованной спецификации API {possessive} и проверяются по ней в CI. Собственная схема Router для этой модели ещё не опубликована, поэтому запросы пересылаются провайдеру без проверки._",
  routerReturnsNative:
    "Router возвращает нативный ответ {possessive} без изменений. {label} находится по пути `{path}`.",
  routerReturnsNativeNoSchema:
    "Router возвращает нативный вывод {possessive} без изменений и не публикует схему выхода для этой модели. {label} находится по пути `{path}`; пример ниже типичен для ответа провайдера.",
  notPublishedChecked:
    "_Поля следуют опубликованной спецификации API {possessive} и проверяются по ней в CI. Собственная схема Router для этой модели ещё не опубликована, поэтому запросы пересылаются провайдеру без проверки._",
  notPublishedNote:
    "Router ещё не опубликовал авторскую схему входа для этой модели: `GET {route}/{model}/openapi.json` возвращает открытый объект с `x-comfy-input-schema-authored: false`. Поля ниже следуют документации API провайдера и пока не проверяются на сервере.",
  catalogTotal: "Всего моделей на странице: {total}.",
  catalogOutputs: "По типам вывода: {counts}.",
  catalogOverlap: "Модели с несколькими типами вывода учитываются один раз в общем числе и по одному разу для каждого типа.",
  catalogUnknown: "Моделей без указанного типа вывода, исключённых из разбивки: {unknown}.",
  modelsTitle: "Модели Comfy Router",
  modelsSidebar: "Все модели",
  modelsDescription: "Все модели Comfy Router по провайдерам с указанием модальностей входа и выхода.",
  modelsGenComment: "{/* СГЕНЕРИРОВАННЫЙ ФАЙЛ. Создан из каталога Router командой `pnpm code-pages:gen`. */}",
  modelsIntro: "Каждая модель ниже обслуживается одним и тем же маршрутом `POST /v2/models/{provider}/{model}` с собственным JSON-телом модели. На каждой странице показан рабочий запрос на Python, TypeScript и cURL. Сведения об обнаружении, схемах, ошибках, повторных попытках и выставлении счетов см. в разделе [{apiLinkText}]({apiHref}).",
  modelsApiLinkText: "Использование API Comfy Router",
  modelsProvidersBlurb: "Некоторые из этих моделей также может обслуживать агрегатор на том же маршруте и с тем же ID модели. {providersLink} показывает, какой провайдер покрывает какую модель и как выбрать одного.",
  findByOutput: "Поиск по выходу",
  tableModel: "Модель",
  tableId: "ID",
  tableInput: "Вход",
  tableOutput: "Выход",
  providersTitle: "Провайдеры обслуживания Comfy Router",
  providersSidebar: "Провайдеры",
  providersDescription: "Какие провайдеры могут обслуживать каждую модель Comfy Router и как выбрать альтернативного провайдера.",
  providersGenComment: "{/* СГЕНЕРИРОВАННЫЙ ФАЙЛ. Создан из каталога Router командой `pnpm code-pages:gen`. */}",
  providersIntro: "Каждая модель использует `POST /v2/models/{provider}/{model}`. Comfy — провайдер по умолчанию. Для моделей с альтернативным покрытием `model_provider` выбирает другого провайдера без изменения ID модели или тела запроса. См. {routingParams} в справочнике API.",
  providerCoverage: "Покрытие провайдеров",
  providerMatrixHeader: "Модель / провайдер",
  providerComfyDefault: "**Comfy (по умолчанию)**",
  providersLimitedNote: "Этот провайдер обслуживает модель с более узкими лимитами, чем по умолчанию; см. страницу модели.",
  providersStrict: "`strict_mode=false` (по умолчанию) переводит нативный запрос и ответ для выбранного провайдера. Поля, которые нельзя перевести, указаны в заголовке ответа `X-Comfy-Router-Dropped-Params`.",
};

const JA: CodePageChrome = {
  ...EN,
  titleUse: "Comfy Router で {name} を使用する",
  descriptionDerived:
    "Comfy Router 経由で {model} を呼び出す方法: エンドポイント、リクエスト形状、Router が返すレスポンスについて説明します。",
  genCommentCurated:
    "{/* 生成済みファイル。このディレクトリの code.yaml を編集し、`pnpm code-pages:gen` を実行してください。 */}",
  genCommentDerived:
    "{/* 生成済みファイル。`pnpm code-pages:gen` によって router-schemas/{schemaRel} から生成されました。 */}",
  introDerived: "`{model}` の API リファレンス。Comfy Router が {provider} から提供しています。",
  modalityInput: "入力",
  modalityOutput: "出力",
  modalities: {
    text: "テキスト",
    image: "画像",
    video: "ビデオ",
    audio: "オーディオ",
    "3d": "3D",
  },
  quickStart: "クイックスタート",
  requestSetup: "リクエスト設定",
  schema: "スキーマ",
  examples: "例",
  servingProviders: "提供プロバイダー",
  modelIdLabel: "モデル ID",
  endpointLabel: "エンドポイント",
  labelColon: ":",
  possibleValues: "可能な値:",
  range: "範囲: `{min}` ～ `{max}`",
  formatLabel: "フォーマット:",
  tabWait: "結果を待つ",
  tabQueue: "キューに送信して後で収集する",
  setupKeyExport:
    "[Comfy ワークスペース](https://platform.comfy.org/profile/api-keys?onboarding=router)でキーを作成し、`COMFY_API_KEY` としてエクスポートします。",
  setupWithSnippets:
    "[Comfy ワークスペース](https://platform.comfy.org/profile/api-keys?onboarding=router)でキーを作成し、`COMFY_API_KEY` としてエクスポートします。Python と TypeScript のスニペットは Comfy SDK（`pip install comfy-sdk` と `npm install @comfyorg/sdk`）を使用します。cURL スニペットは同じ呼び出しを生の HTTP で行います。",
  setupNoExampleClients:
    "Python では `pip install comfy-sdk` を実行します。TypeScript では `npm install @comfyorg/sdk` を実行します。cURL は生の HTTP を使います。",
  queuedOnlySubjectOne: "このモデルはキューのみで実行されます。",
  queuedOnlySubjectMany: "これらのモデルはキューのみで実行されます。",
  queuedOnlyBody:
    "{routes} にリクエストを送信し{snippetsClause}結果をポーリングしてください。同期ルート（{sync}）は `403` / `not_enabled` を返します。{queueLink}では、ステータス、キャンセル、結果の収集について説明しています。",
  queuedOnlySnippetsClause: "、下のスニペットのように",
  queueLinkText: "キュー配信",
  queueTabLead:
    "同じボディを `POST {endpoint}` に送信します。Router は実行が受け入れられるとすぐに `201` と `request_id` を返し、結果は準備ができたら、このプロセスまたは別のプロセスから取得されます。{queueLink}では、ステータス、キャンセル、結果の収集について説明しています。",
  answers201:
    "Router は実行が受け入れられるとすぐに `201` と `request_id` を返し、結果は準備ができたら、このプロセスまたは別のプロセスから取得されます。",
  noNamedProperties: "_このスキーマは名前付きプロパティを宣言していません。_",
  binaryBody: "バイナリ本体: JSON ドキュメントではなく生のバイト列",
  nonJsonBody: "非 JSON 本体: JSON ドキュメントではなく `{type}` コンテンツ",
  opaqueExampleTail:
    "`{mediaType}` として返されるため、示す JSON 例はありません。レスポンスの `Content-Type` とエンコーディングは、上の出力スキーマが説明するとおりリクエストに従います。",
  generatedFromSchema:
    "Router が `{getPath}` で提供するスキーマから生成されています。これは、リクエストがプロバイダーに到達する前に Router が呼び出しを検証する際に使用するのと同じドキュメントです。",
  noOutputSchema: "Router はこのモデルの出力スキーマを公開していません。",
  noAuthoredInputNote:
    "Router はまだこのモデルのオーサリング済み入力スキーマを公開していません: `GET {route}/{model}/openapi.json` は `x-comfy-input-schema-authored: false` の開いたオブジェクトを返します。Router はボディを {provider} にそのまま転送するため、リクエストフィールドについては {providerDocs} が権威であり、Router はモデル固有の入力検証を行いません。プロバイダー側の検証は引き続き適用されます。",
  providerDocsFallback: "{possessive} 独自の API ドキュメント",
  providerDocsLinked: "[{possessive} 独自の API リファレンス]({url})",
  noExampleAuthored:
    "このモデルには実行可能なリクエスト例がありません。下の入力ドキュメントからボディを組み立て、{sendWith} で使用してください。",
  noExampleUnauthored:
    "Router はこのモデルのオーサリング済み入力スキーマを公開していないため、スニペットを生成するリクエスト例がありません。Router はボディを {provider} にそのまま転送します。{providerDocs} から組み立て、{sendWith} で送信してください。",
  queuedDeliveryLinkText: "キュー配信",
  routerQuickstartLinkText: "Router クイックスタート",
  pickModelShared:
    "呼び出すモデルを選んでください。モデルは 1 つのリクエスト／レスポンス形状を共有し、以下に一度だけ記載しています。",
  pickModelDifferent:
    "呼び出すモデルを選んでください。以下のすべて（スニペットからスキーマと例まで）は、その選択に従います。",
  servingIntro:
    "このモデルは、リクエストが別のプロバイダーを指定しない限り Comfy Router が直接提供します。以下のプロバイダーも同じエンドポイントと同じモデル ID で提供し、`model_provider` クエリパラメータで選択します。",
  servingStrict:
    "`strict_mode` のデフォルトは false です。Router はこのページに記載のネイティブリクエストボディをプロバイダー固有のスキーマに変換し、レスポンスを戻します。API リファレンスの {routingParams}、およびこの方法でルーティングされるすべてのモデルについては [提供プロバイダー]({providersUrl}) を参照してください。",
  defaultParen: "（デフォルト）",
  asAlias: "、`{id}` として",
  limitsLabel: "制限",
  secondsUnit: "秒",
  durationDefaultParen: "（デフォルト {n}）",
  aspectRatioLabel: "アスペクト比",
  orWord: "または",
  andWord: "および",
  rejectedOtherThan: "{field} が {values} 以外",
  rejectedEgParen: "（例: {example}）",
  rejectedWith: "`{code}` で拒否される項目",
  rejected: "拒否",
  fallbackRetry:
    "フォールバック: {label} が失敗した場合、リクエストは {target}（デフォルトのプロバイダー）で 1 回だけ再試行されます。{optOut}拒否された入力と BYOK リクエストはフォールバックしません。",
  fallbackNoRetry: "フォールバック: {label} が失敗した場合、リクエストは {target} では再試行されません。",
  fallbackOptOut: "オプトアウトするには `{opt_out}` を送信してください。",
  variantHeading: "#### `{name}` バリアント",
  fieldsFollowProvider:
    "_フィールドは {possessive} が公開している API 仕様に従い、CI でそれに対して検証されます。このモデル向けの Router 独自のスキーマはまだ公開されていないため、リクエストは検証なしでプロバイダーに転送されます。_",
  routerReturnsNative:
    "Router は {possessive} のネイティブレスポンスをそのまま返します。{label} は `{path}` にあります。",
  routerReturnsNativeNoSchema:
    "Router は {possessive} のネイティブ出力をそのまま返し、このモデルの出力スキーマは公開しません。{label} は `{path}` にあります。以下の例はプロバイダー応答の代表例です。",
  notPublishedChecked:
    "_フィールドは {possessive} が公開している API 仕様に従い、CI でそれに対して検証されます。このモデル向けの Router 独自のスキーマはまだ公開されていないため、リクエストは検証なしでプロバイダーに転送されます。_",
  notPublishedNote:
    "Router はまだこのモデルのオーサリング済み入力スキーマを公開していません: `GET {route}/{model}/openapi.json` は `x-comfy-input-schema-authored: false` の開いたオブジェクトを返します。以下のフィールドはプロバイダー自身の API ドキュメントに従い、サーバー側ではまだ検証されません。",
  catalogTotal: "このページのモデル総数は {total} 件です。",
  catalogOutputs: "出力別の内訳は {counts} です。",
  catalogOverlap: "複数の出力を持つモデルは、総数では1回、出力別では各出力に1回ずつ数えます。",
  catalogUnknown: "出力の種類が未公開で内訳に含まれないモデルは {unknown} 件です。",
  modelsTitle: "Comfy Router モデル",
  modelsSidebar: "すべてのモデル",
  modelsDescription: "Comfy Router で利用できるすべてのモデルを、各モデルの入力と出力のモダリティとあわせて、プロバイダー別にまとめています。",
  modelsGenComment: "{/* 生成済みファイル。Router カタログから `pnpm code-pages:gen` で生成されます。 */}",
  modelsIntro: "以下の各モデルは同じルート `POST /v2/models/{provider}/{model}` で提供され、モデル固有の JSON ボディを使います。各ページには Python、TypeScript、cURL の動作するリクエスト例があります。ディスカバリ、スキーマ、エラー、リトライ、課金については [{apiLinkText}]({apiHref}) を参照してください。",
  modelsApiLinkText: "Comfy Router API の使用",
  modelsProvidersBlurb: "これらのモデルの一部は、同じルートと同じモデル ID 上のアグリゲーターからも提供できます。{providersLink} では、どのプロバイダーがどのモデルをカバーするか、および選択方法を示します。",
  findByOutput: "出力から探す",
  tableModel: "モデル",
  tableId: "ID",
  tableInput: "入力",
  tableOutput: "出力",
  providersTitle: "Comfy Router の配信プロバイダー",
  providersSidebar: "配信プロバイダー",
  providersDescription: "各 Comfy Router モデルを提供できるプロバイダーと、代替プロバイダーの選び方を確認します。",
  providersGenComment: "{/* 生成済みファイル。Router カタログから `pnpm code-pages:gen` で生成されます。 */}",
  providersIntro: "すべてのモデルで `POST /v2/models/{provider}/{model}` を使用します。デフォルトのプロバイダーは Comfy です。代替の配信先があるモデルでは、`model_provider` を指定すると、モデル ID やリクエストボディを変更せずに別のプロバイダーを選択できます。詳細は API リファレンスの {routingParams} を参照してください。",
  providerCoverage: "プロバイダー別の対応状況",
  providerMatrixHeader: "モデル / プロバイダー",
  providerComfyDefault: "**Comfy（デフォルト）**",
  providersLimitedNote: "このプロバイダーはデフォルトより狭い制限でモデルを提供します。モデルページを参照してください。",
  providersStrict: "`strict_mode=false`（デフォルト）は、選択したプロバイダー向けにネイティブのリクエストとレスポンスを変換します。変換できないフィールドはレスポンスヘッダー `X-Comfy-Router-Dropped-Params` に記載されます。",
};

const ZH: CodePageChrome = {
  ...EN,
  titleUse: "配合 Comfy Router 使用 {name}",
  descriptionDerived: "通过 Comfy Router 调用 {model}：端点、请求结构以及 Router 返回的响应。",
  genCommentCurated: "{/* 已生成文件。请编辑本目录中的 code.yaml 并运行 `pnpm code-pages:gen`。 */}",
  genCommentDerived: "{/* 已生成文件。由 `pnpm code-pages:gen` 从 router-schemas/{schemaRel} 生成。 */}",
  introDerived: "`{model}` 的 API 参考，由 Comfy Router 提供，模型来自 {provider}。",
  modalityInput: "输入",
  modalityOutput: "输出",
  modalities: { text: "文本", image: "图像", video: "视频", audio: "音频", "3d": "3D" },
  quickStart: "快速开始",
  requestSetup: "请求设置",
  schema: "Schema",
  examples: "示例",
  servingProviders: "服务提供商",
  modelIdLabel: "模型 ID",
  endpointLabel: "端点",
  labelColon: "：",
  possibleValues: "可能的值：",
  range: "范围：`{min}` 到 `{max}`",
  formatLabel: "格式：",
  tabWait: "等待结果",
  tabQueue: "排队并稍后收集",
  setupKeyExport:
    "在 [你的 Comfy 工作区](https://platform.comfy.org/profile/api-keys?onboarding=router) 中创建密钥，并将其导出为 `COMFY_API_KEY`。",
  setupWithSnippets:
    "在 [你的 Comfy 工作区](https://platform.comfy.org/profile/api-keys?onboarding=router) 中创建密钥，并将其导出为 `COMFY_API_KEY`。Python 和 TypeScript 代码片段使用 Comfy SDK（`pip install comfy-sdk` 和 `npm install @comfyorg/sdk`）；cURL 代码片段是通过原始 HTTP 完成的相同调用。",
  setupNoExampleClients:
    "Python 请运行 `pip install comfy-sdk`。TypeScript 请运行 `npm install @comfyorg/sdk`。cURL 使用原始 HTTP。",
  queuedOnlySubjectOne: "此模型仅支持排队。",
  queuedOnlySubjectMany: "这些模型仅支持排队。",
  queuedOnlyBody:
    "请将请求提交到 {routes} 并轮询获取结果{snippetsClause}。同步路由（{sync}）会返回 `403` / `not_enabled`。{queueLink} 介绍了状态、取消和结果收集。",
  queuedOnlySnippetsClause: "，如下方代码片段所示",
  queueLinkText: "队列投递",
  queueTabLead:
    "相同的请求体，发送到 `POST {endpoint}`。只要运行被接纳，Router 就会立即返回 `201` 和 `request_id`；结果准备就绪后即可收集，无论在当前进程还是其他进程。{queueLink} 介绍了状态、取消和结果收集。",
  answers201:
    "只要运行被接纳，Router 就会立即返回 `201` 和 `request_id`；结果准备就绪后即可收集，无论在当前进程还是其他进程。",
  noNamedProperties: "_此 Schema 未声明命名属性。_",
  binaryBody: "二进制正文：原始字节，而非 JSON 文档",
  nonJsonBody: "非 JSON 正文：`{type}` 内容，而非 JSON 文档",
  opaqueExampleTail:
    "以 `{mediaType}` 返回，因此没有可展示的 JSON 示例。响应的 `Content-Type` 与编码遵循请求，如上输出 Schema 所述。",
  generatedFromSchema:
    "根据 Router 在 `{getPath}` 提供的 Schema 生成；Router 在请求到达提供商之前，也会依据这同一份文档来验证调用。",
  noOutputSchema: "Router 未发布此模型的输出 Schema。",
  noAuthoredInputNote:
    "Router 尚未为此模型发布已编写的输入 Schema：`GET {route}/{model}/openapi.json` 返回带有 `x-comfy-input-schema-authored: false` 的开放对象。Router 会将请求体原样转发给 {provider}，因此请求字段以 {providerDocs} 为准，且 Router 不做模型特定的输入校验。提供商侧校验仍然适用。",
  providerDocsFallback: "{possessive} 自己的 API 文档",
  providerDocsLinked: "[{possessive} 自己的 API 参考]({url})",
  noExampleAuthored:
    "此模型没有可运行的请求示例。请根据下方输入文档构建请求体，然后通过 {sendWith} 使用。",
  noExampleUnauthored:
    "Router 尚未为此模型发布已编写的输入 Schema，因此没有可用来生成代码片段的请求示例。Router 会将请求体原样转发给 {provider}：请根据 {providerDocs} 构建，然后通过 {sendWith} 发送。",
  queuedDeliveryLinkText: "队列投递",
  routerQuickstartLinkText: "Router 快速开始",
  pickModelShared: "选择要调用的模型。这些模型共享同一种请求与响应形状，下文只记录一次。",
  pickModelDifferent: "选择要调用的模型。以下全部内容（从代码片段到 Schema 与示例）都随你的选择而定。",
  servingIntro:
    "除非请求指定其他提供商，否则此模型由 Comfy Router 直接提供。下列提供商也可在同一端点、同一模型 ID 上提供服务，通过 `model_provider` 查询参数选择。",
  servingStrict:
    "`strict_mode` 默认为 false，因此 Router 会将本页记录的原生请求体转换成提供商自己的 Schema，再把响应转换回来。参见 API 参考中的 {routingParams}，以及 [服务提供商]({providersUrl}) 了解按此方式路由的每个模型。",
  defaultParen: "（默认）",
  asAlias: "，即 `{id}`",
  limitsLabel: "限制",
  secondsUnit: "秒",
  durationDefaultParen: "（默认 {n}）",
  aspectRatioLabel: "宽高比",
  orWord: "或",
  andWord: "与",
  rejectedOtherThan: "{field} 不是 {values}",
  rejectedEgParen: "（例如 {example}）",
  rejectedWith: "拒绝原因 `{code}`",
  rejected: "拒绝",
  fallbackRetry:
    "回退：如果 {label} 失败，请求会在 {target}（默认提供商）上重试一次。{optOut}被拒绝的输入和 BYOK 请求不会回退。",
  fallbackNoRetry: "回退：如果 {label} 失败，请求不会在 {target} 上重试。",
  fallbackOptOut: "发送 `{opt_out}` 可选择退出回退。",
  variantHeading: "#### `{name}` 变体",
  fieldsFollowProvider:
    "_字段遵循 {possessive} 已发布的 API 规范，并在 CI 中对照该规范检查。Router 尚未发布此模型自己的 Schema，因此请求会未经校验地转发给提供商。_",
  routerReturnsNative:
    "Router 原样返回 {possessive} 的原生响应。{label} 位于 `{path}`。",
  routerReturnsNativeNoSchema:
    "Router 原样返回 {possessive} 的原生输出，且不发布此模型的输出 Schema。{label} 位于 `{path}`；下方示例代表提供商的响应。",
  notPublishedChecked:
    "_字段遵循 {possessive} 已发布的 API 规范，并在 CI 中对照该规范检查。Router 尚未发布此模型自己的 Schema，因此请求会未经校验地转发给提供商。_",
  notPublishedNote:
    "Router 尚未为此模型发布已编写的输入 Schema：`GET {route}/{model}/openapi.json` 返回带有 `x-comfy-input-schema-authored: false` 的开放对象。下方字段遵循提供商自己的 API 文档，尚未在服务器侧校验。",
  catalogTotal: "本页共列出 {total} 个模型。",
  catalogOutputs: "按输出类型统计，{counts}。",
  catalogOverlap: "有多种输出的模型在总数中只计一次，在每种输出类型下各计一次。",
  catalogUnknown: "另有 {unknown} 个模型未公布输出类型，不计入分类统计。",
  modelsTitle: "Comfy Router 模型",
  modelsSidebar: "所有模型",
  modelsDescription: "Comfy Router 提供的全部模型，按提供方分组，并列出每个模型的输入和输出模态。",
  modelsGenComment: "{/* 已生成的文件。由 `pnpm code-pages:gen` 根据 Router 目录生成。 */}",
  modelsIntro: "下方每个模型都通过同一路由 `POST /v2/models/{provider}/{model}` 提供，并使用该模型自己的 JSON 请求体。每个页面都提供可用的 Python、TypeScript 和 cURL 请求示例。有关发现、Schema、错误、重试和计费，请参阅 [{apiLinkText}]({apiHref})。",
  modelsApiLinkText: "使用 Comfy Router API",
  modelsProvidersBlurb: "其中一些模型也可以由同一路由、同一模型 ID 上的聚合器提供服务。{providersLink}列出了哪个提供商覆盖哪个模型，以及如何选择其中一个。",
  findByOutput: "按输出查找",
  tableModel: "模型",
  tableId: "ID",
  tableInput: "输入",
  tableOutput: "输出",
  providersTitle: "Comfy Router 服务提供商",
  providersSidebar: "服务提供商",
  providersDescription: "查看哪些提供商可以服务每个 Comfy Router 模型，以及如何选择备用提供商。",
  providersGenComment: "{/* 已生成的文件。由 `pnpm code-pages:gen` 根据 Router 目录生成。 */}",
  providersIntro: "每个模型都使用 `POST /v2/models/{provider}/{model}`。Comfy 是默认提供商。对于有其他提供商可供服务的模型，`model_provider` 可以在不更改模型 ID 或请求体的情况下选择另一个提供商。请参阅 API 参考中的 {routingParams}。",
  providerCoverage: "提供商覆盖范围",
  providerMatrixHeader: "模型 / 提供商",
  providerComfyDefault: "**Comfy（默认）**",
  providersLimitedNote: "此提供商以比默认更窄的限制提供该模型；请参阅模型页面。",
  providersStrict: "`strict_mode=false`（默认）会为所选提供商转换原生请求与响应。无法转换的字段列在响应头 `X-Comfy-Router-Dropped-Params` 中。",
};

const KO: CodePageChrome = {
  ...EN,
  titleUse: "Comfy Router로 {name} 사용하기",
  descriptionDerived:
    "Comfy Router를 통해 {model} 호출: 엔드포인트, 요청 형태 및 Router가 반환하는 응답.",
  genCommentCurated:
    "{/* 생성된 파일. 이 디렉터리의 code.yaml을 편집한 뒤 `pnpm code-pages:gen`을 실행하세요. */}",
  genCommentDerived:
    "{/* 생성된 파일. `pnpm code-pages:gen`이 router-schemas/{schemaRel}에서 생성했습니다. */}",
  introDerived: "`{model}`에 대한 API 레퍼런스이며, {provider}에서 Comfy Router를 통해 제공합니다.",
  modalityInput: "입력",
  modalityOutput: "출력",
  modalities: {
    text: "텍스트",
    image: "이미지",
    video: "비디오",
    audio: "오디오",
    "3d": "3D",
  },
  quickStart: "빠른 시작",
  requestSetup: "요청 설정",
  schema: "스키마",
  examples: "예시",
  servingProviders: "제공 공급자",
  modelIdLabel: "모델 ID",
  endpointLabel: "엔드포인트",
  labelColon: ":",
  possibleValues: "가능한 값:",
  range: "범위: `{min}` ~ `{max}`",
  formatLabel: "형식:",
  tabWait: "결과 기다리기",
  tabQueue: "대기열에 넣고 나중에 수집",
  setupKeyExport:
    "[Comfy 워크스페이스](https://platform.comfy.org/profile/api-keys?onboarding=router)에서 키를 생성하고 `COMFY_API_KEY`로 내보내세요.",
  setupWithSnippets:
    "[Comfy 워크스페이스](https://platform.comfy.org/profile/api-keys?onboarding=router)에서 키를 생성하고 `COMFY_API_KEY`로 내보내세요. Python 및 TypeScript 스니펫은 Comfy SDK(`pip install comfy-sdk`, `npm install @comfyorg/sdk`)를 사용하며, cURL 스니펫은 원시 HTTP로 같은 호출을 수행합니다.",
  setupNoExampleClients:
    "Python은 `pip install comfy-sdk`를 실행하세요. TypeScript는 `npm install @comfyorg/sdk`를 실행하세요. cURL은 원시 HTTP를 사용합니다.",
  queuedOnlySubjectOne: "이 모델은 대기 중 처리 전용입니다.",
  queuedOnlySubjectMany: "이 모델들은 대기 중 처리 전용입니다.",
  queuedOnlyBody:
    "{snippetsClause}{routes}로 요청을 제출하고 결과를 폴링하세요. 동기 경로({sync})는 `403` / `not_enabled`를 응답합니다. {queueLink}에서 상태 확인, 취소, 결과 수집 방법을 안내합니다.",
  queuedOnlySnippetsClause: "아래 스니펫처럼 ",
  queueLinkText: "대기 중 전달",
  queueTabLead:
    "같은 본문을 `POST {endpoint}`로 보냅니다. Router는 실행이 승인되면 `request_id`와 함께 `201`을 응답하며, 결과는 준비가 되면 이 프로세스 또는 다른 프로세스에서 수집됩니다. {queueLink}에서 상태 확인, 취소, 결과 수집 방법을 안내합니다.",
  answers201:
    "Router는 실행이 승인되면 `request_id`와 함께 `201`을 응답하며, 결과는 준비가 되면 이 프로세스 또는 다른 프로세스에서 수집됩니다.",
  noNamedProperties: "_이 스키마는 명명된 속성을 선언하지 않습니다._",
  binaryBody: "바이너리 본문: JSON 문서가 아닌 원시 바이트",
  nonJsonBody: "비 JSON 본문: JSON 문서가 아닌 `{type}` 콘텐츠",
  opaqueExampleTail:
    "`{mediaType}`로 반환되므로 보여줄 JSON 예제가 없습니다. 응답 `Content-Type`과 인코딩은 위 출력 스키마가 설명하듯 요청을 따릅니다.",
  generatedFromSchema:
    "`{getPath}`에서 Router가 제공하는 스키마에서 생성됨. 이는 요청이 공급자에 도달하기 이전에 호출을 검증하는 기준과 동일한 문서입니다.",
  noOutputSchema: "Router는 이 모델의 출력 스키마를 게시하지 않습니다.",
  noAuthoredInputNote:
    "Router가 아직 이 모델의 작성된 입력 스키마를 게시하지 않았습니다: `GET {route}/{model}/openapi.json`은 `x-comfy-input-schema-authored: false`인 열린 객체를 반환합니다. Router는 본문을 {provider}에 그대로 전달하므로 요청 필드는 {providerDocs}가 권위 있으며, Router는 모델별 입력 검증을 수행하지 않습니다. 공급자 검증은 여전히 적용됩니다.",
  providerDocsFallback: "{possessive} 자체 API 문서",
  providerDocsLinked: "[{possessive} 자체 API 레퍼런스]({url})",
  noExampleAuthored:
    "이 모델에는 실행 가능한 요청 예제가 없습니다. 아래 입력 문서에서 본문을 만든 뒤 {sendWith}로 사용하세요.",
  noExampleUnauthored:
    "Router가 이 모델의 작성된 입력 스키마를 게시하지 않아 스니펫을 만들 요청 예제가 없습니다. Router는 본문을 {provider}에 그대로 전달합니다. {providerDocs}에서 만든 뒤 {sendWith}로 보내세요.",
  queuedDeliveryLinkText: "대기 중 전달",
  routerQuickstartLinkText: "Router 빠른 시작",
  pickModelShared:
    "호출할 모델을 고르세요. 모델들은 하나의 요청·응답 형태를 공유하며, 아래에 한 번만 문서화되어 있습니다.",
  pickModelDifferent:
    "호출할 모델을 고르세요. 아래의 모든 내용(스니펫부터 스키마와 예제까지)은 선택에 따릅니다.",
  servingIntro:
    "요청이 다른 공급자를 지정하지 않는 한 이 모델은 Comfy Router가 직접 제공합니다. 아래 공급자도 같은 엔드포인트와 같은 모델 ID로 제공하며, `model_provider` 쿼리 파라미터로 선택합니다.",
  servingStrict:
    "`strict_mode` 기본값은 false이므로 Router는 이 페이지에 문서화된 네이티브 요청 본문을 공급자 스키마로 변환하고 응답을 다시 변환합니다. API 레퍼런스의 {routingParams}와, 이렇게 라우팅되는 모든 모델은 [제공 공급자]({providersUrl})를 보세요.",
  defaultParen: "(기본)",
  asAlias: ", `{id}`로",
  limitsLabel: "제한",
  secondsUnit: "초",
  durationDefaultParen: "(기본값 {n})",
  aspectRatioLabel: "가로세로 비율",
  orWord: "또는",
  andWord: "및",
  rejectedOtherThan: "{field}이(가) {values}이(가) 아닌 경우",
  rejectedEgParen: " (예: {example})",
  rejectedWith: "`{code}`(으)로 거부",
  rejected: "거부됨",
  fallbackRetry:
    "폴백: {label}이(가) 실패하면 요청은 {target}(기본 공급자)에서 한 번 재시도됩니다.{optOut} 거부된 입력과 BYOK 요청은 폴백되지 않습니다.",
  fallbackNoRetry: "폴백: {label}이(가) 실패하면 요청은 {target}에서 재시도되지 않습니다.",
  fallbackOptOut: " 옵트아웃하려면 `{opt_out}`을(를) 보내세요.",
  variantHeading: "#### `{name}` 변형",
  fieldsFollowProvider:
    "_필드는 {possessive}가 게시한 API 사양을 따르며 CI에서 이에 대해 검사됩니다. 이 모델에 대한 Router 자체 스키마는 아직 게시되지 않았으므로 요청은 검증 없이 공급자에게 전달됩니다._",
  routerReturnsNative:
    "Router는 {possessive}의 네이티브 응답을 그대로 반환합니다. {label}은(는) `{path}`에 있습니다.",
  routerReturnsNativeNoSchema:
    "Router는 {possessive}의 네이티브 출력을 그대로 반환하며 이 모델의 출력 스키마를 게시하지 않습니다. {label}은(는) `{path}`에 있으며, 아래 예시는 공급자 응답을 대표합니다.",
  notPublishedChecked:
    "_필드는 {possessive}가 게시한 API 사양을 따르며 CI에서 이에 대해 검사됩니다. 이 모델에 대한 Router 자체 스키마는 아직 게시되지 않았으므로 요청은 검증 없이 공급자에게 전달됩니다._",
  notPublishedNote:
    "Router가 아직 이 모델의 작성된 입력 스키마를 게시하지 않았습니다: `GET {route}/{model}/openapi.json`은 `x-comfy-input-schema-authored: false`인 열린 객체를 반환합니다. 아래 필드는 공급자 자체 API 문서를 따르며 아직 서버 측에서 검증되지 않습니다.",
  catalogTotal: "이 페이지에는 총 {total}개의 모델이 있습니다.",
  catalogOutputs: "출력별 모델 수는 {counts}입니다.",
  catalogOverlap: "출력이 여러 개인 모델은 전체에서 한 번, 각 출력 유형에서 한 번씩 집계됩니다.",
  catalogUnknown: "출력 유형을 공개하지 않아 유형별 집계에서 제외된 모델은 {unknown}개입니다.",
  modelsTitle: "Comfy Router 모델",
  modelsSidebar: "모든 모델",
  modelsDescription: "Comfy Router에서 사용할 수 있는 모든 모델을 제공자별로 정리하고, 각 모델의 입력 및 출력 모달리티를 함께 표시합니다.",
  modelsGenComment: "{/* 생성된 파일. Router 카탈로그에서 `pnpm code-pages:gen`으로 생성되었습니다. */}",
  modelsIntro: "아래의 각 모델은 동일한 경로 `POST /v2/models/{provider}/{model}`로 제공되며, 모델 고유의 JSON 본문을 사용합니다. 각 페이지에는 Python, TypeScript, cURL로 동작하는 요청 예제가 있습니다. 검색, 스키마, 오류, 재시도, 결제에 대해서는 [{apiLinkText}]({apiHref})를 참고하세요.",
  modelsApiLinkText: "Comfy Router API 사용",
  modelsProvidersBlurb: "이 모델 중 일부는 같은 경로와 같은 모델 ID에서 애그리게이터로도 제공할 수 있습니다. {providersLink}에서 어떤 공급자가 어떤 모델을 다루는지, 그리고 선택 방법을 안내합니다.",
  findByOutput: "출력 기준으로 찾기",
  tableModel: "모델",
  tableId: "ID",
  tableInput: "입력",
  tableOutput: "출력",
  providersTitle: "Comfy Router 서빙 공급자",
  providersSidebar: "서빙 공급자",
  providersDescription: "각 Comfy Router 모델을 제공할 수 있는 공급자와 대체 공급자를 선택하는 방법을 확인합니다.",
  providersGenComment: "{/* 생성된 파일. Router 카탈로그에서 `pnpm code-pages:gen`으로 생성되었습니다. */}",
  providersIntro: "모든 모델은 `POST /v2/models/{provider}/{model}`를 사용합니다. Comfy가 기본 공급자입니다. 대체 공급자 지원이 있는 모델의 경우, `model_provider`가 모델 ID나 요청 본문을 변경하지 않고 다른 공급자를 선택합니다. API 레퍼런스의 {routingParams}를 참고하세요.",
  providerCoverage: "공급자 지원 현황",
  providerMatrixHeader: "모델 / 공급자",
  providerComfyDefault: "**Comfy (기본)**",
  providersLimitedNote: "이 공급자는 기본보다 더 좁은 제한으로 모델을 제공합니다. 모델 페이지를 참고하세요.",
  providersStrict: "`strict_mode=false`(기본값)는 선택한 공급자에 맞게 네이티브 요청과 응답을 변환합니다. 변환할 수 없는 필드는 응답 헤더 `X-Comfy-Router-Dropped-Params`에 나열됩니다.",
};

/**
 * Section heading for Input/Output under Schema/Examples.
 * de/ru use plural forms that differ from the modality-line singular labels.
 */
export type CodePageChromeExt = CodePageChrome & {
  inputSection: string;
  outputSection: string;
};

function withSections(base: CodePageChrome, input: string, output: string): CodePageChromeExt {
  return { ...base, inputSection: input, outputSection: output };
}

export const LOCALE_CHROME: Record<string, CodePageChromeExt> = {
  en: withSections(EN, "Input", "Output"),
  es: withSections(ES, "Entrada", "Salida"),
  de: withSections(DE, "Eingaben", "Ausgaben"),
  ru: withSections(RU, "Входы", "Выходы"),
  ja: withSections(JA, "入力", "出力"),
  zh: withSections(ZH, "输入", "输出"),
  ko: withSections(KO, "입력", "출력"),
};

/** Assert every translation-config locale has chrome with the same key set as `en`. */
export function assertChromeCoverage(root = ROOT): void {
  const codes = translationLocaleCodes(root);
  const enKeys = Object.keys(LOCALE_CHROME.en!).sort();
  for (const code of codes) {
    const chrome = LOCALE_CHROME[code];
    if (!chrome) throw new Error(`LOCALE_CHROME missing locale "${code}" from translation-config.json`);
    const keys = Object.keys(chrome).sort();
    if (keys.join("\0") !== enKeys.join("\0")) {
      const missing = enKeys.filter((k) => !keys.includes(k));
      const extra = keys.filter((k) => !enKeys.includes(k));
      throw new Error(
        `LOCALE_CHROME["${code}"] key mismatch vs en` +
          (missing.length ? `; missing: ${missing.join(", ")}` : "") +
          (extra.length ? `; extra: ${extra.join(", ")}` : "")
      );
    }
  }
}

export function getChrome(lang: string): CodePageChromeExt {
  const chrome = LOCALE_CHROME[lang];
  if (!chrome) throw new Error(`No code-page chrome for locale "${lang}"`);
  return chrome;
}
