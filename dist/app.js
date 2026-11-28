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
let spin = 2.85;
let tilt = .12;
let drag = null;
let width = 0;
let height = 0;
const TAU = Math.PI*2;
// Blue point cloud of the bust (dist/orb-dots.js). Same perspective, the same
// "stop drawing when offscreen / hidden / paused" rules, and a depth fade, but
// points are bucketed by depth so a frame costs 8 fills instead of one per dot.
const DOTS = (() => {
  const data = window.ORB_DOTS, box = window.ORB_DOTS_BOX;
  if (!data || !box) return null;
  const raw = atob(data), count = raw.length/2;
  const q = new Uint16Array(count);
  for (let i=0;i<count;i++) q[i] = raw.charCodeAt(i*2) | (raw.charCodeAt(i*2+1)<<8);
  const points = new Float32Array(count);
  for (let i=0;i<count;i++) points[i] = box[i%3] + q[i]/65535*box[3+i%3];
  return points;
})();
const BUCKETS = 8;
const CBANDS = 6;               // colour bands along the front-to-back axis
const bucketX = Array.from({length:BUCKETS*CBANDS},()=>[]);
const bucketY = Array.from({length:BUCKETS*CBANDS},()=>[]);
// Blue at the nose, pink at the back of the head. The parameter comes from the
// model's own z, so the colour turns with the bust instead of sitting on screen.
const DOT_BLUE = [180,190,254], DOT_PINK = [245,194,231];
let dotZMin = Infinity, dotZMax = -Infinity;
let fitX = 0, fitY = 0, fitBase = 1;
const OCC = 110;                 // depth-buffer cells across the canvas
const OCC_EPS = 0.055;           // keep points this close to the nearest surface
const occDepth = new Float32Array(OCC*OCC);
let projected = null;
function computeOrbFit() {
  if (!DOTS) return;
  for (let i=2;i<DOTS.length;i+=3) {
    if (DOTS[i]<dotZMin) dotZMin=DOTS[i];
    if (DOTS[i]>dotZMax) dotZMax=DOTS[i];
  }
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  const cy0=Math.cos(tilt), sy0=Math.sin(tilt);
  for (let a=0;a<TAU;a+=.16) {
    const cy=Math.cos(a), sy=Math.sin(a);
    for (let i=0;i<DOTS.length;i+=3) {
      const x=DOTS[i]*cy+DOTS[i+2]*sy;
      const z=-DOTS[i]*sy+DOTS[i+2]*cy;
      const y=DOTS[i+1]*cy0-z*sy0;
      const depth=DOTS[i+1]*sy0+z*cy0;
      const persp=4.6/(4.6+depth);
      const u=x*persp, v=y*persp;
      if(u<minX)minX=u; if(u>maxX)maxX=u; if(v<minY)minY=v; if(v>maxY)maxY=v;
    }
  }
  fitX=(minX+maxX)/2; fitY=(minY+maxY)/2;
  fitBase=1/Math.max(maxX-minX,maxY-minY,1e-6);
}
function drawOrb() {
  if (!context || !width || !height) return;
  context.clearRect(0,0,width,height);
  if (!DOTS) return;
  const cy=Math.cos(spin), sy=Math.sin(spin), cx=Math.cos(tilt), sx=Math.sin(tilt);
  const k=Math.min(width,height)*.72*fitBase;
  const count=DOTS.length/3;
  if (!projected) projected=new Float32Array(count*3);
  // 1. project every point
  for (let i=0;i<count;i++) {
    const x=DOTS[i*3], y=DOTS[i*3+1], z=DOTS[i*3+2];
    const x1=x*cy+z*sy;
    const z1=-x*sy+z*cy;
    const y2=y*cx-z1*sx;
    const depth=y*sx+z1*cx;
    const persp=4.6/(4.6+depth);
    projected[i*3]=width/2+(x1*persp-fitX)*k;
    projected[i*3+1]=height/2+(y2*persp-fitY)*k;
    projected[i*3+2]=depth;
  }
  // 2. coarse depth buffer: the nearest surface per screen cell. A closed bust
  //    draws its own back through the face otherwise, which is what turned the
  //    front view into mush.
  occDepth.fill(Infinity);
  for (let i=0;i<count;i++) {
    const cell=Math.min(OCC-1,Math.max(0,(projected[i*3]/width*OCC)|0))
             + OCC*Math.min(OCC-1,Math.max(0,(projected[i*3+1]/height*OCC)|0));
    if (projected[i*3+2]<occDepth[cell]) occDepth[cell]=projected[i*3+2];
  }
  // 3. bucket only what is within one cell of the nearest surface
  for (let b=0;b<bucketX.length;b++) {bucketX[b].length=0;bucketY[b].length=0;}
  for (let i=0;i<count;i++) {
    const u=projected[i*3], v=projected[i*3+1], depth=projected[i*3+2];
    const cell=Math.min(OCC-1,Math.max(0,(u/width*OCC)|0))
             + OCC*Math.min(OCC-1,Math.max(0,(v/height*OCC)|0));
    if (depth>occDepth[cell]+OCC_EPS) continue;
    const b=Math.max(0,Math.min(BUCKETS-1,((depth+.5)*BUCKETS)|0));
    // nose is at +z in this cloud, so the blue end is (dotZMax - z)
    const band=Math.max(0,Math.min(CBANDS-1,(((dotZMax-DOTS[i*3+2])/Math.max(dotZMax-dotZMin,1e-6))*CBANDS)|0));
    const slot=b*CBANDS+band;
    bucketX[slot].push(u);
    bucketY[slot].push(v);
  }
  for (let b=BUCKETS-1;b>=0;b--) {            // farthest depth bucket first
    const t=(b+.5)/BUCKETS;
    const alpha=(0.95-t*0.91).toFixed(3);
    const size=(1.95-t*1.15).toFixed(2);
    for (let band=0;band<CBANDS;band++) {
      const xs=bucketX[b*CBANDS+band], ys=bucketY[b*CBANDS+band];
      if (!xs.length) continue;
      const tc=(band+.5)/CBANDS;
      context.fillStyle=`rgba(${Math.round(DOT_BLUE[0]+(DOT_PINK[0]-DOT_BLUE[0])*tc)},`
        +`${Math.round(DOT_BLUE[1]+(DOT_PINK[1]-DOT_BLUE[1])*tc)},`
        +`${Math.round(DOT_BLUE[2]+(DOT_PINK[2]-DOT_BLUE[2])*tc)},${alpha})`;
      context.beginPath();
      for (let n2=0;n2<xs.length;n2++) context.rect(xs[n2]-size/2,ys[n2]-size/2,size,size);
      context.fill();
    }
  }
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
// Pointer drag turns the bust. Touch gestures are axis-locked on first movement:
// horizontal turns the bust, vertical is left to the browser so the page still
// scrolls under the finger.
canvas.addEventListener('pointerdown',event=>{
  drag={x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY,axis:event.pointerType==='touch'?null:'both',id:event.pointerId};
  if(event.pointerType!=='touch') {try {canvas.setPointerCapture(event.pointerId);} catch(e) {}}
});
canvas.addEventListener('pointermove',event=>{
  if(!drag||event.pointerId!==drag.id) return;
  if(drag.axis===null) {
    const ax=Math.abs(event.clientX-drag.startX), ay=Math.abs(event.clientY-drag.startY);
    if(ax<5&&ay<5) return;                 // still deciding: a tap, not a drag
    if(ay>ax) {drag=null;return;}          // vertical: hand the gesture to the page
    drag.axis='x';
    try {canvas.setPointerCapture(event.pointerId);} catch(e) {}
  }
  spin+=(event.clientX-drag.x)*.008;
  tilt=Math.max(-.3,Math.min(.7,tilt+(event.clientY-drag.y)*.005));
  drag.x=event.clientX;drag.y=event.clientY;
  drawOrb();
});
canvas.addEventListener('pointerup',event=>{if(drag&&event.pointerId===drag.id)drag=null;});
canvas.addEventListener('pointercancel',()=>{drag=null;});
computeOrbFit();
updateMotion();
