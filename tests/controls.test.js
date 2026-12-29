const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const build=()=> {
  const files=['game.js','bots.js','ui.js'];
  const view={innerHTML:''},handlers={},db={};
  const fields={app:view,offer:{value:'0'}};
  const document={getElementById:id=>fields[id], addEventListener:(n,cb)=>handlers[n]=cb};
  const win={scrollTo(){}};
  const localStorage={getItem:k=>db[k]||null,setItem:(k,v)=>db[k]=v,removeItem:k=>delete db[k]};
  const ctx=vm.createContext({window:win,document,localStorage});
  vm.runInContext(files.map(f=>fs.readFileSync(f,'utf8')).join('\n'),ctx);
  function read(){return view.innerHTML;}
  function options(name) {
    const matches=[...read().matchAll(/<button\b([^>]*)>/g)];
    return matches.map(t=>t[1]).filter(attr=>attr.includes('data-act="'+name+'"')&&!attr.includes('disabled'))
      .map(attr=>attr.match(/data-val="([^"]*)"/)[1]);
  }
  function click(name,val=options(name)[0]){
    assert.ok(options(name).includes(val),'Missing '+name+' '+val+' in '+read().slice(0,600));
    handlers.click({target:{closest:()=>({dataset:{act:name,val}})}});
    assert.doesNotMatch(read(),/role="alert"/);
  }
  function select(id,value){handlers.change({target:{id,value}})}
  function field(name,value){handlers.input({target:{dataset:{name},value}})}
  return {read,options,click,select,field,fields};
};
test('pass-and-play keeps the books behind the handoff and reveals only the audit',()=>{
  const t=build();
  t.click('mode','table');t.select('count','4');t.field(0,'<A&B>');t.click('start');
  assert.doesNotMatch(t.read(),/class="cubes"/);
  assert.match(t.read(),/&lt;A&amp;B&gt;/);
  for(let i=0;i<4;i++){
    t.click('open-books');assert.match(t.read(),/class="cubes"/);
    t.click('seal');assert.doesNotMatch(t.read(),/class="cubes"/);
  }
  for(let i=0;i<4;i++)t.click('pass');
  assert.doesNotMatch(t.read(),/class="cubes"/);
  t.click('target',t.options('target').filter(id=>id.startsWith('b')).at(-1));t.click('move');
  for(let i=0;i<7;i++) {t.click('target',t.options('target').find(x=>x.startsWith('j')));t.click('move');}
  t.click('claim');assert.doesNotMatch(t.read(),/class="cubes"/);
  t.click('inspect');assert.match(t.read(),/Perfect books/);
  t.click('next');assert.match(t.read(),/Bank report/);assert.doesNotMatch(t.read(),/class="cubes"/);
  t.click('advance');assert.doesNotMatch(t.read(),/class="cubes"/);
});
test('a solo player can complete a game with the displayed controls',()=>{
  for(const count of [4,5]) {
    const t=build(); t.select('count',String(count));t.select('weeks','4');t.click('start');
    let steps=0;
    while(!t.read().includes('Final balances')){
      assert.ok(steps++<200,'stuck: '+t.read().slice(0,900));
      const available=['open-books','open-purchase','seal','place','gap','buy','claim','bot','inspect','next','advance','recall'].find(k=>t.options(k).length);
      if(available)t.click(available);
      else{
        const stop=t.options('target').find(x=>x.startsWith('b'))||t.options('target')[0];
        t.click('target',stop);t.click('move');
      }
    }
    assert.match(t.read(),/New game/);
  }
});
