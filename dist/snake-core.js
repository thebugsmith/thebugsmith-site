(function (root) {
  'use strict';
  const DIRECTIONS = { up: {x: 0, y: -1}, down: {x: 0, y: 1}, left: {x: -1, y: 0}, right: {x: 1, y: 0} };
  class CookieSnake {
    constructor(cols = 20, rows = 14, random = Math.random) {
      this.cols = cols; this.rows = rows; this.random = random;
      const x = Math.floor(cols / 2), y = Math.floor(rows / 2);
      this.snake = [{x, y}, {x: x - 1, y}, {x: x - 2, y}];
      this.direction = 'right'; this.queue = []; this.score = 0; this.over = false; this.won = false;
      this.food = {x: Math.min(cols - 1, x + 4), y};
    }
    turn(direction) {
      if (!DIRECTIONS[direction] || this.over || this.queue.length >= 2) return false;
      const previous = this.queue.at(-1) || this.direction;
      const a = DIRECTIONS[previous], b = DIRECTIONS[direction];
      if (previous === direction || (a.x + b.x === 0 && a.y + b.y === 0)) return false;
      this.queue.push(direction); return true;
    }
    placeFood() {
      const occupied = new Set(this.snake.map(p => `${p.x},${p.y}`));
      const free = [];
      for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) {
        if (!occupied.has(`${x},${y}`)) free.push({x, y});
      }
      this.food = free.length ? free[Math.min(free.length - 1, Math.floor(this.random() * free.length))] : null;
      if (!this.food) { this.won = true; this.over = true; }
    }
    step() {
      if (this.over) return 'over';
      this.direction = this.queue.shift() || this.direction;
      const dir = DIRECTIONS[this.direction], head = {x: this.snake[0].x + dir.x, y: this.snake[0].y + dir.y};
      const ate = head.x === this.food.x && head.y === this.food.y;
      const body = ate ? this.snake : this.snake.slice(0, -1);
      if (head.x < 0 || head.y < 0 || head.x >= this.cols || head.y >= this.rows || body.some(p => p.x === head.x && p.y === head.y)) {
        this.over = true; return 'crash';
      }
      this.snake.unshift(head);
      if (ate) { this.score++; this.placeFood(); } else this.snake.pop();
      return this.won ? 'win' : ate ? 'cookie' : 'move';
    }
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = CookieSnake;
  else root.CookieSnake = CookieSnake;
})(typeof globalThis !== 'undefined' ? globalThis : this);
