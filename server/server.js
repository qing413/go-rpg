/**
 * server.js — KataGo HTTP 桥接服务
 * 启动: node server.js
 * API:
 *   POST /api/analyze  { size, stones, side, maxVisits? }
 *   GET  /api/health    健康检查
 */

const http = require('http');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

// === 配置 ===
const PORT = 3456;
const API_KEY = 'go-rpg-2024';  // 简单密钥，防陌生人蹭
const KATAGO_EXE = path.join(__dirname, 'katago.exe');
const MODEL_FILE = path.join(__dirname, 'models', 'model.bin.gz');
const CONFIG_FILE = path.join(__dirname, 'analysis_example.cfg');

// === 启动 KataGo ===
let katago = null;
let pending = new Map(); // id → { resolve, reject }
let buffer = '';
let nextId = 1;

function startKatago() {
  if (!fs.existsSync(KATAGO_EXE)) {
    console.error('❌ 找不到 katago.exe，请先下载放到 server/ 目录');
    return false;
  }
  if (!fs.existsSync(MODEL_FILE)) {
    console.error('❌ 找不到模型文件，请下载放到 server/models/ 目录');
    return false;
  }

  console.log('🚀 启动 KataGo 分析引擎...');
  katago = spawn(KATAGO_EXE, ['analysis', '-config', CONFIG_FILE, '-model', MODEL_FILE]);

  katago.stdout.on('data', (data) => {
    buffer += data.toString();
    const lines = buffer.split('\n');
    buffer = lines.pop(); // 保留未完成行
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const msg = JSON.parse(line);
        if (msg.id && pending.has(msg.id)) {
          pending.get(msg.id).resolve(msg);
          pending.delete(msg.id);
        }
      } catch (e) { /* 非 JSON 行忽略 */ }
    }
  });

  katago.stderr.on('data', (data) => {
    console.error('KataGo stderr:', data.toString().trim());
  });

  katago.on('close', (code) => {
    console.error('KataGo 进程退出，代码:', code);
    katago = null;
    // 清理所有等待中的请求
    for (const [id, p] of pending) { p.reject(new Error('KataGo 进程退出')); }
    pending.clear();
  });

  console.log('✅ KataGo 引擎就绪');
  return true;
}

function sendQuery(query) {
  return new Promise((resolve, reject) => {
    if (!katago) { reject(new Error('KataGo 未启动')); return; }
    const id = String(nextId++);
    query.id = id;
    pending.set(id, { resolve, reject });
    katago.stdin.write(JSON.stringify(query) + '\n');
    // 超时处理
    setTimeout(() => {
      if (pending.has(id)) { pending.get(id).reject(new Error('分析超时')); pending.delete(id); }
    }, 60000);
  });
}

