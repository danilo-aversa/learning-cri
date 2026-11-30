import {wikiTopics,boundedWikiQuery} from './wiki-core.js?v=wiki2';
export const normalize=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/(^|[^\p{L}\p{N}])(\p{L}(?:\s*\.\s*\p{L})+)\.?(?=$|[^\p{L}\p{N}])/gu,(_,prefix,letters)=>prefix+letters.replace(/[.\s]/g,'')).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const tokens=s=>normalize(s).split(/\s+/).filter(Boolean);
const queryTokens=q=>[...new Set(tokens(boundedWikiQuery(q)))].slice(0,24);
function texts(x,lang){
 if(!x||typeof x!=='object')return '';
 if(typeof x[lang]==='string')return x[lang];
 if(Array.isArray(x[lang]))return texts(x[lang],lang);
 if(Array.isArray(x))return x.map(v=>texts(v,lang)).join(' ');
 if(typeof x.text==='string')return x.text;
 if(typeof x.label==='string')return x.label;
 return Object.values(x).map(v=>texts(v,lang)).join(' ');
}
function close(a,b){
 if(a.length<4||b.length<3||Math.abs(a.length-b.length)>1)return false;
 if(a.length===b.length){let first=-1,last=-1,count=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i]){if(first<0)first=i;last=i;count++}if(count===2&&last===first+1&&a[first]===b[last]&&a[last]===b[first])return true}
 let i=0,j=0,n=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue}if(++n>1)return false;if(a.length>b.length)i++;else if(b.length>a.length)j++;else{i++;j++}}return n+(a.length-i)+(b.length-j)<=1;
}
export function createWikiSearch(model,lang){
 const loc=v=>v?.[lang]??v?.it??'',collator=new Intl.Collator(lang,{sensitivity:'base',numeric:true});
 const docs=model.articles.map(a=>{
  const title=normalize(loc(a.title)),aliases=(a.aliases[lang]||[]).map(normalize),summary=normalize(loc(a.summary)),body=normalize(texts(a.blocks,lang)+' '+texts(a.fields,lang)),topics=normalize(a.topics.map(k=>loc(wikiTopics[k])).join(' '));
  return{a,title,aliases,summary,body,topics,words:[...new Set(tokens(title+' '+aliases.join(' ')))]};
 });
 return function search({q='',type='',topic='',module='',source='',letter='',sort='',ids=null}={}){
  const query=normalize(boundedWikiQuery(q)),terms=queryTokens(q),allowed=ids?new Set(ids):null;
  const result=[];
  for(const d of docs){
   const {a}=d;if(allowed&&!allowed.has(a.id)||type&&a.type!==type||topic&&!a.topics.includes(topic)||module&&!a.modules.has(module)||source&&!a.citations.some(c=>c.sourceId===source)||letter&&letter!=='#'&&d.title[0]!==normalize(letter)||letter==='#'&&/^[a-z]/.test(d.title))continue;
   let score=0,ok=true;
   for(const w of terms){let weight=d.title===query?100:d.aliases.includes(query)?95:d.title.startsWith(query)?85:d.title.includes(w)?75:d.aliases.some(x=>x.includes(w))?70:d.topics.includes(w)?55:d.summary.includes(w)?45:d.body.includes(w)?30:d.words.some(x=>close(w,x))?15:0;if(!weight){ok=false;break}score+=weight}
   if(ok)result.push({article:a,score});
  }
  const position=ids?new Map(ids.map((x,i)=>[x,i])):null;
  return result.sort((x,y)=>{const a=x.article,b=y.article;return (sort==='recent'&&position?position.get(a.id)-position.get(b.id):sort==='updated'?(b.updatedAt||'').localeCompare(a.updatedAt||''):sort==='za'?-collator.compare(loc(a.title),loc(b.title)):sort==='relevance'||!sort&&query?y.score-x.score:0)||collator.compare(loc(a.title),loc(b.title))||a.id.localeCompare(b.id)}).map(x=>x.article);
 }
}

// Return relevant body context when a match is not present in the short definition.
export function wikiExcerpt(a,lang,q){
 const loc=v=>v?.[lang]??v?.it??'',summary=loc(a.summary),terms=queryTokens(q);
 const clip=s=>s.length>420?s.slice(0,417).trimEnd()+'…':s;
 if(!terms.length||terms.some(w=>normalize(summary).includes(w)))return clip(summary);
 const body=(texts(a.blocks,lang)+' '+texts(a.fields,lang)).replace(/\s+/g,' ').trim();
 if(!body)return clip(summary);
 const words=body.split(' '),i=words.findIndex(w=>terms.some(t=>normalize(w).includes(t)));
 if(i<0)return clip(summary);const start=Math.max(0,i-8),end=Math.min(words.length,i+22);
 return clip((start?'… ':'')+words.slice(start,end).join(' ')+(end<words.length?' …':''));
}
