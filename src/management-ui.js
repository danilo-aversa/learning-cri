// Explicit management-route allowlist. Unknown and didactic routes fail closed.
const managementPages=new Set(["home","courses","course","teacher","teacher-studio","cloud-courses","calendar","library","wiki-cloud","profile","settings","manual","studio","editor","draft","import","live","homework-cloud-studio","homework-cloud-document","homework-cloud-new","homework-cloud-edition","homework-cloud-assignment","homework-cloud-review","assessment-bank","assessment-class"]);
export function isManagementPage(page){return managementPages.has(page)}
