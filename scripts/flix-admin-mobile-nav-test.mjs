import assert from 'node:assert/strict';

export async function assertAdminMobileNav(page,selector,activeSelector){
 const nav=page.locator(selector);
 const items=await nav.locator(':scope > :is(a,button)').evaluateAll(nodes=>nodes.map(el=>{
  const s=getComputedStyle(el),r=el.getBoundingClientRect(),svg=el.querySelector('svg'),icon=svg?.getBoundingClientRect();
  return {text:el.innerText.replace(/\\s+/g,' ').trim(),active:el.matches('[aria-pressed=true],[aria-current=page],.is-active,[aria-expanded=true]'),border:s.borderTopWidth,style:s.borderTopStyle,color:s.borderTopColor,background:s.backgroundColor,radius:s.borderTopLeftRadius,weight:s.fontWeight,font:s.fontSize,margin:s.marginTop,height:r.height,width:r.width,top:r.top,left:r.left,right:r.right,iconWidth:icon?.width,iconHeight:icon?.height};
 }));
 assert.equal(items.length,5);
 assert.ok(items.every((x,i)=>x.border==='1px'&&x.style==='solid'&&x.radius==='4px'&&x.weight==='650'&&x.font==='11px'&&x.margin==='0px'&&Math.abs(x.height-52)<=1&&Math.abs(x.width-items[0].width)<=1&&Math.abs(x.top-items[0].top)<=1&&x.left>=0&&(!i||x.left>=items[i-1].right)&&x.iconWidth===20&&x.iconHeight===20&&x.color===(x.active?'rgb(117, 67, 84)':'rgb(65, 71, 84)')&&x.background===(x.active?'rgb(57, 35, 49)':'rgb(35, 39, 53)')),JSON.stringify(items));
 assert.equal(items.filter(x=>x.active).length,1,JSON.stringify(items));
 assert.ok(await nav.locator(activeSelector).evaluate(el=>el.matches('[aria-pressed=true],[aria-current=page],.is-active')),JSON.stringify(items));
}
