import {prepareCourseRelease,CourseReleaseError} from './course-release.js?v=wiki-intro1';
// This transport is deliberately independent of the browser and the privileged key.
// The caller supplies verified-user and privileged commit adapters, not request data.
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const result=(status,body)=>({status,body});
export function createCoursePublisher({verifyUser,readReview,checkAdmin,commitRelease}){
 if([verifyUser,readReview,checkAdmin,commitRelease].some(fn=>typeof fn!=='function'))throw Error('publisher-config');
 return async function publish({token,body}){
  if(typeof token!=='string'||!token||token.length>8192)return result(401,{code:'login-required'});
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['reviewId','confirmPracticeRights'].includes(k))||!uuid(body.reviewId)||body.confirmPracticeRights!==true)return result(400,{code:'invalid-request'});
  try{
   const user=await verifyUser(token);
   if(!uuid(user?.id)||user.is_anonymous!==false||!user.email_confirmed_at||!user.email)return result(401,{code:'login-required'});
   // Read using the caller's JWT/RLS, never the privileged client.
   const review=await readReview(token,body.reviewId);
   if(!review||review.id!==body.reviewId||!uuid(review.organization_id)||!(await checkAdmin(token,user.id,review.organization_id)))return result(403,{code:'forbidden'});
   if(review.publication_scope!=='practice-only'||!['approved','published'].includes(review.status)||review.reviewed_by===review.author_id||review.reviewed_by===review.submitted_by||!uuid(review.reviewed_by))return result(409,{code:'review-conflict'});
   const prepared=prepareCourseRelease(review.payload,review.publication_scope);
   // Ensure the same user is still authenticated before entering the atomic RPC.
   const fresh=await verifyUser(token);
   if(fresh?.id!==user.id||fresh.is_anonymous!==false||!fresh.email_confirmed_at||!(await checkAdmin(token,user.id,review.organization_id)))return result(403,{code:'forbidden'});
   const id=await commitRelease({p_actor:user.id,p_review:review.id,p_source:prepared.source,p_bundle:prepared.bundle,p_validator:prepared.validator});
   if(!uuid(id))return result(502,{code:'publication-unconfirmed'});
   return result(200,{releaseId:id});
  }catch(e){
   if(e instanceof CourseReleaseError)return result(422,{code:e.code});
   if(e?.code==='40001'||e?.code==='23505')return result(409,{code:'review-conflict'});
   if(e?.code==='42501')return result(403,{code:'forbidden'});
   return result(502,{code:'publication-unconfirmed'});
  }
 };
}
