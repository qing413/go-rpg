/**
 * board.js — 纯 SVG 围棋棋盘
 * 零外部依赖，支持触屏点击落子、棋谱加载、高亮标记
 */

const GoBoard = {
  svg: null,
  container: null,
  targetId: 'go-board-container',
  currentProblem: null,
  onMoveCallback: null,
  boardSize: 9,
  cellSize: 0,
  margin: 0,
  placedStones: [],    // {x, y, color}
  highlights: [],      // {x, y, type: 'correct'|'wrong'}

  /** 初始化棋盘 */
  init(targetId, size) {
    this.targetId = targetId;
    this.boardSize = size || 9;
    this.placedStones = [];
    this.highlights = [];

    this.container = document.getElementById(this.targetId);
    if (!this.container) { console.error('GoBoard: 找不到容器', this.targetId); return; }
    this.container.innerHTML = '';

    // 计算尺寸：撑满容器宽度，最大480px，最小300px
    const cw = this.container.clientWidth || 300;
    const maxWidth = Math.max(200, Math.min(cw - 16, 480));
    this.margin = maxWidth * 0.08;
    this.cellSize = (maxWidth - this.margin * 2) / (this.boardSize - 1);

    const svgW = this.cellSize * (this.boardSize - 1) + this.margin * 2;
    const svgH = svgW; // 正方形

    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('viewBox', `0 0 ${svgW} ${svgH}`);
    this.svg.setAttribute('width', maxWidth);
    this.svg.setAttribute('height', svgH);
    this.svg.style.cssText = 'display:block;margin:0 auto;touch-action:manipulation;background:#DEB887;border-radius:8px;box-shadow:0 4px 24px rgba(0,0,0,0.3);';

    // 棋盘背景
    const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bg.setAttribute('width', svgW);
    bg.setAttribute('height', svgH);
    bg.setAttribute('fill', '#DEB887');
    bg.setAttribute('rx', '8');
    this.svg.appendChild(bg);

    // 网格线
    this._drawGrid(svgW, svgH);

    // 星位点
    this._drawStarPoints();

    // 点击层（透明大矩形捕获事件）
    const clickLayer = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    clickLayer.setAttribute('width', svgW);
    clickLayer.setAttribute('height', svgH);
    clickLayer.setAttribute('fill', 'transparent');
    clickLayer.style.cursor = 'pointer';
    clickLayer.addEventListener('click', (e) => {
      if (!this.currentProblem || this.currentProblem.type !== 'move') return;
      const pt = this.svg.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const svgPt = pt.matrixTransform(this.svg.getScreenCTM().inverse());
      const { x, y } = this._posToCoord(svgPt.x, svgPt.y);
      if (this.onMoveCallback) {
        const col = String.fromCharCode(65 + x);
        this.onMoveCallback(col + (y + 1));
      }
    });
    this.svg.appendChild(clickLayer);

    this.container.appendChild(this.svg);
  },

  _drawGrid(w, h) {
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    group.setAttribute('stroke', '#8B7355');
    group.setAttribute('stroke-width', '1');
    group.setAttribute('opacity', '0.6');

    const m = this.margin;
    const cs = this.cellSize;
    const n = this.boardSize;

    for (let i = 0; i < n; i++) {
      const pos = m + i * cs;
      // 竖线
      const vLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      vLine.setAttribute('x1', pos); vLine.setAttribute('y1', m);
      vLine.setAttribute('x2', pos); vLine.setAttribute('y2', m + (n - 1) * cs);
      group.appendChild(vLine);
      // 横线
      const hLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      hLine.setAttribute('x1', m); hLine.setAttribute('y1', pos);
      hLine.setAttribute('x2', m + (n - 1) * cs); hLine.setAttribute('y2', pos);
      group.appendChild(hLine);
    }
    this.svg.appendChild(group);
  },

  _drawStarPoints() {
    const m = this.margin;
    const cs = this.cellSize;
    const n = this.boardSize;
    const stars = [];

    if (n === 9) {
      stars.push([2, 2], [2, 6], [6, 2], [6, 6], [4, 4]);
    } else if (n === 13) {
      stars.push([3, 3], [3, 9], [9, 3], [9, 9], [6, 6]);
    } else if (n === 19) {
      stars.push([3, 3], [3, 9], [3, 15], [9, 3], [9, 9], [9, 15], [15, 3], [15, 9], [15, 15]);
    }

    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    group.setAttribute('fill', '#6B5B3E');
    for (const [x, y] of stars) {
      const cx = m + x * cs, cy = m + y * cs;
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', cx); dot.setAttribute('cy', cy);
      dot.setAttribute('r', cs * 0.12);
      group.appendChild(dot);
    }
    this.svg.appendChild(group);
  },

  /** 加载题目棋谱 */
  loadProblem(problem) {
    this.currentProblem = problem;
    // 重绘，因为 init 已经画了网格
    this._redrawStones();

    // 放置预设棋子
    if (problem.board && problem.board.stones) {
      for (const [color, coord] of problem.board.stones) {
        const pos = this._coordToPos(coord);
        this.placedStones.push({ x: pos.x, y: pos.y, color: color === 'B' ? 'black' : 'white' });
      }
      this._redrawStones();
    }
  },

  /** 落子 */
  placeStone(coord, color) {
    const pos = this._coordToPos(coord);
    this.placedStones.push({ x: pos.x, y: pos.y, color });
    this._redrawStones();
  },

  /** 高亮标记 */
  highlight(coord, type) {
    const pos = this._coordToPos(coord);
    this.highlights.push({ x: pos.x, y: pos.y, type });
    this._redrawStones();
  },

  /** 提示位置 */
  showHint(coord) {
    if (!coord) return;
    const pos = this._coordToPos(coord);
    this.highlights.push({ x: pos.x, y: pos.y, type: 'hint' });
    this._redrawStones();
  },

  /** 重绘所有棋子和标记 */
  _redrawStones() {
    // 删除旧的棋子/标记层
    const oldStones = this.svg.querySelectorAll('.stone-group');
    oldStones.forEach(s => s.remove());

    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    group.classList.add('stone-group');
    const m = this.margin, cs = this.cellSize;

    // 绘制棋子
    for (const stone of this.placedStones) {
      const cx = m + stone.x * cs, cy = m + stone.y * cs;
      const r = cs * 0.44;

      // 阴影
      const shadow = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      shadow.setAttribute('cx', cx + 1); shadow.setAttribute('cy', cy + 1);
      shadow.setAttribute('r', r); shadow.setAttribute('fill', 'rgba(0,0,0,0.2)');
      group.appendChild(shadow);

      // 棋子
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', cx); circle.setAttribute('cy', cy);
      circle.setAttribute('r', r);
      if (stone.color === 'black') {
        circle.setAttribute('fill', 'url(#blackGrad)');
      } else {
        circle.setAttribute('fill', 'url(#whiteGrad)');
      }
      group.appendChild(circle);
    }

    // 绘制高亮标记
    for (const hl of this.highlights) {
      const cx = m + hl.x * cs, cy = m + hl.y * cs;
      const r = cs * 0.48;

      const ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      ring.setAttribute('cx', cx); ring.setAttribute('cy', cy);
      ring.setAttribute('r', r);
      ring.setAttribute('fill', 'none');
      ring.setAttribute('stroke-width', '3');

      if (hl.type === 'correct') {
        ring.setAttribute('stroke', '#10b981');
        ring.setAttribute('stroke-dasharray', '5,3');
      } else if (hl.type === 'wrong') {
        ring.setAttribute('stroke', '#ef4444');
        ring.setAttribute('stroke-dasharray', '5,3');
      } else if (hl.type === 'hint') {
        ring.setAttribute('stroke', '#fbbf24');
        ring.setAttribute('stroke-dasharray', '3,2');
        ring.setAttribute('fill', 'rgba(251,191,36,0.3)');
      }
      group.appendChild(ring);

      // 标记文字
      if (hl.type === 'correct' || hl.type === 'wrong') {
        const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        text.setAttribute('x', cx); text.setAttribute('y', cy);
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('dominant-baseline', 'central');
        text.setAttribute('font-size', cs * 0.6);
        text.setAttribute('font-weight', 'bold');
        text.setAttribute('fill', hl.type === 'correct' ? '#10b981' : '#ef4444');
        text.textContent = hl.type === 'correct' ? '✓' : '✗';
        group.appendChild(text);
      }
    }

    // 确保渐变定义存在
    this._ensureGradients();
    this.svg.appendChild(group);
  },

  /** SVG 渐变定义（棋子立体感） */
  _ensureGradients() {
    if (this.svg.querySelector('#blackGrad')) return;
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');

    // 黑子渐变
    const bg = document.createElementNS('http://www.w3.org/2000/svg', 'radialGradient');
    bg.setAttribute('id', 'blackGrad');
    bg.setAttribute('cx', '35%'); bg.setAttribute('cy', '35%');
    const bs1 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    bs1.setAttribute('offset', '0%'); bs1.setAttribute('stop-color', '#4a4a4a');
    const bs2 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    bs2.setAttribute('offset', '100%'); bs2.setAttribute('stop-color', '#1a1a1a');
    bg.appendChild(bs1); bg.appendChild(bs2);
    defs.appendChild(bg);

    // 白子渐变
    const wg = document.createElementNS('http://www.w3.org/2000/svg', 'radialGradient');
    wg.setAttribute('id', 'whiteGrad');
    wg.setAttribute('cx', '35%'); wg.setAttribute('cy', '35%');
    const ws1 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    ws1.setAttribute('offset', '0%'); ws1.setAttribute('stop-color', '#ffffff');
    const ws2 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    ws2.setAttribute('offset', '100%'); ws2.setAttribute('stop-color', '#c8c8c8');
    wg.appendChild(ws1); wg.appendChild(ws2);
    defs.appendChild(wg);

    this.svg.insertBefore(defs, this.svg.firstChild);
  },

  /** 坐标转换: "D5" → {x:3, y:4} */
  _coordToPos(coord) {
    const col = coord.charCodeAt(0) - 65;  // A=0
    const row = parseInt(coord.slice(1)) - 1;
    return { x: col, y: row };
  },

  /** 屏幕坐标 → 棋盘坐标 */
  _posToCoord(svgX, svgY) {
    const m = this.margin, cs = this.cellSize;
    const x = Math.round((svgX - m) / cs);
    const y = Math.round((svgY - m) / cs);
    return {
      x: Math.max(0, Math.min(this.boardSize - 1, x)),
      y: Math.max(0, Math.min(this.boardSize - 1, y))
    };
  }
};
