/**
 * storage.js — localStorage 进度读写封装
 * 所有用户数据存在浏览器本地，无需后端
 */
const Storage = {
  _key: 'go_rpg_save',

  /** 获取默认存档 */
  _default() {
    return {
      player: {
        name: '围棋勇士',
        level: 1,
        xp: 0,
        gold: 0,
        rank: '30级（入门）'
      },
      nodes: {},          // { nodeId: 'locked' | 'unlocked' | 'completed' }
      completed: [],      // 已完成节点 ID 列表
      mistakeBook: {},    // { nodeId: { problemId: { wrongCount, lastWrong, nextReview, streak } } }
      battleStats: {      // 战斗统计
        totalBattles: 0,
        totalWins: 0,
        totalCorrect: 0,
        totalWrong: 0,
        maxCombo: 0
      },
      regionProgress: {}  // { regionId: completedNodes / totalNodes }
    };
  },

  /** 读取存档 */
  load() {
    try {
      const raw = localStorage.getItem(this._key);
      if (!raw) return this._default();
      // 深度合并，防止新增字段丢失
      const saved = JSON.parse(raw);
      return this._deepMerge(this._default(), saved);
    } catch (e) {
      return this._default();
    }
  },

  /** 保存存档 */
  save(data) {
    try {
      localStorage.setItem(this._key, JSON.stringify(data));
    } catch (e) {
      console.warn('存档写入失败:', e);
    }
  },

  /** 简单深度合并 */
  _deepMerge(base, override) {
    const result = { ...base };
    for (const key of Object.keys(override)) {
      if (override[key] && typeof override[key] === 'object' && !Array.isArray(override[key])) {
        result[key] = this._deepMerge(base[key] || {}, override[key]);
      } else {
        result[key] = override[key];
      }
    }
    return result;
  },

  /** 重置存档（慎用） */
  reset() {
    localStorage.removeItem(this._key);
    return this._default();
  }
};
