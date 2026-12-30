// The rules are independent of the browser. Locations are stable IDs, not row indices.
const Game = (() => {
  const FEE = 6, RAISE = 3, OPEN_COST = 12, DAMAGES = 9, ALLOWANCE = 6, REACH = 3;
  // Indexed by white cubes. The bank pays rewards and collects fines.
  const AUDIT = [
    {outcome:'closed', payout:18, fine:0},
    {outcome:'fine', payout:12, fine:9},
    {outcome:'fine', payout:6, fine:3},
    {outcome:'clean', payout:-DAMAGES, fine:0}
  ];
  const stores = [
    'Bijou Cinema','North Star Café','Mercury Motors','Silk Hat Club','Orchid Hotel',
    'Grand Arcade','Dawn Bakery','Ruby Bowling','Fleet Laundry','Windsor Inn',
    'Marlow Diner','Victory Hall','King’s Garage','Empire Theatre','Atlas Gym',
    'Rivoli Café','Pearl Oyster Bar','Lotus Baths','Golden Grill','Plaza Hotel',
    'Bluebird Club','Vogue Tailors','The Embassy','Beacon Café','Ace Billiards',
    'Crown Cinema','Harbour Inn','The Savoy','Palace Arcade','The Regent',
    'Rose Laundry','Savoy Garage','Swift Taxi','Lido Ballroom','Fifth Avenue Bar',
    'Capitol Diner','Olympia Hotel','Carter’s Café','The Duchess','City Cinema',
    'Grand Hotel','Stone’s Tavern','Pier Café','Aster Cinema','Colonial Inn',
    'Metro Laundry','Regal Club','Hillside Gym','Oriole Diner','Regent Garage'
  ];
  function check(condition, message = 'That action is not available.') {
    if (!condition) throw Error(message);
  }
  const junction = n => 'j' + n;
  const isJunction = id => id.startsWith('j');
  const income = cubes => 12 - 3 * cubes;
  function create(names, rounds = 6, random = Math.random) {
    check([4, 5].includes(names.length) && new Set(names.map(x=>x.trim().toLowerCase())).size === names.length && names.every(x=>x.trim()),'Use four or five distinct player names.');
    check(Number.isInteger(rounds) && rounds > 0 && rounds <= 8);
    const deck = stores.map((name, i) => ({ id: 'b' + i, name }));
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i+1));
      [deck[i],deck[j]] = [deck[j],deck[i]];
    }
    const s = { round:1, rounds, lead:0, phase:'books', initial:true, turn:0,
      deck, market:[], cards:{}, players:[], visits:[], results:[], reports:[], log:[], decisions:0 };
    s.players = names.map((name, i) => {
      const left = deck.pop(), right = deck.pop();
      for (const card of [left,right]) s.cards[card.id] = {...card, owner:i, cubes:3};
      return {name:name.trim(), cash:18, reserve:0, row:[left.id,junction(i),right.id],
        cops:[junction(i),junction(i)], ready:[true,false], quotes:[FEE,FEE], out:[false,false], spent:[false,false], offDuty:[false,true], paid:0, opening:0, adjustment:0, last:null};
    });
    return s;
  }
  const relocation = s => s.phase==='cleanup' ? s.results.find(r=>r.exits && !r.destination) : undefined;
  const actor = s => relocation(s)?.owner ?? (s.lead+s.turn) % s.players.length;
  const businesses = p => p.row.filter(id=>!isJunction(id));
  const current = s => s.visits[s.decisions];
  const cross = (s,i) => s.players.length===4 ? [(i+2)%4] : [(i+2)%5,(i+3)%5];
  function places(s) {
    const ring = s.players.flatMap(p=>p.row);
    const graph = {};
    ring.forEach((id,i)=>{
      graph[id] = [ring[(i+ring.length-1)%ring.length],ring[(i+1)%ring.length]];
      if (isJunction(id)) graph[id].push(...cross(s,Number(id.slice(1))).map(junction));
    });
    return graph;
  }
  // Occupants never block movement. Only the final stop determines the action.
  function routes(s, from) {
    const graph=places(s), q=[from], paths={[from]:[from]};
    for (const id of q) {
      if (paths[id].length > REACH) continue;
      for (const next of graph[id]) if (!paths[next]) {
        paths[next]=[...paths[id],next];
        q.push(next);
      }
    }
    return paths;
  }
  function distances(s, from) {
    return Object.fromEntries(Object.entries(routes(s,from)).map(([id,path])=>[id,path.length-1]));
  }
  // The report shows the patrol just played, not the new hires.
  const onBoard=(s,p,n)=>s.phase==='report' && p.worked ? p.worked[n] : onDuty(p,n);
  function occupants(s, id) {
    const out=[];
    s.players.forEach((p,i)=>p.cops.forEach((pos,n)=>{ if (pos===id && onBoard(s,p,n)) out.push({i,n}); }));
    return out;
  }
  function guarded(s, id) {
    const owner=s.players[s.cards[id].owner];
    return owner.cops.some((pos,n)=>pos===id && onBoard(s,owner,n) && owner.spent[n] && !owner.offDuty?.[n] && !owner.relocated?.[n]);
  }
  // One paid visitor leads each visit. A paid guard can cancel it in either order.
  function duty(s, i, id) {
    if (isJunction(id)) return 'wait';
    if (s.cards[id].owner===i) return 'guard';
    if (guarded(s,id)) return 'blocked';
    return s.visits.some(v=>v.id===id)?'join':'visit';
  }
  // Only paid cops have a turn. A vacant slot is not a pawn.
  function reachable(s, n) {
    const i=actor(s),p=s.players[i];
    if (s.phase!=='move' || p.spent[n] || ![0,1].includes(n) || !onDuty(p,n)) return {};
    return distances(s,p.cops[n]);
  }
  const onDuty=(p,n)=>p.ready?.[n]!==false;
  const quote=(p,n)=>p.quotes?.[n]??FEE;
  const upkeepCost=(p,ready)=>ready.reduce((sum,keep,n)=>sum+(keep?quote(p,n):0),0);
  const canHold=(s,i,n)=>{
    const p=s.players[i];
    return onDuty(p,n) && s.cards[p.cops[n]]?.owner===i;
  };
  const targets=reachable;
  function setBooks(s, counts) {
    check(s.phase==='books');
    const p=s.players[actor(s)], list=businesses(p);
    check(counts.length===list.length && counts.every(x=>Number.isInteger(x)&&x>=0&&x<=3));
    const sum=counts.reduce((a,b)=>a+b,0);
    check(sum<=ALLOWANCE,'You only have six white cubes.');
    list.forEach((id,i)=>s.cards[id].cubes=counts[i]);
    p.reserve=ALLOWANCE-sum;
    if (++s.turn===s.players.length) {
      s.turn=0; s.phase='market'; s.initial=false;
      s.market=s.deck.splice(-s.players.length);
      s.visits=[];s.decisions=0;s.results=[];s.log=[];
      for (const p of s.players) {
        p.paid=0;p.opening=0;p.adjustment=0;
        p.spent=[false,false];p.relocated=[false,false];p.offDuty=p.cops.map((_,n)=>!onDuty(p,n));
      }
    }
  }
  function open(s, id=null, at=0, cubes=0) {
    check(s.phase==='market');
    const i=actor(s), p=s.players[i];
    if (id!==null) {
      const idx=s.market.findIndex(x=>x.id===id);
      check(idx>=0);
      check(at===0 || at===p.row.length,'Open a business at either end of your row.');
      check(Number.isInteger(cubes) && cubes>=0 && cubes<=Math.min(3,p.reserve));
      check(p.cash>=OPEN_COST,'Opening a business costs $'+OPEN_COST+' in clean cash.');
      const card=s.market.splice(idx,1)[0];
      p.cash-=OPEN_COST;p.opening=OPEN_COST;
      s.cards[id]={...card,owner:i,cubes,opened:s.round};
      p.reserve-=cubes; p.row.splice(at,0,id);
      s.log.push(p.name+' opened '+card.name+'. Cost: $'+OPEN_COST+'.');
    }
    if (++s.turn===s.players.length) {s.turn=0;s.phase='move';s.market=[];skipUnavailable(s);}
  }
  function finishPatrol(s) {
    s.turn++;
    skipUnavailable(s);
  }
  function skipUnavailable(s) {
    // Keep both passes in seat order, even when nobody hired a cop.
    const end=2*s.players.length;
    while(s.turn<end) {
      const p=s.players[actor(s)];
      if(p.cops.some((_,n)=>onDuty(p,n)&&!p.spent[n]))return;
      s.turn++;
    }
    if (s.turn===end) {
      if (s.visits.length) s.phase='claim';
      else settle(s);
    }
  }
  function blockVisit(s,id) {
    // Never change an audit that has already been resolved.
    const pending=s.visits.findIndex((v,k)=>k>=s.results.length && v.id===id);
    if(pending<0)return;
    s.visits.splice(pending,1);
    s.log.push(s.cards[id].name+' · Guard blocked the audit.');
  }
  function resume(s) {
    // Older games keep their current posts and start the new pay scale at $6.
    for(const p of s.players) {
      p.quotes??=[FEE,FEE];
      p.out??=[false,false];
      // Build 10 deferred audit payments, then credited all income before
      // moving cops. Migrate only the unfinished part of a saved week.
      if(p.adjustment===undefined){
        p.adjustment=p.pending??0;
        if(['claim','decision','result'].includes(s.phase))p.cash+=p.adjustment;
        if(relocation(s) && p.last)p.cash-=p.last.gross;
        delete p.pending;
      }
    }
    // Build 7 could save a paid guard as off duty after passing. Repair only pending visits.
    if(!['move','claim','decision','result'].includes(s.phase))return;
    const before=current(s);
    for(const [i,p] of s.players.entries()){
      p.cops.forEach((loc,n)=>{
        if(!p.ready?.[n] || !p.spent[n] || !p.offDuty?.[n] || !canHold(s,i,n))return;
        p.offDuty[n]=false;
        blockVisit(s,loc);
      });
    }
    if(s.phase==='decision' && before!==current(s))s.phase='claim';
    if(s.phase==='claim' && !current(s))settle(s);
    if(s.phase==='move')skipUnavailable(s);
  }
  function passMove(s, n) {
    const i=actor(s),p=s.players[i];
    check(s.phase==='move' && [0,1].includes(n) && !p.spent[n] && onDuty(p,n));
    // A paid cop staying on their own business is a guard, even if a visit is queued.
    if(canHold(s,i,n)) return move(s,n,p.cops[n]);
    p.spent[n]=true;
    // Older saves can resume partway through a patrol.
    p.offDuty??=[false,false];
    p.offDuty[n]=true;
    s.log.push(p.name+' · Cop '+(n+1)+' · passed (off duty)');
    finishPatrol(s);
  }
  function move(s, n, id) {
    const i=actor(s), p=s.players[i], d=reachable(s,n);
    check(d[id]!==undefined, 'That location is out of reach.');
    const role=duty(s,i,id);
    const from=p.cops[n];
    p.cops[n]=id;p.spent[n]=true;
    const label=pos=>isJunction(pos)?s.players[+pos.slice(1)].name+'’s junction':s.cards[pos].name;
    const action={wait:'waited',guard:'guarded',visit:'visited',blocked:'joined a guarded business',join:'joined a visit'}[role];
    s.log.push(p.name+' · Cop '+(n+1)+' · '+label(from)+(from===id?'':' → '+label(id))+
      ' · '+action);
    if (!isJunction(id)) {
      if (role==='visit') s.visits.push({auditor:i,n,id,owner:s.cards[id].owner,offer:null});
      if (role==='guard') blockVisit(s,id);
    }
    finishPatrol(s);
  }
  function offerLimit(s,i) {
    return Math.max(0,s.players[i].cash);
  }
  function offer(s,amount) {
    check(s.phase==='claim');
    const v=current(s);
    check(Number.isInteger(amount) && amount>=0 && amount<=offerLimit(s,v.owner));
    v.offer=amount;
    s.phase='decision';
  }
  function decide(s, inspect) {
    check(s.phase==='decision' && typeof inspect==='boolean');
    const v=current(s), card=s.cards[v.id], who=s.players[v.auditor], owner=s.players[v.owner];
    const {outcome,payout,fine}=inspect?AUDIT[card.cubes]:{outcome:'backed down',payout:v.offer,fine:0};
    const transfer = !inspect ? -v.offer : outcome==='clean' ? DAMAGES : 0;
    // Settle each visit behind the screens. The public pile is shop income only.
    who.cash+=payout; owner.cash+=transfer-fine;
    who.adjustment+=payout; owner.adjustment+=transfer-fine;
    s.results.push({...v, name:card.name, outcome, cubes:inspect?card.cubes:null, payout, transfer, fine});
    s.log.push(who.name+' · '+card.name+' — '+(fine?'$'+fine+' fine':outcome)+(inspect?' ('+card.cubes+' white)':'')+'.');
    // Keep the flipped card and its occupants in place until all visits are resolved.
    if(outcome==='closed')card.closed=true;
    s.phase='result';
  }
  function closeBusiness(s, v) {
    const p=s.players[v.owner];
    p.row.splice(p.row.indexOf(v.id),1);
    p.reserve+=s.cards[v.id].cubes;
    delete s.cards[v.id];
    for(const {i,n} of occupants(s,v.id)) s.players[i].cops[n]=junction(i);
  }
  function queueClosures(s) {
    const ring=s.players.flatMap(p=>p.row);
    for(const r of s.results) {
      if(r.outcome!=='closed' || !s.cards[r.id])continue;
      // Older saves may have a pending closure without a flipped card.
      if(!s.cards[r.id].closed){closeBusiness(s,r);continue;}
      const k=ring.indexOf(r.id);
      r.exits=[-1,1].map(step=>{
        let j=k;
        do {j=(j+step+ring.length)%ring.length;} while(s.cards[ring[j]]?.closed);
        return ring[j];
      });
    }
  }
  function relocate(s,id) {
    const r=relocation(s);
    check(r && r.exits.includes(id),'The owner must choose an adjacent stop on Main Street.');
    const p=s.players[r.auditor];
    r.destination=id;
    p.cops[r.n]=id;
    closeBusiness(s,r);
    // This is displacement, not another patrol. It neither guards nor starts a visit.
    p.relocated??=[false,false];
    p.relocated[r.n]=true;
    const label=isJunction(id)?s.players[+id.slice(1)].name+'’s junction':s.cards[id].name;
    s.log.push(s.players[r.owner].name+' sent '+p.name+'’s Cop '+(r.n+1)+' to '+label+'.');
    if(!relocation(s))revealEarnings(s);
  }
  function next(s) {
    check(s.phase==='result');
    if (++s.decisions<s.visits.length) s.phase='claim';
    else settle(s);
  }
  function settle(s) {
    queueClosures(s);
    s.turn=0;
    s.phase='cleanup';
    if(!relocation(s))revealEarnings(s);
  }
  function revealEarnings(s) {
    // Wait for the very last closed card to come off the street.
    const forfeited=new Set(s.results.filter(r=>r.outcome==='warning').map(r=>r.id));
    s.earnings=s.players.map(p=>businesses(p).reduce((sum,id)=>
      sum+(forfeited.has(id)?0:income(s.cards[id].cubes)),0));
    s.phase='earnings';
  }
  function stow(s) {
    check(s.phase==='earnings');
    for(const [i,p] of s.players.entries()){
      // The missed week is complete. A replacement can now be hired at base pay.
      p.out=[false,false];
      const gross=s.earnings[i];
      const opening=p.opening??0;
      const profit=gross+p.adjustment-p.paid-opening;
      p.cash+=gross;
      p.last={gross,profit,paid:p.paid,opening,adjustment:p.adjustment};
    }
    delete s.earnings;
    if(s.round===s.rounds)finishWeek(s);
    else s.phase='cleanup';
  }
  function upkeep(s, ready) {
    check(s.phase==='cleanup' && s.round<s.rounds && !relocation(s));
    const p=s.players[actor(s)];
    check(Array.isArray(ready) && ready.length===2 && ready.every(v=>typeof v==='boolean'));
    const cost=upkeepCost(p,ready);
    check(cost<=Math.max(0,p.cash),'Not enough clean cash for that upkeep.');
    p.worked=p.cops.map((_,n)=>onDuty(p,n));
    p.out=p.worked.map((worked,n)=>worked&&!ready[n]);
    p.quotes=ready.map((keep,n)=>keep?quote(p,n)+RAISE:FEE);
    p.ready=ready.slice();
    p.cash-=cost;
    p.paid+=cost;
    p.last.paid+=cost;
    p.last.profit-=cost;
    if(++s.turn===s.players.length) finishWeek(s);
  }
  function finishWeek(s) {
    s.reports.push(s.players.map(p=>p.last.gross));
    s.phase='report';
    s.turn=0;
  }
  function advance(s) {
    check(s.phase==='report');
    if(s.round===s.rounds) {s.phase='end';return;}
    // Keep the report's guard markers for the week just played, then clear unpaid posts.
    for(const [i,p] of s.players.entries()){
      p.cops.forEach((loc,n)=>{
        if(!onDuty(p,n) || p.worked?.[n]===false) p.cops[n]=junction(i);
      });
      delete p.worked;
    }
    s.round++;s.lead=(s.lead+1)%s.players.length;s.turn=0;s.phase='books';
  }
  return {create,actor,businesses,current,cross,places,distances,routes,occupants,reachable,onDuty,canHold,targets,open,guarded,duty,passMove,
    setBooks,move,offerLimit,offer,decide,relocation,relocate,next,stow,upkeep,advance,resume,isJunction,junction,income,
    quote,upkeepCost,FEE,RAISE,OPEN_COST,AUDIT,DAMAGES,ALLOWANCE,REACH};
})();
if (typeof module!=='undefined') module.exports=Game;
