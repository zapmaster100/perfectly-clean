// Main Street runs counterclockwise, with seat 0 nearest the viewer. Only the
// junctions at the ends of a cross street are stops, not the crossings.
const Board = (() => {
  const G=typeof module!=='undefined'?require('./game.js'):Game;
  function layout(s, available, enlarged=false) {
    const rows=s.players.map(p=>p.row);
    const five=rows.length===5, top=five?[2,3]:[2], left=rows.length-1;
    const north=top.reduce((n,i)=>n+rows[i].length,0);
    const width=Math.max(320,available, (Math.max(north,rows[0].length)+1)*45,
      enlarged?Math.max(860,(north+1)*104,rows[0].length*108):0);
    const small=width<560, pad=small?7:16, split=five?(small?16:32):0;
    const step=Math.min(small?75:117,(width-2*pad-split)/Math.max(north,rows[0].length));
    const cardWidth=step-(small?5:10);
    const rail=small?54:70;
    const wide=Math.min(width*.23,small?79:111,(width-2*(pad+rail)-60)/2);
    const cardHeight=small?60:76;
    const pitch=cardHeight+(small?10:16);
    const inset=cardHeight/2+(small?73:96);
    const margin=inset+cardHeight/2+(small?46:62);
    const height=Math.ceil(Math.max(width*.70,2*margin+Math.max(rows[1].length,rows[left].length)*pitch));
    const points={}, seats=[], tracks=[];
    function line(i,x,y,dx,dy,w) {
      const row=rows[i], len=row.length;
      row.forEach((id,k)=>{
        const offset=k-(len-1)/2;
        points[id]={x:x+dx*offset,y:y+dy*offset,w,h:cardHeight,owner:i};
      });
      const vertical=dx===0;
      const yLabel=vertical?y-(len-1)*pitch/2-cardHeight/2-(small?17:21):i===0?height-(small?17:22):small?17:22;
      const hub=points[G.junction(i)];
      if(vertical)tracks[i]={x:i===left?pad+rail/2:width-pad-rail/2,y:hub.y,vertical:true};
      else tracks[i]={x:hub.x,y:i===0?height-(small?52:66):small?52:66,vertical:false};
      seats[i]={x,y:yLabel,w:vertical?wide:Math.min(width/2,Math.max(w*len,Math.min(130,width/2)))};
    }
    // Keep the two northern pay tracks apart when both junctions face the split.
    const overall=(north*step+split)/2;
    let next=width/2+overall;
    for(const i of top) {
      const span=rows[i].length*step;
      line(i,next-span/2,inset,-step,0,cardWidth);
      next-=span+split;
    }
    const span=small?144:184;
    for(const i of top) tracks[i].x=Math.max(span/2+pad,Math.min(width-span/2-pad,tracks[i].x));
    if(five && tracks[2].x-tracks[3].x<span+5) {
      tracks[2].x=width/2+span/2+3;tracks[3].x=width/2-span/2-3;
    }
    line(0,width/2,height-inset,step,0,cardWidth);
    tracks[0].x=Math.max(span/2+pad,Math.min(width-span/2-pad,tracks[0].x));
    line(1,width-pad-rail-wide/2,height/2,0,-pitch,wide);
    line(left,pad+rail+wide/2,height/2,0,pitch,wide);
    // Leave the inward face of each junction before turning toward the
    // opposite seat. A straight line can otherwise disappear under a shop.
    function port(id,other) {
      const a=points[id];
      const side=a.owner===1||a.owner===left;
      const tangent=side?'y':'x';
      const outward=side?'x':'y';
      const normal=side?(a.owner===1?-1:1):(a.owner===0?-1:1);
      const reach=side?a.w/2:a.h/2;
      const offset=five?Math.min(17,(side?a.h:a.w)*.22):0;
      const ends=G.cross(s,a.owner).map(G.junction).sort((u,v)=>points[u][tangent]-points[v][tangent]);
      const edge={x:a.x,y:a.y};
      edge[tangent]+=ends[0]===other?-offset:offset;
      const exit={...edge};
      exit[outward]+=normal*(reach+(small?5:8));
      const turn={...exit};
      const limit=pad+rail+wide+(small?12:20);
      if(!side) {
        const lane=ends[0]===other?0:8;
        turn.x=Math.min(width-limit-(8-lane),Math.max(limit+lane,turn.x));
      }
      turn[outward]+=normal*(small?8:13);
      return turn[tangent]===exit[tangent]?[edge,turn]:[edge,exit,turn];
    }
    const ring=rows.flat(), roads=[];
    ring.forEach((a,i)=>roads.push({a,b:ring[(i+1)%ring.length],cross:false}));
    rows.forEach((row,i)=>G.cross(s,i).forEach(j=>{
      if(j>i) {
        const a=G.junction(i), b=G.junction(j);
        const bends=[...port(a,b),...port(b,a).reverse()];
        roads.push({a,b,cross:true,bends});
      }
    }));
    const gaps=rows.map((row,i)=>{
      const n=row.length;
      return Array.from({length:n+1},(_,k)=>{
        const a=points[k?row[k-1]:rows[(i+rows.length-1)%rows.length].at(-1)];
        const b=points[k<n?row[k]:rows[(i+1)%rows.length][0]];
        const t=k===0 ? .65 : k===n ? .35 : .5;
        return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
      });
    });
    return {width,height,small,points,seats,tracks,roads,gaps};
  }
  return {layout};
})();
if(typeof module!=='undefined') module.exports=Board;
