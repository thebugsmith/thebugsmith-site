'use strict';

// All portfolio content is local. No analytics, trackers, or external runtime dependencies.
const profile = {
  name: 'thebugsmith',
  user: 'cookie',
  email: 'contact@thebugsmith.site',
  github: 'https://github.com/thebugsmith/',
  linkedin: 'thebugsmith',
  bio: 'Data Science undergrad and cybersecurity researcher based in Chennai.'
};

const readJSON = id => JSON.parse(document.getElementById(id).textContent);
const projects = readJSON('work-data');
const toolbox = readJSON('toolbox-data');

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
let toastTimer;
function toast(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 3500);
}

async function copyText(text, message) {
  try { await navigator.clipboard.writeText(text); toast(message); }
  catch { toast(`Copy manually: ${text}`); }
}
$('#copy-email').addEventListener('click', () => copyText(profile.email, 'Email copied. Let’s make something good.'));

// The address lives in the profile so the edge cannot rewrite it; the page only
// carries a placeholder that this fills in.
document.querySelectorAll('[data-email-label]').forEach(el => { el.textContent = profile.email; });

function updateClock() {
  const now = new Date();
  const clock = $('#clock');
  clock.textContent = new Intl.DateTimeFormat('en-GB', {timeZone:'Asia/Kolkata', hour:'2-digit', minute:'2-digit', hour12:false}).format(now);
  clock.dateTime = now.toISOString();
}
updateClock();
setInterval(updateClock, 30000);

// Navigation follows the visible section without intercepting native anchor links.
const navLinks = $$('.workspace-nav a');
const sections = $$('#home, #work, #stack, #about, #contact');
let scrollQueued = false;
function updateNavigation() {
  let current = 'home';
  for (const section of sections) if (section.getBoundingClientRect().top <= 180) current = section.id;
  navLinks.forEach(link => {
    const active = link.getAttribute('href') === `#${current}`;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'location'); else link.removeAttribute('aria-current');
  });
  $('#current-section').textContent = current;
  scrollQueued = false;
}
window.addEventListener('scroll', () => { if (!scrollQueued) { scrollQueued = true; requestAnimationFrame(updateNavigation); } }, {passive:true});
updateNavigation();

// Filtered cards remain real buttons, with keyboard access and native dialog focus.
$$('.filter').forEach(button => button.addEventListener('click', () => {
  const filter = button.dataset.filter;
  $$('.filter').forEach(item => {
    const selected = item === button;
    item.classList.toggle('active', selected);
    item.setAttribute('aria-pressed', String(selected));
  });
  let count = 0;
  $$('.project-card').forEach(card => {
    card.hidden = filter !== 'all' && card.dataset.category !== filter;
    if (!card.hidden) count++;
  });
  $('.work-count').textContent = `${count} project${count === 1 ? '' : 's'}`;
}));

