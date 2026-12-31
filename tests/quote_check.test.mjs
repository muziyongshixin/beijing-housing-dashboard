import {test} from 'node:test'
import assert from 'node:assert/strict'
import {level,bedrooms,evaluate,defaultInput} from '../static/explorer/quote-check.mjs'

const row=(unit,i=0,over={})=>({unit_price:unit,sale_price:unit/100,listing_price:550,
  sale_date:'2025-0'+(i+1)+'-05',layout:'2室1厅',floor:'高楼层 (共6层)',area:100,...over})
const sales=[40000,45000,50000,55000,60000].map((p,i)=>row(p,i))
const input={area:100,rooms:2,ask:570,bid:513,extra:35,tol:15}
test('single-home quote uses the unit-price distribution and counts actual concessions',()=>{
  const q=evaluate(sales,input)
  assert.deepEqual(q.range,[450,550])
  assert.equal(q.mid,50000)
  assert.equal(q.n,5)
  assert.equal(q.saving,57)
  assert.equal(q.offers[0].diff,70)
  assert.equal(q.offers[1].subtotal,548)
  assert.equal(q.offers[1].lower,3)
  assert.equal(q.negotiation.reached,2)
  assert.equal(q.negotiation.n,5)
  assert.ok(Math.abs(q.negotiation.want-10)<1e-8)
  assert.deepEqual(q.sensitivity,[47500,52500])
  assert.equal(q.samples[0].unit_price,60000)
  assert.equal(sales[0].unit_price,40000)
})
test('top, high, ground and unknown never merge. Bedrooms, area tolerance and amounts are respected',()=>{
  assert.equal(level('高楼层 (共7层)'),'高')
  assert.equal(level('顶层'),'顶')
  assert.equal(level('底层 共六层'),'底')
  assert.equal(level('七层'),'')
  assert.equal(bedrooms('二室一厅'),2)
  assert.equal(bedrooms('5室2厅'),4)
  const q=evaluate([...sales,row(51000,2,{floor:'顶层'}),row(51000,2,{layout:'3室'}),
     row(51000,3,{floor:'地下室'}),row(51000,3,{sale_price:100}),row(51000,3,{floor:''})],{...input,level:'顶'})
  assert.equal(q.n,1)
  assert.equal(q.roomN,7)
  assert.equal(q.unknown,1)
  assert.equal(q.excluded,2)
  assert.equal(q.range,null)
  assert.equal(q.offers[0].pct,null)
  assert.equal(q.negotiation,undefined)
  assert.equal(evaluate(sales,{...input,area:89,tol:10}).n,0)
  assert.equal(evaluate(sales,{...input,area:89,tol:15}).n,5)
  assert.equal(evaluate(sales,{...input,area:100,tol:15,ask:Infinity}),null)
  assert.equal(evaluate(sales,{...input,area:NaN}),null)
  assert.equal(evaluate(sales,{...input,ask:0}),null)
  assert.equal(evaluate(sales,{...input,extra:-5}),null)
})
test('thin, stale-looking or concentrated support does not become an implied asking-price target',()=>{
  const one=sales.map(x=>({...x,sale_date:'2025-01-01'}))
  assert.equal(evaluate(one,input).range,null)
  assert.equal(evaluate(sales.slice(0,4),input).range,null)
  assert.equal(evaluate(sales,{...input,level:'顶'}).samples.length,0)
  assert.equal(evaluate(sales.map(x=>({...x,listing_price:null})),input).negotiation,undefined)
  assert.equal(evaluate(sales,{area:100,rooms:2}).offers.length,0)
  assert.deepEqual(defaultInput(sales,{rooms:1,area:60},'2室1厅','90,120'),
    {area:100,rooms:2,level:'',tol:15})
})
