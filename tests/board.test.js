const test=require('node:test');
const assert=require('node:assert/strict');
const G=require('../game');
const Board=require('../board');
function table(n){
  return G.create(['Amber','Belle','Cal','Dean','Eve'].slice(0,n),8,()=>.5);
}
test('every road represents exactly one graph edge, with no new stops at the centre',()=>{
  for(const n of [4,5]){
    const s=table(n);
    for(const p of s.players) G.setBooks(s,[2,2]);
    for(let i=0;i<n;i++) G.open(s,s.market[0].id,i%3,1);
    const map=Board.layout(s,870);
    const graph=G.places(s);
    const edges=map.roads.flatMap(({a,b})=>[a+':'+b,b+':'+a]);
    assert.equal(new Set(edges).size,edges.length);
    assert.deepEqual(edges.sort(),Object.entries(graph).flatMap(([a,bs])=>bs.map(b=>a+':'+b)).sort());
    assert.equal(map.roads.filter(r=>r.cross).length,n===4?2:5);
    assert.equal(Object.keys(map.points).length,n*4);
    for(const p of s.players) assert.equal(map.gaps[s.players.indexOf(p)].length,p.row.length+1);
  }
});
test('routes can pass an occupied business or end there',()=>{
  const s=table(4);
  for(const p of s.players) G.setBooks(s,[3,3]);
  for(const p of s.players) G.open(s);
  const start=s.players[0].row[0], stop=s.players[1].row[0];
  const through=s.players[0].row.at(-1);
  s.players[0].cops=[start,through];
  assert.equal(G.targets(s,0)[through],2);
  assert.deepEqual(G.routes(s,start)[stop],[start,'j0',through,stop]);
  assert.equal(G.targets(s,0)[stop],3);
  assert.deepEqual(G.routes(s,start)[start],[start]);
  G.move(s,0,stop);
  assert.equal(s.visits.length,1);
  assert.equal(s.visits[0].id,stop);
  assert.equal(s.players[0].cash,18);
});
test('all stops stay on the table without overlap at phone and desktop sizes',()=>{
  for(const n of [4,5]){
    const s=table(n);
    for(const len of [1,3,4,6,11]){
      for(const [i,p] of s.players.entries()) {
        p.row=Array.from({length:len},(_,k)=>k===len>>1?'j'+i:'b'+i+'-'+k);
      }
      for(const width of [320,360,410,575,700,885,1100]){
        const {points,height,width:w}=Board.layout(s,width);
        const spots=Object.values(points);
        for(const [i,a] of spots.entries()){
          assert.ok(a.x>=a.w/2 && a.x<=w-a.w/2 && a.y>=a.h/2 && a.y<=height-a.h/2);
          for(const b of spots.slice(i+1)) assert.ok(Math.abs(a.x-b.x)>=(a.w+b.w)/2||Math.abs(a.y-b.y)>=(a.h+b.h)/2);
        }
      }
    }
  }
});
test('the first player’s rightmost card leads to the player seated on their right',()=>{
  for(const n of [4,5]) {
    const s=table(n), {points,roads}=Board.layout(s,840);
    const a=s.players[0].row,b=s.players[1].row;
    assert.ok(points[a[0]].x<points[a.at(-1)].x);
    assert.ok(points[b[0]].x>points[a.at(-1)].x);
    assert.ok(roads.some(r=>r.a===a.at(-1)&&r.b===b[0]&&!r.cross));
  }
});
test('cross streets leave the junction without running under a neighbouring card',()=>{
  for(const n of [4,5]){
    const s=table(n);
    for(const p of s.players) G.setBooks(s,[2,2]);
    for(let i=0;i<n;i++) G.open(s,s.market[0].id,i%4,1);
    for(const width of [320,390,550,840,950,1200]){
      const {roads,points}=Board.layout(s,width);
      for(const link of roads.filter(r=>r.cross)) {
        for(let j=1;j<link.bends.length;j++){
          const a=link.bends[j-1],b=link.bends[j];
          for(let t=0;t<=1;t+=.04){
            const x=a.x+(b.x-a.x)*t, y=a.y+(b.y-a.y)*t;
            for(const [id,p] of Object.entries(points)){
              if(id===link.a||id===link.b)continue;
              assert.ok(Math.abs(p.x-x)>p.w/2||Math.abs(p.y-y)>p.h/2,JSON.stringify({width,link,id,p,x,y}));
            }
          }
        }
      }
    }
  }
});
test('two-lane pay tracks stay inside the table and clear of labels and stops',()=>{
  for(const n of [4,5]){
    const s=table(n);
    for(const length of [3,4,6,11])for(const shift of [0,1,2]){
      for(const [i,p] of s.players.entries()){
        p.row=Array.from({length},(_,k)=>'b'+i+'-'+k);
        p.row[shift===0?0:shift===1?length>>1:length-1]='j'+i;
      }
      for(const width of [320,360,390,520,560,720,890,1110]){
        const {points,seats,tracks,height,width:w,small}=Board.layout(s,width);
        assert.equal(tracks.length,n);
        // Eight-week game: seven price steps and an Out space, plus borders.
        const boxes=tracks.map(t=>({...t,w:t.vertical?(small?50:60):(small?145:185),h:t.vertical?(small?113:137):(small?41:50)}));
        const labels=seats.map(t=>({...t,h:small?21:28}));
        for(const [i,a] of boxes.entries()){
          assert.ok(a.x-a.w/2>=0 && a.x+a.w/2<=w && a.y-a.h/2>=0 && a.y+a.h/2<=height);
          for(const b of [...Object.values(points),...labels,...boxes.slice(i+1)]){
            assert.ok(Math.abs(a.x-b.x)>=(a.w+b.w)/2||Math.abs(a.y-b.y)>=(a.h+b.h)/2,JSON.stringify({width,a,b}));
          }
        }
      }
    }
  }
});
