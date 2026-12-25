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
