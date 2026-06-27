/**
 * sound.js — Web Audio 音效系统
 * 纯代码生成，零外部音频文件
 * 所有音效都是短促的游戏风格（类似超级玛丽）
 */

const Sound = {
  _ctx: null,
  _muted: false,

  /** 懒初始化 AudioContext（必须由用户交互触发） */
  _ensure() {
    if (!this._ctx) {
      this._ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this._ctx.state === 'suspended') {
      this._ctx.resume();
    }
    return this._ctx;
  },

  /** 静音切换 */
  toggle() {
    this._muted = !this._muted;
    return this._muted;
  },

  // ===== 音效 =====

  /** 答题正确 — 清脆叮咚 */
  correct(combo) {
    if (this._muted) return;
    const ctx = this._ensure();
    const now = ctx.currentTime;

    // 基础音符 + combo 升调
    const baseFreq = combo >= 5 ? 880 : combo >= 3 ? 660 : 523;
    const notes = combo >= 5 ? [baseFreq, baseFreq * 1.25, baseFreq * 1.5]
                : combo >= 3 ? [baseFreq, baseFreq * 1.25]
                : [baseFreq];

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.18, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.2);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.25);
    });
  },

  /** 答题错误 — 低沉嗡 */
  wrong() {
    if (this._muted) return;
    const ctx = this._ensure();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.linearRampToValueAtTime(100, now + 0.3);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(now); osc.stop(now + 0.4);
  },

  /** Combo 触发 — 上升音阶 */
  combo(count) {
    if (this._muted || count < 3) return;
    const ctx = this._ensure();
    const now = ctx.currentTime;
    const base = 400 + count * 60;

    [0, 0.06, 0.12, 0.18].forEach((delay, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = base * (1 + i * 0.3);
      gain.gain.setValueAtTime(0.06, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.12);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(now + delay); osc.stop(now + delay + 0.15);
    });
  },

  /** 胜利 — 胜利号角 */
  victory() {
    if (this._muted) return;
    const ctx = this._ensure();
    const now = ctx.currentTime;

    const melody = [
      { f: 523, d: 0,   len: 0.15 },
      { f: 659, d: 0.12, len: 0.15 },
      { f: 784, d: 0.24, len: 0.15 },
      { f: 1047, d: 0.36, len: 0.4 },
    ];

    melody.forEach(({ f, d, len }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.2, now + d);
      gain.gain.exponentialRampToValueAtTime(0.001, now + d + len);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(now + d); osc.stop(now + d + len + 0.05);
    });
  },

  /** 失败 — 下沉音 */
  defeat() {
    if (this._muted) return;
    const ctx = this._ensure();
    const now = ctx.currentTime;

    [400, 350, 300, 200].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.15, now + i * 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.15 + 0.2);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(now + i * 0.15); osc.stop(now + i * 0.15 + 0.25);
    });
  },

  /** 按钮点击 — 轻微咔嗒 */
  click() {
    if (this._muted) return;
    const ctx = this._ensure();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 800;
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(now); osc.stop(now + 0.06);
  },

  /** 掉血 — 撞击音 */
  hit() {
    if (this._muted) return;
    const ctx = this._ensure();
    const now = ctx.currentTime;

    // 噪声冲击
    const bufferSize = ctx.sampleRate * 0.06;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.08, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    noise.connect(noiseGain); noiseGain.connect(ctx.destination);
    noise.start(now); noise.stop(now + 0.07);
  }
};
