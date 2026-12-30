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
function finishCleanup(t){
  if(t.options('stow').length)t.click('stow');
  while(t.options('open-upkeep').length){t.click('open-upkeep');t.click('pay-upkeep');}
}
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
  for(let i=0;i<3;i++) {t.click('target',t.options('target').find(x=>x.startsWith('j')));t.click('move');}
  t.click('claim');assert.doesNotMatch(t.read(),/class="cubes"/);
  t.click('inspect');assert.match(t.read(),/Perfect books/);
  t.click('next');finishCleanup(t);assert.match(t.read(),/Settled/);assert.doesNotMatch(t.read(),/class="cubes"/);
  t.click('advance');assert.doesNotMatch(t.read(),/class="cubes"/);
});
test('a solo player can complete a game with the displayed controls',()=>{
  for(const count of [4,5]) {
    const t=build(); t.select('count',String(count));t.select('weeks','4');t.click('start');
    let steps=0;
    while(!t.read().includes('Final results')){
      assert.ok(steps++<200,'stuck: '+t.read().slice(0,900));
      const available=['open-books','open-purchase','seal','place','gap','buy','claim','bot','inspect','next','relocate','stow','open-upkeep','pay-upkeep','advance'].find(k=>t.options(k).length);
      if(available)t.click(available);
      else{
        const stop=t.options('target').find(x=>x.startsWith('b'))||t.options('target')[0];
        if(stop){t.click('target',stop);if(t.options('move').length)t.click('move');else t.click('pass-move');}
        else t.click('pass-move');
      }
    }
    assert.match(t.read(),/New game/);
    assert.equal(t.read().match(/Clean cash<\/span>/g).length,1);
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
    assert.deepEqual(t.options('cop'),['0']);t.click('clear-route');
    assert.doesNotMatch(t.read(),/road trail/);
    const shop=t.read().match(/title="[^"]* · 2 spaces[^"]*"[^>]*data-val="(b[0-9]+)"/)[1];
    t.click('target',shop);
    assert.equal(t.read().match(/class="road trail"/g).length,2);
    assert.match(t.read(),/Visit · Free/);
    assert.match(t.read(),/<small>Pass<\/small>/);
    t.click('move');
    assert.match(t.read(),/Player 1 · Cop 1 · Player 1’s junction → .* · visited/);
  }
});
test('a pass leaves the second cop available and a visitor can be joined by a guard',()=>{
  const t=build();t.click('mode','table');t.select('count','4');t.click('start');
  for(let i=0;i<4;i++){t.click('open-books');t.click('seal');}
  for(let i=0;i<4;i++)t.click('pass');
  for(let i=0;i<4;i++)t.click('pass-move');
  t.click('stow');
  for(let i=0;i<4;i++){
    t.click('open-upkeep');t.click('retain','0');t.click('retain','1');t.click('pay-upkeep');
  }
  t.click('advance');
  for(let i=0;i<4;i++){t.click('open-books');t.click('seal');}
  for(let i=0;i<4;i++)t.click('pass');
  t.click('cop','1');t.click('pass-move');assert.match(t.read(),/off-duty/);
  for(let i=0;i<3;i++)t.click('pass-move');
  assert.deepEqual(t.options('cop'),['0']);
  const shop=t.read().match(/title="[^"]* · Player 4 · 2 spaces[^"]*"[^>]*data-val="(b[0-9]+)"/)[1];
  t.click('target',shop);t.click('move');
  t.click('pass-move');
  t.click('target',shop);assert.match(t.read(),/block the pending audit/);t.click('move');t.click('pass-move');
  assert.match(t.read(),/Cleanup/);finishCleanup(t);assert.match(t.read(),/Settled/);
});
test('staying on your shop blocks a pending audit and the report marks it guarded',()=>{
  const t=build();t.click('mode','table');t.select('count','4');t.click('start');
  const books=()=>{
    for(let i=0;i<4;i++){t.click('open-books');t.click('seal');}
    for(let i=0;i<4;i++)t.click('pass');
  };
  books();
  const shop=t.options('target').filter(id=>id.startsWith('b'))[0];
  t.click('target',shop);t.click('move');
  for(let i=0;i<3;i++)t.click('pass-move');
  t.click('stow');t.click('open-upkeep');assert.match(t.read(),/Snitch: out for week 2/);
  t.click('retain','0');assert.doesNotMatch(t.read(),/Snitch: out for week 2/);
  t.click('pay-upkeep');
  for(let i=0;i<3;i++){t.click('open-upkeep');t.click('retain','0');t.click('pay-upkeep');}
  t.click('advance');books();
  t.click('target',shop);t.click('move');
  t.click('pass-move');t.click('pass-move');
  assert.match(t.read(),/Stay &amp; guard/);assert.match(t.read(),/Staying blocks the pending audit/);
  t.click('pass-move');
  assert.match(t.read(),/Cleanup/);finishCleanup(t);assert.match(t.read(),/Settled/);
  assert.match(t.read(),/guard-mark">Guarded/);assert.doesNotMatch(t.read(),/Business closed/);
});
test('purchase confirmation shows the price and remaining cash, and cancellation is free',()=>{
  const t=build();t.click('mode','table');t.select('count','4');t.click('start');
  for(let i=0;i<4;i++){t.click('open-books');t.click('seal');}
  assert.match(t.read(),/Open one business for \$12/);
  for(let k=0;k<2;k++){
    t.click('buy');assert.deepEqual(t.options('gap'),['0','3']);
    t.click('gap',k?'0':'3');t.click('place');t.click('open-purchase');
    assert.match(t.read(),/Clean cash after opening<\/span><strong>\$6/);
    assert.doesNotMatch(t.read(),/enough to put a cop on duty/);
    assert.match(t.read(),/Open · \$12/);
    if(k===0)t.click('cancel');else t.click('place');
  }
  for(let i=0;i<3;i++)t.click('pass');
  assert.doesNotMatch(t.read(),/Clean cash after opening/);
  const adjacent=t.options('target').filter(id=>id.startsWith('b')).slice(1,3);
  for(const id of adjacent){
    t.click('target',id);assert.match(t.read(),/Guard · Free/);
    assert.equal(t.read().match(/class="road trail"/g).length,1);
    t.click('clear-route');
  }
  t.click('target',adjacent[0]);t.click('move');
  for(let i=0;i<3;i++)t.click('pass-move');
  t.click('stow');t.click('open-upkeep');assert.match(t.read(),/Cash after payouts<\/span><strong>\$24/);
  t.click('retain','0');t.click('retain','1');assert.match(t.read(),/Pay \$12/);
  assert.match(t.read(),/Cash remaining<\/span><strong>\$12/);
  t.click('pay-upkeep');assert.doesNotMatch(t.read(),/Cash remaining/);
});
test('an audit previews all payouts, then reveals the correct fine or immediate closure',()=>{
  for(let n=0;n<3;n++){
    const t=build();t.click('mode','table');t.select('count','4');t.click('start');
    for(let i=0;i<4;i++){
      t.click('open-books');if(i===2)for(let j=n;j<3;j++)t.click('minus','0');
      t.click('seal');
    }
    for(let i=0;i<4;i++)t.click('pass');
    const shop=t.options('target').filter(id=>id.startsWith('b'))[4];
    t.click('target',shop);t.click('move');
    for(let i=0;i<3;i++)t.click('pass-move');
    t.click('claim');assert.doesNotMatch(t.read(),/class="cubes"/);
    assert.match(t.read(),/<td>2<\/td><td>\$3<\/td><td>\+\$6<\/td>/);
    t.click('inspect');assert.match(t.read(),new RegExp('aria-label="'+n+' white cubes"'));
    const location=new RegExp('data-loc="'+shop+'"');
    if(n===0){
      assert.match(t.read(),/Business closed/);assert.match(t.read(),location);
      assert.match(t.read(),/shop closed selected|shop selected closed/);
      assert.deepEqual(t.options('relocate'),[]);
    }else{
      assert.match(t.read(),/Business stays open/);assert.match(t.read(),location);
      assert.ok(t.read().includes('Fine paid to bank</span><strong>−$'+(n===1?9:3)));
    }
    assert.ok(t.read().includes('Auditor earns from bank</span><strong>'+['+$18','+$12','+$6'][n]));
    t.click('next');
    if(n===0){
      assert.match(t.read(),/Player 3, move Player 1’s Cop 1/);
      assert.match(t.read(),/Left · /);assert.match(t.read(),/Right · Player 3’s junction/);
      assert.equal(new Set(t.options('relocate')).size,2);
      assert.deepEqual(t.options('open-upkeep'),[]);
      assert.deepEqual(t.options('stow'),[]);t.click('relocate','j2');
    }
    const totals=[...t.read().matchAll(/class="take">\$(\d+)/g)].map(x=>Number(x[1]));
    assert.deepEqual(totals.slice(0,4),[6,6,[3,12,9][n],6]);
    assert.doesNotMatch(t.read(),/Net profit|Top deposit|Cash after payouts|Clean cash|class="cubes"/);
    assert.deepEqual(t.options('open-upkeep'),[]);
    finishCleanup(t);assert.match(t.read(),/Settled/);assert.doesNotMatch(t.read(),/class="cubes"/);
    if(n===0)assert.doesNotMatch(t.read(),location);
  }
});
test('each player chooses upkeep privately and an unpaid cop cannot move or guard',()=>{
  const t=build();t.click('mode','table');t.select('count','4');t.click('start');
  for(let i=0;i<4;i++){t.click('open-books');t.click('seal');}
  for(let i=0;i<4;i++)t.click('pass');
  for(let i=0;i<4;i++)t.click('pass-move');
  t.click('stow');
  assert.doesNotMatch(t.read(),/class="take"|Business earnings|Cash after payouts/);
  for(let i=0;i<4;i++){
    assert.doesNotMatch(t.read(),/Cash after payouts/);
    t.click('open-upkeep');assert.match(t.read(),/Cash after payouts<\/span><strong>\$24/);
    if(i===1){t.click('retain','1');assert.match(t.read(),/Pay \$6/);}
    t.click('pay-upkeep');
  }
  assert.match(t.read(),/Settled/);t.click('advance');
  for(let i=0;i<4;i++){t.click('open-books');t.click('seal');}
  for(let i=0;i<4;i++)t.click('pass');
  assert.deepEqual(t.options('cop'),['1']);
  assert.match(t.read(),/Cop 1 out for one week, Cop 2 \$9/);
  const shop=t.options('target').filter(x=>x.startsWith('b'))[2];
  t.click('target',shop);assert.match(t.read(),/Guard · Free/);t.click('move');
  assert.match(t.read(),/Cleanup/);
  t.click('stow');t.click('open-upkeep');
  assert.match(t.read(),/Hire · \$6/);assert.match(t.read(),/Keep · \$9/);
  t.click('retain','0');t.click('retain','1');assert.match(t.read(),/Pay \$15/);
});

test('every junction has a vertical pay ladder, including in the final week',()=>{
  for(const n of [4,5]){
    const t=build();t.click('mode','table');t.select('count',String(n));t.select('weeks','4');t.click('start');
    for(let week=1;week<=4;week++){
      for(let k=0;k<n;k++){t.click('open-books');t.click('seal');}
      assert.equal(t.read().match(/class="pay-track street-pay vertical"/g).length,n);
      assert.match(t.read(),/\$12<\/span>.*\$9<\/span>.*\$6<\/span>.*Out<\/span>/);
      if(week===4)assert.match(t.read(),/Final week · paid: Cop 1 \$12, Cop 2 out/);
      for(let k=0;k<n;k++)t.click('pass');
      for(let k=0;k<n;k++)t.click('pass-move');
      assert.match(t.read(),/Business earnings/);t.click('stow');
      if(week<4){
        for(let k=0;k<n;k++){t.click('open-upkeep');t.click('retain','0');t.click('pay-upkeep');}
        t.click('advance');
      }else{
        assert.deepEqual(t.options('open-upkeep'),[]);
        t.click('advance');
        assert.match(t.read(),/Final results/);
        assert.doesNotMatch(t.read(),/class="take"|Clean cash|\$\d+/);
        assert.equal(t.options('cash').length,n);
        t.click('cash','0');assert.match(t.read(),/Clean cash<\/span><strong>\$15/);
        t.click('hide');assert.doesNotMatch(t.read(),/Clean cash|\$\d+/);
      }
    }
  }
});

test('only the acting player can check their cash and the public screen hides it again',()=>{
  const t=build();t.click('mode','table');t.select('count','4');t.click('start');
  for(let i=0;i<4;i++){t.click('open-books');t.click('seal');}
  assert.deepEqual(t.options('cash'),['0']);t.click('cash');
  assert.match(t.read(),/Clean cash<\/span><strong>\$18/);assert.doesNotMatch(t.read(),/Main Street/);
  t.click('hide');assert.doesNotMatch(t.read(),/Clean cash/);
  t.click('buy');t.click('gap','0');t.click('place');t.click('open-purchase');t.click('place');
  assert.deepEqual(t.options('cash'),['1']);
  for(let i=0;i<3;i++)t.click('pass');
  t.click('cash');assert.match(t.read(),/Clean cash<\/span><strong>\$6/);t.click('hide');
  const shop=t.options('target').filter(id=>id.startsWith('b')).at(-1);
  t.click('target',shop);t.click('move');
  for(let i=0;i<3;i++)t.click('pass-move');
  assert.deepEqual(t.options('cash'),['3']);
  t.fields.offer.value='5';t.click('cash');t.click('hide');
  assert.match(t.read(),/id="offer"[^>]+value="5"/);
  t.click('claim');assert.deepEqual(t.options('cash'),['0']);
  t.click('walk');t.click('next');assert.deepEqual(t.options('cash'),[]);
  assert.doesNotMatch(t.read(),/Clean cash|Cash after payouts|Last week’s profit/);
  t.click('stow');t.click('open-upkeep');
  assert.match(t.read(),/Cash after payouts<\/span><strong>\$29/);
});
