const assert = require('node:assert/strict');
const CookieSnake = require('../dist/snake-core.js');

// Growth and food placement must preserve occupied cells and the score.
let game = new CookieSnake(20, 14, () => 0);
game.food = {x:11,y:7};
assert.equal(game.step(), 'cookie');
assert.equal(game.score, 1);
assert.equal(game.snake.length, 4);
assert(!game.snake.some(p => p.x === game.food.x && p.y === game.food.y));

// Rapid inputs cannot reverse through the current head or overflow the queue.
game = new CookieSnake();
assert.equal(game.turn('left'), false);
assert.equal(game.turn('up'), true);
assert.equal(game.turn('down'), false);
assert.equal(game.turn('left'), true);
assert.equal(game.turn('down'), false);
game.step(); assert.equal(game.direction, 'up');
game.step(); assert.equal(game.direction, 'left');

// Walls and body collisions end the game without mutating the board.
game = new CookieSnake(); game.snake = [{x:19,y:7},{x:18,y:7},{x:17,y:7}];
assert.equal(game.step(), 'crash');
assert.equal(game.step(), 'over');
assert.equal(game.snake[0].x, 19);
game = new CookieSnake();
game.snake = [{x:2,y:2},{x:2,y:3},{x:3,y:3},{x:3,y:2},{x:4,y:2}];
assert.equal(game.step(), 'crash');

// The departing tail is a legal destination on a non-growth step.
game = new CookieSnake();
game.snake = [{x:2,y:2},{x:2,y:3},{x:3,y:3},{x:3,y:2}];
assert.equal(game.step(), 'move');
assert.deepEqual(game.snake[0], {x:3,y:2});

// A completely filled board wins without retrying food placement forever.
game = new CookieSnake(4,2,()=>0);
game.snake = [{x:2,y:0},{x:1,y:0},{x:0,y:0},{x:0,y:1},{x:1,y:1},{x:2,y:1},{x:3,y:1}];
game.food = {x:3,y:0};
assert.equal(game.step(), 'win');
assert.equal(game.food, null);
assert.equal(game.over, true);
assert.equal(game.won, true);
console.log('Snake rules passed: growth, input queue, reversals, collisions, tail movement, and win.');
