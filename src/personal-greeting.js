// Presentation only: never infer a name from the account email.
export function personalGreeting(displayName,language,fallback){
 const first=typeof displayName==='string'?displayName.trim().split(/\s+/u)[0]:'';
 return first?(language==='en'?'Hi, ':'Ciao, ')+first+'!':fallback;
}
