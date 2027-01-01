import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

function generatedDirectories(value, dirs = new Map()) {
  if (value && typeof value === 'object') {
    if (value.openapi?.directory) dirs.set('/' + value.openapi.directory.replace(/^\/|\/$/g, ''), value.openapi.source)
    for (const child of Object.values(value)) generatedDirectories(child, dirs)
  }
  return dirs
}

function matchRoute(pattern, path) {
  const names = []
  const segments = pattern.split('/').map(part => {
    if (/^:\w+\*?$/.test(part) || part === '*') {
      names.push(part)
      return part.endsWith('*') ? '(.*)' : '([^/]+)'
    }
    return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  })
  const match = new RegExp('^' + segments.join('/') + '$').exec(path)
  return match && Object.fromEntries(names.map((name, i) => [name, match[i + 1]]))
}

function route(path) {
  return path.split(/[?#]/)[0].replace(/\/+$/, '') || '/'
}

function expand(template, params) {
  return template.replace(/:\w+\*?|\*/g, name => params[name] ?? name)
}

// The current local aliases use Mintlify's default tag/summary paths.
function localEndpoints(config, generated) {
  const files = new Set()
  for (const [dir, source] of generated) {
    if (!source || /^https?:\/\//i.test(source)) continue
    if (config.redirects?.some(r => r.destination.startsWith(dir + '/'))) files.add(source)
  }
  if (!files.size) return new Map()
  const operations = JSON.parse(execFileSync('python3', [
    '.github/scripts/check-redirects-openapi.py', ...files,
  ], { encoding: 'utf8' }))
  // Match @mintlify/common's prepareStringToBeValidFilename (1.0.1014).
  const slug = text => text.replaceAll(' ', '-').replace(/\{.*?\}/g, '-')
    .replace(/^-|-$/g, '').replace(/[{}(),.'\n/]/g, '').replaceAll('--', '-').toLowerCase()
  const result = new Map()
  for (const [spec, rows] of Object.entries(operations)) {
    const endpoints = new Set()
    for (const [dir, source] of generated) {
      if (spec !== source) continue
      // Each mount allocates its own suffixes, even for shared absolute hrefs.
      const names = new Set()
      for (const [tag, summary, method, path, href] of rows) {
        const title = summary ? slug(summary) : method + '-' + slug(path)
        const base = [slug(tag), title].filter(Boolean).join('/')
        const full = href ? '/' + href.replace(/^\//, '').replace(/\.mdx?$/, '') : dir + '/' + base
        let name = full
        for (let i = 1; names.has(name); i++) name = full + '-' + i
        names.add(name)
        endpoints.add(name)
      }
    }
    result.set(spec, endpoints)
  }
  return result
}

export function validate(config, files, deleted = [], configChanged = false, excluded = new Set()) {
  const errors = []
  const warnings = []
  const pages = new Set(['/'])
  for (const file of files) {
    if (excluded.has(file) || !/\.mdx?$/.test(file)) continue
    const path = '/' + file.replace(/\.mdx?$/, '')
    pages.add(path)
    if (path.endsWith('/index')) pages.add(path.slice(0, -6) || '/')
  }
  const generated = generatedDirectories(config.navigation)
  const endpoints = localEndpoints(config, generated)
  const sources = new Set()
  const patterns = []
  for (const { source } of config.redirects ?? []) {
    const path = route(source)
    if (sources.has(path)) errors.push('Duplicate redirect source: ' + path)
    sources.add(path)
    if (/[:*]/.test(path)) patterns.push(path)
  }
  const redirected = path => sources.has(path) || patterns.some(pattern => matchRoute(pattern, path))

  function checkTarget(source, destination, findings = errors) {
    if (/^https?:\/\//i.test(destination)) return
    const target = route(destination)
    const rule = source + ' -> ' + destination
    if (redirected(target)) {
      findings.push('Redirect loop or chain, point directly to the final page: ' + rule)
      return
    }
    const params = target.match(/:\w+\*?/g) ?? []
    if (params.some(param => !source.split('/').includes(param))) {
      findings.push('Unbound destination parameter: ' + rule)
      return
    }
    if (pages.has(target)) return
    const wildcard = /[:*]/.test(target)
    if (wildcard) {
      // A broad locale fallback can overlap many existing aliases. Report
      // possible extra hops, but fail concrete chains in checkTarget above.
      const overlaps = []
      for (const next of sources) {
        const params = matchRoute(target, next)
        if (!params) continue
        const input = expand(source, params)
        if (input !== source && sources.has(input)) continue
        overlaps.push(input + ' -> ' + next)
      }
      if (overlaps.length) warnings.push('Possible redirect chains (' + overlaps.length + '): ' + overlaps.join('\n'))
    }
    for (const [dir, spec] of generated) {
      if (!target.startsWith(dir + '/')) continue
      if (!endpoints.has(spec) || wildcard) warnings.push('Check generated endpoint on preview: ' + rule)
      else if (!endpoints.get(spec).has(target)) {
        findings.push('Missing generated endpoint in ' + spec + ': ' + rule)
      }
      return
    }
    if (wildcard && [...pages].some(page => matchRoute(target, page))) return
    findings.push('Missing redirect destination in docs.json: ' + rule)
  }

  for (const { source, destination } of config.redirects ?? []) checkTarget(source, destination)

  // Preserve the existing warning-only policy for deletions without docs.json edits.
  for (const file of deleted) {
    const old = '/' + file.replace(/\.mdx?$/, '')
    if (excluded.has(file) || pages.has(old) || sources.has(old)) continue
    const findings = configChanged ? errors : warnings
    const pattern = patterns.find(path => matchRoute(path, old))
    if (pattern) {
      const rule = config.redirects.find(r => route(r.source) === pattern)
      checkTarget(old, expand(route(rule.destination), matchRoute(pattern, old)), findings)
      continue
    }
    const message = 'Missing redirect for removed page: ' + file
    findings.push(message)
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
  const deleted = diff ? git(...diff, '--no-renames', '--diff-filter=D', '--', '*.mdx', '*.md') : []
  // Include deleted paths when applying the same publication exclusions.
  const base = deleted.length ? git('merge-base', BASE_SHA, HEAD_SHA)[0].trim() : null
  const excluded = new Set(existsSync('.mintignore') ? git('ls-files', '-z', '-ci',
    '--exclude-from=.mintignore', ...(base ? ['--with-tree=' + base] : []), '--', '*.mdx', '*.md') : [])
  const changed = diff && git(...diff, '--', 'docs.json').length > 0
  const { errors, warnings } = validate(config, files, deleted, changed, excluded)
  console.log('Checked %d redirects and %d removed pages.', config.redirects?.length ?? 0, deleted.length)
  for (const message of warnings) console.warn(message)
  for (const message of errors) console.error(message)
  if (errors.length) process.exitCode = 1
}
