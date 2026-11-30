// Deterministic live presentation plan: no new content, no grading, one question per frame.
export function liveFrames(lesson,pilot,questionFor){
 if(!lesson)return [];
 const question=(ref,stepTitle)=>typeof ref==='string'&&questionFor(ref)?{kind:'question',ref,title:questionFor(ref).prompt,stepTitle}:null;
 if(!pilot)return (lesson.blocks||[]).flatMap(block=>block.type==='question'?[question(block.ref,null)].filter(Boolean):[{kind:'legacy',block,title:block.title||block.text}]);
 return (pilot.steps||[]).flatMap(step=>{
  if(Array.isArray(step.blocks)&&step.blocks.length)return [{kind:'content',step,title:step.title}];
  const refs=Array.isArray(step.questions)?step.questions:[step.question];
  return refs.map(ref=>question(ref,step.title)).filter(Boolean);
 });
}
