(() => {
  const G=Game, app=document.getElementById('app');
  const colors=['#f3bc43','#67c8c0','#eb836f','#99b5ef','#c6a1de'];
  const defaultNames=['Player 1','Player 2','Player 3','Player 4','Player 5'];
  const key='perfectly-clean.v1';
  let s=null, mode='solo', count=5, rounds=6, names=defaultNames.slice();
  let opened=false, draft=[], choice=null, slot=null, cop=null, target=null, selectedOffer=0, error='', funding=false;
  let saved=null;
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
  const who=i=>'<span class="who">'+dot(i)+name(i)+'</span>';
  const btn=(label,act,cls='',val='',disabled=false)=>'<button type="button" class="'+cls+'" data-act="'+act+'" data-val="'+esc(val)+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
  const bot=i=>mode==='solo'&&i!==0;
  const report=()=>s.reports[s.reports.length-1];
  function clearSelection(){
    opened=false;funding=false;draft=[];choice=null;slot=null;cop=null;target=null;selectedOffer=0;error='';
  }
  function sync(){
    clearSelection();
    // Bot decisions are displayed if a human is affected; no bot sees hidden books.
    let steps=0;
    while(s && mode==='solo' && steps++<100) {
      const v=G.current(s);
      if (['market','move','books'].includes(s.phase) && bot(G.actor(s))) Bots.act(s);
      else if(s.phase==='claim'&&bot(v.owner)&&bot(v.auditor)) Bots.act(s);
      else if(s.phase==='decision'&&bot(v.auditor)&&bot(v.owner)) Bots.act(s);
      else if(s.phase==='result'&&bot(v.auditor)&&bot(v.owner)) Bots.act(s);
      else break;
    }
    if(s && s.phase==='move') cop=player(G.actor(s)).spent[0]?1:0;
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
      '</section></div>';
  }
  function header(){
    return '<header><div class="brand">PERFECTLY CLEAN</div><span class="week">Week '+s.round+' / '+s.rounds+'</span><div class="grow"></div>'+
      btn('Rules','help')+btn('End game','reset','quiet')+'</header>';
  }
  function ledger(i){
    const p=player(i), prior=p.last;
    return '<div class="statline"><span>Clean cash</span><strong>'+money(p.cash)+'</strong></div>'+
      (prior?'<div class="statline"><span>Last week’s profit</span><strong>'+signed(prior.profit)+'</strong></div>':'');
  }
  function books(){
    const i=G.actor(s), p=player(i), ids=G.businesses(p);
    const left=6-draft.reduce((a,b)=>a+b,0);
    let body='<div class="private"><div class="kicker">Private books</div><h2>'+who(i)+'</h2>';
    if(!opened) return body+'<p>'+(mode==='solo'?'Set your books for week '+s.round+'.':'Pass the device to '+name(i)+'. Everyone else, look away.')+'</p>'+btn('Open my books','open-books','primary stretch')+'</div>';
    body+=ledger(i)+'<div class="statline"><span>White cubes in reserve</span><strong>'+left+' / 6</strong></div><p>Use up to three cubes per business. Hold some back to cover a new purchase.</p>';
    body+='<div class="booklist">'+ids.map((id,k)=>{
      const cubes=draft[k],guard=p.cops.includes(id);
      return '<div class="bookrow"><div><strong>'+esc(s.cards[id].name)+'</strong><small>'+money(G.income(cubes))+' income'+(guard?' · Your cop here':'')+'</small></div>'+
        btn('−','minus','step',k,cubes===0)+cubeRow(cubes)+btn('+','plus','step',k,cubes===3||left===0)+'</div>';
    }).join('')+'</div>';
    return body+'<div class="actions">'+btn('Hide','hide')+btn('Seal books','seal','primary stretch')+'</div></div>';
  }
  function cubeRow(n) {
    return '<span class="cubes" aria-label="'+n+' white cubes">'+[0,1,2].map(i=>'<i class="'+(i<n?'full':'')+'"></i>').join('')+'</span>';
  }
  function badge(i,n) {
    return '<span class="badge" '+color(i)+' title="'+name(i)+' · Cop '+(n+1)+'">'+esc(player(i).name[0].toUpperCase())+(n+1)+'</span>';
  }
  function space(id,d) {
    const j=G.isJunction(id), card=s.cards[id], loc=G.occupants(s,id);
    const available=d && d[id]!==undefined;
    const info=j?'Cross to '+G.cross(s,Number(id.slice(1))).map(name).join(' / '):esc(card.name);
    const label=j?'Junction · '+info:info;
    const members=loc.map(x=>badge(x.i,x.n)).join('');
    const active=s.phase==='move'&&player(G.actor(s)).cops[cop]===id;
    const classes='space '+(j?'junction':'shop')+(available?' reachable':'')+(target===id?' selected':'')+(active?' origin':'');
    const revealed=s.phase==='result'&&s.results.at(-1)?.id===id&&s.results.at(-1).cubes!==null;
    const inner= j?'<span class="cross">✚</span><small>'+G.cross(s,Number(id.slice(1))).map(x=>esc(player(x).name.slice(0,3))).join(' / ')+'</small>':
      '<span class="shopname">'+info+'</span>'+(revealed?cubeRow(s.results.at(-1).cubes):'<span class="shutter"></span>');
    const details=(available?'<span class="dist">'+(d[id]===0?'Stay':d[id])+'</span>':'')+'<span class="badges">'+members+'</span>';
    return available?'<button class="'+classes+'" aria-label="'+label+', '+d[id]+' spaces" data-act="target" data-val="'+id+'">'+inner+details+'</button>':
      '<div class="'+classes+'" title="'+label+'">'+inner+details+'</div>';
  }
  function street(){
    const moving=s.phase==='move', d=moving?G.targets(s,cop):null;
    const buying=s.phase==='market'&&choice;
    return '<section class="street"><div class="sectionhead"><h2>Main Street</h2><span>'+(moving?'Highlighted stops are in reach':buying?'Choose a gap in your row':'Rows connect from right to left')+'</span></div>'+
      s.players.map((p,i)=>{
        const active=(s.phase==='market'||moving)&&i===G.actor(s);
        const row=p.row.map((id,k)=>(buying&&active?gap(k):'')+space(id,d)).join('')+(buying&&active?gap(p.row.length):'');
        return '<div class="lane '+(active?'active':'')+'" '+color(i)+'><div class="owner">'+who(i)+'<small>'+G.businesses(p).length+' open</small></div><div class="row">'+row+'</div></div>';
      }).join('')+'</section>';
  }
  const gap=k=>btn('+','gap','gap '+(slot===k?'picked':''),k);
  function bank(){
    const data=report();
    if(!data) return '';
    return '<section class="bank"><div class="sectionhead"><h2>Bank report</h2><span>Week '+s.reports.length+'</span></div><table><thead><tr><th>Player</th><th>Net profit</th><th>Top deposit</th></tr></thead><tbody>'+
      data.map((r,i)=>'<tr><td>'+who(i)+'</td><td>'+r.band+'</td><td>'+money(r.biggest)+'</td></tr>').join('')+'</tbody></table></section>';
  }
  function turnPanel(){
    const i=G.actor(s), p=player(i);
    const title='<div class="kicker">'+(s.phase==='market'?'Market':'Patrol · Pass '+(s.turn<s.players.length?1:2)+' of 2')+'</div><h2>'+who(i)+'</h2>';
    if(s.phase==='market') {
      const choices=s.market.map(c=>btn(esc(c.name),'buy','market-card '+(choice===c.id?'picked':''),c.id)).join('');
      const shelf='<div class="market">'+choices+'</div>';
      if(!choice) return title+'<p>Open one business for free, or pass.</p>'+shelf+btn('Pass','pass','stretch');
      const label=slot===null?'Select a + in your row':slot===0?'Left end':slot===p.row.length?'Right end':'Before '+(G.isJunction(p.row[slot])?'the junction':esc(s.cards[p.row[slot]].name));
      return title+'<p>Place your new business using a + in your row.</p>'+shelf+'<div class="statline"><span>Location</span><strong>'+label+'</strong></div>'+
      '<div class="actions">'+btn('Cancel','cancel')+btn('Place business','place','primary stretch','',slot===null)+'</div>';
    }
    const d=G.targets(s,cop);
    const choices=p.cops.map((loc,n)=>btn(badge(i,n)+' Cop '+(n+1),'cop',cop===n?'picked':'',n,p.spent[n])).join('');
    let info='<p>Pick a highlighted destination. Your cop can travel up to three spaces.</p>';
    if (!Object.keys(d).length) return title+'<p>Not enough cash to pay this cop. No junction is in reach.</p>'+btn('Return home','recall','primary stretch');
    if(target) {
      const j=G.isJunction(target), card=s.cards[target];
      const label=j?'Wait at '+name(+target.slice(1))+'’s junction':(card.owner===i?'Guard ':'Visit ')+esc(card.name);
      info='<div class="statline"><strong>'+label+'</strong><span>'+(j?'Free':'$9')+'</span></div>'+
        '<p>'+(j?'No audit or guard duty.':card.owner===i?'Your books stay closed.':'You can negotiate before opening the books.')+'</p>';
    }
    return title+'<div class="modes">'+choices+'</div>'+info+
      btn('Confirm move','move','primary stretch','',!target)+
      (p.cash<G.FEE?'<p>Only free stops are available.</p>':'');
  }
  function encounter(){
    const v=G.current(s), card=s.cards[v.id], key=esc(card.name);
    const a=v.auditor,b=v.owner;
    const title='<div class="kicker">Visit '+(s.decisions+1)+' of '+s.visits.length+'</div><h2>'+key+'</h2>'+
      '<div class="statline"><span>Owner</span>'+who(b)+'</div><div class="statline"><span>Auditor</span>'+who(a)+'</div>';
    if(s.phase==='claim') {
      if(bot(b))return title+'<p>'+name(b)+' is about to make a claim.</p>'+btn('Hear the owner','bot','primary stretch');
      return title+'<p>'+name(b)+', make your claim. You can also offer clean cash to keep the books closed.</p>'+
        '<label>Offer to walk away ($)<input id="offer" type="number" inputmode="numeric" min="0" step="1" value="'+selectedOffer+'"></label>'+
        btn('“My books are perfectly clean.”','claim','primary stretch');
    }
    if(s.phase==='decision') {
      return title+'<blockquote>“My books are perfectly clean.”</blockquote>'+
        '<p>'+(v.offer?'The owner offers '+money(v.offer)+' to walk away.':'No cash offer.')+'</p>'+
        (bot(a)?btn('Hear the auditor’s decision','bot','primary stretch'):
          '<p>Talk it over, then decide. The $9 fee is already paid.</p>'+
          '<div class="statline"><span>If you find anything dirty</span><strong>+$12</strong></div>'+
          '<div class="statline"><span>If the books are clean</span><strong>−$9</strong></div>'+
          '<div class="actions">'+btn(v.offer?'Take '+money(v.offer):'Walk away','walk')+btn('Lift screen','inspect','primary stretch')+'</div>'+
          (!bot(b)?btn('Revise offer','revise','quiet stretch'):''));
    }
    const r=s.results.at(-1), open=r.cubes!==null;
    const status={clean:'Perfect books',warning:'Income forfeited',closed:'Business closes','backed down':'Books stay closed'}[r.outcome];
    return title+'<div class="reveal">'+(open?cubeRow(r.cubes):'<span class="shutter"></span>')+'<h3>'+status+'</h3></div>'+
      '<div class="statline"><span>Auditor, after fee</span><strong>'+signed(r.auditorNet)+'</strong></div>'+
      '<div class="statline"><span>Owner’s cash transfer</span><strong>'+signed(r.transfer)+'</strong></div>'+
      btn(s.decisions+1===s.visits.length?'Settle week':'Next visit','next','primary stretch');
  }
  function journal(){
    return s.log.length?'<details class="journal"><summary>Week '+s.round+' activity</summary>'+s.log.map(x=>'<p>'+esc(x)+'</p>').join('')+'</details>':'';
  }
  function result(){
    const order=s.players.map((p,i)=>({i,cash:p.cash})).sort((x,y)=>y.cash-x.cash);
    const winners=order.filter(x=>x.cash===order[0].cash);
    return '<div class="private"><div class="kicker">Final balances</div><h2>'+winners.map(x=>name(x.i)).join(' &amp; ')+(winners.length===1?' wins':' tie')+'</h2>'+
    order.map(x=>'<div class="statline">'+who(x.i)+'<strong>'+money(x.cash)+'</strong></div>').join('')+
    '<div class="actions">'+btn('New game','new','primary stretch')+'</div></div>';
  }
  function publicGame(){
    const panel=s.phase==='report'?'<div class="kicker">End of week '+s.round+'</div><h2>Settled</h2><p>All business income, cop fees and transfers are included in the bank report. Exact cash balances remain private.</p>'+btn(s.round===s.rounds?'Reveal final balances':'Set next week’s books','advance','primary stretch'):
      ['market','move'].includes(s.phase)?turnPanel():encounter();
    return '<div class="game"><div class="side"><section class="controls">'+panel+(error?'<p role="alert" class="error">'+esc(error)+'</p>':'')+'</section>'+bank()+journal()+'</div>'+street()+'</div>';
  }
  function render(){
    let body;
    if (!s) body=lobby();
    else if(s.phase==='market'&&funding) body=header()+fund();
    else {
      const privatePhase=s.phase==='books'||s.phase==='end';
      body=header()+(privatePhase?(s.phase==='end'?result():books()):publicGame());
      if(error&&privatePhase) body+='<p class="error" role="alert">'+esc(error)+'</p>';
    }
    app.innerHTML=body;
    const focus=app.querySelector?.('.space.selected, .gap.picked, .origin');
    if(focus) {
      const row=focus.closest('.row');
      if(row.scrollWidth>row.clientWidth) row.scrollLeft=focus.offsetLeft-row.offsetLeft-row.clientWidth/2+focus.clientWidth/2;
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
      case 'resume':s=saved.s;mode=saved.mode;break;
      case 'open-books':
        opened=true;
        draft=G.businesses(player(i)).map(id=>s.cards[id].cubes);
        return render();
      case 'hide':opened=false;draft=[];return render();
      case 'plus':case 'minus':draft[+val]+=action==='plus'?1:-1;return render();
      case 'seal':G.setBooks(s,draft);break;
      case 'pass':G.open(s);break;
      case 'buy':choice=val;slot=null;return render();
      case 'gap':slot=+val;return render();
      case 'cancel':choice=slot=null;return render();
      case 'open-purchase':opened=true;draft=[Math.min(3,player(i).reserve)];return render();
      case 'place':
        if(!opened) {
          funding=true;return render();
        }
        G.open(s,choice,slot,opened?draft[0]:0);break;
      case 'cop':cop=+val;target=null;return render();
      case 'target':target=val;return render();
      case 'move':G.move(s,cop,target);break;
      case 'recall':G.move(s,cop,G.junction(i));break;
      case 'claim':
        selectedOffer=Number(document.getElementById('offer').value);
        G.offer(s,selectedOffer);break;
      case 'revise':selectedOffer=G.current(s).offer;s.phase='claim';return render();
      case 'walk':case 'inspect':G.decide(s,action==='inspect');break;
      case 'next':G.next(s);break;
      case 'bot':Bots.act(s);break;
      case 'advance':G.advance(s);break;
      default:return;
    }
    sync();
  }
  function fund(){
    const p=player(G.actor(s)), max=Math.min(p.reserve,3);
    if(!opened) return '<div class="private"><div class="kicker">Private purchase</div><h2>'+who(G.actor(s))+'</h2><p>Set your new books in private.</p>'+btn('Open purchase','open-purchase','primary stretch')+'</div>';
    const k=draft[0];
    return '<div class="private"><div class="kicker">Private purchase</div><h2>'+who(G.actor(s))+'</h2><p>Only the owner should look. Set the books for your new business from your reserve.</p>'+
      '<div class="bookrow"><div><strong>'+esc(s.market.find(c=>c.id===choice).name)+'</strong><small>'+money(G.income(k))+' income</small></div>'+
      btn('−','minus','step',0,k===0)+cubeRow(k)+btn('+','plus','step',0,k===max)+'</div>'+
      '<div class="statline"><span>Remaining in reserve</span><strong>'+(p.reserve-k)+'</strong></div>'+
      btn('Seal and place','place','primary stretch')+'</div>';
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
