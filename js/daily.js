/**
 * daily.js — 每日任务 + 连续打卡 + 宝箱
 */
const Daily = {
  _templates: [
    { id: 'battle',   label: '挑战1个关卡',        icon: '⚔️', target: 1,  reward: 30 },
    { id: 'battle3',  label: '挑战3个关卡',        icon: '⚔️', target: 3,  reward: 60 },
    { id: 'review',   label: '复习3道错题',        icon: '📝', target: 3,  reward: 20 },
    { id: 'review5',  label: '复习5道错题',        icon: '📝', target: 5,  reward: 40 },
    { id: 'combo',    label: '打出1次5连击',       icon: '🔥', target: 5,  reward: 25 },
    { id: 'combo7',   label: '打出1次7连击',       icon: '🔥', target: 7,  reward: 50 },
    { id: 'correct',  label: '累计答对10题',       icon: '✅', target: 10, reward: 25 },
    { id: 'perfect',  label: '一次不失误通关',     icon: '💯', target: 1,  reward: 80 },
  ],

  get() {
    const save = App.save;
    const today = _today();
    if (save.dailyTasks?.date !== today) {
      save.dailyTasks = _generate(save);
      Storage.save(save);
    }
    return save.dailyTasks;
  },

  update(event, value) {
    const daily = this.get();
    if (!daily || daily.chestOpened) return;
    let changed = false;
    for (const task of daily.tasks) {
      if (task.done) continue;
      if ((task.id === 'battle' || task.id === 'battle3') && event === 'battle_won') { task.progress++; }
      if ((task.id === 'review' || task.id === 'review5') && event === 'mistake_corrected') { task.progress++; }
      if ((task.id === 'combo' || task.id === 'combo7') && event === 'combo') {
        daily._maxCombo = Math.max(daily._maxCombo || 0, value);
        task.progress = Math.max(task.progress, daily._maxCombo);
      }
      if (task.id === 'correct' && event === 'correct') {
        daily._correctTotal = (daily._correctTotal || 0) + 1;
        task.progress = daily._correctTotal;
      }
      if (task.id === 'perfect' && event === 'battle_perfect') { task.progress = 1; }
      if (task.progress >= task.target) { task.progress = task.target; task.done = true; }
      changed = true;
    }
    if (daily.tasks.every(t => t.done) && !daily.chestOpened) daily.chestReady = true;
    if (changed) Storage.save(App.save);
  },

  openChest() {
    const daily = this.get();
    if (!daily || !daily.chestReady || daily.chestOpened) return null;
    daily.chestOpened = true; daily.chestReady = false;
    const yesterday = _daysAgo(1);
    if (daily.lastCompleted === yesterday) daily.streak++;
    else if (daily.lastCompleted !== _today()) daily.streak = 1;
    daily.lastCompleted = _today();
    const gold = 20 + Math.min(daily.streak - 1, 6) * 5;
    const xp = 30 + daily.streak * 2;
    App.save.player.gold += gold;
    App.save.player.xp += xp;
    Storage.save(App.save);
    return { gold, xp, streak: daily.streak };
  }
};

function _generate(save) {
  const level = save.player.level || 1;
  const pool = level <= 3
    ? Daily._templates.filter(t => ['battle','review','combo'].includes(t.id))
    : level <= 7
      ? Daily._templates.filter(t => ['battle','review','combo','correct'].includes(t.id))
      : Daily._templates;
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return {
    date: _today(),
    tasks: shuffled.slice(0, 3).map(t => ({ ...t, progress: 0, done: false })),
    streak: save.dailyTasks?.streak || 0,
    lastCompleted: save.dailyTasks?.lastCompleted || null,
    chestOpened: false, chestReady: false, _correctTotal: 0, _maxCombo: 0
  };
}

function _today() {
  const d = new Date();
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function _daysAgo(n) {
  const d = new Date(Date.now() - n*86400000);
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}

/* ---- DailyView 视图 ---- */
const DailyView = {
  show() {
    Daily.get(); // 确保刷新
    this._render();
    document.getElementById('daily-panel').classList.remove('hidden');
  },
  _render() {
    const daily = Daily.get();
    if (!daily) return;
    const s = daily.streak || 0;
    const el = document.getElementById('daily-streak');
    if (s >= 7) el.innerHTML = `<div class="text-4xl">${'🔥'.repeat(Math.min(s,10))}</div><p class="text-sm text-orange-500 font-bold mt-1">连续${s}天！传奇棋手！</p>`;
    else if (s >= 3) el.innerHTML = `<div class="text-3xl">${'🔥'.repeat(s)}</div><p class="text-sm text-amber-500 font-bold mt-1">连续${s}天</p>`;
    else if (s > 0) el.innerHTML = `<div class="text-2xl">🔥</div><p class="text-sm text-gray-500 mt-1">连续${s}天</p>`;
    else el.innerHTML = `<p class="text-sm text-gray-400">完成今日任务开启打卡！</p>`;

    const tasksEl = document.getElementById('daily-tasks');
    tasksEl.innerHTML = daily.tasks.map(t => {
      const pct = Math.min(100, Math.round(t.progress/t.target*100));
      const done = t.done;
      return `<div class="flex items-center gap-3 p-3 rounded-xl ${done?'bg-green-50 border border-green-200':'bg-gray-50 border border-gray-100'}">
        <span class="text-2xl">${t.icon}</span>
        <div class="flex-1">
          <div class="flex justify-between text-sm">
            <span class="font-bold ${done?'text-green-600':'text-gray-700'}">${t.label}</span>
            <span class="${done?'text-green-500':'text-gray-400'} text-xs">${t.progress}/${t.target}</span>
          </div>
          <div class="h-2 bg-gray-200 rounded-full mt-1 overflow-hidden">
            <div class="h-full rounded-full transition-all ${done?'bg-green-400':'bg-amber-400'}" style="width:${pct}%"></div>
          </div>
          <span class="text-xs text-gray-400">💰 ${t.reward} 金币</span>
        </div>
        ${done?'<span class="text-green-500 text-lg">✅</span>':''}
      </div>`;
    }).join('');

    const btn = document.getElementById('btn-chest');
    if (daily.chestReady && !daily.chestOpened) { btn.classList.remove('hidden'); btn.classList.add('animate-bounce-in'); }
    else btn.classList.add('hidden');

    const badge = document.getElementById('daily-badge');
    if (badge) {
      const undone = daily.tasks.filter(t=>!t.done).length;
      badge.textContent = daily.chestOpened ? '✅ 已完成' : `任务 ${3-undone}/3`;
    }
  },
  openChest() {
    const result = Daily.openChest();
    if (!result) return;
    Sound.victory(); VFX.victoryBurst();
    const tasksEl = document.getElementById('daily-tasks');
    tasksEl.insertAdjacentHTML('afterend',
      `<div class="bg-gradient-to-r from-amber-100 to-yellow-100 rounded-2xl p-4 text-center mb-4 animate-bounce-in">
        <p class="text-3xl mb-1">🎁</p><p class="font-black text-lg text-amber-700">宝箱开启！</p>
        <p class="text-sm text-gray-600">⭐ +${result.xp} XP &nbsp;|&nbsp; 💰 +${result.gold} 金币</p>
        <p class="text-xs text-orange-500 mt-1">🔥 连续打卡 ${result.streak} 天</p>
      </div>`);
    document.getElementById('btn-chest').classList.add('hidden');
    document.getElementById('daily-badge').textContent = '✅ 已完成';
    setTimeout(() => document.getElementById('daily-panel').classList.add('hidden'), 2500);
  }
};
