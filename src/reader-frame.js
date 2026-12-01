// Shared visual frame only. Learning content and grading remain in their own modules.
import {h as defaultH} from './ui-dom.js?v=1';
export function createReaderFrame({h=defaultH}={}){
 function readerHeader(title,subtitle=null,metrics=null,focusId=null,headingLevel="h2"){
   return h("header",{class:"reader-step-header"},h("div",{class:"reader-step-header-content"},
     h("div",{class:"reader-step-heading"},h(headingLevel,{id:focusId,tabindex:focusId||headingLevel==="h1"?"-1":null},title),
       subtitle?h("h3",{class:"reader-step-subtitle"},subtitle):null),metrics));
 }
 // Shared Reader frame: the gallery must use the same content box as real lessons.
 function readerDocument(header,content,attrs={}){
   const {class:extraClass,...rest}=attrs;
   return h("section",{class:"lesson-document reader-step"+(extraClass?" "+extraClass:""),...rest},header,h("div",{class:"reader-step-content stack"},content));
 }
 function readerStage(document,back=null,forward=null,extraClass=""){
   return h("div",{class:"reader-stage"+(extraClass?" "+extraClass:"")},document,back?h("div",{class:"reader-rail rail-prev"},back):null,forward?h("div",{class:"reader-rail rail-next"},forward):null);
 }

 return Object.freeze({readerHeader,readerDocument,readerStage});
}
