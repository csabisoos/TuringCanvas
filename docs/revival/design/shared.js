// Shared by the static mockups only. Not product code.
const NS='http://www.w3.org/2000/svg';
const ICONS={
 select:'M5 3l12 8-5.5 1.2L9 17z',state:'M10 3a7 7 0 1 0 .01 0z',transition:'M3 14C6 6 12 5 16 9M16 4.5V9h-4.5',
 note:'M4 4h12v8l-4 4H4zM12 16v-4h4',trash:'M4 6h12M8 6V4h4v2M6 6l.7 10h6.6L14 6',undo:'M7 5L3.5 8.5 7 12M4 8.5h7a4 4 0 0 1 0 8H8',
 redo:'M13 5l3.5 3.5L13 12M16 8.5H9a4 4 0 0 0 0 8h3',play:'M6 4l10 6-10 6z',step:'M5 4l8 6-8 6zM16 4v12',back:'M15 4l-8 6 8 6zM4 4v12',
 first:'M16 4l-6 6 6 6M10 4l-6 6 6 6',open:'M3 6h5l2 2h7v8H3z',save:'M10 3v9M6 8.5l4 4 4-4M4 16h12',more:'M5 10h.01M10 10h.01M15 10h.01',
 fit:'M4 8V4h4M12 4h4v4M16 12v4h-4M8 16H4v-4',close:'M5 5l10 10M15 5L5 15',check:'M4 10.5l4 4 8-9',plus:'M10 4v12M4 10h12',minus:'M4 10h12',alert:'M10 3L2.5 16.5h15zM10 8v4M10 14.3h.01',list:'M7 5h9M7 10h9M7 15h9M4 5h.01M4 10h.01M4 15h.01'};
const ico=n=>`<svg class="ico" viewBox="0 0 20 20" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;
document.querySelectorAll('[data-i]').forEach(e=>e.insertAdjacentHTML('afterbegin',ico(e.dataset.i)));
const el=(n,a={},p)=>{const e=document.createElementNS(NS,n);for(const k in a)if(a[k]!=null)e.setAttribute(k,a[k]);p&&p.append(e);return e};
const nameTo=(t,s)=>{const m=/^([a-z]+)(\d+)$/i.exec(s);if(!m){t.textContent=s;return}
 const a=el('tspan',{'font-style':'italic'},t);a.textContent=m[1];const b=el('tspan',{dy:'.28em','font-size':'.68em'},t);b.textContent=m[2]};
function draw(sel,d){
 const svg=typeof sel==='string'?document.querySelector(sel):sel,R=d.r||30,A=d.arrow||11,S=Object.fromEntries(d.states.map(s=>[s.id,s]));
 const head=(g,x,y,a)=>el('path',{class:'ah',d:`M0 0L${-A*1.25} ${-A*.48}L${-A*.95} 0L${-A*1.25} ${A*.48}z`,transform:`translate(${x} ${y}) rotate(${a*180/Math.PI})`},g);
 const lab=(g,x,y,ls,anchor='middle')=>{const lh=d.lh||22,t=el('text',{class:'lb',x,'text-anchor':anchor},g);
  ls.forEach((l,i)=>{const s=el('tspan',{x,y:y+(i-(ls.length-1)/2)*lh+6},t);s.textContent=l})};
 for(const e of d.edges){const g=el('g',{class:'ed '+(e.cls||'')},svg),a=S[e.a],b=S[e.b];
  if(e.a===e.b){const up=e.down?1:-1,h=e.h||66,w=.5,y0=a.y+up*R*Math.cos(w),dx=R*Math.sin(w);
   const tipA=Math.atan2(-up,.0)-up*0; const ang=Math.atan2(y0-(a.y+up*(R+h)),dx-dx*2.6);
   const ex=a.x+dx,ey=y0,bx=ex-Math.cos(ang)*A,by=ey-Math.sin(ang)*A;
   el('path',{class:'ln',d:`M${a.x-dx} ${y0}C${a.x-dx*2.6} ${a.y+up*(R+h)} ${a.x+dx*2.6} ${a.y+up*(R+h)} ${bx} ${by}`},g);head(g,ex,ey,ang);
   const n=e.t.length;lab(g,a.x,a.y+up*(R+h*.75+14+(n-1)*(d.lh||22)/2),e.t);continue}
  const mx=(a.x+b.x)/2,my=(a.y+b.y)/2,L=Math.hypot(b.x-a.x,b.y-a.y),nx=(b.y-a.y)/L,ny=-(b.x-a.x)/L,k=e.bend||0,cx=mx+nx*k*2,cy=my+ny*k*2;
  const u=(p)=>{const l=Math.hypot(cx-p.x,cy-p.y);return[(cx-p.x)/l,(cy-p.y)/l]},ua=u(a),ub=u(b);
  const sx=a.x+ua[0]*R,sy=a.y+ua[1]*R,ex=b.x+ub[0]*(R+1),ey=b.y+ub[1]*(R+1);
  el('path',{class:'ln',d:`M${sx} ${sy}Q${cx} ${cy} ${ex+ub[0]*A} ${ey+ub[1]*A}`},g);head(g,ex,ey,Math.atan2(-ub[1],-ub[0]));
  const o=(k<0?-1:1)*((d.lo||20)+(e.t.length-1)*8+(e.off||0)+Math.abs(nx)*Math.max(0,Math.max(...e.t.map(t=>t.length))*4.5-4));lab(g,mx+nx*(k+o),my+ny*(k+o),e.t)}
 for(const s of d.states){const g=el('g',{class:'st '+(s.cls||'')},svg);
  if(s.init){el('path',{class:'ln',d:`M${s.x-R-46} ${s.y}H${s.x-R-A}`},g);head(g,s.x-R-1,s.y,0)}
  if(/sel/.test(s.cls))el('circle',{class:'selring',cx:s.x,cy:s.y,r:R+7},g);
  el('circle',{class:'c',cx:s.x,cy:s.y,r:R},g);if(s.acc)el('circle',{class:'c in',cx:s.x,cy:s.y,r:R-5},g);
  const t=el('text',{class:'nm',x:s.x,y:s.y+(d.ns||8),'text-anchor':'middle'},g);nameTo(t,s.id)}
}
// Two realistic machines used in all directions.
const DIV3=(o={})=>({r:32,...o,states:[{id:'q0',x:o.x||250,y:o.y||330,init:1,acc:1},{id:'q1',x:(o.x||250)+(o.dx||250),y:o.y||330,cls:o.selState},{id:'q2',x:(o.x||250)+2*(o.dx||250),y:o.y||330}],
 edges:[{a:'q0',b:'q0',t:['0']},{a:'q0',b:'q1',t:['1'],bend:26},{a:'q1',b:'q0',t:['1'],bend:26},{a:'q1',b:'q2',t:['0'],bend:26,cls:o.selEdge},{a:'q2',b:'q1',t:['0'],bend:26},{a:'q2',b:'q2',t:['1']}]});
const ANBN=(o={})=>({r:32,...o,states:[{id:'q0',x:o.x||250,y:o.y||330,init:1},{id:'q1',x:(o.x||250)+(o.dx||250),y:o.y||330,cls:'here'},{id:'q2',x:(o.x||250)+2*(o.dx||250),y:o.y||330,acc:1}],
 edges:[{a:'q0',b:'q0',t:['a, Z; aZ','a, a; aa']},{a:'q0',b:'q1',t:['b, a; ε'],cls:'was'},{a:'q1',b:'q1',t:['b, a; ε'],cls:'next'},{a:'q1',b:'q2',t:['ε, Z; Z']}]});