function openDialog(dialog) {
  const current = $('dialog[open]');
  if (current) current.close();
  dialog.showModal();
}
$$('dialog').forEach(dialog => {
  dialog.querySelectorAll('.dialog-close').forEach(button => button.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
});

function openProject(id) {
  const project = projects[id];
  if (!project) return;
  $('#project-file').textContent = project.file;
  $('#project-detail').innerHTML = `<article class="project-detail-body"><p class="eyebrow">${project.category}</p><h2 id="project-title">${project.title}</h2><p>${project.summary}</p>${project.body}<div class="detail-stack"><div class="tags">${project.tags.map(tag=>`<span>${tag}</span>`).join('')}</div></div><p class="detail-note">${project.note}</p><a class="button secondary" href="${profile.github}" target="_blank" rel="noopener noreferrer">${icon('github')} Explore my GitHub</a></article>`;
  $('#project-dialog').setAttribute('aria-labelledby', 'project-title');
  openDialog($('#project-dialog'));
  $('#project-dialog').scrollTop = 0;
}
$$('.project-card').forEach(card => card.addEventListener('click', () => openProject(card.dataset.project)));

function selectToolbox(id, focus = false) {
  const selected = toolbox[id];
  if (!selected) return;
  $$('.toolbox-tab').forEach(tab => {
    const active = tab.dataset.toolbox === id;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    if (active && focus) tab.focus();
  });
  $('#toolbox-panel').setAttribute('aria-labelledby', `tab-${id}`);
  $('#toolbox-panel').innerHTML = `<p>${selected.file}</p><h3>${selected.title}</h3><p class="toolbox-description">${selected.description}</p><div class="tool-chips">${selected.tools.map(tool=>`<span>${tool}</span>`).join('')}</div>`;
}
$$('.toolbox-tab').forEach((tab,index,tabs) => {
  tab.addEventListener('click', () => selectToolbox(tab.dataset.toolbox));
  tab.addEventListener('keydown', event => {
    let next = index;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    selectToolbox(tabs[next].dataset.toolbox, true);
  });
});
selectToolbox('languages');
const narrowLayout = window.matchMedia('(max-width:680px)');
function updateTabOrientation() { $('.toolbox-tabs').setAttribute('aria-orientation', narrowLayout.matches ? 'horizontal' : 'vertical'); }
narrowLayout.addEventListener('change', updateTabOrientation);
updateTabOrientation();

// A deliberately bounded portfolio terminal. Input is text, never evaluated as code.
const history = [];
let historyIndex = 0;
function openTerminal() { openDialog($('#terminal-dialog')); $('#terminal-input').focus(); }
$$('.terminal-trigger').forEach(button => button.addEventListener('click', openTerminal));
const commandNames = ['help', 'whoami', 'projects', 'skills', 'about', 'blog', 'contact', 'neofetch', 'ls', 'pwd', 'date', 'theme', 'clear', 'exit'];
const terminalResponses = {
  help: 'Available commands:\n  whoami     Meet the person behind the prompt\n  projects   See what’s on the workbench\n  skills     Explore the toolbox\n  about      Read my story\n  blog       Read notes from the workbench\n  contact    Find me on the internet\n  neofetch   Inspect my daily driver\n  ls / pwd   Look around\n  date       Current time in Chennai\n  theme      The colors of this workspace\n  clear      Start fresh\n  exit       Back to the portfolio\n\nTip: Tab completes commands. ↑ / ↓ browse your history.',
  whoami: 'thebugsmith · aka cookie on my Arch machine.\nData Science undergrad. Cybersecurity researcher.\nBased in Chennai, India.\n',
  projects: Object.entries(projects).map(([id,p])=>`  ${id.padEnd(10)} ${p.title}`).join('\n') + '\n\nOpening the workbench…',
  skills: 'Python · JavaScript · SQL · Flutter\nBinary reversing · Wireless analysis · CTFs\nDuckDB · Ollama · Quantized local LLMs\nArch Linux · Docker · QEMU/KVM · OCI\nESP32 · ESP8266 · nRF24L01+\n\nOpening the full toolbox…',
  about: 'First-principles troubleshooting. Kernel logs before wrappers.\n8 GB of RAM, used with intention.\nSelf-hosted tools and open-source ecosystems.\n\nOpening README.md…',
  contact: `Email     ${profile.email}\nGitHub    ${profile.github}\n\nType "open contact" to see the clickable links.`,
  neofetch: 'cookie@arch\n\nOS          Arch Linux\nWM          Hyprland\nHost        ASUS TUF\nMemory      8 GB. Used wisely.\nShell       Bash / Zsh\nWorkflow    CLI first, self-hosted where possible\nTheme       Catppuccin Mocha, matcha accents.',
  ls: 'home/    projects/    stack/    blog/    README.md    contact/',
  pwd: '/home/cookie/portfolio',
  theme: 'Catppuccin Mocha + a little matcha.\n\nBase       #1e1e2e\nMantle     #181825\nGreen      #a6e3a1\nLavender   #b4befe\nPeach      #fab387\n\nCozy colors. Sharp tools.'
};

function navigateTo(section) {
  const target = document.getElementById(section);
  if (!target) return;
  $$('dialog[open]').forEach(dialog=>dialog.close());
  target.scrollIntoView({behavior: motionReduced() ? 'instant' : 'smooth', block:'start'});
}
function terminalWrite(text, className='command-response') {
  const line = document.createElement('p');
  line.className = className;
  line.textContent = text;
  $('#terminal-output').append(line);
  // Keep an exploratory session bounded in memory.
  while ($('#terminal-output').children.length > 80) $('#terminal-output').firstElementChild.remove();
}
function runCommand(raw) {
  const command = raw.trim().toLowerCase();
  if (!command) return;
  history.push(raw.trim());
  if (history.length > 100) history.shift();
  historyIndex = history.length;
  terminalWrite(`cookie@arch ~ ❯ ${raw}`, 'command-echo');
  if (command === 'clear') { $('#terminal-output').replaceChildren(); return; }
  if (command === 'exit' || command === 'quit') { $('#terminal-dialog').close(); return; }
  if (['blog', 'blogs', 'open blog', 'open blogs'].includes(command)) { window.location.href = 'blog/'; return; }
  if (command === 'hello' || command === 'hi') terminalWrite('Hey! Nice to have you here. Try "whoami", or type "help" to look around.');
  else if (command === 'date') terminalWrite(new Intl.DateTimeFormat('en-IN', {timeZone:'Asia/Kolkata',dateStyle:'full',timeStyle:'long'}).format(new Date()));
  else if (command === 'cat readme.md' || command === 'cat readme') { terminalWrite(terminalResponses.about); navigateTo('about'); }
  else if (command.startsWith('open ')) {
    const destination = command.slice(5).trim();
    const aliases = {home:'home',work:'work',projects:'work',skills:'stack',stack:'stack',about:'about',contact:'contact'};
    if (projects[destination]) openProject(destination);
    else if (aliases[destination]) navigateTo(aliases[destination]);
    else terminalWrite('Try: open work, open stack, open about, open contact, or open civic.');
  }
  else if (Object.hasOwn(terminalResponses, command)) {
    terminalWrite(terminalResponses[command]);
    if (command === 'projects') navigateTo('work');
    if (command === 'skills') navigateTo('stack');
    if (command === 'about') navigateTo('about');
  }
  else if (command === 'sudo' || command.startsWith('sudo ')) terminalWrite('Curiosity already has root access here. Try "help".');
  else terminalWrite(`Command not found: ${raw.trim()}\nType "help" for the commands this portfolio understands.`);
  $('.terminal-body').scrollTop = $('.terminal-body').scrollHeight;
}
$('#terminal-form').addEventListener('submit', event=>{
  event.preventDefault();
  const value = $('#terminal-input').value;
  $('#terminal-input').value = '';
  runCommand(value);
});
$('#terminal-input').addEventListener('keydown', event=>{
  if (event.key === 'ArrowUp') { event.preventDefault(); historyIndex = Math.max(0, historyIndex-1); event.target.value = history[historyIndex] || ''; }
  if (event.key === 'ArrowDown') { event.preventDefault(); historyIndex = Math.min(history.length,historyIndex+1); event.target.value = history[historyIndex] || ''; }
  if (event.key === 'Tab' && !event.shiftKey && event.target.value.trim()) {
    const matches = commandNames.filter(name=>name.startsWith(event.target.value.trim().toLowerCase()));
    if (matches.length === 1) { event.preventDefault(); event.target.value=matches[0]; }
    else if (matches.length > 1) { event.preventDefault(); terminalWrite(matches.join('  ')); $('.terminal-body').scrollTop = $('.terminal-body').scrollHeight; }
  }
  if (event.ctrlKey && event.key.toLowerCase() === 'l') { event.preventDefault(); $('#terminal-output').replaceChildren(); }
});

const actions = [
  {title:'Home',kind:'Page',icon:'grid',run:()=>navigateTo('home')},
  {title:'Explore all projects',kind:'Page',icon:'grid',run:()=>navigateTo('work')},
  {title:'Skills & toolbox',kind:'Page',icon:'code',run:()=>navigateTo('stack')},
  {title:'About thebugsmith',kind:'Page',icon:'terminal',run:()=>navigateTo('about')},
  {title:'Contact & social links',kind:'Page',icon:'mail',run:()=>navigateTo('contact')},
  {title:'Read the blog',kind:'Page',icon:'code',run:()=>{window.location.href='blog/';}},
  {title:'Open terminal',kind:'Action',icon:'terminal',run:openTerminal},
  {title:'Copy email address',kind:'Action',icon:'copy',run:()=>copyText(profile.email,'Email copied.')},
  {title:'Pause / resume animation',kind:'Action',icon:'spark',run:()=>$('#motion-toggle').click()},
  ...Object.entries(projects).map(([id,project])=>({title:project.title,kind:'Project',icon:'code',keywords:id,run:()=>openProject(id)}))
];
let filteredActions = actions;
let selectedAction = 0;
function selectAction(index) {
  selectedAction = index;
  $$('.command-option').forEach((option,i)=>{
    option.classList.toggle('active',i===index);
    option.setAttribute('aria-selected',String(i===index));
  });
  if (filteredActions.length) $('#command-input').setAttribute('aria-activedescendant',`command-${index}`);
  else $('#command-input').removeAttribute('aria-activedescendant');
}
function executeAction(index) {
  const action = filteredActions[index];
  if (!action) return;
  $('#command-dialog').close();
  action.run();
}
function renderCommands() {
  const query = $('#command-input').value.trim().toLowerCase();
  filteredActions = actions.filter(action=>`${action.title} ${action.kind} ${action.keywords||''}`.toLowerCase().includes(query));
  $('#command-results').innerHTML = filteredActions.length ? filteredActions.map((action,index)=>`<button id="command-${index}" class="command-option" role="option" aria-selected="${index===0}" tabindex="-1">${icon(action.icon)}<span>${action.title}</span><span class="command-kind">${action.kind}</span></button>`).join('') : '<p class="command-empty">No matches. Try “work”, “terminal”, or “email”.</p>';
  $$('.command-option').forEach((option,index)=>{
    option.addEventListener('click',()=>executeAction(index));
    option.addEventListener('pointermove',()=>selectAction(index));
  });
  selectAction(0);
}
function openCommands() {
  $('#command-input').value='';
  renderCommands();
  openDialog($('#command-dialog'));
  $('#command-input').focus();
}
$$('.search-trigger').forEach(button=>button.addEventListener('click',openCommands));
$('#command-input').addEventListener('input',renderCommands);
$('#command-input').addEventListener('keydown',event=>{
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (!filteredActions.length) return;
    selectAction((selectedAction + (event.key==='ArrowDown'?1:-1) + filteredActions.length) % filteredActions.length);
    $(`#command-${selectedAction}`).scrollIntoView({block:'nearest'});
  }
  if (event.key === 'Enter') {event.preventDefault();executeAction(selectedAction);}
});
document.addEventListener('keydown',event=>{
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase()==='k') {event.preventDefault(); $('#command-dialog').open ? $('#command-dialog').close() : openCommands();}
  if ((event.ctrlKey || event.metaKey) && event.key==='`') {event.preventDefault(); $('#terminal-dialog').open ? $('#terminal-dialog').close() : openTerminal();}
});
if (!/Mac|iPhone|iPad/.test(navigator.platform)) $$('.search-trigger kbd').forEach(kbd=>{kbd.textContent='Ctrl K';});

