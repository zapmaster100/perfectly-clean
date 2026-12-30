const test=require('node:test');
const assert=require('node:assert/strict');
const G=require('../game');
const B=require('../bots');
function start(n=4, rounds=6) {
  return G.create(['A','B','C','D','E'].slice(0,n),rounds,()=>.61);
}
function initial(s,books=[3,3]) {
  for (let i=0;i<s.players.length;i++) G.setBooks(s,books);
}
function passAll(s) {while(s.phase==='market')G.open(s);}
function idle(s) {
  while(s.phase==='move'){
    const i=G.actor(s);G.move(s,s.players[i].spent[0]?1:0,G.junction(i));
  }
}
function finishCleanup(s,retain=[false,false]){
  while(G.relocation(s))G.relocate(s,G.relocation(s).exits[0]);
  if(s.phase==='earnings')G.stow(s);
  while(s.phase==='cleanup')G.upkeep(s,retain);
}
function visit(cubes,offer=0,inspect=true){
  const s=start();
  for(let i=0;i<4;i++)G.setBooks(s,i===2?[cubes,3]:[3,3]);passAll(s);
  G.move(s,0,s.players[2].row[0]);idle(s);
  G.offer(s,offer);G.decide(s,inspect);
  G.next(s);finishCleanup(s);return s;
}
test('income and the cube cap',()=>{
  assert.deepEqual([0,1,2,3].map(G.income),[12,9,6,3]);
  const s=start(); assert.throws(()=>G.setBooks(s,[4,2]));
  assert.throws(()=>G.setBooks(s,[3,3.5]));
});
test('junction links and both directions of the main loop',()=>{
  for(const n of [4,5]){
    const s=start(n);
    assert.deepEqual(G.cross(s,0),n===4?[2]:[2,3]);
    const d=G.distances(s,'j0');
    assert.equal(d[s.players[n-1].row[2]],2);
    assert.equal(d[s.players[1].row[0]],2);
    assert.equal(d[s.players[2].row[0]],2);
    assert.equal(d[s.players[2].row[2]],2);
    for(const [id,edges] of Object.entries(G.places(s)))for(const a of edges)assert.ok(G.places(s)[a].includes(id));
  }
});
test('inserting a business changes reach, never reorders a row or borrows active cubes',()=>{
  const s=start();initial(s,[2,2]);
  const p=s.players[0],other=s.players[1].row[0],old=p.row.slice();
  const id=s.market[0].id; assert.throws(()=>G.open(s,id,3,3));
  G.open(s,id,3,2);assert.deepEqual(p.row,[...old,id]);assert.equal(p.reserve,0);
  assert.equal(G.distances(s,'j0')[other],3);passAll(s);
  assert.throws(()=>G.setBooks(s,[0,0,0]));
});
test('only row ends accept new shops, including when a middle gap borders a junction',()=>{
  for(const n of [4,5])for(const end of ['start','end']){
    const s=start(n);initial(s,[2,2]);
    const p=s.players[0],id=s.market[0].id;
    const old=p.row.slice(), before=JSON.stringify(s);
    for(const at of [-1,1,2,4,1.5,'0']){
      assert.throws(()=>G.open(s,id,at,1),/either end/);
      assert.equal(JSON.stringify(s),before);
    }
    G.open(s,id,end==='start'?0:old.length,1);
    assert.deepEqual(p.row,end==='start'?[id,...old]:[...old,id]);
    assert.equal(p.cash,6);assert.equal(p.reserve,1);
    assert.equal(G.distances(s,'j0')[id],2);
  }
});
test('guard blocks an audit, even on a fully dirty card',()=>{
  const s=start();initial(s,[0,3]);passAll(s);
  const id=s.players[0].row[0];
  G.move(s,0,id);
  G.move(s,0,'j1');
  G.move(s,0,id);assert.equal(G.occupants(s,id).length,2);assert.equal(s.visits.length,0);
  idle(s);finishCleanup(s);assert.equal(s.phase,'report');
  assert.equal(s.players[0].last.profit,15);
  assert.equal(s.reports[0][0],15);
  assert.equal(s.results.length,0);
});
test('no visit: a dirty business earns its full amount without disclosure',()=>{
  const s=start();initial(s,[0,0]);passAll(s);idle(s);finishCleanup(s);
  assert.equal(s.players[0].cash,42);assert.equal(s.reports[0][0],24);
});
test('clean audit: $9 compensation, legitimate business keeps $3 plus compensation',()=>{
  const s=visit(3,4);
  assert.equal(s.players[0].cash,15);assert.equal(s.players[2].cash,33);
  assert.equal(s.results[0].payout,-9);assert.equal(s.results[0].transfer,9);
  assert.equal(s.players[2].last.gross,6);
});
test('the audit schedule pays the bank fine once and only closes a zero-cube shop',()=>{
  for(const [cubes,reward,fine,ownerNet] of [[0,18,0,0],[1,12,9,0],[2,6,3,3],[3,-9,0,12]]){
    const s=visit(cubes,3);
    const r=s.results[0],owner=s.players[2],auditor=s.players[0];
    assert.equal(r.outcome,['closed','fine','fine','clean'][cubes]);
    assert.equal(r.fine,fine);assert.equal(r.payout,reward);
    assert.equal(auditor.cash,18+6+reward);assert.equal(owner.cash,18+3+ownerNet);
    assert.equal(owner.row.length,cubes===0?2:3);assert.equal(owner.reserve,3-cubes);
    assert.equal(owner.last.profit,3+ownerNet);
    assert.equal(s.reports[0][2],[3,12,9,6][cubes]);
    assert.equal(s.reports[0][0],6);
    assert.equal(s.cards[r.id]?.cubes,cubes||undefined);
  }
});
test('backing down transfers the agreed offer once and never reveals books',()=>{
  const s=visit(0,5,false);
  assert.deepEqual(s.reports[0],[6,6,15,6]);
  assert.equal(s.results[0].cubes,null);assert.equal(s.players[0].cash,29);
  assert.equal(s.players[2].cash,28);assert.equal(s.players[2].last.profit,10);
  assert.equal(s.players[0].last.profit,11);assert.equal(s.players[2].row.length,3);
});
test('two audits on a single player lock the books until both resolve',()=>{
  const s=start();initial(s,[3,1]);passAll(s);
  G.move(s,0,s.players[2].row[0]);G.move(s,0,s.players[2].row[2]);idle(s);
  G.offer(s,0);G.decide(s,true);G.next(s);
  assert.throws(()=>G.setBooks(s,[1,3]));assert.equal(s.phase,'claim');
  G.offer(s,0);G.decide(s,true);G.next(s);finishCleanup(s);assert.equal(s.phase,'report');
  assert.deepEqual(s.results.map(x=>x.cubes),[3,1]);
  G.advance(s);assert.equal(G.actor(s),1);
  G.setBooks(s,[2,3]);G.setBooks(s,[3,1]);assert.equal(s.players[2].reserve,2);
});
test('the public total does not distinguish three different allocations of six cubes',()=>{
  for(const list of [[2,2,2],[3,2,1],[3,3,0]]){
    const s=start();initial(s,list.slice(0,2));G.open(s,s.market[0].id,0,list[2]);passAll(s);idle(s);finishCleanup(s);
    assert.equal(s.players[0].last.gross,18);assert.equal(s.players[0].last.profit,6);
    assert.equal(s.reports[0][0],18);
  }
});
test('full four- and five-seat games preserve cash and cube accounting, including after reloads',()=>{
  let seed=37;
  const random=()=>((seed=(seed*16807)%2147483647)/2147483647);
  for(let t=0;t<80;t++){
    let s=start(t%2+4,[4,6,8][t%3]),k=0,balances=s.players.map(p=>p.cash);
    while(s.phase!=='end'){
      assert.ok(k++<800);
      if(['cleanup','earnings','result'].includes(s.phase)){s=JSON.parse(JSON.stringify(s));G.resume(s);}
      if(s.phase==='earnings'){
        assert.deepEqual(s.earnings,s.players.map(p=>G.businesses(p).reduce((sum,id)=>sum+G.income(s.cards[id].cubes),0)));
        s.players.forEach((p,i)=>assert.equal(p.cash,balances[i]-p.opening+p.adjustment));
      }
      if(s.phase==='report') {
        const change=s.players.reduce((sum,p)=>sum+p.last.profit,0);
        const bank=s.players.reduce((sum,p)=>sum+p.last.gross-p.paid-p.opening,0)+s.results.reduce((sum,r)=>sum+({closed:18,fine:r.cubes===1?12:6}[r.outcome]??0)-r.fine,0);
        assert.equal(change,bank);
        s.players.forEach((p,i)=>{assert.equal(p.cash,balances[i]+p.last.profit);balances[i]=p.cash;});
        s=JSON.parse(JSON.stringify(s));
      }
      B.act(s,random);
      for(const p of s.players) {
        assert.equal(G.businesses(p).reduce((sum,id)=>sum+s.cards[id].cubes,p.reserve),6);
        for(const id of p.cops) assert.ok(G.isJunction(id)||s.cards[id]);
      }
    }
    assert.equal(s.reports.length,s.rounds);
  }
});
test('a second cash offer cannot spend money reserved by the first',()=>{
  const s=start();initial(s);passAll(s);
  G.move(s,0,s.players[2].row[0]);G.move(s,0,s.players[2].row[2]);idle(s);
  G.offer(s,17);G.decide(s,false);G.next(s);
  assert.throws(()=>G.offer(s,2));G.offer(s,1);G.decide(s,false);G.next(s);
  assert.equal(s.players[2].cash,0);assert.equal(s.earnings[2],6);G.stow(s);
  assert.equal(s.players[2].cash,6);assert.equal(s.players[2].last.profit,-12);
});
test('a retained cop can stay on a card or leave it open to a visitor',()=>{
  const s=start();initial(s);passAll(s);
  const id=s.players[0].row[0];
  G.move(s,0,id);idle(s);finishCleanup(s,[true,true]);G.advance(s);initial(s);passAll(s);
  for(let i=0;i<3;i++)G.move(s,0,G.junction(G.actor(s)));
  assert.equal(G.targets(s,0)[id],0);
  G.move(s,0,'j0');
  assert.ok(G.targets(s,1)[id]!==undefined);
});
test('passing uses only the selected cop, keeps its location and costs nothing',()=>{
  for(const n of [4,5]){
    const s=start(n);s.players[0].ready[1]=true;initial(s);passAll(s);
    const p=s.players[0],id=s.players[2].row[0];
    p.cops[1]=id;delete p.offDuty;
    const from=p.cops.slice();
    G.passMove(s,1);assert.deepEqual(p.cops,from);assert.deepEqual(p.spent,[false,true]);
    assert.equal(p.paid,0);assert.equal(p.cash,18);assert.equal(s.visits.length,0);
    for(let i=1;i<n;i++)G.passMove(s,0);
    assert.throws(()=>G.passMove(s,1));G.move(s,0,id);
    assert.equal(s.visits.length,1);assert.equal(p.paid,0);
    idle(s);assert.equal(s.phase,'claim');
  }
});
test('a retained cop who stays protects a zero-cube business before or after a visitor arrives',()=>{
  for(const n of [4,5])for(const owner of [0,1]){
    let s=start(n,2);initial(s,[0,3]);passAll(s);
    const id=s.players[owner].row[0];
    while(G.actor(s)!==owner)G.passMove(s,0);
    G.move(s,0,id);idle(s);finishCleanup(s,[true,false]);G.advance(s);
    initial(s,[0,3]);passAll(s);
    // Week two starts with player 1. From there the visitor can reach either shop.
    if(owner===0)G.move(s,0,id);
    while(G.actor(s)!==owner)G.passMove(s,0);
    assert.equal(s.visits.length,owner===0?1:0);
    s=JSON.parse(JSON.stringify(s));
    const p=s.players[owner];p.cash=0;
    G.passMove(s,0);
    assert.equal(G.guarded(s,id),true);assert.equal(p.cops[0],id);
    assert.equal(p.offDuty[0],false);assert.equal(p.paid,0);
    if(owner===1)G.move(s,0,id);
    assert.equal(s.visits.length,0);
    idle(s);G.stow(s);assert.equal(s.phase,'report');assert.equal(s.results.length,0);
    assert.equal(s.cards[id].cubes,0);assert.equal(p.cash,15);
  }
});
test('resuming a Build 7 save restores paid guards without undoing completed audits',()=>{
  const s=start();initial(s,[0,3]);passAll(s);
  const id=s.players[2].row[0];
  G.move(s,0,id);G.move(s,0,s.players[3].row[0]);idle(s);
  G.offer(s,0);
  const saved=JSON.stringify(s);
  for(const unpaid of [false,true]){
    const copy=JSON.parse(saved),p=copy.players[2];
    p.cops[0]=id;p.offDuty[0]=true;p.ready[0]=!unpaid;
    G.resume(copy);
    assert.equal(G.guarded(copy,id),!unpaid);
    assert.equal(copy.phase,unpaid?'decision':'claim');
    assert.equal(G.current(copy).owner,unpaid?2:3);
    assert.equal(copy.results.length,0);assert.equal(copy.cards[id].cubes,0);
  }
  const last=JSON.parse(saved);
  last.visits.pop();last.players[2].cops[0]=id;last.players[2].offDuty[0]=true;
  G.resume(last);assert.equal(last.phase,'earnings');assert.equal(last.players[2].cash,18);
  G.stow(last);
  G.resume(last);assert.equal(last.players[2].cash,33);
  G.decide(s,true);G.resume(s);
  assert.equal(s.phase,'result');assert.equal(s.cards[id].closed,true);assert.equal(s.results.length,1);
});
test('moving a retained guard away leaves the business exposed to a queued visit',()=>{
  const s=start();initial(s,[0,3]);passAll(s);
  const id=s.players[0].row[0];
  G.move(s,0,id);idle(s);finishCleanup(s,[true,false]);G.advance(s);
  initial(s,[0,3]);passAll(s);G.move(s,0,id);
  while(G.actor(s)!==0)G.passMove(s,0);
  G.move(s,0,'j0');idle(s);assert.equal(s.phase,'claim');
  G.offer(s,0);G.decide(s,true);assert.equal(s.cards[id].closed,true);
});
test('a shared visit keeps the cops on the flipped card until the owner moves the lead auditor',()=>{
  const s=start();s.players[0].ready[1]=true;initial(s,[0,3]);passAll(s);const id=s.players[2].row[0];
  G.move(s,0,id);G.move(s,0,id);G.passMove(s,0);G.passMove(s,0);G.move(s,1,id);
  assert.equal(s.visits.length,1);assert.equal(s.visits[0].auditor,0);
  assert.equal(G.occupants(s,id).length,3);assert.equal(s.players[0].paid,0);
  idle(s);G.offer(s,0);G.decide(s,true);
  assert.equal(s.phase,'result');assert.equal(s.cards[id].closed,true);assert.equal(G.occupants(s,id).length,3);
  assert.throws(()=>G.relocate(s,'j2'));
  G.next(s);assert.equal(s.results.length,1);assert.equal(G.occupants(s,id).length,3);
  assert.equal(G.actor(s),2);assert.deepEqual(G.relocation(s).exits,[s.players[1].row.at(-1),'j2']);
  assert.throws(()=>G.upkeep(s,[true,false]));
  G.relocate(s,'j2');assert.ok(!s.cards[id]);
  assert.deepEqual(s.players[0].cops,['j2','j0']);assert.equal(s.players[1].cops[0],'j1');
});
test('a later guard cancels a pending visit and the shop earns normally',()=>{
  const s=start();initial(s,[0,3]);passAll(s);const id=s.players[2].row[0];
  G.move(s,0,id);G.passMove(s,0);G.move(s,0,id);
  assert.equal(s.visits.length,0);idle(s);finishCleanup(s);assert.equal(s.phase,'report');
  assert.equal(s.players[2].last.gross,15);
});
test('a purchase uses $12 immediately, before patrol, but not twice at settlement',()=>{
  const s=start();initial(s);const p=s.players[0],id=s.market[0].id;
  G.open(s,id,0,0);assert.equal(p.cash,6);assert.equal(p.opening,12);
  passAll(s);assert.equal(G.targets(s,0)[id],2);
  G.move(s,0,id);assert.equal(p.cash,6);idle(s);
  assert.equal(s.earnings[0],18);assert.equal(p.cash,6);G.stow(s);
  assert.equal(p.last.gross,18);assert.equal(p.last.profit,6);assert.equal(p.cash,24);
  finishCleanup(s);G.advance(s);for(const counts of [[3,3],[3,3],[3,3],[0,3,3]])G.setBooks(s,counts);
  assert.equal(p.opening,0);passAll(s);idle(s);G.stow(s);assert.equal(p.cash,42);
});
test('a player short of cash cannot buy, and bots pass on unaffordable or final-week purchases',()=>{
  const s=start();initial(s);const p=s.players[0];
  p.cash=11;const before=JSON.stringify(s);
  assert.throws(()=>G.open(s,s.market[0].id,0,0),/\$12/);assert.equal(JSON.stringify(s),before);
  B.act(s);assert.equal(p.cash,11);assert.equal(p.row.length,3);
  const last=start(4,1);initial(last);while(last.phase==='market')B.act(last);
  for(const op of last.players) {assert.equal(op.cash,18);assert.equal(op.row.length,3);}
});
test('caught on opening day: no refund or deposit, even after reloading the result',()=>{
  let s=start();initial(s);const id=s.market[0].id;
  G.open(s,id,0,0);passAll(s);G.passMove(s,0);G.passMove(s,0);G.move(s,0,id);idle(s);
  G.offer(s,0);G.decide(s,true);assert.equal(s.cards[id].closed,true);
  s=JSON.parse(JSON.stringify(s));G.resume(s);G.next(s);
  assert.equal(s.players[2].cops[0],id);assert.equal(s.players[0].cash,6);
  assert.deepEqual(G.relocation(s).exits,[s.players[3].row.at(-1),s.players[0].row[1]]);
  s=JSON.parse(JSON.stringify(s));G.resume(s);
  G.relocate(s,s.players[3].row.at(-1));assert.equal(s.players[2].cops[0],s.players[3].row.at(-1));
  assert.equal(s.earnings[0],6);G.stow(s);
  assert.equal(s.players[0].last.profit,-6);assert.equal(s.players[0].cash,12);
  assert.equal(s.players[2].last.profit,24);assert.equal(s.players[2].cash,42);
});
test('a new business can be bought with exactly $12 and fees or offers cannot spend that cash again',()=>{
  const s=start();initial(s);const p=s.players[0],id=s.market[0].id;
  p.cash=12;G.open(s,id,0);passAll(s);G.passMove(s,0);G.passMove(s,0);G.move(s,0,id);idle(s);
  assert.equal(G.offerLimit(s,0),0);assert.throws(()=>G.offer(s,1));
  G.offer(s,0);G.decide(s,false);G.next(s);G.stow(s);assert.equal(p.cash,18);
});
test('a saved Build 5 outcome keeps its original payout and closure',()=>{
  const s=start();for(let i=0;i<4;i++)G.setBooks(s,i===2?[1,3]:[3,3]);passAll(s);
  const owner=s.players[2],id=owner.row[0];G.move(s,0,id);idle(s);G.offer(s,0);
  for(const p of s.players){delete p.opening;delete p.ready;delete p.adjustment;}
  s.players[0].paid=9;s.players[0].cash-=9;
  s.players[0].pending=12;
  s.results.push({...G.current(s),outcome:'closed',cubes:1,auditorNet:3,transfer:0,name:s.cards[id].name});
  s.phase='result';G.resume(s);G.next(s);G.stow(s);
  assert.equal(owner.reserve,3);assert.equal(owner.last.profit,3);assert.equal(s.players[0].last.profit,9);
});
test('both neighbours are one step away regardless of the cash left after buying',()=>{
  for(const n of [4,5])for(const side of [-1,1]){
    const s=start(n);initial(s);const p=s.players[0];
    G.open(s,s.market[0].id,side<0?0:p.row.length,0);passAll(s);
    const home=p.row.indexOf('j0'),id=p.row[home+side];
    assert.equal(G.targets(s,0)[id],1);assert.deepEqual(G.routes(s,'j0')[id],['j0',id]);
    G.move(s,0,id);
    assert.equal(p.cash,6);assert.equal(p.cops[0],id);assert.equal(G.guarded(s,id),true);
    idle(s);G.stow(s);assert.equal(s.phase,'cleanup');assert.equal(p.cash,24);
    G.upkeep(s,[true,true]);assert.equal(p.cash,12);assert.equal(p.last.paid,12);
    finishCleanup(s);assert.equal(p.last.profit,-6);assert.equal(s.reports[0][0],18);
  }
});
test('audit money arrives before cleanup and can pay for the next patrol',()=>{
  const s=start();initial(s,[0,3]);const p=s.players[0];p.cash=0;passAll(s);
  G.move(s,0,s.players[2].row[0]);idle(s);
  assert.throws(()=>G.upkeep(s,[true,true]));G.offer(s,0);G.decide(s,true);
  assert.equal(p.cash,18);G.next(s);assert.equal(p.cash,18);G.relocate(s,'j2');
  assert.equal(s.earnings[0],15);G.stow(s);assert.equal(p.cash,33);
  G.upkeep(s,[true,true]);assert.equal(p.cash,21);assert.equal(p.last.profit,21);
  finishCleanup(s);G.advance(s);for(const counts of [[0,3],[3],[0,3],[0,3]])G.setBooks(s,counts);passAll(s);
  assert.equal(G.onDuty(p,0),true);assert.equal(G.onDuty(p,1),true);
});
test('upkeep cannot overdraw or be repeated after a reload, and only retained cops can guard',()=>{
  let s=start();initial(s);const p=s.players[0],id=p.row[0];p.cash=3;passAll(s);
  G.move(s,0,id);idle(s);G.stow(s);assert.equal(p.cash,9);
  assert.throws(()=>G.upkeep(s,[true,true]),/Not enough/);assert.equal(s.turn,0);assert.equal(p.cash,9);
  G.upkeep(s,[false,true]);assert.equal(p.cash,3);
  s=JSON.parse(JSON.stringify(s));finishCleanup(s);assert.equal(s.players[0].cash,3);
  assert.throws(()=>G.upkeep(s,[true,true]));G.advance(s);initial(s);passAll(s);
  assert.equal(G.actor(s),0);assert.equal(s.players[0].cops[0],'j0');
  assert.deepEqual(G.reachable(s,0),{});assert.deepEqual(G.targets(s,0),{});
  assert.throws(()=>G.move(s,0,id),/out of reach/);assert.equal(G.guarded(s,id),false);
  assert.throws(()=>G.passMove(s,0));assert.throws(()=>G.move(s,0,'j0'));
  assert.equal(G.targets(s,1)[id],1);G.move(s,1,id);assert.equal(G.guarded(s,id),true);
  assert.equal(s.players[0].paid,0);assert.equal(s.phase,'earnings');
});
test('each pay cube rises independently, and a snitch leaves the slot empty for a full week',()=>{
  for(const n of [4,5]){
    let s=start(n,6),p=s.players[0];
    assert.deepEqual(p.ready,[true,false]);assert.deepEqual(p.quotes,[6,6]);
    assert.deepEqual(G.occupants(s,'j0'),[{i:0,n:0}]);
    initial(s);passAll(s);idle(s);G.stow(s);assert.equal(p.cash,24);
    G.upkeep(s,[true,false]);finishCleanup(s);G.advance(s);
    assert.deepEqual(p.quotes,[9,6]);initial(s);passAll(s);idle(s);G.stow(s);
    while(G.actor(s)!==0)G.upkeep(s,[false,false]);
    assert.equal(G.upkeepCost(p,[true,true]),15);
    G.upkeep(s,[true,true]);finishCleanup(s);G.advance(s);
    assert.deepEqual(p.quotes,[12,9]);assert.deepEqual(p.ready,[true,true]);
    initial(s);passAll(s);idle(s);G.stow(s);while(G.actor(s)!==0)G.upkeep(s,[false,false]);
    G.upkeep(s,[false,true]);finishCleanup(s);
    s=JSON.parse(JSON.stringify(s));G.resume(s);G.advance(s);p=s.players[0];
    assert.deepEqual(p.out,[true,false]);assert.deepEqual(p.ready,[false,true]);
    assert.deepEqual(G.occupants(s,'j0'),[{i:0,n:1}]);
    initial(s);passAll(s);assert.equal(G.actor(s),0);assert.deepEqual(G.targets(s,0),{});
    G.passMove(s,1);G.stow(s);assert.equal(s.phase,'cleanup');assert.deepEqual(p.out,[false,false]);
    assert.deepEqual(p.quotes,[6,12]);while(G.actor(s)!==0)G.upkeep(s,[false,false]);
    G.upkeep(s,[true,false]);finishCleanup(s);G.advance(s);
    assert.deepEqual(p.ready,[true,false]);assert.deepEqual(p.quotes,[9,6]);
    assert.equal(p.cops[0],'j0');
  }
});
test('a week with no cops goes straight to cleanup and a vacant slot can be filled again',()=>{
  const s=start();initial(s);passAll(s);idle(s);finishCleanup(s);G.advance(s);
  initial(s);passAll(s);assert.equal(s.phase,'earnings');G.stow(s);assert.equal(s.players[0].cash,30);
  G.upkeep(s,[true,true]);finishCleanup(s);G.advance(s);
  assert.deepEqual(s.players[1].quotes,[9,9]);assert.deepEqual(s.players[1].ready,[true,true]);
});
test('an old save keeps both paid posts and starts both on the new base price',()=>{
  const s=start();initial(s);passAll(s);
  for(const p of s.players){p.ready=[true,true];delete p.quotes;delete p.out;}
  G.resume(s);assert.deepEqual(s.players[0].quotes,[6,6]);assert.deepEqual(s.players[0].ready,[true,true]);
  assert.equal(G.upkeepCost(s.players[0],[true,true]),12);
});
test('zero upkeep is available with a negative balance and there is no payment after the last week',()=>{
  const s=start(4,2);initial(s);s.players[0].cash=-8;passAll(s);idle(s);
  G.stow(s);assert.equal(s.players[0].cash,-2);assert.throws(()=>G.upkeep(s,[true,false]));
  finishCleanup(s);assert.equal(s.players[0].cash,-2);
  G.advance(s);initial(s);passAll(s);idle(s);G.stow(s);assert.equal(s.phase,'report');
  assert.throws(()=>G.upkeep(s,[true,false]));assert.equal(s.players[0].cash,4);
  G.advance(s);assert.equal(s.phase,'end');
});

