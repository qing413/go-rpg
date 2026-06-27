/**
 * AISettings — AI 服务器地址配置
 * 存 localStorage，改隧道 URL 不用改代码
 */
const AISettings = {
  _key: 'go_rpg_ai_url',
  _default: 'http://192.168.3.175:3456/api/analyze',

  /** 获取当前 AI 服务器地址 */
  get() {
    try {
      return localStorage.getItem(this._key) || this._default;
    } catch(e) { return this._default; }
  },

  /** 打开设置面板 */
  show() {
    document.getElementById('settings-url').value = this.get();
    document.getElementById('settings-panel').classList.remove('hidden');
  },

  /** 保存 */
  save() {
    const url = document.getElementById('settings-url').value.trim();
    if (url) {
      localStorage.setItem(this._key, url);
      document.getElementById('settings-panel').classList.add('hidden');
      // 更新 AI 徽章
      if (typeof FreePlay !== 'undefined' && !FreePlay.gameOver) {
        FreePlay._preloadAI();
      }
    }
  }
};
