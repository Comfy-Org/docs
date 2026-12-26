import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { validate } from './check-redirects.mjs'

const rule = (source, destination) => ({ source, destination })
const desktop = '/installation/desktop/usage/'
const files = ['installation/desktop/usage/build-management.mdx', 'zh/guide/index.mdx', 'guide.md']

test('docs.json alone: reject the stale Desktop target even if navigation lists it', () => {
  const config = {
    navigation: { pages: ['installation/desktop/usage/build-manage'] },
    redirects: [rule(desktop + 'manage', desktop + 'build-manage')],
  }
  assert.match(validate(config, files).errors[0], /Missing redirect destination.*build-manage$/)
  config.redirects[0].destination += 'ment'
  assert.deepEqual(validate(config, files).errors, [])
  assert.equal(validate(config, []).errors.length, 1)
})

test('honor locale, case, index pages, fragments and query strings', () => {
  const check = target => validate({ redirects: [rule('/old', target)] }, files).errors
  for (const target of ['/zh/guide#intro', '/guide?a=1', 'https://example.org/path']) {
    assert.deepEqual(check(target), [])
  }
  for (const target of ['/ja/guide', '/Guide', '/missing#intro']) assert.equal(check(target).length, 1)
})

test('reject duplicate sources, chains and loops', () => {
  const check = (...redirects) => validate({ redirects }, files).errors
  const first = rule('/old', '/guide')
  assert.match(check(first, rule('/old/', '/zh/guide'))[0], /Duplicate/)
  assert.match(check(first, rule('/guide', '/zh/guide'))[0], /chain/)
  assert.equal(check(rule('/a', '/b'), rule('/b', '/a')).length, 2)
  assert.equal(check(rule('/a', '/a/')).length, 1)
})

test('check wildcard paths, parameter names and removed pages', () => {
  const config = { redirects: [rule('/old/:slug*', '/zh/:slug*')] }
  assert.deepEqual(validate(config, files, ['old/guide.mdx'], true).errors, [])
  assert.equal(validate(config, files, ['other.mdx'], true).errors.length, 1)
  assert.equal(validate(config, files, ['other.mdx'], false).warnings.length, 1)
  assert.equal(validate(config, []).errors.length, 1)
  config.redirects[0].destination = '/zh/:typo*'
  assert.match(validate(config, files).errors[0], /Unbound/)
})

test('only configured OpenAPI directories get a preview reminder', () => {
  const config = {
    navigation: { groups: [{ openapi: { directory: 'ja/api-reference/cloud' } }] },
    redirects: [rule('/old', '/ja/api-reference/cloud/job/status'),
      rule('/older', '/ja/api-reference/cloud-typo/job/status')],
  }
  const { errors, warnings } = validate(config, files)
  assert.equal(warnings.length, 1)
  assert.equal(errors.length, 1)
  assert.match(errors[0], /cloud-typo/)
})

test('an unrelated wildcard match cannot cover a missing page', () => {
  const config = { redirects: [rule('/old/:slug*', '/zh/:slug*#intro')] }
  for (const file of ['old/missing.md', 'old/missing.mdx']) {
    assert.match(validate(config, files, [file], true).errors[0], /old\/missing -> \/zh\/missing/)
  }
  assert.deepEqual(validate(config, files, ['old/guide.md'], true).errors, [])
  assert.deepEqual(validate(config, files, ['old/a/b.md'], true).errors.length, 1)
})

test('report wildcard-to-literal overlaps and fail actual moved-page chains', () => {
  const config = { redirects: [rule('/zh-CN/:slug*', '/zh/:slug*'), rule('/zh/manage', '/zh/guide')] }
  assert.match(validate(config, files).warnings[0], /zh-CN\/manage -> \/zh\/manage/)
  assert.match(validate(config, files, ['zh-CN/manage.md'], true).errors[0], /chain/)
  config.redirects.unshift(rule('/zh-CN/manage', '/zh/guide'))
  assert.deepEqual(validate(config, files, ['zh-CN/manage.md']), { errors: [], warnings: [] })
})

