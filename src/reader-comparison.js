// Shared comparison layout. Reader and Studio use the same card, separators and cell geometry.
export function renderComparison(b,{h,icon,loc,title,editCell=null}){
 const cells=b.items.flatMap((item,i)=>[
  i?h("div",{class:"comparison-divider","aria-hidden":"true"},h("span",{class:"comparison-divider-marker"},"↔")):null,
  editCell?editCell(item,i):h("div",{class:"comparison-cell"},h("span",{class:"comparison-concept-icon","aria-hidden":"true"},icon(item.icon||"book-open")),h("h4",{},loc(item.title)),h("p",{},loc(item.text)))
 ]);
 return h("section",{class:"active-block block-comparison"+(editCell?" studio-comparison-preview":"")},
  h("div",{class:"block-symbol","aria-hidden":"true"},icon("columns-2")),
  h("div",{class:"block-content comparison-header"},h("h3",{class:"block-title"},title)),
  h("div",{class:"reader-comparison","data-layout":b.items.length===2?"pair":"stack"},cells));
}