// Lightweight procedural wireframe: capped frame rate and pixel density,
// suspended outside the viewport, while hidden, and when motion is paused.
const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
function motionReduced() {return reducedMotionQuery.matches;}
const canvas = $('#orb');
const context = canvas.getContext('2d');
let animationPaused = motionReduced();
let orbVisible = true;
let animationFrame = 0;
let lastFrame = 0;
let spin = .4;
let tilt = .7;
let drag = null;
let width = 0;
let height = 0;
const TAU = Math.PI*2;
const U = 84;
const V = 26;
const mesh = [];
for (let i=0;i<U;i++) {
  const row=[];
  const u=i/U*TAU;
  for (let j=0;j<V;j++) {
    const v=j/V*TAU;
    const minor=.49;
    const ring=1.1+minor*Math.cos(v);
    row.push({x:ring*Math.cos(u),y:ring*Math.sin(u),z:minor*Math.sin(v)});
  }
  mesh.push(row);
}
function projectPoint(point) {
  const cy=Math.cos(spin), sy=Math.sin(spin), cx=Math.cos(tilt), sx=Math.sin(tilt);
  const x=point.x*cy+point.z*sy;
  const z=-point.x*sy+point.z*cy;
  const y=point.y*cx-z*sx;
  const depth=point.y*sx+z*cx;
  const perspective=4.6/(4.6+depth);
  const scale=Math.min(width,height)*.265;
  const angle=-.28;
  return {x:width/2+(x*Math.cos(angle)-y*Math.sin(angle))*scale*perspective,y:height/2+(x*Math.sin(angle)+y*Math.cos(angle))*scale*perspective,z:depth};
}
function drawOrb() {
  if (!context || !width || !height) return;
  context.clearRect(0,0,width,height);
  const points=mesh.map(row=>row.map(projectPoint));
  const lines=[];
  for(let i=0;i<U;i++) for(let j=0;j<V;j++) {
    const p=points[i][j];
    lines.push([p,points[(i+1)%U][j]]);
    if(i%2===0) lines.push([p,points[i][(j+1)%V]]);
  }
  lines.sort((a,b)=>(b[0].z+b[1].z)-(a[0].z+a[1].z));
  context.lineWidth=.65;
  for(const [a,b] of lines) {
    const depth=(a.z+b.z)/2;
    const alpha=Math.max(.06,Math.min(.75,.35-depth*.21));
    context.strokeStyle=`rgba(166,227,161,${alpha})`;
    context.beginPath();context.moveTo(a.x,a.y);context.lineTo(b.x,b.y);context.stroke();
  }
  context.save();
  context.translate(width/2,height/2);
  context.rotate(-.55);
  context.strokeStyle='rgba(166,227,161,.14)';
  context.lineWidth=.7;
  context.setLineDash([2,7]);
  const radius=Math.min(width,height)*.43;
  context.beginPath();context.ellipse(0,0,radius,radius*.9,0,0,TAU);context.stroke();
  context.setLineDash([]);
  const a=spin*.7;
  context.fillStyle='#a6e3a1';
  context.beginPath();context.arc(Math.cos(a)*radius,Math.sin(a)*radius*.9,2.7,0,TAU);context.fill();
  context.restore();
}
function scheduleAnimation() {
  if (animationFrame || animationPaused || !orbVisible || document.hidden || !context) return;
  animationFrame=requestAnimationFrame(animate);
}
function animate(time) {
  animationFrame=0;
  if (animationPaused || !orbVisible || document.hidden) return;
  if(time-lastFrame>=33) {
    const delta=Math.min(time-lastFrame,60);
    if(!drag) spin+=delta*.00013;
    drawOrb();lastFrame=time;
  }
  scheduleAnimation();
}
function resizeCanvas() {
  const bounds=canvas.getBoundingClientRect();
  width=bounds.width;height=bounds.height;
  const ratio=Math.min(window.devicePixelRatio||1,1.75);
  canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
  if(context) context.setTransform(ratio,0,0,ratio,0,0);
  drawOrb();
}
function updateMotion() {
  document.body.classList.toggle('motion-paused',animationPaused);
  $('#motion-toggle').textContent=animationPaused?'play':'pause';
  $('#motion-toggle').setAttribute('aria-pressed',String(animationPaused));
  $('#motion-toggle').setAttribute('aria-label',animationPaused?'Resume animation':'Pause animation');
  if(animationPaused) {cancelAnimationFrame(animationFrame);animationFrame=0;drawOrb();}
  else {lastFrame=performance.now();scheduleAnimation();}
}
$('#motion-toggle').addEventListener('click',()=>{animationPaused=!animationPaused;updateMotion();});
reducedMotionQuery.addEventListener('change',()=>{animationPaused=motionReduced();updateMotion();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(animationFrame);animationFrame=0;}else scheduleAnimation();});
new ResizeObserver(resizeCanvas).observe(canvas);
new IntersectionObserver(entries=>{orbVisible=entries[0].isIntersecting;if(orbVisible)scheduleAnimation();else{cancelAnimationFrame(animationFrame);animationFrame=0;}},{threshold:.05}).observe(canvas);
canvas.addEventListener('pointerdown',event=>{if(event.pointerType==='touch')return;drag={x:event.clientX,y:event.clientY};canvas.setPointerCapture(event.pointerId);});
canvas.addEventListener('pointermove',event=>{if(!drag)return;spin+=(event.clientX-drag.x)*.008;tilt+=(event.clientY-drag.y)*.006;drag={x:event.clientX,y:event.clientY};drawOrb();});
canvas.addEventListener('pointerup',()=>{drag=null;});
canvas.addEventListener('pointercancel',()=>{drag=null;});
updateMotion();
