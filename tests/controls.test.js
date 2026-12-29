const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const build=()=> {
  const files=['game.js','bots.js','board.js','ui.js'];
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
test('the lobby, game header and cache versions identify the same build',()=>{
  const t=build();
  const version=t.read().match(/class="build-number">Build (\d+)</)[1];
  const assets=[...fs.readFileSync('index.html','utf8').matchAll(/(?:href|src)="([^"]+\.(?:css|js)[^"]*)"/g)];
  assert.ok(assets.length>0);
  for(const [,url] of assets) assert.ok(url.endsWith('?v='+version),url);
  t.click('start');
  assert.ok(t.read().includes('class="build-number">Build '+version+'<'));
});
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
      const available=['open-books','open-purchase','seal','place','gap','buy','claim','bot','inspect','next','advance'].find(k=>t.options(k).length);
      if(available)t.click(available);
      else{
        const stop=t.options('target').find(x=>x.startsWith('b'))||t.options('target')[0];
        if(stop){t.click('target',stop);t.click('move');}
        else t.click('pass-move');
      }
    }
    assert.match(t.read(),/New game/);
  }
});
test('the board previews a route without moving a cop before confirmation',()=>{
  for(const n of [4,5]){
    const t=build();
    t.click('mode','table');t.select('count',String(n));t.click('start');
    for(let i=0;i<n;i++){t.click('open-books');t.click('seal');}
    for(let i=0;i<n;i++) t.click('pass');
    assert.equal(t.read().match(/class="road shortcut"/g).length,n===4?2:5);
    t.click('target','j2');
    assert.equal(t.read().match(/class="road trail"/g).length,1);
    assert.match(t.read(),/Wait · Free/);
    t.click('clear-route');
    assert.doesNotMatch(t.read(),/road trail/);
    t.click('target','j0');
    assert.match(t.read(),/Stay · Free/);
    t.click('cop','1');
    assert.doesNotMatch(t.read(),/road trail/);
    const shop=t.read().match(/title="[^"]* · 2 spaces[^"]*"[^>]*data-val="(b[0-9]+)"/)[1];
    t.click('target',shop);
    assert.equal(t.read().match(/class="road trail"/g).length,2);
    assert.match(t.read(),/Visit · \$9/);
    assert.match(t.read(),/<small>Pass<\/small>/);
    t.click('move');
    assert.match(t.read(),/Player 1 · Cop 2 · Player 1’s junction → .* · visited/);
  }
});
test('a pass leaves the second cop available and a visitor can be joined by a guard',()=>{
  const t=build();t.click('mode','table');t.select('count','4');t.click('start');
  for(let i=0;i<4;i++){t.click('open-books');t.click('seal');}
  for(let i=0;i<4;i++)t.click('pass');
  t.click('cop','1');t.click('pass-move');assert.match(t.read(),/off-duty/);
  for(let i=0;i<3;i++)t.click('pass-move');
  assert.deepEqual(t.options('cop'),['0']);
  const shop=t.options('target').filter(id=>id.startsWith('b')).at(-1);
  t.click('target',shop);t.click('move');
  for(let i=0;i<2;i++)t.click('pass-move');
  t.click('target',shop);assert.match(t.read(),/block the pending audit/);t.click('move');
  assert.match(t.read(),/guard-mark/);assert.match(t.read(),/Bank report/);
});
