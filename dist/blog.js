'use strict';
const data=JSON.parse(document.getElementById('blog-data').textContent);
const find=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
let toastTimer;
function notify(message){find('#toast').textContent=message;find('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>find('#toast').classList.remove('visible'),3000);}
async function copyText(text,message){try{await navigator.clipboard.writeText(text);notify(message);}catch{notify('Select and copy the text manually in this browser.');}}
function clock(){const now=new Date();find('#clock').textContent=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hour12:false}).format(now);find('#clock').dateTime=now.toISOString();}
clock();setInterval(clock,30000);
let topic='all';
function filterNotes(){const query=find('#notes-query').value.trim().toLowerCase();let count=0;all('#notes-grid .note-card').forEach(card=>{const show=(topic==='all'||card.dataset.category===topic)&&`${card.dataset.search} ${card.dataset.category}`.toLowerCase().includes(query);card.hidden=!show;if(show)count++;});find('#notes-count').textContent=`${count} note${count===1?'':'s'}`;find('#notes-empty').hidden=count>0;}
all('.note-filter').forEach(button=>button.addEventListener('click',()=>{topic=button.dataset.filter;all('.note-filter').forEach(item=>{item.classList.toggle('active',item===button);item.setAttribute('aria-pressed',String(item===button));});filterNotes();}));
find('#notes-query')?.addEventListener('input',filterNotes);
find('#reset-notes')?.addEventListener('click',()=>{find('#notes-query').value='';find('[data-filter="all"]').click();find('#notes-query').focus();});
all('.copy-code').forEach(button=>button.addEventListener('click',()=>copyText(document.getElementById(button.dataset.code).textContent,'Code copied.')));
find('#copy-article-link')?.addEventListener('click',()=>copyText(location.href.split('#')[0],'Article link copied.'));
const dialog=find('#blog-search-dialog'),input=find('#blog-command-input');
const options=[{title:'All field notes',category:'Page',url:data.blog},{title:'Back to the portfolio',category:'Page',url:data.home},...data.posts];
let matches=options,selection=0;
function select(index){selection=index;all('.command-option').forEach((el,i)=>{el.classList.toggle('active',i===index);el.setAttribute('aria-selected',String(i===index));});if(matches.length)input.setAttribute('aria-activedescendant',`result-${index}`);else input.removeAttribute('aria-activedescendant');}
function openResult(index){if(matches[index])location.href=matches[index].url;}
function render(){const query=input.value.trim().toLowerCase();matches=options.filter(o=>`${o.title} ${o.category} ${o.keywords||''}`.toLowerCase().includes(query));const box=find('#blog-command-results');box.replaceChildren();if(!matches.length){const p=document.createElement('p');p.className='command-empty';p.textContent='No matches. Try “data”, “Linux”, or “firmware”.';box.append(p);}matches.forEach((item,i)=>{const option=document.createElement('button');option.id=`result-${i}`;option.className='command-option';option.setAttribute('role','option');option.tabIndex=-1;const title=document.createElement('span');title.textContent=item.title;const kind=document.createElement('span');kind.className='command-kind';kind.textContent=item.category;option.append(title,kind);option.addEventListener('click',()=>openResult(i));option.addEventListener('pointermove',()=>select(i));box.append(option);});select(0);}
function openSearch(){input.value='';render();dialog.showModal();input.focus();}
all('.search-trigger').forEach(button=>button.addEventListener('click',openSearch));find('#close-blog-search').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();});
input.addEventListener('input',render);input.addEventListener('keydown',event=>{if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();if(!matches.length)return;select((selection+(event.key==='ArrowDown'?1:-1)+matches.length)%matches.length);find(`#result-${selection}`).scrollIntoView({block:'nearest'});}if(event.key==='Enter'){event.preventDefault();openResult(selection);}});
document.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();dialog.open?dialog.close():openSearch();}});
if(/Mac|iPhone|iPad/.test(navigator.platform))all('.search-trigger kbd').forEach(el=>el.textContent='⌘ K');
const article=find('#article-body');
if(article){let queued=false;const sections=all('.article-section');function update(){const rect=article.getBoundingClientRect(),header=find('.waybar').getBoundingClientRect().height;const distance=Math.max(1,rect.height-innerHeight+header);const progress=Math.max(0,Math.min(100,Math.round((header-rect.top)/distance*100)));find('#reading-progress').style.width=`${progress}%`;find('#reading-progress').setAttribute('aria-valuenow',String(progress));find('#reading-percent').textContent=`${progress}%`;let active=sections[0]?.id;sections.forEach(section=>{if(section.getBoundingClientRect().top<=header+100)active=section.id;});all('.article-toc a').forEach(link=>{const selected=link.getAttribute('href')===`#${active}`;link.classList.toggle('active',selected);if(selected)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');});queued=false;}addEventListener('scroll',()=>{if(!queued){queued=true;requestAnimationFrame(update);}},{passive:true});addEventListener('resize',update);update();}