test('the owner can choose either neighbour only at cleanup, including the last week',()=>{
  for(const n of [4,5])for(const side of [0,1])for(const rounds of [1,6]){
    let s=start(n,rounds);for(let k=0;k<n;k++)G.setBooks(s,k===2?[0,3]:[3,3]);passAll(s);
    const id=s.players[2].row[0], neighbours=[s.players[1].row.at(-1),'j2'];
    G.move(s,0,id);idle(s);G.offer(s,0);G.decide(s,true);
    assert.equal(s.cards[id].closed,true);assert.equal(s.players[0].cops[0],id);
    assert.equal(G.relocation(s),undefined);
    G.next(s);assert.equal(s.phase,'cleanup');assert.equal(G.actor(s),2);
    assert.equal(s.earnings,undefined);assert.equal(s.players[0].cash,36);
    assert.deepEqual(G.relocation(s).exits,neighbours);assert.throws(()=>G.relocate(s,'j1'));
    s=JSON.parse(JSON.stringify(s));G.resume(s);
    G.relocate(s,neighbours[side]);assert.equal(s.players[0].cops[0],neighbours[side]);
    assert.equal(s.cards[id],undefined);assert.equal(s.visits.length,1);
    assert.equal(s.results.length,1);assert.throws(()=>G.relocate(s,neighbours[1-side]));
    assert.equal(s.phase,'earnings');assert.equal(s.earnings[2],3);G.stow(s);
    assert.equal(s.phase,rounds===1?'report':'cleanup');
    assert.equal(s.players[0].cash,42);
    if(rounds>1){
      G.upkeep(s,[true,false]);finishCleanup(s);G.advance(s);
      assert.equal(s.players[0].cops[0],neighbours[side]);
    }
  }
});
test('adjacent closures remain flipped during later audits and skip each other at cleanup',()=>{
  const s=start();initial(s,[0,0]);
  const p=s.players[2],left=p.row[0],newShop=s.market[0].id;
  G.open(s);G.open(s);G.open(s,newShop,0,0);G.open(s);
  G.move(s,0,left);G.move(s,0,newShop);idle(s);
  G.offer(s,0);G.decide(s,true);G.next(s);
  assert.equal(s.phase,'claim');assert.equal(s.cards[left].closed,true);
  assert.equal(s.players[0].cops[0],left);assert.equal(G.relocation(s),undefined);
  G.offer(s,0);G.decide(s,true);G.next(s);
  assert.equal(s.phase,'cleanup');assert.equal(s.earnings,undefined);
  const choices=[s.players[1].row.at(-1),'j2'];
  assert.deepEqual(G.relocation(s).exits,choices);G.relocate(s,choices[1]);
  assert.equal(s.earnings,undefined);assert.throws(()=>G.stow(s));
  assert.deepEqual(G.relocation(s).exits,choices);G.relocate(s,choices[0]);
  assert.equal(s.earnings[2],12);
  assert.deepEqual(s.players.slice(0,2).map(p=>p.cops[0]),['j2',choices[0]]);
  assert.equal(G.guarded(s,choices[0]),false);assert.equal(s.visits.length,2);
  assert.equal(s.results.length,2);assert.deepEqual(p.row,['j2',p.row.at(-1)]);
});

