// 頒獎台上認輸的路人：讀 models/folk.bin 組成可以擺姿勢的小人
import * as THREE from '../../xiancao/lib/r187/three.module.js';
export const PM=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.82,metalness:0,envMapIntensity:.5});
const G={};
const open=async url=>{const b=await(await fetch(url)).arrayBuffer(),n=new DataView(b).getUint32(0,true);return[b,JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n))),4+n]};
/* 讀一個零件：位置、法線、面；顏色另外處理 */
function part(b,o,d){const g=new THREE.BufferGeometry(),a=new Int16Array(b.slice(o+d.o[0],o+d.o[0]+d.v*6)),pos=new Float32Array(d.v*3);for(let i=0;i<pos.length;i++)pos[i]=a[i]/32767*d.m;
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(new Int8Array(b.slice(o+d.o[1],o+d.o[1]+d.v*3)),3,true));g.setIndex(new THREE.BufferAttribute(new Uint16Array(b.slice(o+d.o[3],o+d.o[3]+d.i*2)),1));return[g,new Uint8Array(b,o+d.o[2],d.v*3)]}
export async function loadFolk(url){const[b,h,o]=await open(url);
  for(const p of h){const q=G[p.k]={s:p.s,w:p.w};for(const k in p.parts){const[g,c8]=part(b,o,p.parts[k]),col=new Float32Array(c8.length);for(let i=0;i<col.length;i++){const c=c8[i]/255;col[i]=c*c}g.setAttribute('color',new THREE.BufferAttribute(col,3));q[k]=g}}}
const cuFaceG=new THREE.SphereGeometry(.336,20,14,Math.PI/2-.82,1.64,.98,1.36);
const CUF={};function cuFace(k,look=''){const id=k+look;if(CUF[id])return CUF[id];const c=document.createElement('canvas');c.width=256;c.height=208;const g=c.getContext('2d');g.lineCap=g.lineJoin='round';const L=70,R_=186,Y=78,ink='#2a1a12';
  const each=f=>{f(L,-1);f(R_,1)},line=(w,col,f)=>{g.strokeStyle=col;g.lineWidth=w;g.beginPath();f();g.stroke()};
  const oval=(rx=12,ry=20)=>each(x=>{g.fillStyle=ink;g.beginPath();g.ellipse(x,Y,rx,ry,0,0,7);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(x-3,Y-9,4.5,0,7);g.fill()}),brow=(d,y=38)=>each((x,s)=>line(9,ink,()=>{g.moveTo(x-20,y+s*d);g.lineTo(x+20,y-s*d)})),arc=(up)=>each(x=>line(9,ink,()=>{g.arc(x,Y+(up?8:-6),17,up?Math.PI*1.12:.12*Math.PI,up?Math.PI*1.88:.88*Math.PI)})),wide=()=>each(x=>{g.fillStyle='#fff';g.strokeStyle=ink;g.lineWidth=6;g.beginPath();g.arc(x,Y,23,0,7);g.fill();g.stroke();g.fillStyle=ink;g.beginPath();g.arc(x,Y,7,0,7);g.fill()});
  const cheek=(a=.75,r=19)=>{g.globalAlpha=a;g.fillStyle='#f5849d';for(const x of[38,218]){g.beginPath();g.ellipse(x,118,r,r*.62,0,0,7);g.fill()}g.globalAlpha=1};
  const open=(w,h,y=134,t=1)=>{g.fillStyle='#7a2320';g.beginPath();g.ellipse(128,y,w,h,0,0,7);g.fill();if(t){g.fillStyle='#ff8a8a';g.beginPath();g.ellipse(128,y+h*.5,w*.6,h*.4,0,0,7);g.fill()}};
  if(k==='happy'){oval();cheek();line(7,'#8a3f2c',()=>g.arc(128,118,17,.15*Math.PI,.85*Math.PI))}
  else if(k==='meh'){oval();cheek(.4);line(7,'#8a3f2c',()=>{g.moveTo(112,132);g.lineTo(144,132)})}
  else if(k==='mad'){oval();brow(9,42);line(8,'#8a3f2c',()=>g.arc(128,150,17,1.15*Math.PI,1.85*Math.PI))}
  else if(k==='rage'){oval(14,17);brow(14,46);g.fillStyle='#fff';g.strokeStyle='#5a1a16';g.lineWidth=6;g.beginPath();g.roundRect(96,120,64,30,10);g.fill();g.stroke();line(4,'#5a1a16',()=>{g.moveTo(96,135);g.lineTo(160,135);for(const x of[112,128,144]){g.moveTo(x,120);g.lineTo(x,150)}})}
  else if(k==='yum'){arc(1);cheek(.95,23);open(24,20)}
  else if(k==='shock'){wide();open(11,15,138,0)}
  else if(k==='hot'){each((x,s)=>line(10,ink,()=>{g.moveTo(x-s*15,Y-15);g.lineTo(x+s*13,Y);g.lineTo(x-s*15,Y+15)}));open(28,26,138)}
  else if(k==='cold'){wide();g.fillStyle='#fff';g.strokeStyle=ink;g.lineWidth=5;g.beginPath();g.roundRect(98,122,60,24,8);g.fill();g.stroke();line(4,ink,()=>{g.moveTo(98,134);for(let i=0;i<=10;i++)g.lineTo(98+i*6,134+(i%2?5:-5))})}
  else if(k==='puff'){arc(1);cheek(1,26);g.fillStyle='#c2524a';g.beginPath();g.arc(128,132,8,0,7);g.fill()}
  else if(k==='wry'){each(x=>{g.fillStyle='#fff';g.strokeStyle=ink;g.lineWidth=6;g.beginPath();g.arc(x,Y,20,0,7);g.fill();g.stroke();g.fillStyle=ink;g.beginPath();g.arc(x+5,Y-11,7,0,7);g.fill();line(9,ink,()=>{g.moveTo(x-22,Y-13);g.lineTo(x+22,Y-13)})});line(7,'#8a3f2c',()=>{g.moveTo(112,136);g.quadraticCurveTo(128,128,146,138)})}
  if(look==='old'){for(const s of[-1,1])line(4,'rgba(120,70,45,.55)',()=>{g.moveTo(128+s*34,112);g.quadraticCurveTo(128+s*44,126,128+s*38,142)})}
  else if(look==='stub'){g.fillStyle='rgba(70,55,50,.35)';for(let i=0;i<26;i++){g.beginPath();g.arc(92+(i*37%74),156+(i*13%24),2.4,0,7);g.fill()}}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return CUF[id]=new THREE.MeshBasicMaterial({map:t,transparent:true,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-2})}
export function mkFolk(k,face='hot'){const Q=G[k],g=new THREE.Group(),head=new THREE.Group();head.position.y=1;g.add(head);
  const M=(geo,par)=>{const m=new THREE.Mesh(geo,PM);m.castShadow=m.receiveShadow=true;par.add(m);return m};M(Q.body,g);M(Q.head,head);
  const fc=new THREE.Mesh(cuFaceG,cuFace(face,k==='ama'?'old':k==='office'?'':'stub'));fc.scale.set(1.075,.985,1.012);fc.renderOrder=2;head.add(fc);
  const pv=(geo,x,y,mir)=>{const p=new THREE.Group();p.position.set(x,y,0);const m=M(geo,p);if(mir)m.scale.x=-1;g.add(p);return p};
  return{g,head,legL:pv(Q.leg,-.115*Q.w,.22,1),legR:pv(Q.leg,.115*Q.w,.22),armL:pv(Q.arm,-.255*Q.w,.62,1),armR:pv(Q.arm,.255*Q.w,.62)}}
