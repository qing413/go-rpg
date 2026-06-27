/**
 * map.js — 知识地图渲染与交互
 * 使用 Canvas 绘制可缩放拖拽的大地图
 */
const MapView = {
  canvas: null,
  ctx: null,
  mapData: null,
  save: null,
  // 视口控制
  offsetX: 0, offsetY: 0,
  scale: 1,
  isDragging: false,
  dragStartX: 0, dragStartY: 0,
  lastPinchDist: 0,
  // 节点屏幕坐标缓存
  nodePositions: {},
  // 特效
  particles: [],
  animationId: null,

  /** 渲染主入口 */
  render(save, mapData) {
    this.save = save;
    this.mapData = mapData;
    this.canvas = document.getElementById('map-canvas');
    if (!this.canvas) return;

    this.ctx = this.canvas.getContext('2d');
    this._resizeCanvas();
    this._bindEvents();
    this._startLoop();
  },

  _resizeCanvas() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.canvas.width = rect.width * window.devicePixelRatio;
    this.canvas.height = rect.height * window.devicePixelRatio;
    this.canvas.style.width = rect.width + 'px';
    this.canvas.style.height = rect.height + 'px';
  },

  _startLoop() {
    if (this.animationId) cancelAnimationFrame(this.animationId);
    const loop = () => {
      this._draw();
      this.animationId = requestAnimationFrame(loop);
    };
    loop();
  },

  /** 主绘制 */
  _draw() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const dpr = window.devicePixelRatio;

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.translate(this.offsetX, this.offsetY);
    ctx.scale(this.scale, this.scale);

    const logicalW = w / dpr / this.scale;
    const logicalH = h / dpr / this.scale;

    // 背景：围棋木质纹理
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(-this.offsetX / this.scale, -this.offsetY / this.scale, logicalW, logicalH);

    // 网格线（淡色棋盘格纹理）
    ctx.strokeStyle = 'rgba(180,130,80,0.1)';
    ctx.lineWidth = 1;
    const gridSize = 40;
    const startX = Math.floor(-this.offsetX / this.scale / gridSize) * gridSize;
    const startY = Math.floor(-this.offsetY / this.scale / gridSize) * gridSize;
    for (let x = startX; x < startX + logicalW + gridSize; x += gridSize) {
      ctx.beginPath(); ctx.moveTo(x, startY); ctx.lineTo(x, startY + logicalH + gridSize); ctx.stroke();
    }
    for (let y = startY; y < startY + logicalH + gridSize; y += gridSize) {
      ctx.beginPath(); ctx.moveTo(startX, y); ctx.lineTo(startX + logicalW + gridSize, y); ctx.stroke();
    }

    // 道路（连接线）
    this._drawRoads(ctx);

    // 区域和节点
    this.nodePositions = {};
    for (const region of this.mapData.regions) {
      this._drawRegion(ctx, region);
    }

    // 粒子特效
    this._drawParticles(ctx);

    ctx.restore();
  },

  _drawRoads(ctx) {
    const lines = [
      { from: [15, 70], to: [50, 35] },   // 吃子村 → 死活森林
      { from: [15, 70], to: [80, 65] },   // 吃子村 → 布局平原
      { from: [50, 35], to: [45, 15] },   // 死活森林 → 中盘山脉
      { from: [50, 35], to: [90, 88] },   // 死活森林 → 竞技场
      { from: [80, 65], to: [65, 55] },   // 布局平原 → 定式塔
      { from: [45, 15], to: [82, 30] },   // 中盘山脉 → 官子河流
    ];
    ctx.strokeStyle = 'rgba(120,100,70,0.25)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (const { from, to } of lines) {
      ctx.beginPath();
      ctx.moveTo(this._pctX(from[0]), this._pctY(from[1]));
      ctx.lineTo(this._pctX(to[0]), this._pctY(to[1]));
      ctx.stroke();
    }
  },

  _drawRegion(ctx, region) {
    const cx = this._pctX(region.x);
    const cy = this._pctY(region.y);
    const isAllUnlocked = region.unlock === null || App.isNodeUnlocked(region.nodes[0].id, region);
    const doneCount = region.nodes.filter(n => this.save.completed.includes(n.id)).length;
    const totalCount = region.nodes.length;
    const isComplete = doneCount === totalCount;

    // 区域光环
    const radius = 75;
    const gradient = ctx.createRadialGradient(cx, cy, radius * 0.5, cx, cy, radius);
    if (isComplete) {
      gradient.addColorStop(0, 'rgba(16,185,129,0.15)');
      gradient.addColorStop(1, 'rgba(16,185,129,0)');
    } else if (isAllUnlocked) {
      gradient.addColorStop(0, region.color + '18');
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      gradient.addColorStop(0, 'rgba(156,163,175,0.08)');
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
    }
    ctx.fillStyle = gradient;
    ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.fill();

    // 区域卡片
    const cardW = 140, cardH = 90;
    ctx.fillStyle = isComplete ? '#d1fae5' : 'white';
    ctx.strokeStyle = isComplete ? '#10b981' : (isAllUnlocked ? region.color : '#d1d5db');
    ctx.lineWidth = 3;
    this._roundRect(ctx, cx - cardW / 2, cy - cardH / 2, cardW, cardH, 12, true, true);

    // 图标
    ctx.font = '28px serif';
    ctx.textAlign = 'center';
    ctx.fillText(region.icon, cx, cy - 16);

    // 名称
    ctx.fillStyle = isAllUnlocked ? '#1f2937' : '#9ca3af';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(region.name, cx, cy + 12);

    // 进度条
    const barY = cy + 28, barW = 100;
    ctx.fillStyle = '#f3f4f6';
    this._roundRect(ctx, cx - barW / 2, barY, barW, 6, 3, true, false);
    const progress = doneCount / totalCount;
    if (progress > 0) {
      ctx.fillStyle = isComplete ? '#10b981' : region.color;
      this._roundRect(ctx, cx - barW / 2, barY, barW * progress, 6, 3, true, false);
    }
    ctx.fillStyle = '#6b7280';
    ctx.font = '10px sans-serif';
    ctx.fillText(`${doneCount}/${totalCount}`, cx, barY + 14);

    // 锁图标
    if (!isAllUnlocked) {
      ctx.font = '20px sans-serif';
      ctx.fillText('🔒', cx + cardW / 2 - 18, cy - cardH / 2 + 22);
    }

    // 子节点
    for (const node of region.nodes) {
      this._drawNode(ctx, node, region, cx, cy);
    }

    // 点击区域（存入缓存，用于 hitTest）
    this.nodePositions[region.id + '_region'] = { x: cx, y: cy, w: cardW, h: cardH, region, isRegion: true };
  },

  _drawNode(ctx, node, region, regionCx, regionCy) {
    const nodeIdx = region.nodes.indexOf(node);
    const angle = -Math.PI / 2 + (nodeIdx / region.nodes.length) * Math.PI * 2;
    const dist = 105;
    const nx = regionCx + Math.cos(angle) * dist;
    const ny = regionCy + Math.sin(angle) * dist;

    const status = App.getNodeStatus(node.id, region);
    let fill, stroke, icon;
    if (status === 'completed') { fill = '#d1fae5'; stroke = '#10b981'; icon = '✅'; }
    else if (status === 'unlocked') { fill = '#fff'; stroke = region.color; icon = '⚪'; }
    else { fill = '#f3f4f6'; stroke = '#d1d5db'; icon = '🔒'; }

    // 光晕（已完成）
    if (status === 'completed') {
      const glow = ctx.createRadialGradient(nx, ny, 4, nx, ny, 16);
      glow.addColorStop(0, '#10b98140'); glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(nx, ny, 16, 0, Math.PI * 2); ctx.fill();
    }

    // 节点圆
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(nx, ny, 13, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    // 图标
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(icon, nx, ny + 5);

    // 名称标签
    ctx.fillStyle = status === 'locked' ? '#9ca3af' : '#374151';
    ctx.font = '11px sans-serif';
    ctx.fillText(node.name, nx, ny + 26);

    this.nodePositions[node.id] = { x: nx, y: ny, r: 18, node, region, status };
  },

  /** 粒子效果 */
  spawnParticles(x, y, color) {
    for (let i = 0; i < 12; i++) {
      this.particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 4,
        vy: (Math.random() - 0.5) * 4,
        life: 1,
        decay: 0.02 + Math.random() * 0.03,
        color,
        r: 2 + Math.random() * 3
      });
    }
  },

  _drawParticles(ctx) {
    for (const p of this.particles) {
      p.x += p.vx; p.y += p.vy; p.life -= p.decay;
      ctx.fillStyle = p.color + Math.floor(p.life * 255).toString(16).padStart(2, '0');
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    this.particles = this.particles.filter(p => p.life > 0);
  },

  /** ---- 事件处理 ---- */
  _bindEvents() {
    // 鼠标/触摸事件
    this.canvas.onmousedown = this.canvas.ontouchstart = (e) => this._onPointerDown(e);
    this.canvas.onmousemove = this.canvas.ontouchmove = (e) => this._onPointerMove(e);
    this.canvas.onmouseup = this.canvas.ontouchend = (e) => this._onPointerUp(e);
    this.canvas.onwheel = (e) => {
      e.preventDefault();
      const zoom = e.deltaY < 0 ? 1.1 : 0.9;
      this.scale = Math.min(2.5, Math.max(0.5, this.scale * zoom));
    };
    window.addEventListener('resize', () => this._resizeCanvas());
    // 阻止双击缩放
    this.canvas.addEventListener('dblclick', e => e.preventDefault());
  },

  _getPos(e) {
    const rect = this.canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      clientX: clientX - rect.left,
      clientY: clientY - rect.top
    };
  },

  _onPointerDown(e) {
    e.preventDefault();
    const pos = this._getPos(e);
    // 检测点击节点
    const hit = this._hitTest(pos.clientX, pos.clientY);
    if (hit) {
      this._handleClick(hit);
      return;
    }
    this.isDragging = true;
    this.dragStartX = pos.clientX - this.offsetX;
    this.dragStartY = pos.clientY - this.offsetY;
  },

  _onPointerMove(e) {
    if (!this.isDragging) return;
    e.preventDefault();
    const pos = this._getPos(e);
    this.offsetX = pos.clientX - this.dragStartX;
    this.offsetY = pos.clientY - this.dragStartY;
  },

  _onPointerUp(e) {
    this.isDragging = false;
  },

  _hitTest(sx, sy) {
    // 屏幕坐标 → 地图坐标
    const mx = (sx - this.offsetX) / this.scale;
    const my = (sy - this.offsetY) / this.scale;
    for (const [id, np] of Object.entries(this.nodePositions)) {
      if (np.r) {
        const dx = mx - np.x, dy = my - np.y;
        if (dx * dx + dy * dy < np.r * np.r) return np;
      } else if (np.w) {
        const dx = mx - np.x, dy = my - np.y;
        if (Math.abs(dx) < np.w / 2 && Math.abs(dy) < np.h / 2) return np;
      }
    }
    return null;
  },

  _handleClick(hit) {
    if (hit.isRegion) {
      // 点击区域卡片 → 缩放平移到该区域
      const tx = -(hit.x * this.scale) + this.canvas.width / (2 * window.devicePixelRatio);
      const ty = -(hit.y * this.scale) + this.canvas.height / (2 * window.devicePixelRatio);
      this.offsetX = tx;
      this.offsetY = ty;
      this.spawnParticles(hit.x, hit.y, hit.region.color);
      return;
    }
    // 点击节点
    if (hit.status === 'locked') {
      this._shakeNode(hit);
      return;
    }
    App.navigate('battle', { nodeId: hit.node.id });
  },

  _shakeNode(hit) {
    // 简单闪烁提示"锁定"
    // 这里只 spawn 灰色粒子
    this.spawnParticles(hit.x, hit.y, '#9ca3af');
  },

  /** ---- 工具：坐标转换 ---- */
  _pctX(pct) { return pct / 100 * 1200; },
  _pctY(pct) { return pct / 100 * 900; },

  _roundRect(ctx, x, y, w, h, r, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
    if (fill) ctx.fill();
    if (stroke) ctx.stroke();
  }
};
