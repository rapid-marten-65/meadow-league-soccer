// Keyboard and mouse input: a single state object the match reads each frame.

export function createInput(canvas) {
  const keys = new Set();
  const input = {
    keys,
    pointer: { x: 0, y: 0, clicked: false },
    passPressed: false,
    shootPressed: false,
    moveVector() {
      let x = 0;
      let y = 0;
      if (keys.has('a') || keys.has('arrowleft')) x -= 1;
      if (keys.has('d') || keys.has('arrowright')) x += 1;
      if (keys.has('w') || keys.has('arrowup')) y -= 1;
      if (keys.has('s') || keys.has('arrowdown')) y += 1;
      const len = Math.hypot(x, y) || 1;
      return { x: x / len, y: y / len, active: x !== 0 || y !== 0 };
    },
    sprinting() {
      return keys.has('shift');
    },
    consumeClick() {
      const was = input.pointer.clicked;
      input.pointer.clicked = false;
      return was;
    },
    consumePass() {
      const was = input.passPressed;
      input.passPressed = false;
      return was;
    },
    consumeShoot() {
      const was = input.shootPressed;
      input.shootPressed = false;
      return was;
    },
  };

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (key.startsWith('arrow') || key === ' ') event.preventDefault();
    if (!event.repeat) {
      if (key === 'j' || key === 'p') input.passPressed = true;
      if (key === 'k' || key === ' ') input.shootPressed = true;
    }
    keys.add(key);
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.key.toLowerCase());
  });

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.pointer.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.pointer.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.pointer.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.pointer.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    input.pointer.clicked = true;
  });

  return input;
}
