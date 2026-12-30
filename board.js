// Main Street runs counterclockwise, with seat 0 nearest the viewer. Only the
// junctions at the ends of a cross street are stops, not the crossings.
const Board = (() => {
  const G=typeof module!=='undefined'?require('./game.js'):Game;
  function layout(s, available, enlarged=false) {
    const rows=s.players.map(p=>p.row);
    const five=rows.length===5, top=five?[2,3]:[2], left=rows.length-1;
    const north=top.reduce((n,i)=>n+rows[i].length,0);
    const width=Math.max(320,available, Math.max(north,rows[0].length)*44+82,
      enlarged?Math.max(860,(north+1)*104,rows[0].length*108):0);
    const small=width<560, pad=small?7:16, split=five?(small?33:39):0;
    const endSpace=small?25:42;
    const step=Math.min(small?75:117,(width-2*endSpace-split)/Math.max(north,rows[0].length));
    const cardWidth=step-(small?5:10);
    const rail=small?13:20;
    const wide=Math.min(width*.23,small?79:111,(width-2*(pad+rail)-84)/2);
    const cardHeight=small?60:76, pitch=cardHeight+(small?10:16);
    // Match the vertical pay grid: a row per price, plus Out and the outer border.
    const payWidth=small?54:68, payHeight=s.rounds*(small?15:19)+1;
    const payGap=small?11:15, labelSpace=small?33:43;
    const topInset=labelSpace+payHeight+payGap+cardHeight/2;
    const bottomInset=labelSpace+cardHeight/2;
    const sideInset=pad+rail+wide;
    const points={}, seats=[], tracks=[];
    function line(i,x,y,dx,dy,w) {
      const row=rows[i], len=row.length, vertical=dx===0;
      const hubIndex=row.indexOf(G.junction(i));
      const slot=vertical?payHeight+payGap:0;
      row.forEach((id,k)=>{
        const offset=k-(len-1)/2;
        // Reserve the space directly above the junction on the side streets.
        const above=dy<0?k>hubIndex:k<hubIndex;
        points[id]={x:x+dx*offset,y:y+dy*offset+(above?-slot/2:slot/2),w,h:cardHeight,owner:i};
      });
      const hub=points[G.junction(i)];
      tracks[i]={x:hub.x,y:hub.y-cardHeight/2-payGap-payHeight/2,w:payWidth,h:payHeight,vertical:true};
      const yLabel=vertical?y-(len-1)*pitch/2-slot/2-cardHeight/2-(small?43:53):i===0?y+cardHeight/2+(small?17:22):small?17:22;
      seats[i]={x,y:yLabel,w:vertical?wide:Math.min(width/2,Math.max(w*len,Math.min(130,width/2)))};
    }
    const overall=(north*step+split)/2;
    let next=width/2+overall;
    for(const i of top) {
      const span=rows[i].length*step;
      line(i,next-span/2,topInset,-step,0,cardWidth);
      next-=span+split;
    }
    const sideRows=Math.max(rows[1].length,rows[left].length);
    const sideHeight=(sideRows-1)*pitch+cardHeight+payHeight+payGap;
    const sideTop=topInset+cardHeight/2+labelSpace+(small?28:35);
    const hubX=width/2+step*(rows[0].indexOf('j0')-(rows[0].length-1)/2);
    const touchesSide=Math.min(hubX,width-hubX)<sideInset+payWidth/2+(small?21:33);
    const clearance=touchesSide?payHeight+payGap+38:small?38:48;
    const height=Math.ceil(Math.max(width*.70,sideTop+sideHeight+clearance+cardHeight/2+bottomInset));
    const sideCentre=(sideTop+height-bottomInset-cardHeight/2-clearance)/2;
    line(0,width/2,height-bottomInset,step,0,cardWidth);
    line(1,width-sideInset+wide/2,sideCentre,0,-pitch,wide);
    line(left,sideInset-wide/2,sideCentre,0,pitch,wide);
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
      if(side){
        // Keep the cross streets in the central space even with uneven rows.
        const low=topInset+cardHeight/2+10;
        const high=height-bottomInset-cardHeight/2-payHeight-payGap-(small?10:14);
        turn.y=Math.min(high,Math.max(low,exit.y));
      }
      const limit=sideInset+(small?12:20);
      if(a.owner===0) {
        // The road leaves from the side of the pay chart, not behind its cubes.
        const track=tracks[0], flank=track.w/2+(small?9:12);
        let sign=ends[0]===other?-1:1;
        if(a.x+sign*flank<limit || a.x+sign*flank>width-limit)sign*=-1;
        const lane=ends[0]===other?0:7;
        const x=Math.max(limit,Math.min(width-limit,a.x+sign*(flank+lane)));
        const y=track.y+track.h/2+payGap/2;
        return [edge,{x:edge.x,y},{x,y},{x,y:track.y-track.h/2-(small?8:12)}];
      }
      if(!side) {
        const lane=ends[0]===other?0:8;
        turn.x=Math.min(width-limit-(8-lane),Math.max(limit+lane,turn.x));
      }
      turn[outward]+=normal*(small?8:13);
      return turn[tangent]===exit[tangent]?[edge,turn]:[edge,exit,turn];
    }
    const ring=rows.flat(), roads=[];
    ring.forEach((a,i)=>{
      const b=ring[(i+1)%ring.length], link={a,b,cross:false};
      const u=points[a],v=points[b];
      if(u.owner===v.owner && (u.owner===1||u.owner===left) && Math.abs(u.y-v.y)>pitch) {
        // Wrap the street around the pay chart on the outside of the table.
        const x=u.owner===left?pad+rail/2:width-pad-rail/2;
        link.bends=[u,{x,y:u.y},{x,y:v.y},v];
      }else if(u.owner!==v.owner && [u.owner,v.owner].some(i=>i===1||i===left)){
        // Run around the outside corners, not under the chart of a topmost junction.
        const x=u.owner===left||v.owner===left?pad+rail/2:width-pad-rail/2;
        link.bends=[u,{x,y:u.y},{x,y:v.y},v];
      }
      roads.push(link);
    });
    rows.forEach((row,i)=>G.cross(s,i).forEach(j=>{
      if(j>i) {
        const a=G.junction(i), b=G.junction(j);
        const bends=[...port(a,b),...port(b,a).reverse()];
        roads.push({a,b,cross:true,bends});
      }
    }));
    const gaps=rows.map((row,i)=>[0,row.length].map(at=>{
      const near=points[at?row.at(-1):row[0]];
      const direction=at?1:-1;
      const gap=small?16:19;
      if(i===1||i===left){
        const down=i===1?-direction:direction;
        const y=down<0 && near===points[G.junction(i)]?tracks[i].y-tracks[i].h/2-gap:near.y+down*(near.h/2+gap);
        return {at,x:near.x,y};
      }
      return {at,x:near.x+(i===0?direction:-direction)*(near.w/2+gap),y:near.y};
    }));
    return {width,height,small,points,seats,tracks,roads,gaps};
  }
  return {layout};
})();
if(typeof module!=='undefined') module.exports=Board;
