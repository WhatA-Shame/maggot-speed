// 默认键位配置与动态改键支持
export const DEFAULT_KEYS = {
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
  shift: 'ShiftLeft',
  smallBoost: 'KeyR',
  nitro: 'ControlLeft',
  swap: 'AltLeft',
  attackLeft: 'KeyQ',
  attackRight: 'KeyE',
  reset: 'KeyW',
  cam: 'KeyC',
  music: 'KeyM',
  help: 'KeyH',
};

export const KEY_DEFS = [
  { key: 'up', label: '往前跑' },
  { key: 'down', label: '刹车/倒跑' },
  { key: 'left', label: '左拐' },
  { key: 'right', label: '右拐' },
  { key: 'shift', label: '漂移' },
  { key: 'smallBoost', label: '小喷' },
  { key: 'nitro', label: '氨气/扔道具' },
  { key: 'swap', label: '换道具' },
  { key: 'attackLeft', label: '向左捣乱' },
  { key: 'attackRight', label: '向右捣乱' },
  { key: 'reset', label: '摆回赛道' },
  { key: 'cam', label: '换视角' },
  { key: 'music', label: '音乐开关' },
  { key: 'help', label: '躲按键提示' },
];

export function keyLabel(code) {
  if (!code) return '无';
  const map = {
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    ShiftLeft: 'Shift',
    ShiftRight: 'Shift',
    ControlLeft: 'Ctrl',
    ControlRight: 'Ctrl',
    AltLeft: 'Alt',
    AltRight: 'Alt',
    Space: '空格',
    Tab: 'Tab',
    Enter: '回车',
    Backspace: '退格',
    PageUp: 'PgUp',
    PageDown: 'PgDn',
    Comma: ',',
    Period: '.',
    Slash: '/',
    Semicolon: ';',
    Quote: "'",
    BracketLeft: '[',
    BracketRight: ']',
    Backquote: '`',
    Minus: '-',
    Equal: '=',
    Backslash: '\\',
  };
  if (map[code]) return map[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return '小' + code.slice(6);
  return code;
}

const BASE_PREVENT = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'AltLeft', 'AltRight', 'PageUp', 'PageDown', 'Tab', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'KeyW', 'KeyR', 'KeyQ', 'KeyE'];

export class Input {
  constructor() {
    this.keys = { ...DEFAULT_KEYS };
    this.prevent = new Set(BASE_PREVENT);
    this.down = new Set();
    this.pressed = new Set();
    this.touch = { up: false, down: false, left: false, right: false, shift: false };
    this.touchPressed = new Set();
    this.onKey = null; // 非驾驶类按键回调（暂停、视角等）
    this._capture = null;
    window.addEventListener('keydown', (e) => {
      if (this._capture) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) {
          const cb = this._capture;
          this._capture = null;
          cb(e.code === 'Escape' ? null : e.code);
        }
        return;
      }
      if (this.prevent.has(e.code)) e.preventDefault();
      if (e.ctrlKey && (e.code === 'KeyW' || e.code === 'KeyR' || e.code === 'KeyQ' || e.code === 'KeyE')) e.preventDefault();
      if (!e.repeat) {
        this.pressed.add(e.code);
        if (this.onKey) this.onKey(e.code, e);
      }
      this.down.add(e.code);
    }, { passive: false });
    window.addEventListener('keyup', (e) => {
      if (this.prevent.has(e.code)) e.preventDefault();
      this.down.delete(e.code);
    });
    window.addEventListener('blur', () => this.down.clear());
  }

  setKeys(keys) {
    this.keys = { ...DEFAULT_KEYS, ...(keys || {}) };
    this.prevent = new Set([...BASE_PREVENT, ...Object.values(this.keys)]);
  }

  capture(cb) {
    this._capture = cb;
  }

  cancelCapture() {
    this._capture = null;
  }

  codesFor(action) {
    const c = this.keys[action] || DEFAULT_KEYS[action];
    if (c === 'ShiftLeft' || c === 'ShiftRight') return ['ShiftLeft', 'ShiftRight'];
    if (c === 'ControlLeft' || c === 'ControlRight') {
      const spaceUsed = Object.entries(this.keys).some(([k, v]) => k !== action && v === 'Space');
      return action === 'nitro' && !spaceUsed ? ['ControlLeft', 'ControlRight', 'Space'] : ['ControlLeft', 'ControlRight'];
    }
    if (c === 'AltLeft' || c === 'AltRight') return ['AltLeft', 'AltRight'];
    return [c];
  }

  matches(action, code) {
    return this.codesFor(action).includes(code);
  }

  has(...codes) { return codes.some((c) => this.down.has(c)); }
  was(...codes) { return codes.some((c) => this.pressed.has(c) || this.touchPressed.has(c)); }

  // 每帧生成一次驾驶输入（边沿触发量只在本帧有效）
  frame() {
    const t = this.touch;
    const inp = {
      up: this.has(...this.codesFor('up')) || t.up,
      down: this.has(...this.codesFor('down')) || t.down,
      left: this.has(...this.codesFor('left')) || t.left,
      right: this.has(...this.codesFor('right')) || t.right,
      shift: this.has(...this.codesFor('shift')) || t.shift,
      upPressed: this.was(...this.codesFor('up'), 'TouchBoost'),
      wPressed: this.was(...this.codesFor('smallBoost')),
      nitroPressed: this.was(...this.codesFor('nitro'), 'TouchNitro'),
      swapPressed: this.was(...this.codesFor('swap'), 'TouchSwap'),
      attackLeftPressed: this.was(...this.codesFor('attackLeft'), 'TouchAtkL'),
      attackRightPressed: this.was(...this.codesFor('attackRight'), 'TouchAtkR'),
      resetPressed: this.was(...this.codesFor('reset')),
    };
    this.pressed.clear();
    this.touchPressed.clear();
    return inp;
  }

  // 触屏按钮
  bindTouch(root) {
    const btn = (sel, key, edge) => {
      const el = root.querySelector(sel);
      if (!el) return;
      const on = (e) => {
        e.preventDefault();
        el.classList.add('on');
        if (key) this.touch[key] = true;
        if (edge) this.touchPressed.add(edge);
      };
      const off = (e) => {
        e.preventDefault();
        el.classList.remove('on');
        if (key) this.touch[key] = false;
      };
      el.addEventListener('touchstart', on, { passive: false });
      el.addEventListener('touchend', off, { passive: false });
      el.addEventListener('touchcancel', off, { passive: false });
    };
    btn('#t-left', 'left');
    btn('#t-right', 'right');
    btn('#t-drift', 'shift');
    btn('#t-brake', 'down');
    btn('#t-nitro', null, 'TouchNitro');
    btn('#t-boost', null, 'TouchBoost');
    btn('#t-swap', null, 'TouchSwap');
    btn('#t-atk-l', null, 'TouchAtkL');
    btn('#t-atk-r', null, 'TouchAtkR');
  }
}

