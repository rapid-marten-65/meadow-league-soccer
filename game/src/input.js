// Keyboard and mouse state for the human player. The match reads held keys
// every step and asks about fresh presses (edges) for passes, shots and menu
// keys, so a held button never fires twice.

const KEY_BINDINGS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  pass: ['KeyJ', 'KeyZ'],
  shoot: ['KeyK', 'KeyX'],
  switchPlayer: ['KeyQ', 'KeyE', 'KeyL', 'KeyC'],
  pause: ['KeyP'],
  mute: ['KeyM'],
  confirm: ['Enter', 'Space'],
};

export class Input {
  constructor(element) {
    this.held = new Set();
    this.edges = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false, inside: false };
    this.element = element;

    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      this.held.add(event.code);
      this.edges.add(event.code);
      if (event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault();
    });
    window.addEventListener('keyup', (event) => {
      this.held.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.held.clear();
    });

    element.addEventListener('pointermove', (event) => {
      const rect = element.getBoundingClientRect();
      this.mouse.x = event.clientX - rect.left;
      this.mouse.y = event.clientY - rect.top;
      this.mouse.inside = true;
    });
    element.addEventListener('pointerdown', (event) => {
      this.mouse.down = true;
      this.mouse.clicked = true;
      const rect = element.getBoundingClientRect();
      this.mouse.x = event.clientX - rect.left;
      this.mouse.y = event.clientY - rect.top;
    });
    window.addEventListener('pointerup', () => {
      this.mouse.down = false;
    });
    element.addEventListener('pointerleave', () => {
      this.mouse.inside = false;
    });
  }

  /** True while any key of the named action is held down. */
  isDown(action) {
    return KEY_BINDINGS[action].some((code) => this.held.has(code));
  }

  /** True only on the step where a key of the named action went down. */
  wasPressed(action) {
    return KEY_BINDINGS[action].some((code) => this.edges.has(code));
  }

  /** The movement direction the keys ask for, as a unit vector (or zero). */
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.isDown('left')) x -= 1;
    if (this.isDown('right')) x += 1;
    if (this.isDown('up')) y -= 1;
    if (this.isDown('down')) y += 1;
    if (x === 0 && y === 0) return { x: 0, y: 0 };
    const length = Math.hypot(x, y);
    return { x: x / length, y: y / length };
  }

  /** Call once per rendered frame, after the match has read the edges. */
  endFrame() {
    this.edges.clear();
    this.mouse.clicked = false;
  }
}
