import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

function generatedDirectories(value, dirs = new Set()) {
  if (value && typeof value === 'object') {
    if (value.openapi?.directory) dirs.add('/' + value.openapi.directory.replace(/^\/|\/$/g, ''))
    for (const child of Object.values(value)) generatedDirectories(child, dirs)
  }
  return dirs
}

function matches(pattern, path) {
  const segments = pattern.split('/').map(part => {
    if (/^:\w+\*$/.test(part) || part === '*') return '.*'
    if (/^:\w+$/.test(part)) return '[^/]+'
    return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  })
  return new RegExp('^' + segments.join('/') + '$').test(path)
}

function route(path) {
  return path.split(/[?#]/)[0].replace(/\/+$/, '') || '/'
}

export function validate(config, files, deleted = [], configChanged = false) {
  const errors = []
  const warnings = []
  const pages = new Set(['/'])
  for (const file of files) {
    if (!/\.mdx?$/.test(file)) continue
    const path = '/' + file.replace(/\.mdx?$/, '')
    pages.add(path)
    if (path.endsWith('/index')) pages.add(path.slice(0, -6) || '/')
  }
  const generated = generatedDirectories(config.navigation)
  const sources = new Set()
  const patterns = []
  for (const { source } of config.redirects ?? []) {
    const path = route(source)
    if (sources.has(path)) errors.push('Duplicate redirect source: ' + path)
    sources.add(path)
    if (/[:*]/.test(path)) patterns.push(path)
  }
  const redirected = path => sources.has(path) || patterns.some(pattern => matches(pattern, path))

  for (const { source, destination } of config.redirects ?? []) {
    if (/^https?:\/\//i.test(destination)) continue
    const target = route(destination)
    const rule = source + ' -> ' + destination
    if (redirected(target)) {
      errors.push('Redirect loop or chain, point directly to the final page: ' + rule)
      continue
    }
    const params = target.match(/:\w+\*?/g) ?? []
    if (params.some(param => !source.split('/').includes(param))) {
      errors.push('Unbound destination parameter: ' + rule)
      continue
    }
    if (pages.has(target)) continue
    // Mintlify creates endpoint slugs at build time, including from remote specs.
    // Only the configured namespace can be verified offline.
    if ([...generated].some(dir => target.startsWith(dir + '/'))) {
      warnings.push('Check generated endpoint on preview: ' + rule)
      continue
    }
    if (/[:*]/.test(target) && [...pages].some(page => matches(target, page))) continue
    errors.push('Missing redirect destination in docs.json: ' + rule)
  }

  // Preserve the existing warning-only policy for deletions without docs.json edits.
  for (const file of deleted) {
    const old = '/' + file.replace(/\.mdx$/, '')
    if (pages.has(old) || redirected(old)) continue
    const message = 'Missing redirect for removed page: ' + file
    if (configChanged) errors.push(message)
    else warnings.push(message)
  }
  return { errors, warnings }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const git = (...args) => execFileSync('git', args, {
    encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
  }).split('\0').filter(Boolean)
  const config = JSON.parse(readFileSync('docs.json', 'utf8'))
  const files = git('ls-files', '-z', '--', '*.mdx', '*.md')
  const { BASE_SHA, HEAD_SHA } = process.env
  const diff = BASE_SHA && HEAD_SHA ? ['diff', '--name-only', '-z', BASE_SHA + '...' + HEAD_SHA] : null
  const deleted = diff ? git(...diff, '--no-renames', '--diff-filter=D', '--', '*.mdx') : []
  const changed = diff && git(...diff, '--', 'docs.json').length > 0
  const { errors, warnings } = validate(config, files, deleted, changed)
  console.log('Checked %d redirects and %d removed pages.', config.redirects?.length ?? 0, deleted.length)
  for (const message of warnings) console.warn(message)
  for (const message of errors) console.error(message)
  if (errors.length) process.exitCode = 1
}
