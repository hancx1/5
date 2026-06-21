// server.js —— HTTP 服务入口
// 架构：使用 Map 作为路由表 + async 处理函数的中间件式写法。
// 请求处理管线：解析 URL → 查路由表（含动态参数匹配）→ 执行 async handler → 统一错误处理。

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  initDB, listRecipes, getRecipe, createRecipe, toggleFav, deleteRecipe,
} from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = 3003;

// 初始化数据库（建表 + 首次填充示例数据）
initDB();

// ============ 工具函数 ============

/** 统一返回 JSON 响应 */
function sendJSON(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

/** 读取并解析请求体（JSON） */
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf-8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(new Error('请求体不是合法的 JSON'));
      }
    });
    req.on('error', reject);
  });
}

// ============ 路由表（Map）============
// 键为 "METHOD /路径模板"，路径模板支持 :param 动态段；值为 async handler。
// handler 签名：(req, res, ctx)，ctx 含 { url, params, query }。
const routes = new Map();

// 1) 菜谱列表：支持 q（菜名模糊搜索）、category（分类过滤）、fav（仅收藏）
routes.set('GET /api/recipes', async (req, res, { query }) => {
  const data = listRecipes({
    q: query.get('q') || '',
    category: query.get('category') || '',
    onlyFav: query.get('fav') === '1',
  });
  sendJSON(res, 200, data);
});

// 2) 菜谱详情：含食材清单（ingredients 数组）与步骤（steps）
routes.set('GET /api/recipes/:id', async (req, res, { params }) => {
  const recipe = getRecipe(Number(params.id));
  if (!recipe) return sendJSON(res, 404, { error: '菜谱不存在' });
  sendJSON(res, 200, recipe);
});

// 3) 新增菜谱：写入 recipes + ingredients 两张表
routes.set('POST /api/recipes', async (req, res) => {
  const body = await readBody(req);
  if (!body.name || !body.category) {
    return sendJSON(res, 400, { error: '菜名和分类不能为空' });
  }
  const recipe = createRecipe(body);
  sendJSON(res, 201, recipe);
});

// 4) 切换收藏状态
routes.set('POST /api/recipes/:id/fav', async (req, res, { params }) => {
  const next = toggleFav(Number(params.id));
  if (next === null) return sendJSON(res, 404, { error: '菜谱不存在' });
  sendJSON(res, 200, { id: Number(params.id), is_fav: next });
});

// 5) 删除菜谱（可选）
routes.set('DELETE /api/recipes/:id', async (req, res, { params }) => {
  const ok = deleteRecipe(Number(params.id));
  if (!ok) return sendJSON(res, 404, { error: '菜谱不存在' });
  sendJSON(res, 200, { ok: true });
});

/**
 * 路由匹配：遍历路由表，把模板（含 :param）与实际路径逐段比对。
 * 命中则返回 { handler, params }，否则返回 null。
 */
function matchRoute(method, pathname) {
  for (const [key, handler] of routes) {
    const [m, template] = key.split(' ');
    if (m !== method) continue;

    const tplSegs = template.split('/').filter(Boolean);
    const pathSegs = pathname.split('/').filter(Boolean);
    if (tplSegs.length !== pathSegs.length) continue;

    const params = {};
    let matched = true;
    for (let i = 0; i < tplSegs.length; i++) {
      if (tplSegs[i].startsWith(':')) {
        params[tplSegs[i].slice(1)] = decodeURIComponent(pathSegs[i]);
      } else if (tplSegs[i] !== pathSegs[i]) {
        matched = false;
        break;
      }
    }
    if (matched) return { handler, params };
  }
  return null;
}

// ============ 静态文件服务（前端页面）============
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.ico': 'image/x-icon',
};

/** 提供 public 目录下的静态资源，根路径返回 index.html */
function serveStatic(req, res, pathname) {
  let rel = pathname === '/' ? '/index.html' : pathname;
  // 防目录穿越：规范化后必须仍在 PUBLIC_DIR 内
  const filePath = path.join(PUBLIC_DIR, path.normalize(rel));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    return sendJSON(res, 403, { error: '禁止访问' });
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      sendJSON(res, 404, { error: '页面不存在' });
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  });
}

// ============ 统一请求处理管线 ============
const server = http.createServer(async (req, res) => {
  try {
    // 解析 URL（含查询参数）
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const { pathname } = url;

    // API 请求：查路由表 → 执行 async handler
    if (pathname.startsWith('/api/')) {
      const hit = matchRoute(req.method, pathname);
      if (!hit) return sendJSON(res, 404, { error: '接口不存在' });
      await hit.handler(req, res, {
        url,
        params: hit.params,
        query: url.searchParams,
      });
      return;
    }

    // 非 API：静态文件（前端单页应用）
    serveStatic(req, res, pathname);
  } catch (err) {
    // 统一错误处理：任何 handler 抛错都在此兜底
    console.error('[请求处理出错]', err);
    sendJSON(res, 500, { error: err.message || '服务器内部错误' });
  }
});

server.listen(PORT, () => {
  console.log(`菜谱收藏服务已启动: http://localhost:${PORT}`);
});
