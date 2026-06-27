/**
 * freeplay.js v4 — 完整中国围棋 · 双模式 · AI后台加载
 */
const FreePlay = {
  size: 19, grid: null, history: [], captives: { black: 0, white: 0 },
  koPoint: null, gameOver: false, passes: 0,
  playerColor: 1, aiColor: 2, mode: 'guide', _busy: false,
  _svg: null, _m: 0, _cs: 0,

  /* ================================================================ INIT */
  async start(size) {
    this.size = size || 19;
    this.grid = new Array(this.size * this.size).fill(0);
    this.history = []; this.captives = { black: 0, white: 0 };
    this.koPoint = null; this.gameOver = false; this.passes = 0; this._busy = false;

    const sl = document.getElementById('fp-size-label'); if (sl) sl.textContent = this.size + '路';
    document.getElementById('fp-board-container').innerHTML = '';
    ['fp-result-panel','fp-size-selector'].forEach(id => { const e = document.getElementById(id); if (e) e.remove(); });

    this._addSizeSelector();
    this._initBoard();
    this._updateModeUI();

    document.getElementById('fp-info').textContent = '⏳ AI 加载中...（可先落子）';
    document.getElementById('fp-status').textContent = '你的回合';
    this._preloadAI(); // 后台加载，不阻塞
  },

  async _preloadAI() {
    // 先检测 KataGo 服务器
    const badge = document.getElementById('fp-ai-badge');
    const serverOK = await this._checkServer();
    if (serverOK) {
      if (badge) { badge.textContent = '⚡ KataGo'; badge.className = 'text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700'; }
      this._updateInfo(); return;
    }
    // 服务器不行，用浏览器AI
    if (AI._loaded) { this._updateInfo(); return; }
    try {
      if (typeof tf === 'undefined') await AIAnalysis._loadTFJS();
      if (typeof tf !== 'undefined') { document.getElementById('fp-info').textContent = '🧠 加载神经网络...'; await AI.load(); }
    } catch(e) { console.warn('AI预加载失败', e); }
    if (badge) {
      if (AI._loaded) { badge.textContent = '🌐 浏览器AI'; badge.className = 'text-xs px-2 py-0.5 rounded-full bg-blue-100 text-blue-700'; }
      else { badge.textContent = '⚠️ 基础AI'; badge.className = 'text-xs px-2 py-0.5 rounded-full bg-orange-100 text-orange-700'; }
    }
    this._updateInfo();
  },

  async _checkServer() {
    const base = (typeof AISettings!=='undefined'?AISettings.get():'').replace('/api/analyze','');
    const urls = [base+'/api/health'];
    if (base.includes('192.168')) { urls.push('http://localhost:3456/api/health'); }
    for (const url of urls) {
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(3000), headers:{'x-api-key':'go-rpg-2024'} });
        if (r.ok) { console.log('✅ KataGo服务器可用:', url); return true; }
      } catch(e) {}
    }
    return false;
  },

  _updateInfo() {
    const el = document.getElementById('fp-info');
    if (!el || this.gameOver) return;
    if (this.mode === 'guide') el.textContent = '⚫ 引导模式 · 可以点💡看建议';
    else el.textContent = AI._loaded ? '⚫ 练习模式 · 终局后帮你复盘' : '⚫ 练习模式（基础AI）';
  },

  /* ================================================================ MODE */
  toggleMode() {
    this.mode = this.mode === 'guide' ? 'practice' : 'guide';
    this._updateModeUI();
    const hm = document.getElementById('fp-hint-mark'); if (hm) hm.remove();
  },

  _updateModeUI() {
    const btn = document.getElementById('fp-mode-toggle'), hint = document.getElementById('fp-hint');
    if (btn) { btn.textContent = this.mode === 'guide' ? '🎓 引导' : '🏋️ 练习'; btn.className = this.mode === 'guide' ? 'text-xs px-2.5 py-1 rounded-full font-bold transition bg-purple-100 text-purple-600' : 'text-xs px-2.5 py-1 rounded-full font-bold transition bg-green-100 text-green-600'; }
    if (hint) hint.style.display = this.mode === 'guide' ? '' : 'none';
    this._updateInfo();
  },

  /* ================================================================ SIZE SELECTOR */
  _addSizeSelector() {
    const sel = document.createElement('div'); sel.id = 'fp-size-selector'; sel.className = 'flex justify-center gap-2 mb-2';
    [9,13,19].forEach(sz => { const b = document.createElement('button'); b.textContent = sz + '路'; b.className = `px-3 py-1 rounded-full text-xs font-bold transition ${this.size===sz?'bg-amber-500 text-white':'bg-gray-200 text-gray-600'}`; b.onclick = () => { if(!this._busy) this.start(sz); }; sel.appendChild(b); });
    document.getElementById('fp-board-container').before(sel);
  },

  /* ================================================================ BOARD RENDER */
  _initBoard() {
    const ctr = document.getElementById('fp-board-container'); if (!ctr) return; ctr.innerHTML = '';
    const maxW = Math.min(ctr.clientWidth - 8, 480);
    const m = maxW * 0.06, cs = (maxW - m * 2) / (this.size - 1), sw = cs * (this.size - 1) + m * 2;

    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox',`0 0 ${sw} ${sw}`); svg.setAttribute('width',maxW); svg.setAttribute('height',sw);
    svg.style.cssText='display:block;margin:0 auto;background:#DEB887;border-radius:12px;box-shadow:0 4px 20px rgba(0,0,0,0.12);touch-action:manipulation;';

    const bg=document.createElementNS('http://www.w3.org/2000/svg','rect'); bg.setAttribute('width',sw);bg.setAttribute('height',sw);bg.setAttribute('fill','#DEB887');bg.setAttribute('rx','12');svg.appendChild(bg);

    const gg=document.createElementNS('http://www.w3.org/2000/svg','g'); gg.setAttribute('stroke','#8B7355');gg.setAttribute('stroke-width','0.8');gg.setAttribute('opacity','0.5');
    for(let i=0;i<this.size;i++) { const p=m+i*cs; const hl=document.createElementNS('http://www.w3.org/2000/svg','line');hl.setAttribute('x1',m);hl.setAttribute('y1',p);hl.setAttribute('x2',m+(this.size-1)*cs);hl.setAttribute('y2',p);gg.appendChild(hl); const vl=document.createElementNS('http://www.w3.org/2000/svg','line');vl.setAttribute('x1',p);vl.setAttribute('y1',m);vl.setAttribute('x2',p);vl.setAttribute('y2',m+(this.size-1)*cs);gg.appendChild(vl); }
    const stars=this.size===19?[3,9,15]:this.size===13?[3,6,9]:[2,4,6];
    stars.forEach(sx=>stars.forEach(sy=>{ const c=document.createElementNS('http://www.w3.org/2000/svg','circle');c.setAttribute('cx',m+sx*cs);c.setAttribute('cy',m+sy*cs);c.setAttribute('r',cs*0.1);c.setAttribute('fill','#6B5B3E');gg.appendChild(c); }));
    svg.appendChild(gg);

    const defs=document.createElementNS('http://www.w3.org/2000/svg','defs');
    ['black','white'].forEach((c,i)=>{ const gr=document.createElementNS('http://www.w3.org/2000/svg','radialGradient');gr.setAttribute('id','fp-'+c);gr.setAttribute('cx','35%');gr.setAttribute('cy','35%'); const s1=document.createElementNS('http://www.w3.org/2000/svg','stop');s1.setAttribute('offset','0%');s1.setAttribute('stop-color',i===0?'#5a5a5a':'#fff'); const s2=document.createElementNS('http://www.w3.org/2000/svg','stop');s2.setAttribute('offset','100%');s2.setAttribute('stop-color',i===0?'#1a1a1a':'#c0c0c0');gr.appendChild(s1);gr.appendChild(s2);defs.appendChild(gr); });
    svg.appendChild(defs);

    ['fp-stones','fp-marks','fp-territory'].forEach(id=>{ const g=document.createElementNS('http://www.w3.org/2000/svg','g');g.setAttribute('id',id);svg.appendChild(g); });

    const cl=document.createElementNS('http://www.w3.org/2000/svg','rect');cl.setAttribute('width',sw);cl.setAttribute('height',sw);cl.setAttribute('fill','transparent');cl.style.cursor='pointer';
    cl.addEventListener('click',(e)=>{ if(this.gameOver||this._busy) return; const pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY; const sp=pt.matrixTransform(svg.getScreenCTM().inverse()); const x=Math.round((sp.x-m)/cs),y=Math.round((sp.y-m)/cs); if(x>=0&&x<this.size&&y>=0&&y<this.size) this._humanMove(x,y); });
    svg.appendChild(cl);
    ctr.appendChild(svg);
    this._svg=svg;this._m=m;this._cs=cs;
  },

  /* ================================================================ GO RULES */
  _at(x,y) { return this.grid[this.size*y+x]; },
  _set(x,y,v) { this.grid[this.size*y+x]=v; },

  _group(x,y) { const c=this._at(x,y);if(!c)return[];const vis=new Set(),q=[[x,y]],cells=[];while(q.length){const [cx,cy]=q.pop(),k=cx+','+cy;if(vis.has(k))continue;vis.add(k);cells.push([cx,cy]);for(const [nx,ny] of [[cx-1,cy],[cx+1,cy],[cx,cy-1],[cx,cy+1]]){if(nx>=0&&nx<this.size&&ny>=0&&ny<this.size&&this._at(nx,ny)===c)q.push([nx,ny]);}}return cells; },

  _liberties(x,y) { const c=this._at(x,y);if(!c)return 0;const vis=new Set(),q=[[x,y]],libs=new Set();while(q.length){const [cx,cy]=q.pop(),k=cx+','+cy;if(vis.has(k))continue;vis.add(k);for(const [nx,ny] of [[cx-1,cy],[cx+1,cy],[cx,cy-1],[cx,cy+1]]){if(nx<0||nx>=this.size||ny<0||ny>=this.size)continue;const ns=this._at(nx,ny);if(ns===0)libs.add(nx+','+ny);else if(ns===c)q.push([nx,ny]);}}return libs.size; },

  _removeCaptured() { const cap=[];for(let y=0;y<this.size;y++)for(let x=0;x<this.size;x++){const c=this._at(x,y);if(c&&this._liberties(x,y)===0){const grp=this._group(x,y);for(const [gx,gy] of grp){cap.push({x:gx,y:gy,color:c===1?'black':'white'});this._set(gx,gy,0);}}}return cap; },

  _isLegal(x,y,color) { if(x<0||x>=this.size||y<0||y>=this.size)return false;if(this._at(x,y)!==0)return false;if(this.koPoint&&this.koPoint.x===x&&this.koPoint.y===y)return false;this._set(x,y,color);let canCap=false;for(const [nx,ny] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]){if(nx>=0&&nx<this.size&&ny>=0&&ny<this.size&&this._at(nx,ny)===3-color&&this._liberties(nx,ny)===0)canCap=true;}if(!canCap&&this._liberties(x,y)===0){this._set(x,y,0);return false;}this._set(x,y,0);return true; },

  _playMove(x,y,color) { const cn=color===1?'black':'white';this._set(x,y,color);const cap=this._removeCaptured();if(cap.length)this.captives[cn]+=cap.length;this.koPoint=null;if(cap.length===1&&this._liberties(x,y)===1){this._set(x,y,0);this._set(cap[0].x,cap[0].y,3-color);const ol=this._liberties(cap[0].x,cap[0].y);this._set(cap[0].x,cap[0].y,0);this._set(x,y,color);if(ol===1)this.koPoint={x:cap[0].x,y:cap[0].y};} const mv={x,y,color:cn,captured:[...cap]};this.history.push(mv);return mv; },

  /* ================================================================ HUMAN MOVE */
  async _humanMove(x,y) { if(!this._isLegal(x,y,this.playerColor))return;this._busy=true;const mv=this._playMove(x,y,this.playerColor);this.passes=0;Sound.click();this._redraw();document.getElementById('fp-status').textContent='AI 思考中...';document.getElementById('fp-info').textContent=mv.captured.length?`⚫ ${this._coord(x,y)}，提${mv.captured.length}子！`:`⚫ ${this._coord(x,y)}`;await new Promise(r=>setTimeout(r,300));const am=await this._getAIMove();if(am&&am!=='pass'){const amv=this._playMove(am.x,am.y,this.aiColor);document.getElementById('fp-status').textContent='你的回合';document.getElementById('fp-info').textContent=amv.captured.length?`🤖 AI下${am.coord}，提${amv.captured.length}子`:`🤖 AI下${am.coord} · 轮到你`;Sound.click();}else{this.passes++;this._updateInfo();}this._redraw();this._checkEnd();this._busy=false; },

  /* ================================================================ AI */
  async _getAIMove() {
    // 第一优先：KataGo 服务器（强 AI，带 MCTS 搜索）
    const srv = await this._tryServerAI(); if (srv) return srv;
    // 第二优先：浏览器 TF.js 模型
    if (AI._loaded) try {
      const off=this.size<19?Math.floor((19-this.size)/2):0,st=[];for(let y=0;y<this.size;y++)for(let x=0;x<this.size;x++){const c=this._at(x,y);if(c)st.push({x:x+off,y:y+off,color:c===1?'black':'white'});}
      const r=await AI.analyze({size:19,side:'white',stones:st});if(r?.bestMove&&r.bestMove!=='pass'){const bx=r.bestMove.charCodeAt(0)-65-off,by=parseInt(r.bestMove.slice(1))-1-off;if(bx>=0&&bx<this.size&&by>=0&&by<this.size&&this._isLegal(bx,by,this.aiColor))return{x:bx,y:by,coord:this._coord(bx,by)};}
    } catch(e) { console.warn('浏览器AI失败',e.message); }
    return this._fallbackMove();
  },

  async _tryServerAI() {
    const url = typeof AISettings!=='undefined' ? AISettings.get() : 'http://192.168.3.175:3456/api/analyze';
    try{const st=[];for(let y=0;y<this.size;y++)for(let x=0;x<this.size;x++){const c=this._at(x,y);if(c)st.push({x,y,color:c===1?'black':'white'});}
      document.getElementById('fp-status').textContent='KataGo 思考中...';
      const resp=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','x-api-key':'go-rpg-2024'},body:JSON.stringify({size:this.size,stones:st,side:'white',maxVisits:this.size<=9?50:this.size<=13?100:150}),signal:AbortSignal.timeout(25000)});
      if(!resp.ok){return null;}const r=await resp.json();
      if(r?.bestMove&&r.bestMove!=='pass'){const bx=r.bestX??(r.bestMove.charCodeAt(0)-65),by=r.bestY??(this.size-parseInt(r.bestMove.slice(1)));
        if(bx>=0&&bx<this.size&&by>=0&&by<this.size&&this._isLegal(bx,by,this.aiColor)){const badge=document.getElementById('fp-ai-badge');if(badge){badge.textContent='⚡ KataGo';badge.className='text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700';}return{x:bx,y:by,coord:this._coord(bx,by)};}}
    }catch(e){/* 服务器不可用 */}
    return null;
  },

  _fallbackMove() {
    const cands=[],corners=this.size>=13?[[3,3],[3,this.size-4],[this.size-4,3],[this.size-4,this.size-4]]:[[2,2],[2,this.size-3],[this.size-3,2],[this.size-3,this.size-3]];
    for(let y=0;y<this.size;y++)for(let x=0;x<this.size;x++){if(!this._isLegal(x,y,this.aiColor))continue;let sc=1;for(const [cx,cy] of corners){if(x===cx&&y===cy){sc=10;break;}if(Math.abs(x-cx)<=1&&Math.abs(y-cy)<=1)sc=Math.max(sc,7);}if(sc<7&&(x<4||x>=this.size-4||y<4||y>=this.size-4))sc=4;if(sc<5){for(const [nx,ny] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1],[x-2,y],[x+2,y],[x,y-2],[x,y+2]]){if(nx>=0&&nx<this.size&&ny>=0&&ny<this.size&&this._at(nx,ny)){sc=Math.max(sc,3);break;}}}cands.push({x,y,coord:this._coord(x,y),score:sc});}
    if(!cands.length)return'pass';cands.sort((a,b)=>b.score-a.score);const topSc=cands[0].score,top=cands.filter(c=>c.score===topSc);return top[Math.floor(Math.random()*top.length)];
  },

  /* ================================================================ BUTTONS */
  hint() { if(this.gameOver||this._busy)return;this._busy=true;this._getAIMove().then(m=>{if(m&&m!=='pass'){const cx=this._m+m.x*this._cs,cy=this._m+m.y*this._cs;const mk=document.createElementNS('http://www.w3.org/2000/svg','circle');mk.setAttribute('id','fp-hint-mark');mk.setAttribute('cx',cx);mk.setAttribute('cy',cy);mk.setAttribute('r',this._cs*0.42);mk.setAttribute('fill','none');mk.setAttribute('stroke','#8b5cf6');mk.setAttribute('stroke-width','3');mk.setAttribute('stroke-dasharray','6,3');mk.innerHTML='<animate attributeName="opacity" values="0.4;1;0.4" dur="1.5s" repeatCount="indefinite"/>';document.getElementById('fp-marks').appendChild(mk);document.getElementById('fp-info').textContent=`💡 试试下在 ${m.coord}！`;}else document.getElementById('fp-info').textContent='💡 建议跳过，或点「终局」';this._busy=false;}); },

  pass() { if(this.gameOver||this._busy)return;this.passes++;Sound.click();document.getElementById('fp-info').textContent='你跳过';if(!this._checkEnd()){this._busy=true;setTimeout(async()=>{const m=await this._getAIMove();if(m&&m!=='pass'){this._playMove(m.x,m.y,this.aiColor);document.getElementById('fp-info').textContent=`🤖 AI下${m.coord}`;this.passes=0;}else{this.passes++;this._checkEnd();}this._redraw();this._busy=false;},300);} },

  endAndScore() { if(this.gameOver)return;this.gameOver=true;Sound.victory();this._showResult('manual'); },

  resign() { if(this.gameOver)return;this.gameOver=true;Sound.defeat();this._showResult('black_resign'); },

  _checkEnd() { if(this.passes>=2||(this.size<=13&&this._countEmpty()===0)){this._endGame();return true;}return false; },
  _countEmpty() { let n=0;for(let i=0;i<this.grid.length;i++)if(this.grid[i]===0)n++;return n; },
  _endGame() { this.gameOver=true;Sound.victory();this._showResult('normal'); },

  /* ================================================================ SCORING */
  _showResult(type) {
    const sc=this._countTerritory(),komi=7.5;
    let bSc=sc.blackStones+sc.blackTerritory,wSc=sc.whiteStones+sc.whiteTerritory+komi;
    let winner,v;
    if(type==='black_resign'){winner='white';v='🏳️ 你认输了 · AI获胜';}
    else if(bSc>wSc){winner='black';v='🎉 你赢了！';}
    else if(wSc>bSc){winner='white';v='🤖 AI获胜';}
    else{winner='draw';v='🤝 平局！';}
    const diff=Math.abs(bSc-wSc).toFixed(1);

    this._showTerritoryOnBoard(sc);
    const old=document.getElementById('fp-result-panel');if(old)old.remove();
    const p=document.createElement('div');p.id='fp-result-panel';p.className='animate-bounce-in';
    p.innerHTML=`<div class="bg-white/95 backdrop-blur rounded-2xl shadow-xl p-4 mx-2 mb-2 border ${winner==='black'?'border-amber-300':'border-gray-200'}"><div class="text-center mb-2"><p class="text-xl font-black ${winner==='black'?'text-amber-600':'text-gray-600'}">${v}</p><p class="text-xs text-gray-500">${winner==='black'?'领先'+diff+'目':winner==='white'?'落后'+diff+'目':'平局'}</p></div><div class="grid grid-cols-2 gap-3 text-sm"><div class="bg-gray-50 rounded-xl p-3 text-center"><p class="text-xs text-gray-500">⚫ 黑棋（你）</p><p class="font-bold text-xl">${bSc.toFixed(1)} 目</p><p class="text-xs text-gray-400">${sc.blackStones}子+${sc.blackTerritory}空</p></div><div class="bg-gray-50 rounded-xl p-3 text-center"><p class="text-xs text-gray-500">⚪ 白棋（AI）</p><p class="font-bold text-xl">${wSc.toFixed(1)} 目</p><p class="text-xs text-gray-400">${sc.whiteStones}子+${sc.whiteTerritory}空+${komi}贴目</p></div></div>${this.captives.black>0||this.captives.white>0?`<div class="flex justify-center gap-4 mt-2 text-xs text-gray-400"><span>⚫ 提子${this.captives.black}</span><span>⚪ 提子${this.captives.white}</span></div>`:''}${this.mode==='practice'?this._analysisHTML():''}<div class="flex gap-2 mt-3"><button class="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-2 rounded-xl text-sm" onclick="App.navigate('map')">返回地图</button><button class="flex-1 bg-amber-500 hover:bg-amber-600 text-white font-bold py-2 rounded-xl text-sm" onclick="FreePlay.start(${this.size})">再来一局</button></div></div>`;
    document.getElementById('fp-board-container').after(p);
    document.getElementById('fp-status').textContent='对局结束';document.getElementById('fp-info').textContent=v;VFX.victoryBurst();
  },

  _analysisHTML() {
    let earlyCorner=0;const early=this.history.filter(m=>m.color==='black').slice(0,10);for(const m of early){if((m.x<4||m.x>=this.size-4)&&(m.y<4||m.y>=this.size-4))earlyCorner++;}
    return `<div class="mt-3 pt-3 border-t border-gray-200"><p class="text-xs font-bold text-gray-600 mb-2">📊 终局复盘</p><div class="text-xs text-gray-500 space-y-1"><p>📝 共${this.history.length}手 | ⚫提${this.captives.black}子 ⚪提${this.captives.white}子</p>${earlyCorner<4&&this.size>=13?'<p>💡 前10手建议多占角，角的价值最大</p>':''}${this.history.filter(m=>m.color==='black').length<10?'<p>💡 棋盘还有很多空位，多下几手再终局</p>':''}<p class="text-gray-400 mt-1">🏋️ 练习模式：独立思考才能进步！</p></div></div>`;
  },

  _countTerritory() { const vis=new Array(this.size*this.size).fill(false);let bT=0,wT=0,bS=0,wS=0;for(let i=0;i<this.grid.length;i++){if(this.grid[i]===1)bS++;else if(this.grid[i]===2)wS++;}for(let y=0;y<this.size;y++)for(let x=0;x<this.size;x++){const idx=this.size*y+x;if(this.grid[idx]!==0||vis[idx])continue;const q=[[x,y]],cells=[];let tB=false,tW=false;vis[idx]=true;while(q.length){const [cx,cy]=q.pop();cells.push([cx,cy]);for(const [nx,ny] of [[cx-1,cy],[cx+1,cy],[cx,cy-1],[cx,cy+1]]){if(nx<0||nx>=this.size||ny<0||ny>=this.size)continue;const ni=this.size*ny+nx;if(this.grid[ni]===1)tB=true;else if(this.grid[ni]===2)tW=true;else if(!vis[ni]){vis[ni]=true;q.push([nx,ny]);}}}if(tB&&!tW)bT+=cells.length;else if(tW&&!tB)wT+=cells.length;}return{blackStones:bS,whiteStones:wS,blackTerritory:bT,whiteTerritory:wT}; },

  _showTerritoryOnBoard(sc) { const tg=document.getElementById('fp-territory');if(!tg)return;tg.innerHTML='';const m=this._m,cs=this._cs;const vis=new Array(this.size*this.size).fill(false),tm=new Array(this.size*this.size).fill(0);for(let y=0;y<this.size;y++)for(let x=0;x<this.size;x++){const idx=this.size*y+x;if(this.grid[idx]!==0||vis[idx])continue;const q=[[x,y]],cells=[];let tB=false,tW=false;vis[idx]=true;while(q.length){const [cx,cy]=q.pop();cells.push([cx,cy]);for(const [nx,ny] of [[cx-1,cy],[cx+1,cy],[cx,cy-1],[cx,cy+1]]){if(nx<0||nx>=this.size||ny<0||ny>=this.size)continue;const ni=this.size*ny+nx;if(this.grid[ni]===1)tB=true;else if(this.grid[ni]===2)tW=true;else if(!vis[ni]){vis[ni]=true;q.push([nx,ny]);}}}const o=tB&&!tW?1:(tW&&!tB?2:0);for(const [cx,cy] of cells)tm[this.size*cy+cx]=o;}for(let y=0;y<this.size;y++)for(let x=0;x<this.size;x++){const o=tm[this.size*y+x];if(!o)continue;const cx=m+x*cs,cy=m+y*cs;const r=document.createElementNS('http://www.w3.org/2000/svg','rect');r.setAttribute('x',cx-cs*0.35);r.setAttribute('y',cy-cs*0.35);r.setAttribute('width',cs*0.7);r.setAttribute('height',cs*0.7);r.setAttribute('fill',o===1?'rgba(0,0,0,0.15)':'rgba(255,255,255,0.4)');r.setAttribute('rx','2');tg.appendChild(r);} },

  /* ================================================================ RENDER */
  _coord(x,y) { return String.fromCharCode(65+x)+(y+1); },

  _redraw() { const sg=document.getElementById('fp-stones'),mg=document.getElementById('fp-marks'),tg=document.getElementById('fp-territory');if(!sg||!mg)return;if(!this.gameOver&&tg)tg.innerHTML='';sg.innerHTML='';mg.innerHTML='';const m=this._m,cs=this._cs,r=cs*0.45;for(let y=0;y<this.size;y++)for(let x=0;x<this.size;x++){const c=this._at(x,y);if(!c)continue;const cx=m+x*cs,cy=m+y*cs;const sh=document.createElementNS('http://www.w3.org/2000/svg','circle');sh.setAttribute('cx',cx+1);sh.setAttribute('cy',cy+1);sh.setAttribute('r',r);sh.setAttribute('fill','rgba(0,0,0,0.15)');sg.appendChild(sh);const cr=document.createElementNS('http://www.w3.org/2000/svg','circle');cr.setAttribute('cx',cx);cr.setAttribute('cy',cy);cr.setAttribute('r',r);cr.setAttribute('fill','url(#fp-'+(c===1?'black':'white')+')');sg.appendChild(cr);}if(this.history.length){const last=this.history[this.history.length-1];const cx=m+last.x*cs,cy=m+last.y*cs;const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');dot.setAttribute('cx',cx);dot.setAttribute('cy',cy);dot.setAttribute('r',cs*0.1);dot.setAttribute('fill',last.color==='black'?'#fff':'#000');mg.appendChild(dot);} }
};
