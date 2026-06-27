/**
 * battle.js — 战斗引擎
 * 核心循环：出题 → 学员落子 → 判定 → HP变化 → 特效 → 下一题/结算
 */
const Battle = {
  nodeId: null,
  nodeData: null,
  problems: [],
  currentIndex: 0,
  currentProblem: null,

  // 战斗状态
  playerHP: 100,
  enemyHP: 100,
  maxPlayerHP: 100,
  enemyTotalHP: 100,    // 所有题目的总HP
  combo: 0,
  maxCombo: 0,
  lives: 3,             // 命数（答错扣命）
  enemyName: '棋灵',

  // 结算
  correctCount: 0,
  wrongCount: 0,
  xpEarned: 0,
  goldEarned: 0,

  // 状态锁
  isAnswered: false,

  /** 开始战斗 */
  async start(params) {
    this.nodeId = params.nodeId;
    this._reset();

    // 查找节点数据
    const node = App.mapData.regions
      .flatMap(r => r.nodes.map(n => ({ ...n, region: r })))
      .find(n => n.id === this.nodeId);
    this.nodeData = node;

    // 加载题目
    this.problems = await App.loadProblems(this.nodeId);
    if (!this.problems || this.problems.length === 0) {
      document.getElementById('battle-question').textContent = '⚠️ 该关卡还没有题目，请等待更新';
      document.getElementById('battle-subtitle').textContent = 'nodeId: ' + this.nodeId + ' 题目数: ' + (this.problems ? this.problems.length : '加载失败');
      console.error('Battle.start: 题目加载失败', this.nodeId, this.problems);
      return;
    }
    console.log('Battle.start: 题目加载成功', this.nodeId, this.problems.length, '题');

    // 新手引导（仅第一次战斗触发）
    if (typeof Tutorial !== 'undefined') {
      Tutorial.start(() => this._beginFight());
    } else {
      this._beginFight();
    }
  },

  /** 正式开始战斗（引导之后调用） */
  _beginFight() {
    // 设置角色头像
    const enemyAvatars = {
      capture: '🐺', lifedeath: '👻', opening: '🦅', midgame: '🐉',
      endgame: '🦊', joseki: '🧙', arena: '👑'
    };
    const regionId = this.nodeData?.region?.id || 'capture';
    const enemyAv = document.getElementById('enemy-avatar');
    const playerAv = document.getElementById('player-avatar');
    if (enemyAv) enemyAv.textContent = enemyAvatars[regionId] || '😈';
    if (playerAv) playerAv.textContent = '🦸';

    // 计算敌方总HP
    this.enemyTotalHP = this.problems.reduce((sum, p) => sum + (p.hpDamage || 20), 0);
    this.enemyHP = this.enemyTotalHP;

    // UI初始化
    this._updateUI();
    this._loadProblem(0);
  },

  _reset() {
    this.playerHP = 100; this.enemyHP = 100; this.combo = 0; this.maxCombo = 0;
    this.lives = 3; this.correctCount = 0; this.wrongCount = 0;
    this.xpEarned = 0; this.goldEarned = 0; this.isAnswered = false;
    this.currentIndex = 0;
  },

  /** 加载第 N 道题 */
  _loadProblem(index) {
    if (index >= this.problems.length) {
      this._victory();
      return;
    }
    this.currentIndex = index;
    this.currentProblem = this.problems[index];
    this.isAnswered = false;

    // 题目描述
    document.getElementById('battle-question').textContent =
      `第${index + 1}/${this.problems.length}题：${this.currentProblem.title}`;
    document.getElementById('battle-subtitle').textContent =
      this.currentProblem.board?.question || this.currentProblem.hint || '';

    // 清空旧棋盘容器
    const boardContainer = document.getElementById('go-board-container');
    if (boardContainer) boardContainer.innerHTML = '';

    // 初始化棋盘（只要有 board 数据就显示棋盘）
    if (this.currentProblem.board) {
      GoBoard.init('go-board-container', this.currentProblem.board.size || 9);
      GoBoard.loadProblem(this.currentProblem);
      if (this.currentProblem.type === 'move') {
        GoBoard.onMoveCallback = (coord) => this._submitMove(coord);
      }
    }

    // 如果是选择题，渲染选项
    const optionsDiv = document.getElementById('battle-options');
    if (this.currentProblem.type === 'quiz' && this.currentProblem.options) {
      optionsDiv.classList.remove('hidden');
      optionsDiv.innerHTML = this.currentProblem.options.map((opt, i) =>
        `<button class="option-btn bg-white border-2 border-gray-300 hover:border-blue-400 rounded-lg px-4 py-3 font-medium transition" data-idx="${i}">${opt}</button>`
      ).join('');
      optionsDiv.querySelectorAll('.option-btn').forEach(btn => {
        btn.addEventListener('click', () => this._submitQuiz(parseInt(btn.dataset.idx)));
      });
    } else {
      optionsDiv.classList.add('hidden');
    }

    this._updateUI();
  },

  /** 选择题提交 */
  _submitQuiz(idx) {
    if (this.isAnswered) return;
    Sound.click();
    const correct = (idx === this.currentProblem.answer);
    this._handleResult(correct);
  },

  /** 落子提交 */
  _submitMove(coord) {
    if (this.isAnswered) return;
    const correct = this.currentProblem.correctMoves?.includes(coord) || false;
    GoBoard.highlight(coord, correct ? 'correct' : 'wrong');
    if (!correct && this.currentProblem.correctMoves?.[0]) {
      GoBoard.showHint(this.currentProblem.correctMoves[0]);
    }
    this._handleResult(correct);
  },

  /** 判定结果 */
  _handleResult(correct) {
    this.isAnswered = true;
    const problem = this.currentProblem;
    const damage = problem.hpDamage || 20;

    if (correct) {
      this.combo++;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      const comboBonus = 1 + (this.combo - 1) * 0.25;
      const finalDamage = Math.floor(damage * comboBonus);

      this.enemyHP = Math.max(0, this.enemyHP - finalDamage);
      this.correctCount++;
      App.save.battleStats.totalCorrect++;

      // 音效
      Sound.correct(this.combo);
      if (this.combo >= 3) Sound.combo(this.combo);

      // 每日任务
      Daily.update('correct');
      Daily.update('combo', this.combo);

      // 特效
      VFX.correctHit(finalDamage, this.combo);

      App.correctMistake(this.nodeId, problem.id);
      Daily.update('mistake_corrected');

    } else {
      this.combo = 0;
      this.lives--;
      this.playerHP = Math.max(0, this.playerHP - 25);
      this.wrongCount++;
      App.save.battleStats.totalWrong++;

      // 音效 + 特效
      Sound.wrong();
      Sound.hit();
      VFX.wrongHit();

      App.recordMistake(this.nodeId, problem.id);

      // 生命耗尽
      if (this.lives <= 0) {
        this._defeat();
        return;
      }
    }

    this._updateUI();

    // 延迟加载下一题
    setTimeout(() => {
      if (this.currentIndex + 1 >= this.problems.length) {
        this._victory();
      } else {
        this._loadProblem(this.currentIndex + 1);
      }
    }, correct ? 1000 : 1800);
  },

  /** 胜利结算 */
  _victory() {
    Sound.victory();

    // 每日任务通知
    Daily.update('battle_won');
    if (this.wrongCount === 0) Daily.update('battle_perfect');

    this.xpEarned = this.nodeData.xp || 20;
    this.goldEarned = 10 + Math.floor(this.maxCombo * 3);

    const accuracy = this.correctCount / (this.correctCount + this.wrongCount || 1) * 100;

    App.completeNode(this.nodeId, this.xpEarned);
    App.save.player.gold += this.goldEarned;
    if (this.maxCombo > App.save.battleStats.maxCombo) {
      App.save.battleStats.maxCombo = this.maxCombo;
    }
    App.save.battleStats.totalBattles++;
    Storage.save(App.save);

    // 先显示知识总结卡片
    const summaryText = this.nodeData?.summary || '恭喜你完成了这个知识点！继续加油~';
    document.getElementById('summary-content').textContent = summaryText;
    document.getElementById('summary-title').textContent = `📖 ${this.nodeData?.name || ''} — 知识点总结`;
    document.getElementById('summary-card').classList.remove('hidden');

    document.getElementById('summary-close').onclick = () => {
      document.getElementById('summary-card').classList.add('hidden');
      this._showVictoryPanel(accuracy);
    };
  },

  /** 显示胜利面板 */
  _showVictoryPanel(accuracy) {
    document.getElementById('victory-xp').textContent = this.xpEarned;
    document.getElementById('victory-gold').textContent = this.goldEarned;
    document.getElementById('victory-combo').textContent = this.maxCombo;
    document.getElementById('victory-accuracy').textContent = Math.round(accuracy) + '%';
    document.getElementById('victory-rank').textContent =
      accuracy >= 90 ? 'SSS' : accuracy >= 70 ? 'SS' : accuracy >= 50 ? 'S' : 'A';
    document.getElementById('victory-panel').classList.remove('hidden');

    VFX.victoryBurst();

    document.getElementById('btn-map').onclick = () => {
      document.getElementById('victory-panel').classList.add('hidden');
      App.navigate('map');
    };
    document.getElementById('btn-retry').onclick = () => {
      document.getElementById('victory-panel').classList.add('hidden');
      this.start({ nodeId: this.nodeId });
    };
  },

  /** 战斗失败 */
  _defeat() {
    Sound.defeat();
    document.getElementById('defeat-panel').classList.remove('hidden');
    document.getElementById('defeat-msg').textContent =
      `挑战${this.nodeData?.name || '关卡'}失败！生命耗尽，请复习后再战。`;
    VFX.defeatShake();

    document.getElementById('btn-defeat-map').onclick = () => {
      document.getElementById('defeat-panel').classList.add('hidden');
      App.navigate('map');
    };
    document.getElementById('btn-defeat-review').onclick = () => {
      document.getElementById('defeat-panel').classList.add('hidden');
      App.navigate('review');
    };
  },

  /** 更新 HP 条 */
  _updateUI() {
    const ePct = Math.max(0, (this.enemyHP / this.enemyTotalHP) * 100);
    const pPct = Math.max(0, this.playerHP);

    document.getElementById('enemy-hp-bar').style.width = ePct + '%';
    document.getElementById('player-hp-bar').style.width = pPct + '%';
    document.getElementById('enemy-name').textContent = this.nodeData?.name || '棋灵';
    document.getElementById('lives-count').textContent = '❤️'.repeat(Math.max(0, this.lives));

    // combo火焰特效
    const comboEl = document.getElementById('combo-display');
    if (this.combo >= 5) {
      comboEl.classList.remove('hidden');
      comboEl.classList.add('combo-fire');
      document.getElementById('combo-num').textContent = this.combo;
    } else {
      comboEl.classList.add('hidden');
      comboEl.classList.remove('combo-fire');
    }
  }
};