test('exclude unpublished targets and ignore removed tooling files', () => {
  const config = { redirects: [rule('/old', '/AGENTS'), rule('/start', '/guide')] }
  const excluded = new Set(['AGENTS.md', 'readme/zh.md'])
  const result = validate(config, [...files, 'AGENTS.md'], ['readme/zh.md'], true, excluded)
  assert.equal(result.errors.length, 1)
  assert.match(result.errors[0], /Missing redirect destination.*AGENTS/)
  assert.match(validate(config, files, ['gone.md'], true).errors.at(-1), /removed page: gone.md/)
})

test('a spec-only summary change invalidates the previous generated URL', t => {
  const dir = mkdtempSync(join(tmpdir(), 'redirect-spec-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const source = join(dir, 'openapi.yaml')
  const config = {
    navigation: { openapi: { directory: 'ja/api-reference/v2', source } },
    redirects: [rule('/old', '/ja/api-reference/v2/jobs/job-—-details')],
  }
  const write = summary => writeFileSync(source,
    'paths:\n  /job:\n    get:\n      tags: [Jobs]\n      summary: ' + summary + '\n')
  write('Job — details.')
  assert.deepEqual(validate(config, files), { errors: [], warnings: [] })
  write('Job status')
  assert.match(validate(config, files).errors[0], /Missing generated endpoint/)
})

test('an expanded deletion-only finding warns, but a config edit fails', () => {
  const config = { redirects: [rule('/old/:slug*', '/zh/:slug*')] }
  const deleted = ['old/missing.mdx']
  const result = validate(config, files, deleted)
  assert.deepEqual(result.errors, [])
  assert.match(result.warnings[0], /zh\/missing/)
  assert.deepEqual(validate(config, files, deleted, true).errors, result.warnings)
})

test('Mintlify names untagged operations, first tags and punctuation', t => {
  const dir = mkdtempSync(join(tmpdir(), 'redirect-spec-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const source = join(dir, 'openapi.yaml')
  writeFileSync(source, `paths:
  /models:
    get:
      summary: List the model directories a model may be placed in
  /stream:
    get:
      tags: ["Jobs (API)", "Other"]
      summary: Live event stream (SSE)
  /job:
    get:
      tags: []
      summary: Find {id} now
`)
  const config = {
    navigation: { openapi: { directory: 'api', source } },
    redirects: [
      rule('/models', '/api/list-the-model-directories-a-model-may-be-placed-in'),
      rule('/events', '/api/jobs-api/live-event-stream-sse'),
      rule('/find', '/api/find--now'),
    ],
  }
  assert.deepEqual(validate(config, files), { errors: [], warnings: [] })
  config.redirects.push(rule('/other', '/api/other/live-event-stream-sse'))
  assert.match(validate(config, files).errors[0], /Missing generated endpoint/)
})

test('invalid YAML scalar errors identify the source, operation and field', t => {
  const dir = mkdtempSync(join(tmpdir(), 'redirect-spec-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const source = join(dir, 'openapi.yaml')
  for (const field of ['summary: off', 'summary: 404', 'tags: [2024-01-01]']) {
    writeFileSync(source, 'paths:\n  /job:\n    get:\n      ' + field + '\n')
    const result = spawnSync('python3', ['.github/scripts/check-redirects-openapi.py', source], { encoding: 'utf8' })
    assert.equal(result.status, 1)
    assert.ok(result.stderr.includes(source + ': GET /job: ' + field.split(':')[0]))
  }
})

test('custom href collisions are scoped to one OpenAPI mount', t => {
  const dir = mkdtempSync(join(tmpdir(), 'redirect-spec-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const source = join(dir, 'openapi.yaml')
  const navigation = ['api', 'ja/api'].map(directory => ({ openapi: { directory, source } }))
  const config = { navigation, redirects: [rule('/one', '/api/custom'), rule('/two', '/api/custom-1')] }
  const operation = '    get:\n      summary: Custom\n      x-mint:\n        href: /api/custom\n'
  writeFileSync(source, 'paths:\n  /first:\n' + operation)
  const result = validate(config, files)
  assert.equal(result.errors.length, 1)
  assert.match(result.errors[0], /Missing generated endpoint.*custom-1$/)
  writeFileSync(source, 'paths:\n  /first:\n' + operation + '  /second:\n' + operation)
  assert.deepEqual(validate(config, files), { errors: [], warnings: [] })
})
