// QR Code Model 2, Version 5-L, byte mode, mask 0. Restricted to ASCII pairing URLs.
export function qrMatrix(text){
 if(typeof text!=='string'||text.length<1||text.length>106||/[^\x20-\x7e]/.test(text))throw Error('QR payload out of range');
 const size=37,data=[],bits=[];
 const append=(n,len)=>{for(let i=len-1;i>=0;i--)bits.push((n>>>i)&1)};
 append(4,4);append(text.length,8);for(const c of text)append(c.charCodeAt(0),8);
 append(0,Math.min(4,864-bits.length));while(bits.length%8)bits.push(0);
 for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((a,b)=>a*2+b,0));
 for(let pad=0;data.length<108;pad++)data.push(pad%2?17:236);
 function mul(a,b){let v=0;while(b){if(b&1)v^=a;b>>>=1;a<<=1;if(a&256)a^=285}return v}
 let generator=[1],root=1;
 for(let i=0;i<26;i++){const next=Array(generator.length+1).fill(0);generator.forEach((v,j)=>{next[j]^=v;next[j+1]^=mul(v,root)});generator=next;root=mul(root,2)}
 const work=[...data,...Array(26).fill(0)];
 for(let i=0;i<data.length;i++){const factor=work[i];for(let j=0;j<generator.length;j++)work[i+j]^=mul(generator[j],factor)}
 const words=[...data,...work.slice(108)],matrix=Array.from({length:size},()=>Array(size).fill(null));
 function set(x,y,v){if(x>=0&&y>=0&&x<size&&y<size)matrix[y][x]=!!v}
 for(const [cx,cy] of [[3,3],[size-4,3],[3,size-4]])for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const d=Math.max(Math.abs(dx),Math.abs(dy));set(cx+dx,cy+dy,d!==2&&d!==4)}
 for(let i=8;i<size-8;i++){set(6,i,i%2===0);set(i,6,i%2===0)}
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(30+dx,30+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);
 const format=0x77c4,bit=i=>(format>>>i)&1;
 for(let i=0;i<6;i++)set(8,i,bit(i));set(8,7,bit(6));set(8,8,bit(7));set(7,8,bit(8));for(let i=9;i<15;i++)set(14-i,8,bit(i));
 for(let i=0;i<8;i++)set(size-1-i,8,bit(i));for(let i=8;i<15;i++)set(8,size-15+i,bit(i));set(8,size-8,true);
 let k=0,up=true;for(let right=size-1;right>=1;right-=2){if(right===6)right=5;for(let vert=0;vert<size;vert++){const y=up?size-1-vert:vert;for(let j=0;j<2;j++){const x=right-j;if(matrix[y][x]!==null)continue;const v=k<words.length*8?(words[k>>>3]>>>(7-(k&7)))&1:0;set(x,y,v^((x+y)%2===0?1:0));k++}}up=!up}
 return matrix;
}
export function qrElement(text,label){
 const matrix=qrMatrix(text),ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 45 45');svg.setAttribute('class','live-qr');svg.setAttribute('role','img');svg.setAttribute('aria-label',label);svg.setAttribute('shape-rendering','crispEdges');
 const bg=document.createElementNS(ns,'rect');bg.setAttribute('width','45');bg.setAttribute('height','45');bg.setAttribute('fill','var(--white)');svg.append(bg);
 const path=document.createElementNS(ns,'path');let d='';matrix.forEach((row,y)=>row.forEach((v,x)=>{if(v)d+='M'+(x+4)+' '+(y+4)+'h1v1h-1z'}));path.setAttribute('d',d);path.setAttribute('fill','var(--live-black)');svg.append(path);return svg
}
