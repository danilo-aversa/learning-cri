// Synchronous, bounded intrinsic geometry for approved data-image types. Avoid
// unstable marker coordinates before the browser asynchronously decodes the image.
export function presentationImageSize(src){
 if(typeof src!=='string'||src.length>350000)return null;
 try{
  const match=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(src);if(!match)return null;
  const raw=atob(match[2]),b=Uint8Array.from(raw,c=>c.charCodeAt(0)),v=new DataView(b.buffer),str=(i,n)=>raw.slice(i,i+n),u24=i=>b[i]+b[i+1]*256+b[i+2]*65536;
  let w=0,h=0;
  if(match[1]==='png'&&b.length>=24&&str(12,4)==='IHDR'){w=v.getUint32(16);h=v.getUint32(20)}
  else if(match[1]==='jpeg'&&b[0]===255&&b[1]===216){
   for(let i=2;i+4<b.length;){if(b[i++]!==255)break;while(b[i]===255)i++;const marker=b[i++];if(marker===217||marker===218)break;if(marker===1||marker>=208&&marker<=215)continue;if(i+2>b.length)break;const size=v.getUint16(i);if(size<2||i+size>b.length)break;if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)&&size>=7){h=v.getUint16(i+3);w=v.getUint16(i+5);break}i+=size}
  }else if(match[1]==='webp'&&str(0,4)==='RIFF'&&str(8,4)==='WEBP'){
   for(let i=12;i+8<=b.length;){const kind=str(i,4),n=v.getUint32(i+4,true),o=i+8;if(o+n>b.length)break;
    if(kind==='VP8X'&&n>=10){w=u24(o+4)+1;h=u24(o+7)+1;break}
    if(kind==='VP8L'&&n>=5&&b[o]===47){const bits=v.getUint32(o+1,true);w=(bits&0x3fff)+1;h=((bits>>>14)&0x3fff)+1;break}
    if(kind==='VP8 '&&n>=10&&b[o+3]===157&&b[o+4]===1&&b[o+5]===42){w=v.getUint16(o+6,true)&0x3fff;h=v.getUint16(o+8,true)&0x3fff;break}
    i=o+n+(n%2);
   }
  }
  return w>0&&h>0&&w<=32768&&h<=32768?{width:w,height:h}:null;
 }catch{return null}
}
export function projectionImagePlacement(src,maxWidth=536,maxHeight=300){const d=presentationImageSize(src);if(!d)return null;const k=Math.min(maxWidth/d.width,maxHeight/d.height);return {width:Math.max(1,Math.round(d.width*k)),height:Math.max(1,Math.round(d.height*k))}}
