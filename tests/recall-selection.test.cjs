// Inspect the React identities and props produced by the page. No commands run.
const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const ts = require('typescript')

const fileName = 'features/platform/recall/screens/RecallPage.tsx'
const out = ts.transpileModule(readFileSync(fileName, 'utf8'), {
  fileName, reportDiagnostics: true,
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
})
assert.deepEqual(out.diagnostics, [])

function childrenOfType(node, type) {
  if (Array.isArray(node)) return node.flatMap(child => childrenOfType(child, type))
  if (!node?.props) return []
  return node.type === type ? [node] : childrenOfType(node.props.children, type)
}

async function render(rows) {
  const imports = {
    'react/jsx-runtime': require('react/jsx-runtime'),
    '../../lib/server': { q: async () => ({ patientRecalls: rows, recallTypes: [], locations: [] }) },
    '../../lib/format': { calendarDate: String, title: String },
    '../../components/ui': { Page: 'main', Section: 'section', Row: 'article', Stat: 'output', Meta: 'span', TitleLine: 'strong', Empty: 'p' },
    '../../components/ActionButton': { ActionButton: 'action-button' },
    '../../components/Phase6Actions': { CopyMessageButton: 'copy-button', DownloadButton: 'download-button' },
  }
  const mod = {}
  Function('exports', 'require', out.outputText)(mod, name => {
    assert.ok(Object.hasOwn(imports, name), name)
    return imports[name]
  })
  const page = await mod.default()
  return childrenOfType(page, 'article').map(row => ({
    id: row.key,
    prompt: childrenOfType(row, 'action-button')[0],
    copy: childrenOfType(row, 'copy-button')[0],
  }))
}

const a = { id: 'a', version: 1, status: 'due' }
const b = { id: 'b', version: 4, status: 'overdue' }

test('a newer version of the same row cannot reuse the open Turn off prompt', async () => {
  const [before] = await render([a])
  const [after] = await render([{ ...a, version: 2 }])
  assert.equal(after.id, before.id)
  assert.notEqual(after.prompt.key, before.prompt.key)
  assert.equal(after.prompt.props.op, 'setRecallDisabled')
  assert.deepEqual(after.prompt.props.vars, { recallId: 'a', expectedVersion: 2, disable: true })
  assert.equal(after.copy.key, before.copy.key)
  assert.deepEqual(after.copy.props.vars, { recallId: 'a' })
})

test('reordering or updating a different row preserves the current selection', async () => {
  const [before] = await render([a, b])
  const [other, same] = await render([{ ...b, version: 5 }, { ...a }])
  assert.deepEqual([other.id, same.id], ['b', 'a'])
  assert.equal(same.prompt.key, before.prompt.key)
  assert.deepEqual(same.prompt.props.vars, before.prompt.props.vars)
  assert.equal(other.prompt.props.vars.recallId, 'b')
})

test('a booked row loses its actions and a newly due row uses its current version', async () => {
  const [booked] = await render([{ ...a, status: 'scheduled', version: 2 }])
  assert.equal(booked.prompt, undefined)
  assert.equal(booked.copy, undefined)
  const [again] = await render([{ ...a, version: 3 }])
  assert.deepEqual(again.prompt.props.vars, { recallId: 'a', expectedVersion: 3, disable: true })
})
