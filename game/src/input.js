// Ember Cup Soccer — keyboard + mouse input with edge detection.
// WASD/arrows move, Shift sprint, Space/J pass, E through ball,
// K/L hold to charge a shot and release to shoot, X slide tackle,
// P pause, M mute, R restart ball (training), Esc back.

export function createInput(canvas) {
  const input = {
    left: false, right: false, up: false, down: false, sprint: false,
    passPressed: false, throughPressed: false, tacklePressed: false,
    shootHeld: false, shootReleased: false, shootPower: 0,
    pausePressed: false, mutePressed: false, restartPressed: false,
    anyKey: false, mouseX: 0, mouseY: 0, mouseActive: false,
    clickX: -1, clickY: -1, clicked: false,
    keys: new Set(),
  };
  const down = (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (e.repeat) return;
    input.keys.add(k);
    input.anyKey = true;
    switch (k) {
      case 'a': case 'ArrowLeft': input.left = true; break;
      case 'd': case 'ArrowRight': input.right = true; break;
      case 'w': case 'ArrowUp': input.up = true; break;
      case 's': case 'ArrowDown': input.down = true; break;
      case 'Shift': input.sprint = true; break;
      case ' ': case 'j': input.passPressed = true; break;
      case 'S': break;
      case 'x': input.tacklePressed = true; break;
      case 'e': input.throughPressed = true; break;
      case 'k': case 'l':
        input.shootHeld = true; input.shootPower = 0; break;
      case 'p': input.pausePressed = true; break;
      case 'm': input.mutePressed = true; break;
      case 'r': input.restartPressed = true; break;
    }
    // 'e' is the through ball; movement stays on WASD/arrows.
  };
  const up = (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    input.keys.delete(k);
    switch (k) {
      case 'a': case 'ArrowLeft': input.left = false; break;
      case 'd': case 'ArrowRight': input.right = false; break;
      case 'w': case 'ArrowUp': input.up = false; break;
      case 's': case 'ArrowDown': input.down = false; break;
      case 'Shift': input.sprint = false; break;
      case 'k': case 'l':
        if (input.shootHeld) { input.shootHeld = false; input.shootReleased = true; }
        break;
    }
  };
  const mouseMove = (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - r.left) / r.width) * canvas.width;
    input.mouseY = ((e.clientY - r.top) / r.height) * canvas.height;
    input.mouseActive = true;
  };
  const mouseDown = (e) => {
    mouseMove(e);
    input.clickX = input.mouseX; input.clickY = input.mouseY; input.clicked = true;
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  canvas.addEventListener('mousemove', mouseMove);
  canvas.addEventListener('mousedown', mouseDown);
  input.consumeClick = () => {
    if (!input.clicked) return null;
    input.clicked = false;
    return { x: input.clickX, y: input.clickY };
  };
  input.clearEdges = () => {
    input.passPressed = false; input.throughPressed = false; input.tacklePressed = false;
    input.pausePressed = false; input.mutePressed = false; input.restartPressed = false;
  };
  return input;
}
