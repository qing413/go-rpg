/**
 * effects.js — 战斗特效系统
 * 屏幕震动、粒子爆炸、Combo火焰、胜负结算动画
 */
const VFX = {
  /** 正确答案打击特效 */
  correctHit(damage, combo) {
    this._floatNumber(damage, combo >= 3);
    this._flash('#10b981');

    const bar = document.getElementById('enemy-hp-bar');
    if (bar) { bar.classList.add('shake'); setTimeout(() => bar.classList.remove('shake'), 400); }

    if (combo >= 3) {
      const comboEl = document.getElementById('combo-display');
      if (comboEl) {
        comboEl.classList.remove('hidden');
        comboEl.classList.add('combo-pop');
        document.getElementById('combo-num').textContent = combo;
        setTimeout(() => comboEl.classList.remove('combo-pop'), 400);
      }
    }

    this._emitParticles('correct');
  },

  /** 错误答案惩罚特效 */
  wrongHit() {
    this._floatNumber(-25, false, '#ef4444');
    this._flash('#ef4444');

    document.body.classList.add('red-flash');
    setTimeout(() => document.body.classList.remove('red-flash'), 300);

    const battleArea = document.getElementById('battle-area');
    if (battleArea) {
      battleArea.classList.add('screen-shake');
      setTimeout(() => battleArea.classList.remove('screen-shake'), 500);
    }

    this._emitParticles('wrong');
  },

  /** 胜利烟花 */
  victoryBurst() {
    for (let i = 0; i < 60; i++) {
      setTimeout(() => {
        const sx = (Math.random() - 0.5) * 400;
        const sy = (Math.random() - 0.5) * 400;
        const spark = document.createElement('div');
        spark.className = 'victory-spark';
        spark.style.cssText = `
          --sx: ${sx}; --sy: ${sy};
          position: fixed;
          left: ${30 + Math.random() * 40}%;
          top: ${20 + Math.random() * 50}%;
          width: 8px; height: 8px;
          background: hsl(${Math.random() * 360}, 80%, 60%);
          border-radius: 50%;
          pointer-events: none;
          z-index: 9999;
          animation: spark-fly ${0.8 + Math.random() * 1.2}s ease-out forwards;
        `;
        document.body.appendChild(spark);
        setTimeout(() => spark.remove(), 2000);
      }, i * 30);
    }
  },

  /** 失败抖动 */
  defeatShake() {
    document.body.classList.add('defeat-shake');
    setTimeout(() => document.body.classList.remove('defeat-shake'), 600);
  },

  /** 飘字 */
  _floatNumber(value, isCrit, color) {
    const el = document.createElement('div');
    el.className = 'float-number';
    el.textContent = value > 0 ? `-${value}` : String(value);
    el.style.color = color || (value > 0 ? '#10b981' : '#ef4444');
    if (isCrit) el.classList.add('crit');
    const area = document.getElementById('enemy-hp-area') || document.getElementById('player-hp-area');
    if (area) {
      area.appendChild(el);
      setTimeout(() => el.remove(), 1000);
    }
  },

  /** 闪光 */
  _flash(color) {
    const flash = document.createElement('div');
    flash.style.cssText = `
      position: fixed; inset: 0; background: ${color}; opacity: 0.15;
      pointer-events: none; z-index: 9998; transition: opacity 0.3s;
    `;
    document.body.appendChild(flash);
    requestAnimationFrame(() => { flash.style.opacity = '0'; });
    setTimeout(() => flash.remove(), 400);
  },

  /** 粒子飞出 */
  _emitParticles(type) {
    const colors = type === 'correct'
      ? ['#10b981', '#34d399', '#6ee7b7']
      : ['#ef4444', '#f87171', '#fca5a5'];
    const area = document.getElementById('battle-area');
    if (!area) return;
    const rect = area.getBoundingClientRect();
    for (let i = 0; i < 8; i++) {
      const sx = (Math.random() - 0.5) * 200;
      const sy = (Math.random() - 0.5) * 200;
      const p = document.createElement('div');
      p.style.setProperty('--sx', sx);
      p.style.setProperty('--sy', sy);
      const size = 4 + Math.random() * 8;
      p.style.cssText += `
        position: fixed;
        left: ${rect.left + Math.random() * rect.width}px;
        top: ${rect.top + Math.random() * rect.height * 0.5}px;
        width: ${size}px; height: ${size}px;
        background: ${colors[Math.floor(Math.random() * colors.length)]};
        border-radius: 50%;
        pointer-events: none;
        z-index: 9997;
        animation: particle-pop ${0.5 + Math.random() * 0.7}s ease-out forwards;
      `;
      document.body.appendChild(p);
      setTimeout(() => p.remove(), 1500);
    }
  }
};
