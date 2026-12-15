const fs=require("fs"), ts=require("typescript"), assert=require("node:assert/strict")
const compile=(file,mocks={})=>{let exports={};new Function("require","exports",ts.transpile(fs.readFileSync(file,'utf8'),{module:1,target:9,jsx:4}))(n=>n in mocks?mocks[n]:require(n),exports);return exports}
let vals=new Map(),saved=[],effects=[]
global.localStorage={getItem:k=>vals.get(k),setItem:(k,v)=>vals.set(k,v),removeItem:k=>vals.delete(k)}
global.window={addEventListener(){},removeEventListener(){}}
const cb=compile("components/privacy-controls.tsx",{"react":{useState:v=>[v,x=>saved.push(x)],useEffect:f=>effects.push(f)},"next/navigation":{usePathname:()=>"/cookies"}})
let section=cb.PrivacyControls().props.children.at(-1)
let buttons=section.props.children[1].props.children
assert.equal(cb.preferencesAllowed(),false);buttons[1].props.onClick();assert.equal(cb.preferencesAllowed(),true)
vals.set(cb.positionKey,'{}');buttons[0].props.onClick();assert.equal(cb.preferencesAllowed(),false);assert.equal(vals.has(cb.positionKey),false)
console.log('PASS no implicit preference, opt-in and opt-out, stored coordinates removed')
let optout=false
const client={from:()=>({select:()=>({eq:()=>({maybeSingle:()=>({data:optout,error:null})})}),insert:()=>{optout=true;return {error:null}}})}
const mocks={"server-only":{},"@/lib/community-access":{createCommunityAdminClient:()=>client}}
const promo=compile('lib/promotion.ts',mocks)
const routes=compile('app/unsubscribe/route.ts',{...mocks,'@/lib/promotion':promo})
;(async()=>{
delete process.env.CONVERGE_UNSUBSCRIBE_SECRET;const id="00000000-0000-4000-8000-000000000001"
assert.equal(await promo.promotionFooter(id,true),null)
process.env.CONVERGE_UNSUBSCRIBE_SECRET=require('crypto').randomBytes(32).toString('hex')
assert.equal(await promo.promotionFooter(id,false),null)
const message=await promo.promotionFooter(id,true),url=message.text.split(' ').at(-1)
assert.equal(routes.GET(new Request(url)).status,200);assert.equal(optout,false)
assert.equal((await routes.POST(new Request(url+'x'))).status,400)
assert.equal((await routes.POST(new Request(url))).status,200)
assert.equal(await promo.promotionFooter(id,true),null)
console.log('PASS no key, no opt-in, safe GET, tampered link, one-click POST and subsequent suppression')
})()
let count=0,missing=0;for(let dir of ['app','components'])for(let f of fs.readdirSync(dir,{recursive:true}).filter(f=>f.endsWith('.tsx'))){
let src=ts.createSourceFile(f,fs.readFileSync(dir+'/'+f,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
function walk(n){if((ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n))&&['Image','img'].includes(n.tagName.getText(src))){count++;if(!n.attributes.properties.some(a=>a.name?.getText(src)==='alt')){missing++;console.log('missing',f)}}ts.forEachChild(n,walk)}walk(src)}
console.log('images',count,'missing alt',missing)

assert.equal(missing,0)
