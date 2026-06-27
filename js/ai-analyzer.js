/**
 * ai-analyzer.js — 浏览器端围棋 AI 分析
 * 使用 TensorFlow.js 加载 KataGo 轻量模型
 */
const AI = {
  _model: null, _loaded: false, _loading: false,
  _modelUrl: 'https://maksimkorzh.github.io/kata-model-js/model/b10c128-s1141046784-d204142634/model.json',

  async load() {
    if (this._loaded) return true;
    if (this._loading) {
      for (let i = 0; i < 50; i++) { if (this._loaded) return true; await new Promise(r => setTimeout(r, 200)); }
      return false;
    }
    if (typeof tf === 'undefined') { console.warn('AI: TF.js 未加载'); return false; }
    this._loading = true;
    try {
      console.log('AI: 设置 CPU 后端...');
      await tf.setBackend('cpu');
      console.log('AI: 后端就绪，下载模型...');
      this._model = await tf.loadGraphModel(this._modelUrl);
      this._loaded = true;
      console.log('AI: ✅ 模型加载成功！');
    } catch (e) {
      console.error('AI: ❌ 模型加载失败:', e.message, e);
      this._model = null;
      this._loaded = false;
    }
    this._loading = false;
    return this._loaded;
  },

  async analyze(boardState) {
    if (!this._loaded && !(await this.load())) return null;
    try {
      const input = this._buildInput(boardState);
      const result = tf.tidy(() => {
        const t = tf.tensor4d(input, [1, 19, 19, 22]);
        const g = tf.tensor2d([Array(19).fill(0).map((_,i) => i === 5 ? (boardState.komi||7.5)/20 : (i===6?1:0))], [1, 19]);
        const out = this._model.execute({ 'input': t, 'global_inputs': g }, ['policy', 'value']);
        return { policy: out[0].dataSync(), value: out[1].dataSync()[0] };
      });
      const top = this._topMoves(result.policy, boardState);
      return { bestMove: top[0]?.coord || 'pass', bestWinrate: (result.value+1)/2, topMoves: top.slice(0, 5) };
    } catch (e) { console.error('AI分析失败', e); return null; }
  },

  _buildInput(state) {
    const ch = 22, size = state.size || 19;
    const input = new Float32Array(19 * 19 * ch);
    const pColor = state.side === 'white' ? 2 : 1, aColor = 3 - pColor;
    const grid = new Array(19*19).fill(0);
    for (const s of (state.stones||[])) {
      if (s.x>=0&&s.x<19&&s.y>=0&&s.y<19) grid[19*s.y+s.x] = s.color==='black'?1:2;
    }
    for (let y=0;y<19;y++) for (let x=0;x<19;x++) {
      const i=19*y+x, s=grid[i];
      input[ch*i+0]=1;
      if(s===pColor) input[ch*i+1]=1;
      if(s===aColor) input[ch*i+2]=1;
      if(s&&this._libs(grid,x,y,19)===1) input[ch*i+3]=1;
      if(s&&this._libs(grid,x,y,19)===2) input[ch*i+4]=1;
      if(s&&this._libs(grid,x,y,19)===3) input[ch*i+5]=1;
    }
    return input;
  },

  _libs(grid, x, y, sz) {
    const c = grid[sz*y+x]; if (!c) return 0;
    const vis = new Set(), q = [[x,y]], libs = new Set();
    while (q.length) {
      const [cx,cy] = q.pop(), k = cx+','+cy;
      if (vis.has(k)) continue; vis.add(k);
      for (const [nx,ny] of [[cx-1,cy],[cx+1,cy],[cx,cy-1],[cx,cy+1]]) {
        if (nx<0||nx>=sz||ny<0||ny>=sz) continue;
        const ns = grid[sz*ny+nx];
        if (!ns) libs.add(nx+','+ny); else if (ns===c) q.push([nx,ny]);
      }
    }
    return libs.size;
  },

  _topMoves(policy, boardState) {
    const size = boardState.size || 19;
    const occ = new Set((boardState.stones||[]).map(s=>s.x+','+s.y));
    const moves = [];
    for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
      if (!occ.has(x+','+y)) moves.push({coord:String.fromCharCode(65+x)+(y+1),x,y,prob:policy[19*y+x]});
    }
    moves.push({coord:'pass',x:-1,y:-1,prob:policy[19*19]||0});
    return moves.sort((a,b)=>b.prob-a.prob);
  }
};

/* ---- AIAnalysis UI ---- */
const AIAnalysis = {
  _tfLoaded: false,

  async run() {
    const btn = document.getElementById('btn-ai-analyze');
    const rel = document.getElementById('ai-result');
    if (!btn || !rel) return;
    btn.textContent = '⏳ 加载中...'; btn.disabled = true; rel.classList.add('hidden');

    try {
      if (!this._tfLoaded) { await this._loadTFJS(); this._tfLoaded = true; }
      btn.textContent = '🧠 AI思考...';
      if (!(await AI.load())) { rel.textContent='⚠️ AI模型加载失败，请检查网络'; rel.classList.remove('hidden'); btn.textContent='🤖 AI点评'; btn.disabled=false; return; }

      const bs = this._getState();
      if (!bs||!bs.stones.length) { rel.textContent='💡 棋盘为空，请先摆子'; rel.classList.remove('hidden'); btn.textContent='🤖 AI点评'; btn.disabled=false; return; }

      btn.textContent = '🔍 分析中...';
      const r = await AI.analyze(bs);
      if (r?.bestMove) {
        rel.innerHTML = `<p class="font-bold text-indigo-700 mb-1">🧠 AI分析</p><p>📍推荐：<b>${r.bestMove}</b></p><p>📊胜率：<b>${Math.round(r.bestWinrate*100)}%</b></p>${r.topMoves[1]?`<p>🥈备选：${r.topMoves[1].coord}</p>`:''}<p class="text-gray-400 mt-1 text-xs">仅供参考，学习为主</p>`;
      } else { rel.textContent='🤔 无法分析此局面'; }
      rel.classList.remove('hidden');
    } catch (e) { rel.textContent='⚠️ '+e.message; rel.classList.remove('hidden'); }
    btn.textContent='🤖 AI点评'; btn.disabled=false;
  },

  _getState() {
    const p = GoBoard.currentProblem;
    if (!p) {
      if (!GoBoard.placedStones.length) return null;
      return { size: GoBoard.boardSize, side: 'black', stones: GoBoard.placedStones.map(s=>({x:s.x,y:s.y,color:s.color})) };
    }
    const sz = p.board?.size || 19;
    return { size: sz, side: 'black', stones: (p.board?.stones||[]).map(([c,cd])=>({x:cd.charCodeAt(0)-65,y:parseInt(cd.slice(1))-1,color:c==='B'?'black':'white'})) };
  },

  _loadTFJS() {
    return new Promise((ok, fail) => {
      if (typeof tf!=='undefined') { ok(); return; }
      const s = document.createElement('script');
      // 使用 kata-model-js 同款 TF.js，确保模型兼容
      s.src='https://maksimkorzh.github.io/kata-model-js/js/tensorflow.js';
      s.onload=() => {
        console.log('AI: TF.js 加载完成 (kata-model-js 同款)');
        ok();
      };
      s.onerror=()=>fail(new Error('TF.js加载失败'));
      document.head.appendChild(s);
    });
  }
};
