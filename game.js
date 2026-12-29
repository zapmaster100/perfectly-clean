// The rules are independent of the browser. Locations are stable IDs, not row indices.
const Game = (() => {
  const FEE = 9, REWARD = 12, DAMAGES = 9, ALLOWANCE = 6, REACH = 3;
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
  function reportBand(sum) {
    return sum < 0 ? 'Loss' : sum < 12 ? '$0–11' : sum < 24 ? '$12–23' : sum < 36 ? '$24–35' : '$36+';
  }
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
        cops:[junction(i),junction(i)], spent:[false,false], offDuty:[false,false], paid:0, pending:0, last:null};
    });
    return s;
  }
  const actor = s => (s.lead+s.turn) % s.players.length;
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
  // Only the last stop needs to be affordable. Occupants never block movement.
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
  function occupants(s, id) {
    const out=[];
    s.players.forEach((p,i)=>p.cops.forEach((pos,n)=>{ if (pos===id) out.push({i,n}); }));
    return out;
  }
  function guarded(s, id) {
    const owner=s.players[s.cards[id].owner];
    return owner.cops.some((pos,n)=>pos===id && owner.spent[n] && !owner.offDuty?.[n]);
  }
  // One paid visitor leads each visit. A paid guard can cancel it in either order.
  function duty(s, i, id) {
    if (isJunction(id)) return 'wait';
    if (s.cards[id].owner===i) return 'guard';
    if (guarded(s,id)) return 'blocked';
    return s.visits.some(v=>v.id===id)?'join':'visit';
  }
  function targets(s, n) {
    const i=actor(s),p=s.players[i];
    if (s.phase!=='move' || p.spent[n] || ![0,1].includes(n)) return {};
    const d=distances(s,p.cops[n]);
    if(p.cash<FEE) for(const id of Object.keys(d)) if(!isJunction(id)) delete d[id];
    return d;
  }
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
      for (const p of s.players) {p.paid=0;p.pending=0;p.spent=[false,false];p.offDuty=[false,false];}
    }
  }
  function open(s, id=null, at=0, cubes=0) {
    check(s.phase==='market');
    const i=actor(s), p=s.players[i];
    if (id!==null) {
      const idx=s.market.findIndex(x=>x.id===id);
      check(idx>=0 && Number.isInteger(at) && at>=0 && at<=p.row.length);
      check(Number.isInteger(cubes) && cubes>=0 && cubes<=Math.min(3,p.reserve));
      const card=s.market.splice(idx,1)[0];
      s.cards[id]={...card,owner:i,cubes};
      p.reserve-=cubes; p.row.splice(at,0,id);
      s.log.push(p.name+' opened '+card.name+'.');
    }
    if (++s.turn===s.players.length) {s.turn=0;s.phase='move';s.market=[];}
  }
  function finishPatrol(s) {
    if (++s.turn===2*s.players.length) {
      s.phase=s.visits.length ? 'claim' : 'report';
      if (!s.visits.length) settle(s);
    }
  }
  function passMove(s, n) {
    const p=s.players[actor(s)];
    check(s.phase==='move' && [0,1].includes(n) && !p.spent[n]);
    p.spent[n]=true;
    // Older saves can resume partway through a patrol.
    p.offDuty??=[false,false];
    p.offDuty[n]=true;
    s.log.push(p.name+' · Cop '+(n+1)+' · passed (off duty)');
    finishPatrol(s);
  }
  function move(s, n, id) {
    const i=actor(s), p=s.players[i], d=targets(s,n);
    check(d[id]!==undefined, 'That location is out of reach or too expensive.');
    const role=duty(s,i,id);
    const from=p.cops[n];
    p.cops[n]=id;p.spent[n]=true;
    const label=pos=>isJunction(pos)?s.players[+pos.slice(1)].name+'’s junction':s.cards[pos].name;
    const action={wait:'waited',guard:'guarded',visit:'visited',blocked:'joined a guarded business',join:'joined a visit'}[role];
    s.log.push(p.name+' · Cop '+(n+1)+' · '+label(from)+(from===id?'':' → '+label(id))+
      ' · '+action+(isJunction(id)?'':' ($'+FEE+')'));
    if (!isJunction(id)) {
      p.cash-=FEE; p.paid+=FEE;
      if (role==='visit') s.visits.push({auditor:i,n,id,owner:s.cards[id].owner,offer:null});
      if (role==='guard' && s.visits.some(v=>v.id===id)) {
        s.visits=s.visits.filter(v=>v.id!==id);
        s.log.push(s.cards[id].name+' · Guard blocked the audit.');
      }
    }
    finishPatrol(s);
  }
  function offerLimit(s,i) {
    const committed=s.results.filter(r=>r.owner===i && r.outcome==='backed down').reduce((sum,r)=>sum+r.offer,0);
    return Math.max(0,s.players[i].cash-committed);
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
    const outcome = !inspect ? 'backed down' : card.cubes===3 ? 'clean' : card.cubes===2 ? 'warning' : 'closed';
    const net = !inspect ? v.offer : outcome==='clean' ? -DAMAGES : REWARD;
    const transfer = !inspect ? -v.offer : outcome==='clean' ? DAMAGES : 0;
    who.pending+=net; owner.pending+=transfer;
    // Reserve accepted offers until settlement so they cannot be spent twice.
    s.results.push({...v, name:card.name, outcome, cubes:inspect?card.cubes:null, auditorNet:net-FEE, transfer});
    s.log.push(who.name+' · '+card.name+' — '+outcome+(inspect?' ('+card.cubes+' white)':'')+'.');
    s.phase='result';
  }
  function next(s) {
    check(s.phase==='result');
    if (++s.decisions<s.visits.length) s.phase='claim';
    else settle(s);
  }
  function settle(s) {
    const excluded=new Set(s.results.filter(r=>['warning','closed'].includes(r.outcome)).map(r=>r.id));
    for (const r of s.results) if (r.outcome==='closed') {
      const p=s.players[r.owner];
      p.row.splice(p.row.indexOf(r.id),1);
      p.reserve+=s.cards[r.id].cubes;
      delete s.cards[r.id];
      for(const {i,n} of occupants(s,r.id)) s.players[i].cops[n]=junction(i);
    }
    const report=s.players.map(p=>{
      const deposits=businesses(p).map(id=>excluded.has(id)?0:income(s.cards[id].cubes));
      const gross=deposits.reduce((a,b)=>a+b,0);
      const profit=gross+p.pending-p.paid;
      p.cash+=gross+p.pending;
      p.last={gross,profit,paid:p.paid,adjustment:p.pending};
      return {band:reportBand(profit), biggest:Math.max(0,...deposits)};
    });
    s.reports.push(report); s.phase='report';
  }
  function advance(s) {
    check(s.phase==='report');
    if(s.round===s.rounds) {s.phase='end';return;}
    s.round++;s.lead=(s.lead+1)%s.players.length;s.turn=0;s.phase='books';
  }
  return {create,actor,businesses,current,cross,places,distances,routes,occupants,targets,open,guarded,duty,passMove,
    setBooks,move,offerLimit,offer,decide,next,advance,isJunction,junction,income,reportBand,
    FEE,REWARD,DAMAGES,ALLOWANCE,REACH};
})();
if (typeof module!=='undefined') module.exports=Game;
