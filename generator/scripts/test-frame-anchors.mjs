// Check the meshes and carrier route embedded in a built WebGL figure (cm).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html = readFileSync(process.argv[2] || new URL('../../webgl.html', import.meta.url), 'utf8');
const d = JSON.parse(html.match(/^const D = (.*);$/m)[1]);
const route = vm.runInNewContext('(' + html.match(/function xChainRoute\([^]*?\n\}/)[0] + ')');
const mesh = n => d.meshes.filter(m => m.name === n);
const one = n => {const list=mesh(n); assert.equal(list.length,1,n); return list[0];};
const near = (a,b) => Math.abs(a-b)<1e-7;
const overlap = (a,b,c,e) => Math.min(b,e)-Math.max(a,c);
const inside = (p,b) => p.every((v,i)=>v>=b.min[i]-1e-7 && v<=b.max[i]+1e-7);
const rails = [one('side.far'),one('side.near')];
const [x0,,z] = rails[0].min, [x1] = rails[0].max;
const legs = mesh('stand.leg'), braces=mesh('stand.brace'), bearers=mesh('stand.bearer');
const errors=[]; function check(ok,msg){if(!ok && !errors.includes(msg)) errors.push(msg);}
for(const [i,b] of braces.entries()) {
  const {poly,F,s0,s1}=b;
  const area=poly.reduce((sum,[x,y],i)=>{const [u,v]=poly[(i+1)%poly.length];return sum+x*v-y*u;},0)/2;
  const det = F.a.reduce((s,v,i)=>s+v*(F.u[(i+1)%3]*F.v[(i+2)%3]-F.u[(i+2)%3]*F.v[(i+1)%3]),0);
  check(det>0 && area>0,'brace winding or local frame reversed');
  const top=poly.filter(p=>near(p[1],z)), foot=poly.filter(p=>p[1]<z-3);
  const point=(p,s)=>F.o.map((v,i)=>v+F.u[i]*p[0]+F.v[i]*p[1]+F.a[i]*s);
  check(top.length===2 && !near(top[0][0],top[1][0]),'brace lacks a rail contact face');
  for(const [vertices,targets] of [[top,rails],[foot,legs]]) check(targets.some(m=>vertices.every(p=>[s0,s1].every(s=>inside(point(p,s),m)))),'brace contact off its mating surface');
  const xs=legs.map(l=>l.min[0]); const leg=legs[i];
  if(leg.min[0]===Math.min(...xs)) check(top[0][0]>foot[0][0],'low-end brace points outward');
  if(leg.min[0]===Math.max(...xs)) check(top[0][0]<foot[0][0],'home-end brace points outward');
}
assert.equal(braces.length,legs.length);
for(const s of mesh('stand.support')) for(const [i,r] of rails.entries()) {
  check(near(s.max[2],r.min[2]) && overlap(s.min[1],s.max[1],r.min[1],r.max[1])>0,'cross support lacks rail seat');
  check(legs.some(l=>near(l.min[0],s.min[0]) && near(i?l.min[1]:l.max[1],i?s.max[1]:s.min[1])),'cross support detached from leg');
}
const pitch=bearers[1].min[0]-bearers[0].min[0];
for(const [i,m] of bearers.entries()) check(near(m.min[0],bearers[0].min[0]+i*pitch) && near(m.min[1],rails[0].max[1]) && near(m.max[1],rails[1].min[1]) && near(m.max[2],one('deck.ply').min[2]),'uneven or detached bearer');
check(near(bearers[0].min[0]-x0,x1-bearers.at(-1).max[0]) && pitch<=50.5,'bearer inset or span');
const base=mesh('xchain.trough')[0], fixed=one('xchain.fixed'), upper=mesh('xchain.upper').at(-1);
for(const m of mesh('box.bracket')) check(near(m.min[2],one('box.cabinet').max[2]) && near(m.max[2],z) && m.min[0]>=x0 && m.max[0]<=x1 && overlap(m.min[1],m.max[1],rails[1].min[1],rails[1].max[1])>0,'cabinet bracket detached');
const brackets=mesh('xchain.bracket');
for(let i=0;i<brackets.length;i+=2){const [up,arm]=brackets.slice(i,i+2);check(near(up.min[1],rails[1].max[1]) && up.max[2]>z && near(up.max[1],arm.min[1]) && near(arm.max[2],base.min[2]) && arm.min[0]>=base.min[0] && arm.max[0]<=base.max[0] && arm.max[1]>=base.max[1],'trough bracket detached');}
let lengths=[], floorMin=Infinity,floorMax=-Infinity;
for(let i=0;i<=256;i++){
  const gx=d.origin.x-d.rest.spx-i*d.machine.travel.x/256, dx=gx-d.rest.gx;
  const pts=route(d.routes,gx);const end=[...pts.at(-1)];end[0]-=dx;
  check(inside(pts[0],fixed) && inside(end,upper),'carrier terminal off bracket');
  lengths.push(pts.slice(1).reduce((s,p,i)=>s+Math.hypot(...p.map((v,k)=>v-pts[i][k])),0));
  for(const p of pts.filter(p=>near(p[2],pts[0][2]))){floorMin=Math.min(floorMin,p[0]);floorMax=Math.max(floorMax,p[0]);check(p[0]>=base.min[0] && p[0]<=base.max[0] && near(p[2]-2.2,base.max[2]),'carrier lower run off trough');}
}
check(Math.max(...lengths)-Math.min(...lengths)<1e-6,'carrier length changes during travel');
console.log(JSON.stringify({braces:braces.length,bearers:bearers.length,pitch,table:[x0,x1],cabinet: [one('box.cabinet').min[0],one('box.cabinet').max[0]],trough:[base.min[0],base.max[0]],fixedX:d.routes.xchain.fixedX,bracketX:brackets.filter((_,i)=>i%2===0).map(m=>m.min[0]),poses:lengths.length,lowerRun:[floorMin,floorMax],carrierLength:[Math.min(...lengths),Math.max(...lengths)],errors},null,2));
assert.deepEqual(errors,[]);
