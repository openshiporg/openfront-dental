// Run from the repository root: node --test tests/booking-calendar.test.cjs
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')

function compile(fileName) {
  const { outputText, diagnostics } = ts.transpileModule(fs.readFileSync(fileName, 'utf8'), {
    fileName, reportDiagnostics: true,
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  })
  assert.deepEqual(diagnostics, [])
  return Function('exports', 'require', 'Date', 'localStorage', outputText)
}
const time = {}
compile('features/keystone/lib/time.ts')(time, undefined, Date)
const component = compile('features/storefront/components/BookingPanel.tsx')

// Exercise only the public availability read and day buttons, never a hold or submit.
function calendar(zone, instant, dates) {
  let clock = Date.parse(instant), index, effects, buttons
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [clock])) }
    static now() { return clock }
  }
  const state = [], reads = []
  const location = { id: 'office', name: 'Office', timeZone: zone, onlineBooking: { visitTypes: [{ id: 'visit', name: 'Visit' }] } }
  const site = { slug: 'office', locations: [location], providers: [] }
  const changed = (i, deps) => !state[i] || deps.some((value, n) => !Object.is(state[i].deps[n], value))
  const hooks = {
    useState(initial) {
      const i = index++
      if (!(i in state)) state[i] = initial
      return [state[i], next => { state[i] = typeof next === 'function' ? next(state[i]) : next }]
    },
    useRef: current => hooks.useState({ current })[0],
    useMemo(make, deps) {
      const i = index++
      if (changed(i, deps)) state[i] = { deps, value: make() }
      return state[i].value
    },
    useEffect(run, deps) {
      const i = index++
      if (changed(i, deps)) effects.push(() => { state[i]?.cleanup?.(); state[i] = { deps, cleanup: run() } })
    },
  }
  const modules = {
    react: hooks, 'react/jsx-runtime': require('react/jsx-runtime'), 'next/link': { default: 'link' },
    'next/navigation': { useSearchParams: () => null }, '../../keystone/lib/time': time,
    '../lib/api': {
      dayLabel: date => `Day, ${date}`, timeLabel: value => value,
      gql(query, variables) {
        assert.match(query, /^query.*publicAvailability/)
        reads.push(variables)
        return Promise.resolve({ publicAvailability: { slots: dates.map(localDate => ({ localDate, startsAt: `${localDate}T16:00:00Z` })) } })
      },
    },
  }
  const exports = {}
  component(exports, id => modules[id], Clock, { getItem: () => null })
  function visit(node) {
    if (Array.isArray(node)) return node.forEach(visit)
    if (!node?.props) return
    if (node.props['aria-label'] === 'Day') buttons = node.props.children
    visit(node.props.children)
  }
  function render() {
    index = 0; effects = []; buttons = []
    visit(exports.BookingPanel({ site })); effects.forEach(run => run())
  }
  return {
    reads,
    async start() { render(); render(); await new Promise(resolve => setImmediate(resolve)); render() },
    labels: () => buttons.map(button => button.props.children[0].props.children),
    select(i) { buttons[i].props.onClick(); render() },
    selected: () => buttons.map(button => button.props['aria-pressed']),
    tick(at) { clock = Date.parse(at); render() },
    rezone(next) { location.timeZone = next; render() },
  }
}

for (const [zone, at, fromDate] of [
  ['America/Los_Angeles', '2027-01-01T01:00:00Z', '2026-12-31'],
  ['Pacific/Kiritimati', '2026-12-31T11:00:00Z', '2027-01-01'],
  ['America/New_York', '2028-03-01T03:30:00Z', '2028-02-29'],
  ['Asia/Kathmandu', '2027-01-01T18:15:00Z', '2027-01-02'],
  ['UTC', '2027-01-01T00:00:00Z', '2027-01-01'],
]) {
  test(`availability begins on ${fromDate} in ${zone}`, async () => {
    const p = calendar(zone, at, [fromDate]); await p.start()
    assert.deepEqual(p.reads, [{ slug: 'office', locationId: 'office', typeId: 'visit', fromDate }])
  })
}
for (const [at, dates] of [
  ['2027-03-14T04:30:00Z', ['2027-03-13', '2027-03-14', '2027-03-15']],
  ['2027-11-07T04:30:00Z', ['2027-11-07', '2027-11-08', '2027-11-09']],
]) {
  test(`Tomorrow uses the next New York calendar day at ${at}`, async () => {
    const p = calendar('America/New_York', at, dates); await p.start()
    assert.deepEqual(p.labels(), ['Day', 'Tomorrow', 'Day'])
    p.select(1); assert.deepEqual(p.selected(), [false, true, false]); assert.equal(p.reads.length, 1)
  })
}
test('a render after local midnight updates the label without moving the chosen day', async () => {
  const p = calendar('UTC', '2026-12-31T23:59:59Z', ['2027-01-01', '2027-01-02']); await p.start()
  assert.deepEqual(p.labels(), ['Tomorrow', 'Day']); p.select(1); p.tick('2027-01-01T00:00:00Z')
  assert.deepEqual(p.labels(), ['Day', 'Tomorrow']); assert.deepEqual(p.selected(), [false, true])
})
test('updated office zone refreshes the public date even with the same location ID', async () => {
  const p = calendar('UTC', '2027-01-01T01:00:00Z', []); await p.start(); p.rezone('America/Los_Angeles')
  assert.deepEqual(p.reads.map(r => r.fromDate), ['2027-01-01', '2026-12-31'])
})
