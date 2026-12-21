const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')

function load(fileName, imports = {}) {
  const { outputText, diagnostics } = ts.transpileModule(fs.readFileSync(fileName, 'utf8'), {
    fileName, reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  })
  assert.equal(diagnostics.length, 0)
  const out = {}
  Function('exports', 'require', outputText)(out, id => imports[id] ?? {})
  return out
}
const directory = load('features/storefront/lib/locationDirectory.ts')
const api = { hoursLines: () => [], zoneLabel: () => '' }
async function contacts(...phones) {
  const site = { practiceName: 'Practice', providers: [], locations: phones.map((phone, i) => ({ id: String(i), name: `Office ${i}`, phone })) }
  const imports = {
    'react/jsx-runtime': require('react/jsx-runtime'), 'next/link': { default: 'link' },
    '@/features/storefront/lib/locationDirectory': directory, '../lib/locationDirectory': directory,
    '@/features/storefront/lib/site': { loadSite: async () => site },
    '@/features/storefront/lib/api': api, '../lib/api': api,
    '@/features/keystone/context': { keystoneContext: { prisma: { membershipPlan: { findMany: async () => [] } } } },
    react: { useState: () => [true, () => {}], useRef: () => ({ current: null }), useEffect: () => {} },
  }
  const home = await load('app/(storefront)/page.tsx', imports).default()
  const footer = load('features/storefront/components/Footer.tsx', imports).Footer({ site })
  const menu = load('features/storefront/components/MobileMenu.tsx', imports).MobileMenu({ links: [], phone: phones[0] })
  function calls(node) {
    if (Array.isArray(node)) return node.flatMap(calls)
    if (!node?.props) return []
    if (node.type === 'a' && node.props.href.startsWith('tel:')) return [node.props.href]
    return calls(node.props.children)
  }
  return [calls(home), calls(footer), calls(menu)]
}

test('optional location phone never produces an empty call target or borrows a different office number', async () => {
  for (const empty of ['', '  ', '—', 'Call online']) {
    assert.deepEqual(await contacts(empty, '202-555-0102'), [['tel:2025550102'], [], []])
  }
})
test('office extension is distinct from the subscriber number across public links', async () => {
  const expected = 'tel:+12025550100;ext=007'
  for (const ext of ['ext. 007', 'x007', 'extension 007']) {
    assert.deepEqual(await contacts(`+1 (202) 555-0100 ${ext}`), [[expected, expected], [expected], [expected]])
  }
})
test('ordinary numbers preserve their own targets', async () => {
  const first = 'tel:2025550100'
  assert.deepEqual(await contacts('(202) 555-0100', '+1 202 555 0101'), [[first, first, 'tel:+12025550101'], [first], [first]])
})
