// Bot decisions use public positions and reports plus the bot's own books.
// No opponent cube count is read before an audit.
const Bots = (() => {
  const G=typeof module!=="undefined"?require("./game.js"):Game;
  // Compare last week's public take to the number of shops that earned it.
  // A new purchase hasn't earned anything yet. Older saves lack this total.
  function highTake(s,i) {
    const total=s.reports.at(-1)?.[i];
    const shops=G.businesses(s.players[i]).filter(id=>s.cards[id].opened!==s.round).length;
    return typeof total==='number' && shops>0 && total>=9*shops;
  }
  function books(s, i, random=Math.random) {
    const p=s.players[i], list=G.businesses(p);
    const counts=list.map(()=>0);
    const order=list.map((id,k)=> {
      let risk=random()*2;
      for(const [j,op] of s.players.entries()) {
        if (j!==i && op.cops.some((c,n)=>G.onDuty(op,n)&&G.distances(s,c)[id]!==undefined)) risk+=1;
      }
      if (p.cops.some((c,n)=>c===id&&G.onDuty(p,n))) risk-=2;
      return {k,risk};
    }).sort((a,b)=>b.risk-a.risk);
    let pool=G.ALLOWANCE;
    if (s.round>1 && list.length>=2 && random()<0.4) pool-=2;
    for(const {k} of order) {
      let n=random()<.23 ? 2 : 3;
      counts[k]=Math.min(n,pool); pool-=counts[k];
    }
    return counts;
  }
  function buy(s, random=Math.random) {
    const p=s.players[G.actor(s)];
    // Even a full $12 deposit only breaks even in the final week.
    if (!s.market.length || p.cash<G.OPEN_COST || s.round===s.rounds) return G.open(s);
    const card=s.market[Math.floor(random()*s.market.length)];
    const at=random()<.5?0:p.row.length;
    G.open(s,card.id,at,Math.min(p.reserve,3));
  }
  function move(s, random=Math.random) {
    const i=G.actor(s),p=s.players[i], n=p.spent[0]?1:p.spent[1]?0:!G.onDuty(p,0)?1:!G.onDuty(p,1)?0:random()<.5?0:1;

    const choices=Object.entries(G.targets(s,n)).filter(([id])=>{
      const role=G.duty(s,i,id);
      return role!=='blocked' && role!=='join' && !(role==='guard' && G.guarded(s,id));
    }).map(([id,d])=>{
      let score=random()*1.6;
      if (G.isJunction(id)) score-=2;
      else if (s.cards[id].owner===i) {
        const exposed=3-s.cards[id].cubes;
        score+=exposed*1.4-3;
        if (s.players.some((op,j)=>j!==i && op.cops.some((pos,k)=>G.onDuty(op,k)&&G.distances(s,pos)[id]!==undefined))) score+=1;
      } else {
        const j=s.cards[id].owner, op=s.players[j];
        score+=G.businesses(op).length>2? 1.2 : -.7;
        if (highTake(s,j)) score+=.45;
        if(s.cards[id].opened===s.round) score+=.6;
      }
      return {id,score:score-d*.15};
    }).sort((a,b)=>b.score-a.score);
    if(!choices.length || (choices[0].id===p.cops[n] && G.isJunction(choices[0].id))) return G.passMove(s,n);
    G.move(s,n,choices[0].id);
  }
  function claim(s,random=Math.random) {
    const v=G.current(s), c=s.cards[v.id];
    const amount = c.cubes<3 && random()<.72 ? [3,6,9][Math.floor(random()*3)] : 0;
    G.offer(s,Math.min(G.offerLimit(s,v.owner),amount));
  }
  function decide(s,random=Math.random) {
    const v=G.current(s),op=s.players[v.owner];
    let likelihood=G.businesses(op).length>=3 ? .73 : .38;
    if (highTake(s,v.owner)) likelihood+=.06;
    if (s.cards[v.id].opened===s.round) likelihood+=.12;
    likelihood-=v.offer/19;
    G.decide(s,random()<likelihood);
  }
  function cleanup(s) {
    const i=G.actor(s), p=s.players[i];
    // Prefer the cop with the most useful stops. Keep cash for expansion.
    const scores=p.cops.map(loc=>Object.keys(G.distances(s,loc)).reduce((sum,id)=>{
      if(G.isJunction(id))return sum;
      const card=s.cards[id];
      return sum+(card.owner===i? (3-card.cubes)*.5 : G.businesses(s.players[card.owner]).length>2 ? 1 : .25);
    },0));
    const ready=[false,false], final=s.round+1===s.rounds;
    const reserve=final?0:G.OPEN_COST;
    // Prefer useful posts at a lower price. Stagger replacements rather than
    // letting both cops become expensive and lose both for a week.
    const order=[0,1].sort((a,b)=>(scores[b]-G.quote(p,b)/3)-(scores[a]-G.quote(p,a)/3));
    for(const n of order){
      const price=G.quote(p,n), second=ready.some(Boolean);
      if(p.cash-reserve<G.upkeepCost(p,ready)+price)continue;
      if(scores[n]<(second?4:2))continue;
      if(!final && (price>=12 || (second&&price>=9)))continue;
      ready[n]=true;
    }
    G.upkeep(s,ready);
  }
  function act(s, random=Math.random) {
    switch (s.phase) {
      case 'books': return G.setBooks(s,books(s,G.actor(s),random));
      case 'market': return buy(s,random);
      case 'move': return move(s,random);
      case 'claim': return claim(s,random);
      case 'decision': return decide(s,random);
      case 'result': return G.next(s);
      case 'cleanup': {
        const r=G.relocation(s);
        if(!r)return cleanup(s);
        // The owner prefers a stop away from their own shops, using only public locations.
        const outside=r.exits.filter(id=>s.cards[id]?.owner!==r.owner);
        const options=outside.length?outside:r.exits;
        return G.relocate(s,options[Math.floor(random()*options.length)]);
      }
      case 'earnings': return G.stow(s);
      case 'report': return G.advance(s);
    }
  }
  return {act,books};
})();
if(typeof module!=='undefined') module.exports=Bots;