test('private payments happen on each visit; a shortfall never reduces public income',()=>{
  let s=start();initial(s,[1,3]);passAll(s);
  const owner=s.players[2];
  owner.cash=4;
  G.move(s,0,owner.row[0]);idle(s);G.offer(s,0);G.decide(s,true);
  assert.equal(owner.cash,-5);assert.equal(s.players[0].cash,30);
  assert.equal(s.earnings,undefined);
  G.next(s);
  assert.equal(s.phase,'earnings');assert.deepEqual(s.earnings,[12,12,12,12]);
  assert.equal(owner.cash,-5);assert.throws(()=>G.upkeep(s,[false,false]));
  assert.throws(()=>G.open(s));assert.throws(()=>G.advance(s));
  s=JSON.parse(JSON.stringify(s));G.resume(s);G.resume(s);
  assert.equal(s.players[2].cash,-5);G.stow(s);
  assert.equal(s.players[2].cash,7);assert.equal(s.players[0].cash,42);
  assert.equal(s.earnings,undefined);assert.throws(()=>G.stow(s));
  G.resume(s);assert.equal(s.players[2].cash,7);
});
test('audit proceeds can fund a later offer, but uncollected business income cannot',()=>{
  const s=start();initial(s,[1,3]);passAll(s);
  const p=s.players[0];p.cash=0;
  G.move(s,0,s.players[2].row[0]);G.move(s,0,p.row[2]);idle(s);
  G.offer(s,0);G.decide(s,true);G.next(s);
  assert.equal(p.cash,12);assert.equal(G.offerLimit(s,0),12);
  assert.throws(()=>G.offer(s,13));G.offer(s,12);G.decide(s,false);
  assert.equal(p.cash,0);assert.equal(s.players[1].cash,30);
  G.next(s);assert.deepEqual(s.earnings,[12,12,12,12]);G.stow(s);
  assert.equal(p.cash,12);assert.equal(s.players[1].cash,42);
});
test('an owner with no remaining shops reveals $0, even in the last week',()=>{
  const s=start(4,1);initial(s,[0,0]);passAll(s);
  const owner=s.players[2];
  G.move(s,0,owner.row[0]);G.move(s,0,owner.row[2]);idle(s);
  for(let i=0;i<2;i++){G.offer(s,0);G.decide(s,true);G.next(s);}
  G.relocate(s,'j2');assert.equal(s.earnings,undefined);
  G.relocate(s,'j2');assert.deepEqual(s.earnings,[24,24,0,24]);
  assert.equal(owner.cash,18);G.stow(s);assert.equal(s.phase,'report');
  assert.equal(owner.cash,18);assert.throws(()=>G.upkeep(s,[false,false]));
});
test('Build 10 saves resume before or after settlement without double payment',()=>{
  const s=start();initial(s,[0,3]);passAll(s);
  G.move(s,0,s.players[2].row[0]);idle(s);G.offer(s,0);G.decide(s,true);
  function legacy(s,alreadyPaid) {
    const copy=JSON.parse(JSON.stringify(s));
    for(const p of copy.players){
      p.pending=p.adjustment;delete p.adjustment;
      if(alreadyPaid) {
        const gross=p.row.filter(id=>!G.isJunction(id)&&!copy.cards[id].closed)
          .reduce((sum,id)=>sum+G.income(copy.cards[id].cubes),0);
        p.cash+=gross;p.last={gross,profit:gross+p.pending,paid:0,opening:0,adjustment:p.pending};
      }else p.cash-=p.pending;
    }
    return copy;
  }
  const before=legacy(s,false);G.next(s);
  const closing=legacy(s,true);G.relocate(s,'j2');
  for(const old of [before,closing]){
    G.resume(old);G.resume(old);
    if(old.phase==='result')G.next(old);
    assert.equal(old.players[0].cash,36);
    G.relocate(old,'j2');assert.deepEqual(old.earnings,s.earnings);
    G.stow(old);assert.equal(old.players[0].cash,51);assert.equal(old.players[2].cash,21);
  }
  G.stow(s);G.upkeep(s,[true,false]);
  for(const p of s.players){p.pending=p.adjustment;delete p.adjustment;}
  G.resume(s);assert.equal(s.phase,'cleanup');assert.equal(s.turn,1);
  assert.equal(s.players[0].cash,45);assert.equal(s.players[2].cash,21);
});
