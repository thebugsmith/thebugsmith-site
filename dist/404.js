(() => {
  'use strict';
  const find = selector => document.querySelector(selector);
  const canvas = find('#snake-board'), context = canvas.getContext('2d');
  const gameArea = find('#cookie-game'), overlay = find('#game-overlay');
  const startButton = find('#start-game'), pauseButton = find('#pause-game'), restartButton = find('#restart-game');
  const message = find('#game-message'), scoreElement = find('#score'), bestElement = find('#best');
  const size = 28, key = 'cookie-cache-best-v1';
  let game = new CookieSnake(), state = 'idle', timer = null, best = 0, touchStart = null;
  try { const value = Number(localStorage.getItem(key)); if (Number.isFinite(value)) best = Math.max(0, Math.min(277, Math.floor(value))); } catch {}
  const pad = value => String(value).padStart(2, '0');
  bestElement.textContent = pad(best);

  function draw() {
    context.fillStyle = '#11111b'; context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#252536';
    for (let y = 0; y < game.rows; y++) for (let x = 0; x < game.cols; x++) context.fillRect(x * size + 13, y * size + 13, 2, 2);
    game.snake.forEach((cell, index) => {
      context.fillStyle = index === 0 ? '#a6e3a1' : '#6a9b70';
      context.fillRect(cell.x * size + 2, cell.y * size + 2, size - 4, size - 4);
      if (index !== 0) return;
      context.fillStyle = '#11111b';
      const x = cell.x * size, y = cell.y * size;
      if (game.direction === 'left' || game.direction === 'right') {
        const offset = game.direction === 'right' ? 18 : 6;
        context.fillRect(x + offset, y + 7, 4, 4); context.fillRect(x + offset, y + 17, 4, 4);
      } else {
        const offset = game.direction === 'down' ? 18 : 6;
        context.fillRect(x + 7, y + offset, 4, 4); context.fillRect(x + 17, y + offset, 4, 4);
      }
    });
    if (game.food) {
      const x = game.food.x * size, y = game.food.y * size;
      context.fillStyle = '#fab387'; context.beginPath(); context.arc(x + 14, y + 14, 10, 0, Math.PI * 2); context.fill();
      context.fillStyle = '#674f46'; [[10, 8], [17, 12], [10, 18]].forEach(([dx, dy]) => context.fillRect(x + dx, y + dy, 3, 3));
    }
    canvas.setAttribute('aria-label', `Cookie Cache board. ${game.score} cookies collected. ${state}.`);
  }
  function updateState(next) { state = next; find('#game-state').textContent = next; }
  function showOverlay(eyebrow, title, description, action) {
    find('#overlay-eyebrow').textContent = eyebrow; find('#overlay-title').textContent = title;
    find('#overlay-description').textContent = description; startButton.textContent = action; overlay.hidden = false;
  }
  function schedule() { clearTimeout(timer); if (state === 'playing') timer = setTimeout(tick, Math.max(115, 210 - game.score * 5)); }
  function saveBest() {
    if (game.score <= best) return;
    best = game.score; bestElement.textContent = pad(best);
    try { localStorage.setItem(key, String(best)); } catch {}
  }
  function tick() {
    if (state !== 'playing') return;
    const result = game.step(); draw(); scoreElement.textContent = pad(game.score); saveBest();
    if (result === 'crash' || result === 'win') {
      clearTimeout(timer); updateState(result === 'win' ? 'complete' : 'game over'); pauseButton.disabled = true;
      const text = `${game.score} ${game.score === 1 ? 'cookie' : 'cookies'} recovered. ${result === 'win' ? 'Cache complete!' : 'Another route awaits.'}`;
      message.textContent = text;
      showOverlay(result === 'win' ? 'CACHE: FULL' : 'ROUTE INTERRUPTED', result === 'win' ? 'Every crumb found.' : 'One more detour?', text, 'Play again');
      // Keep touch-pad focus stable; keyboard players can restart with Enter.
      return;
    }
    if (result === 'cookie') message.textContent = `${game.score} ${game.score === 1 ? 'cookie' : 'cookies'} recovered. Keep going.`;
    schedule();
  }
  function start() {
    clearTimeout(timer); game = new CookieSnake(); updateState('playing'); overlay.hidden = true;
    scoreElement.textContent = '00'; pauseButton.disabled = false; restartButton.disabled = false; pauseButton.textContent = 'Pause';
    message.textContent = 'Follow the crumbs. Mind the edges.'; draw(); canvas.focus({preventScroll:true}); schedule();
  }
  function pause() {
    if (state !== 'playing') return;
    clearTimeout(timer); updateState('paused'); pauseButton.textContent = 'Resume';
    message.textContent = 'Paused. Your cookies can wait.';
    showOverlay('PROCESS SUSPENDED', 'Take your time.', 'Your route is right where you left it.', 'Resume game');
  }
  function resume() {
    if (state !== 'paused') return;
    updateState('playing'); overlay.hidden = true; pauseButton.textContent = 'Pause'; message.textContent = 'Back on the trail.';
    canvas.focus({preventScroll:true}); schedule();
  }
  function togglePause() { if (state === 'playing') pause(); else if (state === 'paused') resume(); }
  startButton.addEventListener('click', () => state === 'paused' ? resume() : start());
  pauseButton.addEventListener('click', togglePause); restartButton.addEventListener('click', start);
  const keys = {ArrowUp:'up', w:'up', ArrowDown:'down', s:'down', ArrowLeft:'left', a:'left', ArrowRight:'right', d:'right'};
  gameArea.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const direction = keys[event.key] || keys[event.key.toLowerCase()];
    if (direction && state === 'playing') { event.preventDefault(); if (!event.repeat) game.turn(direction); }
    if (event.target === canvas && (event.code === 'Space' || event.key === 'Enter')) {
      event.preventDefault(); if (event.repeat) return;
      if (state === 'playing' || state === 'paused') togglePause(); else start();
    }
    if (event.key === 'Escape') pause();
  });
  canvas.addEventListener('pointerdown', event => {
    if (state !== 'playing' || !event.isPrimary) return;
    touchStart = {x:event.clientX,y:event.clientY,id:event.pointerId}; canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointerup', event => {
    if (!touchStart || touchStart.id !== event.pointerId) return;
    const dx = event.clientX-touchStart.x, dy=event.clientY-touchStart.y; touchStart=null;
    if (state !== 'playing' || Math.max(Math.abs(dx),Math.abs(dy))<14) return;
    game.turn(Math.abs(dx)>Math.abs(dy) ? (dx>0?'right':'left') : (dy>0?'down':'up'));
  });
  canvas.addEventListener('pointercancel',()=>{touchStart=null;});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  window.addEventListener('blur',pause);
  gameArea.addEventListener('focusout',event=>{if(!gameArea.contains(event.relatedTarget))pause();});
  if (!context) {
    message.textContent='This browser cannot draw the game. The links home and to the blog still work.';
    startButton.disabled=true; return;
  }
  draw();
})();
