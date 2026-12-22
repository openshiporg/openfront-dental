// Exercise the actual button call sites and server request builder. Never execute a mutation.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const { buildSchema, parse, validate, getVariableValues } = require('graphql')
const read = file => fs.readFileSync(file, 'utf8')
const platform = 'features/platform/'
const signatures = read('schema.graphql').split('\n').filter(line =>
  /^  (reviewBookingRequest|advanceLabCase|completeComplianceTask|advanceIncident|correctLedgerNote|resolveDenial|cancelAppointment|markBroken)\(/.test(line))
const schema = buildSchema('scalar JSON\ntype Query { unused: Boolean }\ntype Mutation {\n' + signatures.join('\n') + '\n}')
function load(fileName, imports) {
  const out = ts.transpileModule(read(fileName), { fileName, reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } })
  assert.deepEqual(out.diagnostics, [])
  const exports = {}
  Function('exports', 'require', out.outputText)(exports, key => {
    assert.ok(Object.hasOwn(imports, key), key)
    return imports[key]
  })
  return exports
}
const args = load('features/keystone/mutations/phase2Args.ts', {})
const row = { id: 'target', version: 7 }
function propsAt(file, op, index, to) {
  const src = read(platform + file + '.tsx')
  const ast = ts.createSourceFile('page.tsx', src, ts.ScriptTarget.Latest, true)
  const matches = []
  function visit(node) {
    if (ts.isJsxOpeningElement(node) && node.tagName.getText() === 'ActionButton' && node.getText().includes('op="' + op + '"')) matches.push(node)
    ts.forEachChild(node, visit)
  }
  visit(ast)
  const scope = { r: row, t: row, c: row, e: row, n: { ...row, to }, i: row, to, paths: [], PATHS: [], v: { appointmentId: row.id, expectedVersion: row.version } }
  return Object.fromEntries(matches[index].attributes.properties.map(attr => {
    const init = attr.initializer
    return [attr.name.text, ts.isStringLiteral(init) ? init.text : Function(...Object.keys(scope), 'return (' + init.expression.getText() + ')')(...Object.values(scope))]
  }))
}
const booking = 'schedule/screens/BookingRequestsPage'
const lab = 'labs/screens/LabsPage'
const compliance = 'compliance/screens/CompliancePage'
const drawer = 'schedule/components/AppointmentDrawer'
for (const [file, op, index, field, to] of [
  [booking, 'reviewBookingRequest', 1, 'note'],
  [lab, 'advanceLabCase', 1, 'note', 'cancelled'],
  [lab, 'advanceLabCase', 0, 'note', 'remake_requested'],
  ['claims/screens/ClaimPage', 'resolveDenial', 0, 'note'],
  ['ledger/screens/PatientLedgerPage', 'correctLedgerNote', 0, 'text'],
  [compliance, 'completeComplianceTask', 0, 'note'],
  [compliance, 'completeComplianceTask', 1, 'note'],
  [compliance, 'advanceIncident', 0, 'riskAssessment', 'notifiable'],
  [compliance, 'advanceIncident', 0, 'riskAssessment', 'not_notifiable'],
  [compliance, 'advanceIncident', 0, 'notifiedOn', 'notified'],
  [drawer, 'cancelAppointment', 0, 'reason'],
  [drawer, 'markBroken', 0, 'reason'],
  [booking, 'reviewBookingRequest', 0],
  [lab, 'advanceLabCase', 0, undefined, 'received'],
  [compliance, 'advanceIncident', 0, undefined, 'closed'],
]) test([op, index, to, field || 'unprompted'].join(' '), async () => {
  const props = propsAt(file, op, index, to)
  const requests = []
  const commands = load(platform + 'actions/commands.ts', {
    'next/cache': {}, '@/features/keystone/mutations/phase2Args': args,
    '@/features/dashboard/lib/keystoneClient': { keystoneClient: async (query, variables) => {
      requests.push({ query, variables })
      return { success: false, error: 'stop before execution' }
    } },
  })
  const jsx = (type, props) => ({ type, props })
  const answer = field === 'notifiedOn' ? '2026-02-28' : '  typed answer  '
  let pending
  const { ActionButton } = load(platform + 'components/ActionButton.tsx', {
    react: { useTransition: () => [false, fn => { pending = fn() }], useState: x => [typeof x === 'string' ? answer : x, () => {}], useRef: current => ({ current }) },
    'react/jsx-runtime': { jsx, jsxs: jsx }, 'next/navigation': { useRouter: () => ({}) },
    '@/lib/utils': { cn: () => '' }, '../actions/commands': commands, '@/components/ui/alert-dialog': {},
  })
  const nodes = []
  function walk(el) {
    if (Array.isArray(el)) return el.forEach(walk)
    if (el?.props) { nodes.push(el); walk(el.props.children) }
  }
  walk(ActionButton(props))
  assert.equal(Boolean(props.ask), Boolean(field), 'prompt presence')
  if (field === 'notifiedOn') assert.ok(nodes.some(n => n.type === 'input' && n.props.type === 'date' && n.props.required))
  const submit = () => field ? nodes.find(n => n.type === 'form').props.onSubmit({ preventDefault() {}, stopPropagation() {} }) : nodes.find(n => n.type === 'button').props.onClick()
  submit(); await pending
  submit(); await pending
  assert.equal(requests.length, 2)
  assert.deepEqual(requests[0], requests[1], 'retry must keep the same intent and key')
  const { query, variables } = requests[0]
  const doc = parse(query)
  assert.deepEqual(validate(schema, doc).map(e => e.message), [])
  assert.ok(getVariableValues(schema, doc.definitions[0].variableDefinitions, variables).coerced)
  assert.ok(variables.idempotencyKey.startsWith(op + ':'))
  assert.deepEqual(variables, { ...props.vars, ...(field ? { [field]: answer.trim() } : {}), idempotencyKey: variables.idempotencyKey })
})
