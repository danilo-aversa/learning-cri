// Authoring languages are separate from the portal interface language.
// Legacy courses retain their bilingual contract; additional locales must be
// supported by the actual Reader, Studio and assessment formats before enabling.
export const supportedCourseLanguages=Object.freeze(['it','en']);
export const courseLanguages=course=>course?.courseInfo?.languages||supportedCourseLanguages;
// The persisted primaryLanguage field is retained for legacy database/package compatibility only.
// Select the interface/editor language whenever available; otherwise use the sole available language.
export const coursePrimaryLanguage=course=>courseLanguages(course)[0];
export function contentLanguage(course,preferred){const langs=courseLanguages(course);return langs.includes(preferred)?preferred:langs[0]}
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
const text=x=>typeof x==='string'&&x.length<=12000;
export function parseCourseInfo(info){
 if(!plain(info)||!Array.isArray(info.languages)||info.languages.length<1||info.languages.length>supportedCourseLanguages.length||new Set(info.languages).size!==info.languages.length||info.languages.some(l=>!supportedCourseLanguages.includes(l))||!info.languages.includes(info.primaryLanguage))throw Error('Invalid course information');
 const out={languages:[...info.languages],primaryLanguage:info.primaryLanguage};
 for(const key of ['audience','prerequisites','objectives','references'])if(info[key]!==undefined){
  const v=info[key];if(!plain(v)||!text(v.it)||!text(v.en))throw Error('Invalid course metadata');
  out[key]={it:v.it,en:v.en};
 }
 if(info.durationMinutes!==undefined){if(!Number.isSafeInteger(info.durationMinutes)||info.durationMinutes<0||info.durationMinutes>60000)throw Error('Invalid course duration');out.durationMinutes=info.durationMinutes}
 return out;
}
export function courseTextValid(value,languages=supportedCourseLanguages,max=12000){
 return plain(value)&&supportedCourseLanguages.every(l=>typeof value[l]==='string'&&value[l].length<=max)&&languages.every(l=>value[l].trim().length>0);
}
export function initialCourseInfo(locale='it'){const l=supportedCourseLanguages.includes(locale)?locale:'it';return {languages:[l],primaryLanguage:l}}
