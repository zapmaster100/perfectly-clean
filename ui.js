(() => {
  const G=Game, app=document.getElementById('app');
  const BUILD=11;
  const buildLabel='<span class="build-number">Build '+BUILD+'</span>';
  const colors=['#f3bc43','#67c8c0','#eb836f','#99b5ef','#c6a1de'];
  const defaultNames=['Player 1','Player 2','Player 3','Player 4','Player 5'];
  const key='perfectly-clean.v1';
  let s=null, mode='solo', count=5, rounds=6, names=defaultNames.slice();
  let opened=false, draft=[], choice=null, slot=null, cop=null, target=null, selectedOffer=0, error='', funding=false;
  let saved=null, enlarged=false, observer=null, recent=[], wallet=null;
  try {saved=JSON.parse(localStorage.getItem(key))} catch {}
  function save() {
    if(!s) return;
    saved={s,mode};
    try {localStorage.setItem(key,JSON.stringify(saved))} catch {}
  }
  const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=n=>(n<0?'−':'')+'$'+Math.abs(n);
  const signed=n=>(n>0?'+':'')+money(n);
  const player=i=>s.players[i];
  const name=i=>esc(player(i).name);
  const color=i=>'style="--seat:'+colors[i]+'"';
  const dot=i=>'<i class="dot" '+color(i)+'></i>';
  const who=i=>'<span class="who">'+dot(i)+'<span>'+name(i)+'</span></span>';
  const btn=(label,act,cls='',val='',disabled=false)=>'<button type="button" class="'+cls+'" data-act="'+act+'" data-val="'+esc(val)+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
  const bot=i=>mode==='solo'&&i!==0;
  const take=i=>'<strong class="take">'+money(s.earnings[i])+'</strong>';
  function clearSelection(){
    opened=false;funding=false;wallet=null;draft=[];choice=null;slot=null;cop=null;target=null;selectedOffer=0;error='';
  }
  function sync(){
    clearSelection();
    if(!s)enlarged=false;
    // Bot decisions are displayed if a human is affected; no bot sees hidden books.
    let steps=0;
    const before=Math.max(0,(s?.log.length||0)-1);
    while(s && mode==='solo' && steps++<100) {
      const v=G.current(s);
      if (['market','move','books','cleanup'].includes(s.phase) && bot(G.actor(s))) Bots.act(s);
      else if(s.phase==='claim'&&bot(v.owner)&&bot(v.auditor)) Bots.act(s);
      else if(s.phase==='decision'&&bot(v.auditor)&&bot(v.owner)) Bots.act(s);
      else if(s.phase==='result'&&bot(v.auditor)&&bot(v.owner)) Bots.act(s);
      else break;
    }
    recent=s?.log.slice(before)||[];
    if(s && s.phase==='move'){
      const p=player(G.actor(s));
      cop=p.cops.findIndex((_,n)=>G.onDuty(p,n)&&!p.spent[n]);
    }
    save();render();window.scrollTo(0,0);
  }
  function lobby(){
    return '<div class="lobby"><div class="poster" role="img" aria-label="A detective on a rain-soaked city street at night"></div><section class="setup">'+
      '<div class="kicker"><b></b> A game of crooked cops <b></b></div><h1>PERFECTLY CLEAN</h1>'+
      '<p class="tagline">Open businesses. Hide the books. Talk your way out of an audit.</p>'+
      '<div class="modes">'+btn('Solo vs. bots','mode',mode==='solo'?'picked':'','solo')+btn('Pass &amp; play','mode',mode==='table'?'picked':'','table')+'</div>'+
      '<div class="options"><label>Players<select id="count">'+[4,5].map(x=>'<option '+(x===count?'selected':'')+'>'+x+'</option>').join('')+'</select></label><label>Weeks<select id="weeks">'+[4,6,8].map(x=>'<option '+(x===rounds?'selected':'')+'>'+x+'</option>').join('')+'</select></label></div>'+
      '<div class="names">'+names.slice(0,count).map((x,i)=>'<label class="entry">'+dot(i)+'<input type="text" maxlength="16" autocomplete="off" data-name="'+i+'" aria-label="Player '+(i+1)+'" value="'+esc(x)+'">'+(mode==='solo'&&i?'Bot':i===0&&mode==='solo'?'You':'')+'</label>').join('')+'</div>'+
      (error?'<p class="error" role="alert">'+esc(error)+'</p>':'')+
      '<div class="actions">'+btn('Start game','start','primary stretch')+btn('How to play','help')+'</div>'+
      (saved?btn('Resume week '+saved.s.round+' of '+saved.s.rounds,'resume','resume'):'')+
      buildLabel+'</section></div>';
  }
  function header(){
    return '<header><div class="brand-group"><div class="brand">PERFECTLY CLEAN</div>'+buildLabel+'</div><span class="week">Week '+s.round+' / '+s.rounds+'</span><div class="grow"></div>'+
      btn('Rules','help')+btn('End game','reset','quiet')+'</header>';
  }
  function ledger(i){
    const p=player(i), prior=p.last;
    return '<div class="statline"><span>Clean cash</span><strong>'+money(p.cash)+'</strong></div>'+
      (prior?'<div class="statline"><span>Last week’s profit</span><strong>'+signed(prior.profit)+'</strong></div>':'');
  }
  function cashControl(){
    if(!['market','move','claim','decision'].includes(s.phase))return '';
    if(mode==='solo')return '<div class="statline"><span>Your cash</span><strong>'+money(player(0).cash)+'</strong></div>';
    const i=s.phase==='claim'?G.current(s).owner:s.phase==='decision'?G.current(s).auditor:G.actor(s);
    return btn('Check my cash','cash','cash-button',i);
  }
  function cashScreen(){
    return '<div class="private"><div class="kicker">Private balance</div><h2>'+who(wallet)+'</h2>'+
      ledger(wallet)+btn('Hide balance','hide','primary stretch')+'</div>';
  }
  function books(){
    const i=G.actor(s), p=player(i), ids=G.businesses(p);
    const left=6-draft.reduce((a,b)=>a+b,0);
    let body='<div class="private"><div class="kicker">Private books</div><h2>'+who(i)+'</h2>';
    if(!opened) return body+'<p>'+(mode==='solo'?'Set your books for week '+s.round+'.':'Pass the device to '+name(i)+'. Everyone else, look away.')+'</p>'+btn('Open my books','open-books','primary stretch')+'</div>';
    body+=ledger(i)+'<div class="statline"><span>White cubes in reserve</span><strong>'+left+' / 6</strong></div><p>Use up to three cubes per business. Reserve cubes for a new business, or open it with none.</p>';
    body+='<div class="booklist">'+ids.map((id,k)=>{
      const cubes=draft[k],guard=p.cops.some((pos,n)=>pos===id&&G.onDuty(p,n));
      return '<div class="bookrow"><div><strong>'+esc(s.cards[id].name)+'</strong><small>'+money(G.income(cubes))+' income'+(guard?' · Your cop here':'')+'</small></div>'+
        btn('−','minus','step',k,cubes===0)+cubeRow(cubes)+btn('+','plus','step',k,cubes===3||left===0)+'</div>';
    }).join('')+'</div>';
    return body+'<div class="actions">'+btn('Hide','hide')+btn('Seal books','seal','primary stretch')+'</div></div>';
  }
  function cubeRow(n) {
    return '<span class="cubes" aria-label="'+n+' white cubes">'+[0,1,2].map(i=>'<i class="'+(i<n?'full':'')+'"></i>').join('')+'</span>';
  }
  const placeName=id=>G.isJunction(id)?name(+id.slice(1))+'’s junction':esc(s.cards[id].name);
  const position=p=>'left:'+p.x+'px;top:'+p.y+'px;';
  function badge(i,n) {
    const active=s.phase==='move'&&G.actor(s)===i&&cop===n;
    const off=player(i).offDuty?.[n];
    return '<span class="badge '+(active?'active-cop':'')+(off?' off-duty':'')+'" '+color(i)+' title="'+name(i)+' · Cop '+(n+1)+(off?' · Off duty':'')+'">'+(n+1)+'</span>';
  }
  function space(id,d,pt,route) {
    const j=G.isJunction(id), card=s.cards[id], loc=G.occupants(s,id);
    const available=d && d[id]!==undefined;
    const step=route.indexOf(id), active=s.phase==='move'&&player(G.actor(s)).cops[cop]===id;
    const visiting=['claim','decision','result'].includes(s.phase)&&G.current(s).id===id;
    const pending=G.relocation(s), exits=pending?.exits;
    const exit=exits?.indexOf(id)??-1;
    const classes='space '+(pt.w<66?'narrow ':'')+(j?'junction':'shop')+(available?' reachable':'')+(target===id||visiting?' selected':'')+
      (active?' origin':'')+(step>0?' on-route':'')+(loc.length>3?' busy':'')+(exit>=0?' exit-choice':'')+(card?.closed?' closed':'')+(pending?.id===id?' closing':'');
    const revealed=!card?.closed&&s.phase==='result'&&s.results.at(-1)?.id===id&&s.results.at(-1).cubes!==null;
    const members=loc.map(x=>badge(x.i,x.n)).join('');
    const guard=!j&&G.guarded(s,id);
    const label=(exit>=0?(exit?'Right':'Left')+' · ':'')+placeName(id)+(j?' · Free':' · '+name(pt.owner))+(available?' · '+(d[id]===0?'Stay':d[id]+(d[id]===1?' space':' spaces')):'')+
      (guard?' · Guarded':'')+
      (loc.length?' · '+loc.map(x=>name(x.i)+' Cop '+(x.n+1)+(player(x.i).offDuty?.[x.n]?' (off duty)':'')).join(', '):'');
    const inner=card?.closed?'<span class="shopname">Closed</span>':j?'<span class="junction-name">'+(pt.w<66?'Jct.':'Junction')+'</span>':
      '<span class="shopname">'+esc(card.name)+'</span>'+(revealed?cubeRow(s.results.at(-1).cubes):'');
    const details=(exit>=0?'<span class="exit-label">'+(exit?'Right':'Left')+'</span>':'')+(available||step>0?'<span class="dist">'+(step>0?step:d[id]===0?(route.length>1?'Start':'Stay'):d[id])+'</span>':'')+
      '<span class="badges">'+members+'</span>'+(guard?'<span class="guard-mark">Guarded</span>':'');
    const attrs='class="'+classes+'" style="'+position(pt)+'--seat:'+colors[pt.owner]+';width:'+pt.w+'px;height:'+pt.h+'px" title="'+label+'" aria-label="'+label+'" data-loc="'+id+'"';
    if(exit>=0 && !bot(pending.owner))return '<button type="button" '+attrs+' data-act="relocate" data-val="'+id+'">'+inner+details+'</button>';
    return available?'<button type="button" '+attrs+' data-act="target" data-val="'+id+'" aria-pressed="'+(target===id)+'">'+inner+details+'</button>':
      '<div '+attrs+'>'+inner+details+'</div>';
  }
  function road(a,b,kind) {
    const dx=b.x-a.x,dy=b.y-a.y;
    return '<span aria-hidden="true" class="road '+kind+'" style="'+position(a)+'width:'+Math.hypot(dx,dy)+'px;transform:rotate('+Math.atan2(dy,dx)+'rad)"></span>';
  }
  function boardContent(layout) {
    const moving=s.phase==='move', i=G.actor(s), d=moving?G.reachable(s,cop):null;
    const path=moving&&target?G.routes(s,player(i).cops[cop])[target]:[];
    const {points,roads,seats,gaps,tracks}=layout;
    const draw=(link,kind)=>{
      const parts=link.bends||[points[link.a],points[link.b]];
      return parts.slice(1).map((pt,k)=>road(parts[k],pt,kind+(k?' continuation':''))).join('');
    };
    const lines=roads.map(link=>draw(link,link.cross?'shortcut':'ring')).join('');
    const trail=path.slice(1).map((id,k)=>{
      const link=roads.find(r=>r.a===id&&r.b===path[k]||r.b===id&&r.a===path[k]);
      return draw(link,'trail');
    }).join('');
    const ownerLabels=seats.map((pt,k)=>'<div class="seat '+((moving||s.phase==='market')&&k===i?'active':'')+
      '" style="'+position(pt)+'width:'+pt.w+'px;--seat:'+colors[k]+'">'+
      (s.phase==='earnings'?'<span class="who" title="'+name(k)+'"><span>'+name(k)+'</span>'+take(k)+'</span>':who(k))+'</div>').join('');
    const pay=tracks.map((pt,k)=>payTrack(k,pt)).join('');
    const spots=s.players.map(p=>p.row.map(id=>space(id,d,points[id],path)).join('')).join('');
    const insert=s.phase==='market'&&choice?gaps[i].map(pt=>{
      const end=pt.at===0?'start':'end';
      return '<button type="button" aria-label="Place at the '+end+' of your row" title="'+end+' of row" class="gap '+(slot===pt.at?'picked':'')+'" data-act="gap" data-val="'+pt.at+'" style="'+position(pt)+'">+</button>';
    }).join(''):'';
    return lines+trail+ownerLabels+pay+spots+insert;
  }
  function drawBoard() {
    const viewport=app.querySelector?.('.board-view');
    if(!viewport)return;
    const board=viewport.firstElementChild;
    const layout=Board.layout(s,viewport.clientWidth,enlarged);
    if(board.style.width===layout.width+'px')return;
    board.className='tabletop'+(layout.small?' compact':'');
    board.style.width=layout.width+'px';board.style.height=layout.height+'px';
    board.innerHTML=boardContent(layout);
    const spot=board.querySelector('.closing,.selected,.gap.picked')||board.querySelector('.origin');
    // In a short viewport a stop can be visible even though the chart above it is clipped.
    const seat=spot?.dataset.loc?layout.points[spot.dataset.loc].owner:G.actor(s);
    const track=layout.tracks[seat];
    if(!spot && !['market','move'].includes(s.phase))return;
    const focus=spot||board.querySelector('[data-loc="'+G.junction(seat)+'"]');
    if(!focus)return;
    const x=focus.offsetLeft,y=focus.offsetTop;
    const left=x-focus.offsetWidth/2-6, right=x+focus.offsetWidth/2+6;
    const top=y-focus.offsetHeight/2-6, bottom=y+focus.offsetHeight/2+6;
    if(left<viewport.scrollLeft||right>viewport.scrollLeft+viewport.clientWidth)
      viewport.scrollLeft=x-viewport.clientWidth/2;
    const chartTop=track.y-track.h/2-6;
    const showChart=bottom-chartTop<=viewport.clientHeight && chartTop<=top && Math.abs(track.x-x)<viewport.clientWidth/2;
    const upper=showChart?chartTop:top;
    if(upper<viewport.scrollTop||bottom>viewport.scrollTop+viewport.clientHeight)
      viewport.scrollTop=(upper+bottom-viewport.clientHeight)/2;
  }
  function street(){
    const moving=s.phase==='move';
    const layout=Board.layout(s,app.querySelector?.('.board-view')?.clientWidth || 900,enlarged);
    const i=G.actor(s), p=player(i);
    const mobile=G.relocation(s)?'<div class="mobile-turn">'+who(i)+'<span>Choose left or right</span></div>':moving?'<div class="mobile-turn">'+who(i)+'<span>Cop '+(cop+1)+'</span>'+
      (G.onDuty(p,1-cop)&&!p.spent[1-cop]?btn('Switch cop','cop','switch',1-cop):'')+'</div>':
      s.phase==='market'?'<div class="mobile-turn">'+who(i)+'<span>'+(choice?'Choose either end':'Choose a business')+'</span></div>':'';
    return '<section class="street"><div class="sectionhead"><h2>Main Street</h2>'+
      '<div class="map-key"><span class="main-key">Street</span><span class="cross-key">Cross street</span></div>'+
      btn(enlarged?'Fit table':'Enlarge','zoom','zoom')+'</div>'+
      mobile+
      '<div class="board-view"><div class="tabletop" aria-label="Main Street, around the table">'+
      boardContent(layout)+'</div></div>'+
      '<div class="map-note">'+(moving?'Each road is one step. Only the last stop counts. ':'')+
      (s.round+(s.phase==='report'?1:0)>=s.rounds?'Final week: charts show pay already settled.':'Charts above the junctions show pay due at cleanup.')+'</div></section>';
  }
  function earningsPanel(){
    const rows=s.players.map((p,i)=>'<div class="statline">'+who(i)+take(i)+'</div>').join('');
    const next=s.round===s.rounds?'No upkeep in the final week.':'Next, pay your cops in private.';
    return '<div class="kicker">Cleanup · Week '+s.round+'</div><h2>Business earnings</h2>'+
      '<p>Each player’s open businesses, before fines. Audit payments and deals stay private.</p>'+
      '<div class="earnings-list">'+rows+'</div>'+btn('Put cash away','stow','primary stretch')+'<small>'+next+'</small>';
  }
  function turnPanel(){
    const i=G.actor(s), p=player(i);
    const title='<div class="kicker">'+(s.phase==='market'?'Market':p.ready?.every(Boolean)?'Patrol · Turn '+(s.turn<s.players.length?1:2)+' of 2':'Patrol · One cop')+'</div><h2>'+who(i)+'</h2>';
    if(s.phase==='market') {
      const affordable=mode==='table'||p.cash>=G.OPEN_COST;
      const choices=s.market.map(c=>btn(esc(c.name),'buy','market-card '+(choice===c.id?'picked':''),c.id,!affordable)).join('');
      const shelf='<div class="market">'+choices+'</div>';
      const price=money(G.OPEN_COST);
      const prompt=!affordable?'Not enough clean cash to open a business ('+price+').':
        s.round===s.rounds?'Final week: opening costs '+price+'. Even a $12 deposit only breaks even.':'Open one business for '+price+' or pass.';
      if(!choice) return title+'<p>'+prompt+'</p>'+shelf+btn('Pass','pass','stretch');
      const label=slot===null?'Select a + at either end':slot===0?'Start of your row':'End of your row';
      return title+'<p>Place your new business at either end of your row.</p>'+shelf+'<div class="placement">'+label+'</div>'+
      '<div class="actions">'+btn('Cancel','cancel')+btn('Place · '+price,'place','primary stretch','',slot===null)+'</div>';
    }
    const choices=p.cops.map((loc,n)=>G.onDuty(p,n)?btn(badge(i,n)+' Cop '+(n+1),'cop',cop===n?'picked':'',n,p.spent[n]):'').join('');
    const from=p.cops[cop];
    const start='<div class="start-place"><span>At</span> '+placeName(from)+'</div>';
    let info=start+'<p>Tap a stop up to 3 steps away to preview the route. Cops can share a space.</p>'+
      '<div class="costs"><span>Cop '+(cop+1)+'</span><strong>On duty</strong><span>Movement</span><strong>Free</strong></div>';
    const hold=G.canHold(s,i,cop);
    let actions=btn(hold?'Stay &amp; guard':'Pass movement','pass-move','stretch');
    if(target) {
      const j=G.isJunction(target), card=s.cards[target], stay=target===from;
      const path=G.routes(s,from)[target];
      const role=G.duty(s,i,target);
      const action={wait:'Wait',guard:'Guard',visit:'Visit',join:'Join',blocked:'Join'}[role];
      const description={
        wait:'No audit or guard duty.',
        guard:s.visits.some(v=>v.id===target)?'Your guard will block the pending audit.':'Your guard protects this business from audits.',
        visit:()=> 'You’ll speak to '+name(card.owner)+' after all cops have moved, unless they post a guard.',
        join:()=>name(s.visits.find(v=>v.id===target).auditor)+' leads this visit. You won’t get a second audit.',
        blocked:'The owner’s guard blocks the audit.'
      }[role];
      const outcome=typeof description==='function'?description():description;
      const steps=path.map((id,k)=>'<li><b>'+(k||'•')+'</b><span>'+placeName(id)+'</span>'+
        '<small>'+(k===path.length-1?action:k?'Pass':'Start')+'</small></li>').join('');
      info='<ol class="route-list">'+steps+'</ol><p>'+outcome+'</p>';
      const confirm=stay?'Stay · '+(j?'Free':action):action+' · Free';
      actions=btn('Clear','clear-route')+btn(confirm,'move','primary stretch');
    }
    return title+'<div class="modes">'+choices+'</div>'+info+
      '<div class="actions move-actions">'+actions+'</div>'+
      (!target?'<small class="pass-note">'+(hold?
        (s.visits.some(v=>v.id===from)?'Staying blocks the pending audit.':'Staying protects this business from audits.'):
        'Cop '+(cop+1)+' stays put. No guard or audit this turn.')+'</small>':'');
  }
  function auditTable(){
    const rows=G.AUDIT.map(({outcome,payout,fine},n)=>{
      const owner=outcome==='closed'?'Closes · $0':money(G.income(n)-fine+(outcome==='clean'?G.DAMAGES:0));
      return '<tr><td>'+n+'</td><td>'+owner+'</td><td>'+signed(payout)+'</td></tr>';
    }).join('');
    return '<table class="audit-table"><thead><tr><th>White</th><th>Owner gets</th><th>Auditor gets</th></tr></thead><tbody>'+rows+'</tbody></table>';
  }
  function encounter(){
    const v=G.current(s), key=esc(s.cards[v.id]?.name??s.results.at(-1).name);
    const a=v.auditor,b=v.owner;
    const title='<div class="kicker">Visit '+(s.decisions+1)+' of '+s.visits.length+'</div><h2>'+key+'</h2>'+
      '<div class="statline"><span>Owner</span>'+who(b)+'</div><div class="statline"><span>Auditor</span>'+who(a)+'</div>';
    if(s.phase==='claim') {
      if(bot(b))return title+'<p>'+name(b)+' is about to make a claim.</p>'+btn('Hear the owner','bot','primary stretch');
      return title+'<p>'+name(b)+', make your claim. You can also offer clean cash to keep the books closed.</p>'+
        '<label>Offer to walk away ($)<input id="offer" type="number" inputmode="numeric" min="0" step="1" value="'+esc(selectedOffer)+'"></label>'+
        btn('“My books are perfectly clean.”','claim','primary stretch');
    }
    if(s.phase==='decision') {
      return title+'<blockquote>“My books are perfectly clean.”</blockquote>'+
        '<p>'+(v.offer?'The owner offers '+money(v.offer)+' to walk away.':'No cash offer.')+'</p>'+
        (bot(a)?btn('Hear the auditor’s decision','bot','primary stretch'):
          '<p>An audit replaces the offer. No movement fee applies.</p>'+auditTable()+
          '<div class="actions">'+btn(v.offer?'Take '+money(v.offer):'Walk away','walk')+btn('Lift screen','inspect','primary stretch')+'</div>'+
          (!bot(b)?btn('Revise offer','revise','quiet stretch'):''));
    }
    const r=s.results.at(-1), open=r.cubes!==null;
    const status={clean:'Perfect books',fine:'Fined · Business stays open',warning:'Income forfeited',closed:'Business closed','backed down':'Books stay closed'}[r.outcome];
    const line=(label,value)=>'<div class="statline"><span>'+label+'</span><strong>'+value+'</strong></div>';
    const income=!open||r.outcome==='closed'||r.outcome==='warning'?0:G.income(r.cubes);
    const owner=open?line('Business income',money(income))+
      (r.fine?line('Fine paid to bank',signed(-r.fine)):r.transfer?line('Compensation from auditor',signed(r.transfer)):'')+
      line('Owner’s net',money(income+r.transfer-(r.fine??0))):line('Offer paid by owner',money(r.offer));
    // Older saves recorded the audit result net of the patrol fee.
    const payout=r.payout??(r.auditorNet+9);
    const auditor=line(open?(r.outcome==='clean'?'Auditor pays owner':'Auditor earns from bank'):'Auditor receives',signed(payout));
    const result=title+'<div class="reveal">'+(open?cubeRow(r.cubes):'<span class="shutter"></span>')+'<h3>'+status+'</h3></div>'+owner+auditor;
    return result+(r.outcome==='closed'?'<p>The cop stays here until cleanup. The owner then chooses left or right.</p>':'')+
      btn(s.decisions+1===s.visits.length?'Start cleanup':'Next visit','next','primary stretch');
  }
  function closurePanel(r){
    const title='<div class="kicker">Cleanup · Week '+s.round+'</div><h2>'+esc(r.name)+'</h2>';
    const prompt='<p>'+name(r.owner)+', move '+name(r.auditor)+'’s Cop '+(r.n+1)+' off your closed business. No new audit or guard.</p>';
    return title+prompt+'<div class="exit-actions">'+r.exits.map((id,k)=>btn((k?'Right':'Left')+' · '+placeName(id),'relocate','stretch',id)).join('')+'</div>';
  }
  function journal(){
    return s.log.length?'<details class="journal"><summary>Week '+s.round+' activity</summary>'+s.log.map(x=>'<p>'+esc(x)+'</p>').join('')+'</details>':'';
  }
  function payTrack(i,pt=null){
    const p=player(i), preview=pt&&s.phase==='report';
    const final=pt && s.round+(preview?1:0)>=s.rounds;
    const rates=p.cops.map((_,n)=>{
      if(final)return G.onDuty(p,n)?Math.max(G.FEE,G.quote(p,n)-G.RAISE):0;
      return p.out?.[n]?0:G.quote(p,n);
    });
    const cap=Math.max(G.FEE+G.RAISE*(s.rounds-2),...rates);
    const steps=[0];
    for(let rate=G.FEE;rate<=cap;rate+=G.RAISE)steps.push(rate);
    steps.reverse();
    const heading=final?'Final week · paid':preview?'Next cleanup pay':'Cleanup pay';
    const label=name(i)+' · '+heading+': '+rates.map((rate,n)=>{
      const status=rate?money(rate)+(G.onDuty(p,n)?'':' to hire'):final?'out':'out for one week';
      return 'Cop '+(n+1)+' '+status;
    }).join(', ');
    const cells=steps.map(rate=>'<div class="pay-step"><span>'+(rate?money(rate):'Out')+'</span>'+
      rates.map((v,n)=>'<span class="pay-lane">'+(rate===v?'<b class="pay-cube'+(!G.onDuty(p,n)&&rate?' vacant':'')+'">'+(n+1)+'</b>':'')+'</span>').join('')+'</div>').join('');
    const style=(pt?position(pt):'')+'--seat:'+colors[i];
    return '<div class="pay-track '+(pt?'street-pay':'private-pay')+' vertical" style="'+style+'" role="img" aria-label="'+label+'" title="'+label+'">'+cells+'</div>';
  }
  function cleanup(){
    const i=G.actor(s),p=player(i);
    const title='<div class="kicker">Cleanup · Week '+s.round+'</div><h2>'+who(i)+'</h2>';
    if(!opened)return '<div class="private">'+title+
      '<p>'+(mode==='table'?'Pass the device to '+name(i)+'. Everyone else, look away. ':'')+
      'Income and audits are settled. Choose who works next week.</p>'+btn('Review upkeep','open-upkeep','primary stretch')+'</div>';
    const cost=G.upkeepCost(p,draft);
    const choices=p.cops.map((loc,n)=>{
      const active=G.onDuty(p,n), price=G.quote(p,n), selected=draft[n];
      const label=(active?'Keep':'Hire')+' · '+money(price);
      const final=s.round+1===s.rounds;
      const note=selected?(active?placeName(loc):'Starts at your junction')+(final?' · Final week':' · Next: '+money(price+G.RAISE)):
        active?'Snitch: out for week '+(s.round+1)+'.'+(final?'':' Then hire for $6.'):'Leave vacant';
      return '<div class="upkeep-row"><div><strong>Cop '+(n+1)+'</strong><small>'+note+'</small></div>'+
        '<button type="button" class="'+(selected?'picked':'')+'" aria-label="Cop '+(n+1)+' · '+label+'" aria-pressed="'+selected+'" data-act="retain" data-val="'+n+'" '+(!selected&&cost+price>p.cash?'disabled':'')+'>'+
        label+'</button></div>';
    }).join('');
    return '<div class="private">'+title+'<p>Choose who to pay for week '+(s.round+1)+'. '+(s.round+1===s.rounds?'No more upkeep after this payment.':'Each cop asks for $3 more next time. Skip a working cop to snitch on them.')+'</p>'+
      '<div class="statline"><span>Cash after payouts</span><strong>'+money(p.cash)+'</strong></div>'+
      '<div class="pay-panel">'+payTrack(i)+'<div>'+choices+'</div></div>'+
      '<div class="statline"><span>Upkeep</span><strong>'+money(cost)+'</strong></div>'+
      '<div class="statline"><span>Cash remaining</span><strong>'+money(p.cash-cost)+'</strong></div>'+
      '<div class="actions">'+btn('Hide','hide')+btn(cost?'Pay '+money(cost):'No cops next week','pay-upkeep','primary stretch')+'</div></div>';
  }
  function result(){
    const order=s.players.map((p,i)=>({i,cash:p.cash})).sort((x,y)=>y.cash-x.cash);
    const winners=order.filter(x=>x.cash===order[0].cash);
    const balances=mode==='solo'?ledger(0):'<p>Check your own balance in private.</p>'+
      s.players.map((p,i)=>'<div class="statline">'+who(i)+btn('Check balance','cash','',i)+'</div>').join('');
    return '<div class="private"><div class="kicker">Final results</div><h2>'+winners.map(x=>name(x.i)).join(' &amp; ')+(winners.length===1?' wins':' tie')+'</h2>'+
    balances+
    '<div class="actions">'+btn('New game','new','primary stretch')+'</div></div>';
  }
  function publicGame(){
    const pending=G.relocation(s);
    const panel=pending?closurePanel(pending):s.phase==='earnings'?earningsPanel():s.phase==='report'?'<div class="kicker">End of week '+s.round+'</div><h2>Settled</h2>'+btn(s.round===s.rounds?'See who won':'Set next week’s books','advance','primary stretch'):
      ['market','move'].includes(s.phase)?turnPanel():encounter();
    const updates=recent.length?recent:s.log.slice(-1);
    const activity=updates.length && ['market','move'].includes(s.phase)?'<div class="latest">'+
      updates.map(entry=>'<div>'+esc(entry)+'</div>').join('')+'</div>':'';
    return '<div class="game phase-'+s.phase+(target?' preview':'')+'">'+street()+'<div class="side"><section class="controls">'+panel+(error?'<p role="alert" class="error">'+esc(error)+'</p>':'')+cashControl()+'</section>'+activity+journal()+'</div></div>';
  }
  function render(){
    let body;
    if (!s) body=lobby();
    else if(wallet!==null) body=header()+cashScreen();
    else if(s.phase==='market'&&funding) body=header()+fund();
    else {
      const privatePhase=s.phase==='books'||(s.phase==='cleanup'&&!G.relocation(s))||s.phase==='end';
      body=header()+(privatePhase?(s.phase==='end'?result():s.phase==='cleanup'?cleanup():books()):publicGame());
      if(error&&privatePhase) body+='<p class="error" role="alert">'+esc(error)+'</p>';
    }
    observer?.disconnect();
    const prior=app.querySelector?.('.board-view');
    const scroll=prior?.scrollLeft||0, vertical=prior?.scrollTop||0;
    app.innerHTML=body;
    const viewport=app.querySelector?.('.board-view');
    if(viewport) {
      if(prior){viewport.scrollLeft=scroll;viewport.scrollTop=vertical;}
      drawBoard();
      if(typeof ResizeObserver!=='undefined') {
        observer=new ResizeObserver(()=>drawBoard());
        observer.observe(viewport);
      }
    }
  }
  function act(action,val) {
    const i=s?G.actor(s):null;
    switch(action) {
      case 'help': case 'reset':document.getElementById(action).showModal();return;
      case 'close': document.querySelector('dialog[open]')?.close();return;
      case 'new':document.querySelector('dialog[open]')?.close();s=null;saved=null;try{localStorage.removeItem(key)}catch{};break;
      case 'mode':mode=val;break;
      case 'start':s=G.create(names.slice(0,count),rounds);break;
      case 'resume':s=saved.s;mode=saved.mode;G.resume(s);break;
      case 'open-books':
        opened=true;
        draft=G.businesses(player(i)).map(id=>s.cards[id].cubes);
        return render();
      case 'open-upkeep':
        opened=true;draft=[false,false];return render();
      case 'retain':draft[+val]=!draft[+val];return render();
      case 'pay-upkeep':G.upkeep(s,draft);break;
      case 'cash':
        if(s.phase==='claim')selectedOffer=document.getElementById('offer').value;
        wallet=+val;return render();
      case 'hide':opened=false;wallet=null;draft=[];return render();
      case 'plus':case 'minus':draft[+val]+=action==='plus'?1:-1;return render();
      case 'seal':G.setBooks(s,draft);break;
      case 'pass':G.open(s);break;
      case 'buy':
        choice=val;slot=null;render();
        if(window.innerWidth<=960)app.querySelector?.('.street')?.scrollIntoView({block:'start'});
        return;
      case 'gap':
        if(+val!==0 && +val!==player(i).row.length)return;
        slot=+val;return render();
      case 'cancel':choice=slot=null;funding=opened=false;draft=[];return render();
      case 'open-purchase':opened=true;draft=[Math.min(3,player(i).reserve)];return render();
      case 'place':
        if(!opened) {
          funding=true;return render();
        }
        G.open(s,choice,slot,opened?draft[0]:0);break;
      case 'cop':cop=+val;target=null;return render();
      case 'zoom':enlarged=!enlarged;return render();
      case 'clear-route':target=null;return render();
      case 'target':
        target=target===val?null:val;render();
        if(target&&window.innerWidth<=960)app.querySelector?.('.move-actions')?.scrollIntoView({block:'nearest'});
        return;
      case 'move':G.move(s,cop,target);break;
      case 'pass-move':G.passMove(s,cop);break;
      case 'claim':
        selectedOffer=Number(document.getElementById('offer').value);
        G.offer(s,selectedOffer);break;
      case 'revise':selectedOffer=G.current(s).offer;s.phase='claim';return render();
      case 'walk':case 'inspect':G.decide(s,action==='inspect');break;
      case 'relocate':if(!bot(G.actor(s)))G.relocate(s,val);break;
      case 'next':G.next(s);break;
      case 'stow':G.stow(s);break;
      case 'bot':Bots.act(s);break;
      case 'advance':G.advance(s);break;
      default:return;
    }
    sync();
  }
  function fund(){
    const p=player(G.actor(s)), max=Math.min(p.reserve,3);
    if(!opened) return '<div class="private"><div class="kicker">Private purchase</div><h2>'+who(G.actor(s))+'</h2><p>Set your new books in private.</p>'+btn('Open purchase','open-purchase','primary stretch')+'</div>';
    if(p.cash<G.OPEN_COST)return '<div class="private"><div class="kicker">Private purchase</div><h2>'+who(G.actor(s))+'</h2>'+
      ledger(G.actor(s))+'<p>Opening costs '+money(G.OPEN_COST)+'. You don’t have enough cash.</p>'+
      '<div class="actions">'+btn('Cancel','cancel')+btn('Pass','pass','primary stretch')+'</div></div>';
    const k=draft[0];
    return '<div class="private"><div class="kicker">Private purchase</div><h2>'+who(G.actor(s))+'</h2><p>Only the owner should look. Set the books for your new business from your reserve.</p>'+
      '<div class="statline"><span>Clean cash after opening</span><strong>'+money(p.cash-G.OPEN_COST)+'</strong></div>'+

      '<div class="bookrow"><div><strong>'+esc(s.market.find(c=>c.id===choice).name)+'</strong><small>'+money(G.income(k))+' income</small></div>'+
      btn('−','minus','step',0,k===0)+cubeRow(k)+btn('+','plus','step',0,k===max)+'</div>'+
      '<div class="statline"><span>Remaining in reserve</span><strong>'+(p.reserve-k)+'</strong></div>'+
      '<div class="actions">'+btn('Cancel','cancel')+btn('Open · '+money(G.OPEN_COST),'place','primary stretch')+'</div></div>';
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('button[data-act]');
    if(!b||b.disabled) return;
    error='';
    try{act(b.dataset.act,b.dataset.val)}catch(err){error=err.message;render();}
  });
  document.addEventListener('input',e=>{
    if (e.target.dataset.name!==undefined) names[Number(e.target.dataset.name)]=e.target.value;
  });
  document.addEventListener('change',e=>{
    if(e.target.id==='count'){count=+e.target.value;render();}
    if(e.target.id==='weeks')rounds=+e.target.value;
  });
  render();
})();
