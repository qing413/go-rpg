/**
 * review.js — 错题本界面
 * 按知识点分类显示错题，支持间隔重复复习
 */
const ReviewView = {
  save: null,

  render(save) {
    this.save = save;
    const container = document.getElementById('review-list');
    if (!container) return;

    const now = Date.now();
    let html = '';
    let totalDue = 0;
    let hasMistakes = false;

    // 按 nodeId 分组
    for (const [nodeId, problems] of Object.entries(save.mistakeBook || {})) {
      const node = this._findNode(nodeId);
      if (!node) continue;

      const problemList = Object.entries(problems);
      if (problemList.length === 0) continue;

      hasMistakes = true;
      const dueCount = problemList.filter(([_, e]) => e.nextReview <= now).length;
      totalDue += dueCount;

      html += `
        <div class="bg-white rounded-xl shadow mb-4 overflow-hidden">
          <div class="px-4 py-3 border-b flex justify-between items-center" style="background: ${node.region?.color || '#6b7280'}15">
            <div>
              <span class="font-bold text-gray-800">${node.name}</span>
              <span class="text-sm text-gray-500 ml-2">${node.region?.name || ''}</span>
            </div>
            <span class="text-xs px-2 py-1 rounded-full ${dueCount > 0 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}">
              ${dueCount > 0 ? dueCount + ' 题待复习' : '已掌握'}
            </span>
          </div>
          <div class="divide-y">
            ${problemList.map(([problemId, entry]) => {
              const isDue = entry.nextReview <= now;
              const daysUntil = Math.max(0, Math.ceil((entry.nextReview - now) / 86400000));
              return `
                <div class="px-4 py-3 flex justify-between items-center ${isDue ? 'bg-yellow-50' : ''}">
                  <div>
                    <span class="text-sm font-medium">题目 ${problemId}</span>
                    <span class="text-xs text-gray-400 ml-2">错${entry.wrongCount}次</span>
                    ${entry.streak > 0 ? `<span class="text-xs text-green-500 ml-1">✅${entry.streak}</span>` : ''}
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="text-xs ${isDue ? 'text-orange-600 font-bold' : 'text-gray-400'}">
                      ${isDue ? '🔔 现在复习' : `📅 ${daysUntil}天后`}
                    </span>
                    ${isDue ? `<button class="btn-retry bg-blue-500 text-white text-xs px-3 py-1 rounded-full hover:bg-blue-600" data-node="${nodeId}" data-problem="${problemId}">练习</button>` : ''}
                  </div>
                </div>`;
            }).join('')}
          </div>
        </div>`;
    }

    if (!hasMistakes) {
      html = `
        <div class="text-center py-16 text-gray-400">
          <div class="text-6xl mb-4">📚</div>
          <p class="text-lg">错题本空空如也</p>
          <p class="text-sm mt-2">去地图挑战关卡，错题会自动收集到这里</p>
          <button class="mt-6 bg-green-500 text-white px-6 py-2 rounded-full hover:bg-green-600" onclick="App.navigate('map')">去挑战</button>
        </div>`;
    }

    container.innerHTML = html;

    // 绑定复习按钮
    container.querySelectorAll('.btn-retry').forEach(btn => {
      btn.addEventListener('click', () => {
        const nodeId = btn.dataset.node;
        App.navigate('battle', { nodeId });
      });
    });

    // 更新统计
    document.getElementById('review-total').textContent = totalDue;
  },

  _findNode(nodeId) {
    if (!App.mapData) return null;
    for (const region of App.mapData.regions) {
      const node = region.nodes.find(n => n.id === nodeId);
      if (node) return { ...node, region };
    }
    return null;
  }
};