// === HTTP 服务 ===
const server = http.createServer(async (req, res) => {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  // 健康检查
  if (req.method === 'GET' && req.url === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: katago ? 'ok' : 'no_engine', uptime: process.uptime() }));
    return;
  }

  // 分析接口
  if (req.method === 'POST' && req.url === '/api/analyze') {
    // 简单密钥校验
    const auth = req.headers['x-api-key'];
    if (auth !== API_KEY) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'unauthorized' }));
      return;
    }
    let body = '';
    req.on('data', c => body += c);
    req.on('end', async () => {
      try {
        const params = JSON.parse(body);
        const result = await analyzePosition(params);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  res.writeHead(404);
  res.end('Not Found');
});

async function analyzePosition(params) {
  const { size, stones, side, maxVisits } = params;
  const boardSize = size || 19;
  const visits = maxVisits || (boardSize <= 9 ? 400 : boardSize <= 13 ? 600 : 800);

  // 构建 KataGo 分析查询
  const query = {
    moves: [],
    rules: 'chinese',
    komi: 7.5,
    boardXSize: boardSize,
    boardYSize: boardSize,
    maxVisits: visits,
    includeOwnership: true,
    includeMovesOwnership: false,
    includePolicy: true,
  };

  // 转换棋子为 KataGo moves 格式
  // stones: [{x, y, color: 'black'|'white'}]
  if (stones && stones.length > 0) {
    // 按落子顺序排序（用历史顺序，这里用简单方法：黑先白后交替）
    const sorted = [...stones];
    // 简化：所有黑子先、白子后（KataGo 会自己推理顺序）
    const moves = [];
    for (const s of sorted) {
      const color = s.color === 'black' ? 'B' : 'W';
      const coord = xToCoord(s.x, s.y, boardSize);
      moves.push([color, coord]);
    }
    query.moves = moves;
  }

  // 当前轮到谁
  if (side) {
    // 通过分析最后一个位置的轮次来确定
    // 简化：如果 stones 是偶数，该黑下；奇数该白下
    query.analyzeTurns = [stones ? stones.length : 0];
  } else {
    query.analyzeTurns = [0];
  }

  if (!katago) {
    // KataGo 未启动，返回基础 AI 建议
    return basicAnalysis(stones, boardSize, side);
  }

  const response = await sendQuery(query);

  if (!response || !response.moveInfos || response.moveInfos.length === 0) {
    return { bestMove: 'pass', winrate: 0.5, topMoves: [] };
  }

  const topMoves = response.moveInfos.slice(0, 5).map(m => ({
    coord: m.move,
    x: coordToX(m.move, boardSize),
    y: coordToY(m.move, boardSize),
    winrate: m.winrate,
    scoreLead: m.scoreLead,
    visits: m.visits,
    pv: m.pv || [],
  }));

  return {
    bestMove: topMoves[0]?.coord || 'pass',
    bestX: topMoves[0]?.x,
    bestY: topMoves[0]?.y,
    winrate: topMoves[0]?.winrate || 0.5,
    scoreLead: topMoves[0]?.scoreLead || 0,
    topMoves,
    ownership: response.ownership || null,
    visits: response.rootInfo?.visits || 0,
  };
}

function basicAnalysis(stones, size, side) {
  // 基础分析：优先占角
  const occupied = new Set((stones || []).map(s => s.x + ',' + s.y));
  const corners = size >= 13 ? [[3,3],[3,size-4],[size-4,3],[size-4,size-4]] : [[2,2],[2,size-3],[size-3,2],[size-3,size-3]];
  const candidates = [];
  for (const [cx, cy] of corners) {
    if (!occupied.has(cx + ',' + cy)) candidates.push({ x: cx, y: cy, coord: xToCoord(cx, cy, size), winrate: 0.55 });
  }
  if (!candidates.length) {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (!occupied.has(x + ',' + y)) { candidates.push({ x, y, coord: xToCoord(x, y, size), winrate: 0.5 }); break; }
    }
  }
  const best = candidates[0] || { coord: 'pass' };
  return { bestMove: best.coord, bestX: best.x, bestY: best.y, winrate: best.winrate || 0.5, topMoves: candidates.slice(0, 5) };
}

function xToCoord(x, y, size) {
  // 标准 GTP 坐标：字母+数字，如 A1, T19
  return String.fromCharCode(65 + x) + (size - y);
}

function coordToX(coord, size) {
  if (coord === 'pass') return -1;
  return coord.charCodeAt(0) - 65;
}

function coordToY(coord, size) {
  if (coord === 'pass') return -1;
  return size - parseInt(coord.slice(1));
}

// === 启动 ===
console.log('🖥️  KataGo HTTP 桥接服务');
console.log('═══════════════════════');
if (startKatago()) {
  console.log(`🌐 HTTP 服务: http://localhost:${PORT}`);
  console.log(`📋 健康检查: http://localhost:${PORT}/api/health`);
  console.log(`📋 分析接口: POST http://localhost:${PORT}/api/analyze`);
} else {
  console.log(`⚠️  KataGo 未启动，使用基础AI模式`);
  console.log(`🌐 HTTP 服务: http://localhost:${PORT}`);
}
console.log('═══════════════════════');

server.listen(PORT, () => {
  console.log(`✅ 服务已启动，端口 ${PORT}`);
});
