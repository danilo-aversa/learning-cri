// Occurrence metadata, never shared question metadata.
export function visibilityFields(value,fail){
 if(value.classroomVisible===undefined)return {};
 if(typeof value.classroomVisible!=='boolean')return fail();
 return {classroomVisible:value.classroomVisible};
}
export function questionVisibilityFields(step,fail){
 if(step.classroomHiddenQuestions===undefined)return {};
 const refs=step.classroomHiddenQuestions;
 if(!Array.isArray(refs)||!Array.isArray(step.questions)||refs.length>step.questions.length||new Set(refs).size!==refs.length||refs.some(ref=>typeof ref!=='string'||!step.questions.includes(ref)))return fail();
 return {classroomHiddenQuestions:[...refs]};
}
