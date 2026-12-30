(()=>{ // guarda el DOM de la pantalla que se ve y las reglas que la visten
const nombre=window.__nom;
const partes=window.__partes.map(s=>document.querySelector(s)).filter(Boolean);
const dentro=e=>partes.some(p=>p===e||p.contains(e)||e.contains(p));
const usa=(sel)=>{ const lim=sel.replace(/::?(before|after|first-letter|first-line|placeholder|marker|selection|backdrop|-webkit-[\w-]+|-moz-[\w-]+)(\([^)]*\))?/g,'').replace(/:(hover|active|focus|focus-visible|focus-within|visited|checked|disabled|enabled)\b/g,'');
  try{ const l=document.querySelectorAll(lim.trim()||'*'); for(const e of l) if(dentro(e)&&(!e.closest('.m-screen')||e.closest('.m-screen.on'))) return true; return false }catch(x){ return /m-/.test(sel) } };
const parte=(t)=>{const o=[];let n=0,c='';for(const x of t){if(x==='('||x==='[')n++;if(x===')'||x===']')n--;if(x===','&&!n){o.push(c);c=''}else c+=x}o.push(c);return o.map(s=>s.trim())};
const sal=[];const anda=(rs,ruta,env)=>{let k=0;for(const r of rs){const id=ruta.concat(k++);
  if(r.type===1){ const s=parte(r.selectorText).filter(x=>!/:hover/.test(x)&&usa(x)); if(s.length) sal.push([id,env,s,r.cssText.slice(r.cssText.indexOf('{',r.selectorText.length)),parte(r.selectorText)]) }
  else if(r.type===4){ const m=r.media.mediaText; if(/reduced-motion/.test(m)) anda(r.cssRules,id,env.concat('@media '+m)); else if(matchMedia(m).matches) anda(r.cssRules,id,env) }
  else if(r.type===7) sal.push([id,env,['@@'],r.cssText,[]]);
  else if(r.type===12){ if(CSS.supports(r.conditionText)) anda(r.cssRules,id,env) }
  else if(r.cssRules&&r.cssText.startsWith('@container')) anda(r.cssRules,id,env.concat(r.cssText.slice(0,r.cssText.indexOf('{')).trim()));
 } };
window.__hojas=window.__hojas||[];
[...document.styleSheets].forEach((h)=>{ let rs; try{rs=h.cssRules}catch(e){return} if(/__r\//.test(h.href||'')) return; const n=h.ownerNode; if(n.closest&&n.closest('#sb')) return; let q=window.__hojas.indexOf(n); if(q<0) q=window.__hojas.push(n)-1; anda(rs,[q],[]) });
const css=sal;
const html=Object.fromEntries(partes.map(p=>{ const c=p.cloneNode(true); if(p.id==='mScreens') [...c.children].forEach(x=>{ if(!x.classList.contains('on')) x.remove() }); return [p.id||'floor',c.outerHTML] }));
const de=document.documentElement;
fetch('/__guarda/'+nombre+'.json',{method:'POST',body:JSON.stringify({css,html,body:document.body.className,bodyStyle:document.body.getAttribute('style'),root:de.className,rootStyle:de.getAttribute('style'),hijos:[...document.body.children].filter(e=>e.offsetParent||getComputedStyle(e).position==='fixed').map(e=>e.tagName+'#'+e.id+'.'+e.className)})});
return (html.mScreens||'').length+' '+css.length})()
