/**
 * app.js — 主应用逻辑：全局状态、路由、进度管理
 * 依赖：Storage, MapData (data/map.json)
 */

/** 全局应用状态 */
const App = {
  save: null,       // 存档数据
  mapData: null,    // 地图数据 (data/map.json)
  problems: {},     // 按 nodeId 索引的题库 { nodeId: [problems] }
  currentView: 'map',

  /** 初始化：加载数据和存档 */
  async init() {
    this.save = Storage.load();
    await this.loadMapData();
    // 初始化每日任务
    if (typeof Daily !== 'undefined') Daily.get();
    this.updatePlayerUI();
    this.navigate('map');
  },

  /** 加载地图数据 */
  async loadMapData() {
    try {
      const resp = await fetch('data/map.json');
      this.mapData = await resp.json();
    } catch (e) {
      console.error('加载地图数据失败:', e);
    }
  },

  /** 加载指定节点的题库 */
  async loadProblems(nodeId) {
    if (this.problems[nodeId]) return this.problems[nodeId];

    // 根据 nodeId 前缀映射到题库文件
    const prefix = nodeId.match(/^[a-z]+/)[0];
    const fileMap = {
      'c': 'capture',
      'd': 'lifedeath',
      'o': 'opening',
      'm': 'midgame',
      'e': 'endgame',
      'j': 'joseki',
      'a': 'arena'
    };
    const file = fileMap[prefix] || 'capture';

    try {
      const resp = await fetch(`data/problems/${file}.json`);
      const all = await resp.json();
      // 筛选属于该节点的问题
      this.problems[nodeId] = all.filter(q => q.nodeId === nodeId);
    } catch (e) {
      console.error('加载题库失败:', e, nodeId);
      this.problems[nodeId] = [];
    }
    return this.problems[nodeId];
  },

  /** 视图切换（先显示视图→再渲染，确保DOM尺寸正确） */
  navigate(view, params) {
    // 先切换视图可见性
    document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
    const target = document.getElementById(`view-${view}`);
    if (target) target.classList.remove('hidden');

    this.currentView = view;
    // 延迟一帧渲染，确保浏览器完成布局计算
    requestAnimationFrame(() => {
      switch (view) {
        case 'map':
          if (typeof MapView !== 'undefined') MapView.render(this.save, this.mapData);
          break;
        case 'battle':
          if (typeof Battle !== 'undefined') Battle.start(params);
          break;
        case 'freeplay':
          if (typeof FreePlay !== 'undefined') FreePlay.start();
          break;
        case 'review':
          if (typeof ReviewView !== 'undefined') ReviewView.render(this.save);
          break;
      }
    });
  },

  /** 节点解锁判定——前置区域全部完成才解锁 */
  isNodeUnlocked(nodeId, region) {
    // 检查该区域的前置区域
    if (!region.unlock) return true;  // 无前置 → 直接解锁
    const prereq = this.mapData.regions.find(r => r.id === region.unlock);
    if (!prereq) return true;

    // 前置区域的所有节点是否都已完成
    return prereq.nodes.every(n => this.save.completed.includes(n.id));
  },

  /** 获取节点状态 */
  getNodeStatus(nodeId, region) {
    if (this.save.completed.includes(nodeId)) return 'completed';
    if (this.isNodeUnlocked(nodeId, region)) return 'unlocked';
    return 'locked';
  },

  /** 完成节点后更新进度 */
  completeNode(nodeId, xp) {
    if (!this.save.completed.includes(nodeId)) {
      this.save.completed.push(nodeId);
    }
    this.save.player.xp += xp;
    this.save.battleStats.totalWins++;
    this._checkLevelUp();
    this._updateRegionProgress();
    Storage.save(this.save);
  },

  /** 等级检查与升级 */
  _checkLevelUp() {
    const xpPerLevel = 100;
    const newLevel = Math.floor(this.save.player.xp / xpPerLevel) + 1;
    if (newLevel > this.save.player.level) {
      this.save.player.level = newLevel;
      // 段位称号
      if (this.save.player.xp >= 800) this.save.player.rank = '1段（业余初段）';
      else if (this.save.player.xp >= 500) this.save.player.rank = '3级（高级）';
      else if (this.save.player.xp >= 250) this.save.player.rank = '10级（中级）';
      else this.save.player.rank = '30级（入门）';
    }
  },

  /** 更新各区域进度 */
  _updateRegionProgress() {
    if (!this.mapData) return;
    for (const region of this.mapData.regions) {
      const total = region.nodes.length;
      const done = region.nodes.filter(n => this.save.completed.includes(n.id)).length;
      this.save.regionProgress[region.id] = { done, total };
    }
  },

  /** 记录错题 */
  recordMistake(nodeId, problemId) {
    if (!this.save.mistakeBook[nodeId]) {
      this.save.mistakeBook[nodeId] = {};
    }
    const entry = this.save.mistakeBook[nodeId][problemId];
    const now = Date.now();
    if (entry) {
      entry.wrongCount++;
      entry.lastWrong = now;
      entry.streak = 0;
    } else {
      this.save.mistakeBook[nodeId][problemId] = {
        wrongCount: 1,
        lastWrong: now,
        nextReview: now + 86400000, // 1天后复习
        streak: 0,
        nodeId: nodeId
      };
    }
    this.save.battleStats.totalWrong++;
    Storage.save(this.save);
  },

  /** 错题复习正确 */
  correctMistake(nodeId, problemId) {
    const entry = this.save.mistakeBook?.[nodeId]?.[problemId];
    if (!entry) return;
    entry.streak++;
    // 间隔递增：1天 → 3天 → 7天 → 14天
    const intervals = [86400000, 259200000, 604800000, 1209600000];
    if (entry.streak >= 3) {
      delete this.save.mistakeBook[nodeId][problemId];
    } else {
      entry.nextReview = Date.now() + intervals[entry.streak];
    }
    Storage.save(this.save);
  },

  /** 更新玩家 UI */
  updatePlayerUI() {
    const p = this.save.player;
    const el = document.getElementById('player-info');
    if (!el) return;
    el.innerHTML = `
      <span class="font-bold">${p.name}</span>
      <span class="mx-2">|</span>
      <span>Lv.${p.level}</span>
      <span class="mx-2">|</span>
      <span>⭐ ${p.xp} XP</span>
      <span class="mx-2">|</span>
      <span>${p.rank}</span>
    `;
  }
};
