const app=document.getElementById('app');
let db=null,list=[],ready=false,error='',query='',day='',month=new Date(),reading=null;
const store=(k)=>{try{return JSON.parse(localStorage.getItem(k))||{}}catch{return{}}};
const keep=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
let saved=store('saved'),progress=store('progress');
const colors=['#8e2f22','#c4581d','#1f5c45','#2f7f82','#3b3a6b','#8a6a1f'];
const cover=a=>{const c=el('div',{className:'cover',textContent:a.title.slice(0,60)});c.style.setProperty('--c',colors[[...a.id].reduce((n,x)=>n+x.charCodeAt(0),0)%colors.length]);return c};
function side(){
  const y=month.getFullYear(),m=month.getMonth(),days=new Set(list.map(a=>new Date(a.created).toDateString()));
  const move=n=>el('button',{textContent:n<0?'‹':'›',ariaLabel:n<0?'Previous month':'Next month',onclick:()=>{month=new Date(y,m+n,1);side()}});
  const grid=el('div',{className:'cal'},...['Mo','Tu','We','Th','Fr','Sa','Su'].map(d=>el('b',{textContent:d})));
  for(let i=(new Date(y,m,1).getDay()+6)%7;i>0;i--)grid.append(el('span'));
  for(let d=1;d<=new Date(y,m+1,0).getDate();d++){
    const key=new Date(y,m,d).toDateString();
    grid.append(el('button',{textContent:d,className:(days.has(key)?'has ':'')+(day===key?'on ':'')+(key===new Date().toDateString()?'today':''),onclick:()=>{day=day===key?'':key;side();if(location.hash==='#home'||!location.hash)home();else location.hash='home'}}));
  }
  document.getElementById('cal').replaceChildren(el('div',{className:'top'},move(-1),el('span',{textContent:month.toLocaleDateString(undefined,{month:'long',year:'numeric'})}),move(1)),grid);
  const started=list.filter(a=>progress[a.id]).slice(0,4);
  document.getElementById('prog').replaceChildren(...(started.length?started.map(a=>el('p',{},el('a',{href:'#a-'+a.id,textContent:a.title}),el('small',{textContent:progress[a.id]+'% read'}),el('progress',{max:100,value:progress[a.id]}))):[el('small',{textContent:'Articles you open will show your progress here.'})]));
}
addEventListener('scroll',()=>{
  if(!reading)return;
  const max=document.documentElement.scrollHeight-innerHeight;
  const p=max>0?Math.min(100,Math.round(scrollY/max*100)):100;
  if(p>(progress[reading]||0)){progress[reading]=p;keep('progress',progress);side()}
},{passive:true});
const el=(t,p={},...kids)=>{const n=Object.assign(document.createElement(t),p);n.append(...kids);return n};
const meta=a=>`By ${a.author||'Anonymous'}, ${new Date(a.created).toLocaleDateString(undefined,{dateStyle:'medium'})}, ${Math.max(1,Math.round((a.body||'').split(/\s+/).length/200))} min read`;
const draft={get(){try{return JSON.parse(localStorage.getItem('draft'))||{}}catch{return{}}},set(v){try{localStorage.setItem('draft',JSON.stringify(v))}catch{}}};

function home(){
  const only=location.hash==='#saved';
  const box=el('div');
  const h=new Date().getHours();
  const search=el('input',{type:'search',placeholder:'Search articles',value:query,ariaLabel:'Search articles'});
  const fill=()=>{
    const found=list.filter(a=>(!only||saved[a.id])&&(!day||new Date(a.created).toDateString()===day)&&(a.title+a.body+a.author).toLowerCase().includes(query.toLowerCase()));
    if(!found.length){box.replaceChildren(el('p',{textContent:list.length?'No articles here yet. Clear the search or selected date, or save an article.':'No articles yet. Use the pencil on the left to publish the first one.'}));return}
    const [f,...rest]=found;
    box.replaceChildren(el('div',{className:'hero'},cover(f),el('div',{},el('small',{textContent:only?'Saved':day?'Published '+day:'Latest article'}),el('h1',{textContent:f.title}),el('small',{textContent:meta(f)}),el('p',{textContent:f.body.slice(0,260)+(f.body.length>260?'…':'')}),el('a',{className:'btn',href:'#a-'+f.id,textContent:progress[f.id]?'Continue reading':'Read article'}))));
    if(rest.length)box.append(el('h2',{textContent:'More to read'}),el('div',{className:'grid'},...rest.map(a=>el('a',{href:'#a-'+a.id},cover(a),el('h3',{textContent:a.title}),el('small',{textContent:a.author||'Anonymous'})))));
  };
  search.oninput=()=>{query=search.value;fill()};
  fill();
  app.replaceChildren(el('div',{className:'top'},el('h2',{textContent:only?'Saved articles':h<12?'Good morning':h<17?'Good afternoon':'Good evening'}),search),box);
}

