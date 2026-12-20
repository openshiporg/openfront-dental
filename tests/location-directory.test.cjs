// node --test tests/location-directory.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const jsx = (type, props) => ({type, props})
const text = n => Array.isArray(n) ? n.map(text).join('') : n?.props ? text(n.props.children) : String(n ?? '')
const nodes = n => Array.isArray(n) ? n.flatMap(nodes) : n?.props ? [n,...nodes(n.props.children)] : []
function compile(fileName, source, ports = {}) {
  const result = ts.transpileModule(source, {fileName, reportDiagnostics:true, compilerOptions:{
    target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX,
  }})
  assert.deepEqual(result.diagnostics, [])
  const out = {}
  Function('exports','require',result.outputText)(out, name => {
    assert.ok(Object.hasOwn(ports,name), name)
    return ports[name]
  })
  return out
}
const read = file => fs.readFileSync(file,'utf8')
const lib = 'features/storefront/lib/'
const ports = {'react/jsx-runtime':{jsx,jsxs:jsx,Fragment:'fragment'}, './StoreLogoMark':{}}
for (const name of ['api','locationDirectory']) {
  const file = lib + name + '.ts'
  if (!fs.existsSync(file)) continue
  const moduleExports = compile(file, read(file))
  ports['@/' + lib + name] = ports['../lib/' + name] = moduleExports
}
// Only the public location section, without executing the page's server reads.
const page = 'app/(storefront)/page.tsx'
const source = read(page)
const helpers = source.split('\n').filter(line => line.startsWith('const mapUrl =') || line.startsWith('import ') && line.includes('/storefront/lib/')).join('\n')
const start = source.indexOf('<section id="locations"')
const end = source.indexOf('</section>', start)
assert.ok(start > 0 && end > start)
const {Directory} = compile(page, helpers + '\nconst h2 = ""; export function Directory({site}) { return (' + source.slice(start,end+10) + ') }', ports)
const footer = 'features/storefront/components/Footer.tsx'
const {Footer} = compile(footer,read(footer),ports)
for (const view of [Directory,Footer]) {
  function links(...addresses) {
    const locations = addresses.map((address,id) => ({id:String(id),name:'A & B #1',address,phone:'',timeZone:'UTC'}))
    return nodes(view({site:{practiceName:'Practice',locations}})).filter(n=>n.type==='a' && n.props.target==='_blank').map(n=>{
      const url = new URL(n.props.href)
      assert.equal(url.origin + url.pathname,'https://www.google.com/maps/search/')
      assert.deepEqual([...url.searchParams.keys()],['api','query'])
      assert.equal(url.searchParams.get('api'),'1')
      return {address:text(n.props.children[1]),query:url.searchParams.get('query')}
    })
  }
  test(view.name + ': same street in two postal areas has distinct destinations',()=>{
    const [a,b] = links({line1:'10 Main',state:'MA',postal:'02108'},{line1:'10 Main',state:'MA',postal:'01103'})
    assert.notEqual(a.query,b.query)
    assert.equal(a.query,'A & B #1 10 Main, MA 02108')
    assert.equal(b.address,'10 Main, MA 01103')
  })
  for (const [label,input,address] of [
    ['postal only',{postal:'01234'},'01234'],
    ['city only',{city:'Portland'},'Portland'],
    ['blank city',{line1:' 10 Main ',city:' ',state:' ME ',postal:'04101'},'10 Main, ME 04101'],
    ['complete address',{line1:'10 Main',line2:'Suite #2',city:'Miami',state:'FL',postal:'33101'},'10 Main, Suite #2, Miami, FL 33101'],
    ['reserved characters',{line1:'A & B + C',line2:'Étage #3'},'A & B + C, Étage #3'],
  ]) test(view.name + ': ' + label,()=>{
    assert.deepEqual(links(input),[{address,query:'A & B #1 ' + address}])
  })
}
