/**
 * tutorial.js — 新手引导对话系统
 * 第一次进入战斗时触发，引导小朋友了解战斗界面
 */
const Tutorial = {
  steps: [
    {
      avatar: '🐱',
      speaker: '围棋猫师父',
      text: '小棋手你好！欢迎来到棋子传说~ 🎉\n\n这里是「战斗模式」——你要靠下棋的本领击败棋灵怪物！答对一题就砍掉它一些血，答错了你自己会受伤。准备好了吗？',
    },
    {
      avatar: '⚔️',
      speaker: '围棋猫师父',
      text: '看到上面那个红色的血条了吗？那是敌人的生命值！✅ 每答对一题，就会扣掉敌人的血。答对越多，扣血越多！',
    },
    {
      avatar: '💙',
      speaker: '围棋猫师父',
      text: '下面的蓝色血条是你的生命。❌ 答错了就会扣你的血。你一共有 3 条命（❤️❤️❤️）——3 条命用完就失败了。\n\n不过别怕！失败了还可以去错题本复习再战！',
    },
    {
      avatar: '🔥',
      speaker: '围棋猫师父',
      text: '连续答对有 COMBO 连击！🔥 连击越高伤害越高，最高能有 SSS 评价！\n\n好了，开始你的第一次战斗吧！打败棋灵！💪',
    },
  ],
  current: 0,
  onComplete: null,

  /** 开始引导 */
  start(onComplete) {
    // 检查是否已完成过引导
    if (localStorage.getItem('go_rpg_tutorial_done')) {
      if (onComplete) onComplete();
      return;
    }
    this.current = 0;
    this.onComplete = onComplete;
    this._show();
  },

  _show() {
    const overlay = document.getElementById('tutorial-overlay');
    if (!overlay) return;
    overlay.classList.remove('hidden');

    const step = this.steps[this.current];
    document.getElementById('tutorial-avatar').textContent = step.avatar;
    document.getElementById('tutorial-speaker').textContent = step.speaker;
    document.getElementById('tutorial-text').textContent = step.text;
    document.getElementById('tutorial-progress').textContent = `${this.current + 1}/${this.steps.length}`;

    const btn = document.getElementById('tutorial-next');
    if (this.current >= this.steps.length - 1) {
      btn.textContent = '开始战斗！⚔️';
    } else {
      btn.textContent = '下一步 ➜';
    }
    btn.onclick = () => this._next();
  },

  _next() {
    this.current++;
    if (this.current >= this.steps.length) {
      document.getElementById('tutorial-overlay').classList.add('hidden');
      localStorage.setItem('go_rpg_tutorial_done', '1');
      if (this.onComplete) this.onComplete();
      return;
    }
    this._show();
  }
};