function read(a){
  const actions=el('div',{className:'row'},el('a',{href:'#home',textContent:'< Return to library'}));
  const edit=el('button',{className:'alt',textContent:'Edit',onclick:()=>location.hash='edit-'+a.id});
  const del=el('button',{className:'alt',textContent:'Delete'});
  const msg=el('p',{role:'status'});
  del.onclick=async()=>{
    if(del.textContent==='Delete'){del.textContent='Confirm delete';return}
    try{await db.doc('articles/'+a.id).delete();location.hash='home'}
    catch{msg.textContent='Could not delete. Browser storage may be blocked.'}
  };
  const fav=el('button',{textContent:saved[a.id]?'♥ Saved':'♡ Save'});
  fav.onclick=()=>{if(saved[a.id])delete saved[a.id];else saved[a.id]=1;keep('saved',saved);fav.textContent=saved[a.id]?'♥ Saved':'♡ Save'};
  actions.append(fav,edit,del);
  reading=a.id;progress[a.id]=progress[a.id]||1;keep('progress',progress);
  app.replaceChildren(actions,msg,el('h1',{textContent:a.title}),el('small',{textContent:meta(a)}),Rich.view(a));side();
}

function write(old){
  const d=old||draft.get();
  const title=el('input',{value:d.title||'',maxLength:150});
  const author=el('input',{value:d.author||'',maxLength:60});
  const body=Rich.editor(d.html||(d.body||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/\n/g,'<br>'),()=>{if(!old)draft.set(values())});
  const btn=el('button',{textContent:old?'Save changes':'Publish'});
  const msg=el('p',{role:'status'});
  const values=()=>({title:title.value.trim(),author:author.value.trim(),...Rich.value(body)});
  if(!old)[title,author].forEach(f=>f.oninput=()=>draft.set(values()));
  btn.onclick=async()=>{
    const v=values();
    if(!v.title||!v.body){msg.textContent='Add a title and the article text.';return}
    if(v.html.length>200000){msg.textContent='This article is too large. Remove an image or split it.';return}
    btn.disabled=true;msg.textContent='Saving…';
    const id=old?old.id:'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
    try{
      await db.doc('articles/'+id).set({...v,created:old?old.created:Date.now()});
      if(!old)draft.set({});
      location.hash='a-'+id;
    }catch{btn.disabled=false;msg.textContent='Could not save. Browser storage may be full or blocked. Copy your text to keep it.'}
  };
  app.replaceChildren(el('h1',{textContent:old?'Edit article':'New article'}),el('label',{},'Title',title),el('label',{},'Your name',author),el('small',{textContent:'Article: paste from ChatGPT or any website, and formatting is kept.'}),body,btn,msg);
}

function render(){
  if(!ready){return}
  if(error){app.textContent=error;return}
  const h=location.hash.slice(1);
  reading=null;side();
  document.querySelectorAll('nav a:not(.mark)').forEach(n=>n.getAttribute('href')==='#'+(h||'home')?n.setAttribute('aria-current','page'):n.removeAttribute('aria-current'));
  if(h==='write')return write();
  const a=list.find(x=>x.id===h.slice(h.indexOf('-')+1));
  if(h.startsWith('edit-')&&a)return write(a);
  if(h.startsWith('a-')&&a)return read(a);
  home();
}
addEventListener('hashchange',()=>{render();scrollTo(0,0)});

(async()=>{
  const timer=setTimeout(()=>{ready=true;error='Articles could not load. Reload the page.';render()},10000);
  db=openStore();
  if(!db){clearTimeout(timer);ready=true;error='Articles are unavailable here. Allow browser storage and reload.';render();return}
  db.collection('articles').onSnapshot(s=>{
    clearTimeout(timer);
    list=s.docs.map(x=>({...x.data(),id:x.id})).sort((a,b)=>b.created-a.created);
    const first=!ready||!!error;ready=true;error='';
    // don't rebuild the editor while someone is typing
    if(first||!/^#(write|edit-)/.test(location.hash))render();else side();
  },()=>{clearTimeout(timer);ready=true;error='Articles could not load. Open the page again.';render()});
})();
