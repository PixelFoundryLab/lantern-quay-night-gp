// Input: keyboard driving plus mouse clicks on the menu. One job: keep a
// plain object of what the player is pressing right now.
export function createInput() {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    nitro: false,
    pause: false,
    reset: false,
    clicked: null,
    mouse: { x: 0, y: 0 },
  };
}

export function bindInput(input, canvas) {
  const down = (e) => {
    if (e.repeat) return;
    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
        input.up = true;
        break;
      case 'ArrowDown':
      case 'KeyS':
        input.down = true;
        break;
      case 'ArrowLeft':
      case 'KeyA':
        input.left = true;
        break;
      case 'ArrowRight':
      case 'KeyD':
        input.right = true;
        break;
      case 'Space':
        input.nitro = true;
        e.preventDefault();
        break;
      case 'KeyP':
      case 'Escape':
        input.pause = !input.pause;
        break;
      case 'KeyR':
        input.reset = true;
        break;
      default:
        break;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  };
  const up = (e) => {
    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
        input.up = false;
        break;
      case 'ArrowDown':
      case 'KeyS':
        input.down = false;
        break;
      case 'ArrowLeft':
      case 'KeyA':
        input.left = false;
        break;
      case 'ArrowRight':
      case 'KeyD':
        input.right = false;
        break;
      case 'Space':
        input.nitro = false;
        break;
      default:
        break;
    }
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
    input.mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.clicked = {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  });
  window.addEventListener('blur', () => {
    input.up = input.down = input.left = input.right = input.nitro = false;
  });
}

export function driveInput(input) {
  return {
    throttle: input.up ? 1 : 0,
    brake: input.down ? 1 : 0,
    steer: (input.left ? -1 : 0) + (input.right ? 1 : 0),
    nitro: input.nitro,
  };
}

export function takeClick(input) {
  const c = input.clicked;
  input.clicked = null;
  return c;
}
