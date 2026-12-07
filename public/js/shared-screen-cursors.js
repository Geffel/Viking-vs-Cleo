const SEAT_COLORS = { P1: '#ffcf5a', P2: '#55c8ff', P3: '#ff79ba', P4: '#8aefad' };
const DEADZONE = 0.22;
const SPEED = 820;

export function localSeatColor(seatId) {
  return SEAT_COLORS[seatId] ?? '#ffffff';
}

// These pointers never dispatch mouse clicks: the caller applies each action
// to its owning seat, so a controller cannot accidentally act as P1.
export function initSharedScreenCursors({ initialTarget, canActivate }) {
  const pointers = new Map();
  let scope = '';
  let active = false;
  let focused = true;
  let mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

  window.addEventListener('pointermove', (event) => {
    if (!event.isTrusted || event.pointerType === 'touch') return;
    mouse = { x: event.clientX, y: event.clientY };
    const pointer = pointers.get('P1');
    if (pointer) {
      Object.assign(pointer, mouse);
      paint(pointer);
    }
  }, true);
  window.addEventListener('pointerdown', (event) => {
    if (event.isTrusted) pointers.get('P1')?.node.classList.add('clicking');
  }, true);
  window.addEventListener('pointerup', () => pointers.get('P1')?.node.classList.remove('clicking'), true);
  window.addEventListener('blur', () => {
    focused = false;
    document.body.classList.remove('shared-screen-pointer-mode');
    for (const pointer of pointers.values()) {
      pointer.node.hidden = true;
      pointer.node.classList.remove('clicking');
      clearHover(pointer);
    }
  });
  window.addEventListener('focus', () => {
    focused = true;
    document.body.classList.toggle('shared-screen-pointer-mode', active);
    for (const pointer of pointers.values()) paint(pointer);
  });
  window.addEventListener('resize', () => {
    for (const pointer of pointers.values()) paint(pointer);
  });

  function sync(seats, nextScope = '') {
    active = !!nextScope;
    document.body.classList.toggle('shared-screen-pointer-mode', active && focused);
    const ids = new Set(active ? seats.filter((seat) => seat.connected !== false).map((seat) => seat.id) : []);
    for (const [id, pointer] of pointers) {
      if (ids.has(id)) continue;
      clearHover(pointer);
      pointer.node.remove();
      pointers.delete(id);
    }
    for (const seat of seats) {
      if (!ids.has(seat.id)) continue;
      let pointer = pointers.get(seat.id);
      if (!pointer) {
        const node = document.createElement('div');
        node.className = 'shared-screen-cursor';
        node.dataset.seatId = seat.id;
        node.style.setProperty('--seat-accent', localSeatColor(seat.id));
        node.setAttribute('aria-hidden', 'true');
        const label = document.createElement('span');
        label.textContent = seat.id;
        node.appendChild(label);
        document.body.appendChild(node);
        pointer = { id: seat.id, node, x: mouse.x, y: mouse.y, initialized: seat.id === 'P1', hover: null };
        pointers.set(seat.id, pointer);
      }
      if (scope !== nextScope && seat.id !== 'P1') pointer.initialized = false;
      pointer.node.classList.toggle('locked', !!seat.ready);
      paint(pointer);
    }
    scope = nextScope;
  }

  function moveGamepad(seat, gamepad, dt, clicking) {
    const pointer = pointers.get(seat.id);
    if (!pointer || !focused || !active) return false;
    if (!pointer.initialized) {
      const rect = initialTarget(seat)?.getBoundingClientRect();
      if (rect?.width && rect?.height) {
        pointer.x = rect.x + rect.width / 2;
        pointer.y = rect.y + rect.height / 2;
        pointer.initialized = true;
      }
    }
    const rawX = Number(gamepad.axes?.[0]) || 0;
    const rawY = Number(gamepad.axes?.[1]) || 0;
    const length = Math.hypot(rawX, rawY);
    const magnitude = length > DEADZONE ? Math.pow(Math.min(1, (length - DEADZONE) / (1 - DEADZONE)), 1.4) : 0;
    const down = (index) => gamepad.buttons?.[index]?.pressed || gamepad.buttons?.[index]?.value > 0.5;
    const dpadX = Number(!!down(15)) - Number(!!down(14));
    const dpadY = Number(!!down(13)) - Number(!!down(12));
    const dpadLength = Math.hypot(dpadX, dpadY) || 1;
    pointer.x += ((length ? rawX / length : 0) * magnitude * SPEED + dpadX / dpadLength * 540) * dt;
    pointer.y += ((length ? rawY / length : 0) * magnitude * SPEED + dpadY / dpadLength * 540) * dt;
    pointer.node.classList.toggle('clicking', clicking);
    paint(pointer);
    return true;
  }

  function targetForSeat(seatId) {
    const pointer = pointers.get(seatId);
    if (!pointer || !active || !focused) return null;
    const target = document.elementFromPoint(pointer.x, pointer.y)?.closest('button');
    return target && !target.disabled && canActivate(seatId, target) ? target : null;
  }

  function clearHover(pointer) {
    if (!pointer.hover) return;
    pointer.hover.removeAttribute(`data-hover-${pointer.id.toLowerCase()}`);
    pointer.hover = null;
  }

  function paint(pointer) {
    pointer.x = Math.max(0, Math.min(window.innerWidth - 1, pointer.x));
    pointer.y = Math.max(0, Math.min(window.innerHeight - 1, pointer.y));
    pointer.node.style.transform = `translate3d(${Math.round(pointer.x)}px, ${Math.round(pointer.y)}px, 0)`;
    pointer.node.classList.toggle('label-left', pointer.x > window.innerWidth - 100);
    pointer.node.classList.toggle('label-above', pointer.y > window.innerHeight - 54);
    pointer.node.hidden = !active || !focused;
    const target = targetForSeat(pointer.id);
    if (pointer.hover === target) return;
    clearHover(pointer);
    pointer.hover = target;
    target?.setAttribute(`data-hover-${pointer.id.toLowerCase()}`, '');
  }

  return { sync, moveGamepad, targetForSeat, isActive: () => active && focused };
}
