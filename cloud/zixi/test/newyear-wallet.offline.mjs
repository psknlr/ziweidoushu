// Node 24, local SQLite and ephemeral test keys. No network or production configuration.
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import { generateKeyPairSync, sign, verify, createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import test from 'node:test';
const base = new URL('../src/', import.meta.url);
const hooks = registerHooks({
  resolve(spec, ctx, next) {
    if (/^\.\/(?:alipay|count-pack)\.js$/.test(spec)) return { shortCircuit: true, url: new URL(spec.replace(/\.js$/,'.ts'), base).href };
    return next(spec,ctx);
  },
  load(url,ctx,next) {
    if (!url.startsWith(base.href) || !url.endsWith('.ts')) return next(url,ctx);
    return { format:'module', shortCircuit:true, source:stripTypeScriptTypes(readFileSync(new URL(url),'utf8'), {mode:'transform'}) };
  },
});
const { ReadingWallet, readingConfig, publicReadingPay } = await import('../src/newyear-pay.ts');
const { packConfig } = await import('../src/count-pack.ts');
hooks.deregister();
const mockKey = () => generateKeyPairSync('rsa', { modulusLength:2048 });
const app = mockKey(), gateway = mockKey();
const user='usr_'+'u'.repeat(26);
const product=['c','b','d','a'].map(k=>'DIRECT_'+k.repeat(32));
const amounts=[1,3,5,20], prices=['9.90','19.90','29.90','99.90'];
const env = {
  ALIPAY_APP_ID:'123', ALIPAY_PRIVATE_KEY:app.privateKey.export({format:'pem',type:'pkcs8'}),
  ALIPAY_PUBLIC_KEY:gateway.publicKey.export({format:'pem',type:'spki'}),
  ZIXI_PAY_PRODUCT_ID:product[2], ZIXI_NY_INSPECT_PRODUCTS:[product[3],product[1],product[0]].join(','),
  ZIXI_PAY_MODE:'inspect', ZIXI_PAY_TIERS:'5:9.9', ZIXI_NY_PAY_MODE:'live',
  ZIXI_NY_SET_SHA256:createHash('sha256').update(product.join(',')).digest('hex'),
};
async function setup(t, mode='live') {
  const db=new DatabaseSync(':memory:'); t.after(()=>db.close());
  const sql={exec(s,...params){ const rows=db.prepare(s).all(...params);return {toArray:()=>rows}; }};
  const configs=await readingConfig({...env,ZIXI_NY_PAY_MODE:mode});
  const log=[], balance=[0,0,0,0], settings={};
  const create=()=>new ReadingWallet(sql,configs,async()=>{});
  let wallet=create();
  const original=globalThis.fetch; t.after(()=>{globalThis.fetch=original;});
  globalThis.fetch=async(address,init)=>{
    assert.equal(address,'https://openapi.alipay.com/gateway.do');
    const params=new URLSearchParams(init.body), signature=params.get('sign');params.delete('sign');
    const canonical=Array.from(params,([k,v])=>k+'='+v).sort().join('&');
    assert(verify('RSA-SHA256',Buffer.from(canonical),app.publicKey,Buffer.from(signature,'base64')));
    const method=params.get('method'),data=JSON.parse(params.get('biz_content')),i=product.indexOf(data.out_product_id);
    assert(i>=0);assert(method.startsWith('alipay.aipay.nowpaydirect.'));
    const action=method.slice('alipay.aipay.nowpaydirect.'.length);
    assert.equal(data.external_buyer_id,action==='charge.query'?undefined:user);
    log.push({action,i,data});
    if (settings.transient===action) { settings.transient=''; throw new Error('temporary'); }
    let body={code:'10000'};
    if(action==='charge.query'){
      const sku={sku_id:'test-'+i,display_name:'example',quota_amount:amounts[i],price:prices[i],...settings.sku};
      Object.assign(body,{capability_status:'ENABLED',billing_mode:'QUANTITY',quota_unit:'COUNT',
        charging_options:[sku],management_url:'never-echo',...settings.catalog});
    }else if(action==='quota.query'){
      Object.assign(body,{quota_unit:'COUNT',remaining:balance[i],total:balance[i],used:0,as_of_time:'2026-12-31 12:00:00'});
    }else if(action==='purchase.create'){
      assert.equal(data.sku_id,'test-'+i);
      assert.equal(data.callback_url,'https://zixi.impf.ai/?view=you&ny_pay=return');
      Object.assign(body,{purchase_url:'alipays://platformapi/startapp?appId=1',purchase_qr_code:'https://mobilecodec.alipay.com/sample',expire_time:'2099-12-31 12:00:00',...settings.links});
    }else if(action==='quota.verify'){
      assert.equal(data.amount,1);balance[i]--;if(settings.lost)throw new Error('timeout');
      Object.assign(body,{quota_unit:'COUNT',consume_status:'SUCCEEDED',consumed:1,remaining:balance[i]});
    }else if(action==='quota.refresh'){
      Object.assign(body,{quota_unit:'COUNT',consume_status:settings.pending?'PROCESSING':'SUCCEEDED',consumed:1,remaining:balance[i]});
    }else throw new Error('unexpected');
    const sig=sign('RSA-SHA256',Buffer.from(JSON.stringify(body)),gateway.privateKey).toString('base64');
    return Response.json({[method.replaceAll('.','_')+'_response']:body,sign:settings.bad===action?'bad':sig});
  };
  const store={fetch:async r=>{const b=await r.json();return wallet.handle(b.user,b.intent);}};
  const api=(body,origin='https://zixi.impf.ai')=>publicReadingPay(new Request('https://zixi.impf.ai/api/pay/newyear/'+(body?'purchase':'status'),{
    method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,
  }),store,user,mode==='live');
  return {api,settings,balance,calls:a=>log.filter(e=>e.action===a),restart:()=>{wallet=create();},use:id=>wallet.consume(user,id)};
}
test('the complete encrypted set must be pinned and cannot double as the TaoChronos wallet',async()=>{
  assert.equal((await readingConfig(env)).length,4);
  for(const delta of [{ZIXI_NY_PAY_MODE:'inspect'},{ZIXI_NY_SET_SHA256:''},{ZIXI_PAY_PRODUCT_ID:product[0]},
    {ZIXI_NY_INSPECT_PRODUCTS:env.ZIXI_NY_INSPECT_PRODUCTS.split(',').reverse().join(',')},{ZIXI_PAY_MODE:'live'}]){
    assert.equal(await readingConfig({...env,...delta}),null);
  }
  assert.equal(packConfig({...env,ZIXI_PAY_MODE:'live'}),null);
});
test('four signed checkout requests use server-selected tier, buyer and callback. Links are not credits',async t=>{
  const s=await setup(t);const summary=await (await s.api()).json();
  assert.deepEqual(summary.options.map(o=>[o.amount,Number(o.price)]),amounts.map((n,i)=>[n,Number(prices[i])]));
  assert(!/DIRECT_|usr_|test-|never-echo/.test(JSON.stringify(summary)));
  for(const amount of amounts)assert.equal((await s.api({amount,requestId:crypto.randomUUID()})).status,200);
  assert.deepEqual(s.calls('purchase.create').map(c=>c.i),[0,1,2,3]);
  assert.equal((await (await s.api()).json()).remaining,0);
  assert.equal(await s.use(crypto.randomUUID()),'failed');
  assert.equal(s.calls('quota.verify').length,0);
});
test('one transient link error retries the same journal entry after just one catalogue read',async t=>{
  const s=await setup(t);
  s.settings.transient='purchase.create';
  const order=await s.api({amount:5,requestId:crypto.randomUUID()});
  assert.equal(order.status,200);
  assert.equal(s.calls('charge.query').length,1);
  const tries=s.calls('purchase.create');
  assert.equal(tries.length,2);
  assert.deepEqual(tries[0].data,tries[1].data);
  assert.equal(s.calls('quota.verify').length,0);
});
test('concurrent refreshes share a live read and recover one network failure without caching balances',async t=>{
  const s=await setup(t);
  s.settings.transient='quota.query';
  const results=await Promise.all([s.api(),s.api()]);
  for (const r of results) assert.equal((await r.json()).options.length,4);
  assert.equal(s.calls('quota.query').length,5);
  assert.equal(s.calls('charge.query').length,4);
  s.balance[2]=5;
  assert.equal((await (await s.api()).json()).remaining,5);
  assert.equal(s.calls('quota.query').length,9);
  assert.equal(s.calls('charge.query').length,4);
});
test('duplicate purchase keeps the same request number; reusing its ID for another tier fails',async t=>{
  const s=await setup(t); const input={amount:3,requestId:crypto.randomUUID()};
  const rs=await Promise.all([s.api(input),s.api(input)]);assert(rs.every(r=>r.status===200));
  assert.equal(s.calls('purchase.create').length,1);
  s.restart();assert.equal((await s.api(input)).status,200);
  assert.equal((await s.api({...input,amount:1})).status,409);
  assert.equal(new Set(s.calls('purchase.create').map(x=>x.data.out_request_no)).size,1);
});
test('rejected origin, injected buyer, unknown amount, drift, unsigned status and untrusted link',async t=>{
  const s=await setup(t), input={amount:1,requestId:crypto.randomUUID()};
  assert.equal((await s.api(input,'https://other.invalid')).status,403);
  for(const delta of [{amount:9},{price:0},{skuId:'abc'},{externalBuyerId:user}])assert.equal((await s.api({...input,...delta})).status,400);
  for(const sku of [{price:'0.99'},{quota_amount:2}]){s.settings.sku=sku;assert.equal((await s.api(input)).status,409);}
  s.settings.sku={};s.settings.bad='charge.query';assert.equal((await s.api(input)).status,503);
  assert.equal(s.calls('purchase.create').length,0);
  s.settings.bad='quota.query';assert.equal((await s.api()).status,503);
  s.settings.bad='';s.settings.links={purchase_url:'https://alipay.com.other.invalid/purchase'};
  assert.equal((await s.api(input)).status,503);
});
test('lost verification response: even after restart use the same request and product until confirmed',async t=>{
  const s=await setup(t),id=crypto.randomUUID(); s.balance[1]=1;s.balance[3]=20;s.settings.lost=true;
  assert.deepEqual(await Promise.all([s.use(id),s.use(id)]),['pending','pending']);
  s.restart(); s.settings.pending=true; assert.equal(await s.use(id),'pending');
  s.settings.pending=false;assert.equal(await s.use(id),'ok');assert.equal(await s.use(id),'ok');
  assert.equal(s.calls('quota.verify').length,1);assert.equal(s.calls('quota.refresh').length,2);
  const orig=s.calls('quota.verify')[0];
  for(const call of s.calls('quota.refresh')){assert.equal(call.i,orig.i);assert.equal(call.data.out_request_no,orig.data.out_request_no);}
  assert.deepEqual(s.balance,[0,0,0,20]);
});
test('drain refuses new purchases but existing balances are usable',async t=>{
  const s=await setup(t,'drain');s.balance[2]=5;
  assert.equal((await s.api({amount:5,requestId:crypto.randomUUID()})).status,404);
  assert.deepEqual(await (await s.api()).json(),{sale:false,total:5,remaining:5,options:[]});
  assert.equal(await s.use(crypto.randomUUID()),'ok');assert.equal(s.balance[2],4);
});
