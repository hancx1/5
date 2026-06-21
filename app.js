// app.js —— 原生 JS 前端（无框架）
// 采用基于 hash 的路由：window.location.hash + hashchange 事件，实现多页面单页应用。
// 页面：列表页 #/、详情页 #/recipe/:id、新增页 #/add、收藏页 #/fav。

'use strict';

// 全部分类（与示例数据保持一致），用于筛选标签
const CATEGORIES = ['全部', '家常菜', '汤羹', '甜点', '早餐', '快手菜'];
// 新增页可选的封面 emoji
const EMOJIS = ['🍜', '🍲', '🥗', '🍰', '🍳', '🍗', '🍅', '🍖', '🥦', '🥣', '🍚', '🍤'];

// 列表页的查询状态（搜索关键词 + 当前分类），切页后保留
const listState = { q: '', category: '全部' };

const app = document.getElementById('app');

// ============ 通用工具 ============

/** HTML 转义，防止用户输入破坏结构 */
function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 封装 fetch，统一解析 JSON */
async function api(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `请求失败 (${res.status})`);
  }
  return res.json();
}

// ============ 路由 ============

/** 解析当前 hash，分发到对应页面渲染函数 */
function router() {
  const hash = window.location.hash || '#/';
  highlightTab(hash);

  // 详情页：#/recipe/:id
  const recipeMatch = hash.match(/^#\/recipe\/(\d+)$/);
  if (recipeMatch) {
    renderDetail(Number(recipeMatch[1]));
    return;
  }
  if (hash === '#/add') {
    renderAddPage();
    return;
  }
  if (hash === '#/fav') {
    renderListPage({ onlyFav: true });
    return;
  }
  // 默认首页列表
  renderListPage({ onlyFav: false });
}

/** 根据当前路由高亮底部标签 */
function highlightTab(hash) {
  const tabs = document.querySelectorAll('#tabbar .tab');
  tabs.forEach((t) => t.classList.remove('active'));
  let active = 'home';
  if (hash === '#/add') active = 'add';
  else if (hash === '#/fav') active = 'fav';
  const el = document.querySelector(`#tabbar .tab[data-tab="${active}"]`);
  if (el) el.classList.add('active');
}

// ============ 列表页 / 收藏页 ============

/**
 * 渲染菜谱列表（首页或收藏页）。
 * @param onlyFav 为 true 时只展示已收藏菜谱（收藏页）。
 */
async function renderListPage({ onlyFav }) {
  // 收藏页不显示搜索/筛选，仅展示收藏列表
  if (onlyFav) {
    app.innerHTML = `<div class="page-title">❤️ 我的收藏</div><div id="cards"></div>`;
    loadCards({ onlyFav: true });
    return;
  }

  // 首页：搜索框 + 分类筛选 + 卡片网格
  const chips = CATEGORIES.map(
    (c) => `<div class="cat-chip ${c === listState.category ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</div>`
  ).join('');

  app.innerHTML = `
    <div class="search-bar">
      <span class="s-ico">🔍</span>
      <input id="searchInput" type="text" placeholder="搜索菜名…" value="${esc(listState.q)}" />
    </div>
    <div class="cat-filter">${chips}</div>
    <div id="cards"></div>
  `;

  // 搜索框输入（实时搜索）
  const input = document.getElementById('searchInput');
  input.addEventListener('input', (e) => {
    listState.q = e.target.value.trim();
    loadCards({ onlyFav: false });
  });

  // 分类标签点击切换
  document.querySelectorAll('.cat-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      listState.category = chip.dataset.cat;
      document.querySelectorAll('.cat-chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      loadCards({ onlyFav: false });
    });
  });

  loadCards({ onlyFav: false });
}

/** 调用后端接口加载并渲染卡片网格 */
async function loadCards({ onlyFav }) {
  const container = document.getElementById('cards');
  if (!container) return;

  // 拼接查询参数：q（搜索）、category（分类，"全部" 不传）、fav（仅收藏）
  const params = new URLSearchParams();
  if (!onlyFav) {
    if (listState.q) params.set('q', listState.q);
    if (listState.category && listState.category !== '全部') {
      params.set('category', listState.category);
    }
  } else {
    params.set('fav', '1');
  }

  try {
    const recipes = await api('/api/recipes?' + params.toString());
    if (recipes.length === 0) {
      container.innerHTML = `<div class="empty"><span class="big">🍽️</span>${
        onlyFav ? '还没有收藏的菜谱' : '没有找到匹配的菜谱'
      }</div>`;
      return;
    }
    container.innerHTML = `<div class="grid">${recipes.map(cardHTML).join('')}</div>`;
    bindCardEvents(container);
  } catch (e) {
    container.innerHTML = `<div class="empty">加载失败：${esc(e.message)}</div>`;
  }
}

/** 生成单张菜谱卡片的 HTML */
function cardHTML(r) {
  const favCls = r.is_fav ? 'on' : 'off';
  const favIcon = r.is_fav ? '❤️' : '🤍';
  return `
    <div class="card" data-id="${r.id}">
      <button class="fav-btn ${favCls}" data-fav="${r.id}">${favIcon}</button>
      <div class="cover">${esc(r.cover_emoji)}</div>
      <div class="info">
        <div class="name">${esc(r.name)}</div>
        <div class="meta">⏱ ${r.minutes}分钟 · ${esc(r.difficulty)}</div>
        <span class="cat-tag">${esc(r.category)}</span>
      </div>
    </div>`;
}

/** 绑定卡片点击（进详情）与收藏按钮事件 */
function bindCardEvents(container) {
  // 点击卡片主体 → 进入详情页（通过 hash 跳转）
  container.querySelectorAll('.card').forEach((card) => {
    card.addEventListener('click', () => {
      window.location.hash = `#/recipe/${card.dataset.id}`;
    });
  });
  // 点击收藏按钮 → 切换收藏（阻止冒泡，避免触发卡片跳转）
  container.querySelectorAll('.fav-btn').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.fav;
      try {
        const { is_fav } = await api(`/api/recipes/${id}/fav`, { method: 'POST' });
        // 收藏页取消收藏后直接重渲染（让其从列表消失）
        if ((window.location.hash || '#/') === '#/fav') {
          loadCards({ onlyFav: true });
        } else {
          btn.textContent = is_fav ? '❤️' : '🤍';
          btn.className = `fav-btn ${is_fav ? 'on' : 'off'}`;
        }
      } catch (err) {
        alert('操作失败：' + err.message);
      }
    });
  });
}

// ============ 详情页 ============

/** 渲染菜谱详情：封面、基本信息、食材清单、烹饪步骤、收藏按钮 */
async function renderDetail(id) {
  app.innerHTML = `<div class="empty">加载中…</div>`;
  let r;
  try {
    r = await api(`/api/recipes/${id}`);
  } catch (e) {
    app.innerHTML = `<button class="back-btn" onclick="history.back()">‹ 返回</button>
      <div class="empty">${esc(e.message)}</div>`;
    return;
  }

  // 食材清单（来自 ingredients 表）
  const ingHTML = (r.ingredients || []).map(
    (ing) => `<div class="ing-item"><span>${esc(ing.name)}</span><span class="amt">${esc(ing.amount)}</span></div>`
  ).join('') || '<div class="empty">暂无食材信息</div>';

  // 烹饪步骤：按行拆分并编号
  const steps = (r.steps || '').split('\n').map((s) => s.trim()).filter(Boolean);
  const stepHTML = steps.map(
    (s, i) => `<div class="step-item"><div class="step-no">${i + 1}</div><div class="step-text">${esc(s)}</div></div>`
  ).join('') || '<div class="empty">暂无步骤</div>';

  app.innerHTML = `
    <button class="back-btn" id="backBtn">‹ 返回</button>
    <div class="detail-cover">${esc(r.cover_emoji)}</div>
    <div class="detail-title">${esc(r.name)}</div>
    <div class="detail-meta">
      <span class="badge">分类 <b>${esc(r.category)}</b></span>
      <span class="badge">时长 <b>${r.minutes}</b> 分钟</span>
      <span class="badge">难度 <b>${esc(r.difficulty)}</b></span>
    </div>

    <div class="section-title">🥬 食材清单</div>
    <div class="ing-list">${ingHTML}</div>

    <div class="section-title">👨‍🍳 烹饪步骤</div>
    <div>${stepHTML}</div>

    <button class="fav-big ${r.is_fav ? 'on' : ''}" id="favBig">
      ${r.is_fav ? '❤️ 已收藏（点击取消）' : '🤍 收藏这道菜'}
    </button>
  `;

  document.getElementById('backBtn').addEventListener('click', () => history.back());

  // 详情页收藏切换
  const favBig = document.getElementById('favBig');
  favBig.addEventListener('click', async () => {
    try {
      const { is_fav } = await api(`/api/recipes/${id}/fav`, { method: 'POST' });
      favBig.className = `fav-big ${is_fav ? 'on' : ''}`;
      favBig.textContent = is_fav ? '❤️ 已收藏（点击取消）' : '🤍 收藏这道菜';
    } catch (err) {
      alert('操作失败：' + err.message);
    }
  });
}

// ============ 新增页 ============

/** 渲染新增菜谱表单（食材可动态增删多行） */
function renderAddPage() {
  const emojiHTML = EMOJIS.map(
    (e, i) => `<span data-emoji="${e}" class="${i === 0 ? 'active' : ''}">${e}</span>`
  ).join('');

  app.innerHTML = `
    <div class="page-title">➕ 新增菜谱</div>
    <div class="form-group">
      <label>菜名 *</label>
      <input id="f-name" type="text" placeholder="例如：宫保鸡丁" />
    </div>
    <div class="form-group">
      <label>分类 *</label>
      <select id="f-category">
        ${CATEGORIES.filter((c) => c !== '全部').map((c) => `<option value="${c}">${c}</option>`).join('')}
      </select>
    </div>
    <div class="form-group">
      <label>封面 emoji</label>
      <div class="emoji-pick" id="f-emoji">${emojiHTML}</div>
    </div>
    <div class="form-group">
      <label>烹饪时长（分钟）</label>
      <input id="f-minutes" type="number" min="0" placeholder="例如：30" value="20" />
    </div>
    <div class="form-group">
      <label>难度</label>
      <select id="f-difficulty">
        <option>简单</option><option>中等</option><option>困难</option>
      </select>
    </div>
    <div class="form-group">
      <label>食材清单</label>
      <div id="f-ings">
        <div class="ing-row">
          <input class="ing-name" type="text" placeholder="食材名" />
          <input class="ing-amt" type="text" placeholder="用量" />
          <button class="btn-del" onclick="this.parentElement.remove()">×</button>
        </div>
      </div>
      <button class="btn-mini" id="addIng">+ 添加食材</button>
    </div>
    <div class="form-group">
      <label>烹饪步骤（每行一步）</label>
      <textarea id="f-steps" placeholder="例如：\n鸡肉切丁腌制\n热油下锅翻炒\n加调料收汁"></textarea>
    </div>
    <button class="btn-submit" id="submitBtn">保存菜谱</button>
  `;

  // 封面 emoji 单选
  let chosenEmoji = EMOJIS[0];
  document.querySelectorAll('#f-emoji span').forEach((span) => {
    span.addEventListener('click', () => {
      document.querySelectorAll('#f-emoji span').forEach((s) => s.classList.remove('active'));
      span.classList.add('active');
      chosenEmoji = span.dataset.emoji;
    });
  });

  // 动态添加食材行
  document.getElementById('addIng').addEventListener('click', () => {
    const row = document.createElement('div');
    row.className = 'ing-row';
    row.innerHTML = `
      <input class="ing-name" type="text" placeholder="食材名" />
      <input class="ing-amt" type="text" placeholder="用量" />
      <button class="btn-del">×</button>`;
    row.querySelector('.btn-del').addEventListener('click', () => row.remove());
    document.getElementById('f-ings').appendChild(row);
  });

  // 提交表单 → POST /api/recipes
  document.getElementById('submitBtn').addEventListener('click', async () => {
    const name = document.getElementById('f-name').value.trim();
    const category = document.getElementById('f-category').value;
    if (!name) { alert('请填写菜名'); return; }

    // 收集食材行（过滤掉空行）
    const ingredients = [];
    document.querySelectorAll('#f-ings .ing-row').forEach((row) => {
      const n = row.querySelector('.ing-name').value.trim();
      const a = row.querySelector('.ing-amt').value.trim();
      if (n) ingredients.push({ name: n, amount: a });
    });

    const payload = {
      name,
      category,
      cover_emoji: chosenEmoji,
      minutes: Number(document.getElementById('f-minutes').value) || 0,
      difficulty: document.getElementById('f-difficulty').value,
      steps: document.getElementById('f-steps').value.trim(),
      ingredients,
    };

    try {
      const created = await api('/api/recipes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      // 保存成功后跳转到新菜谱详情页
      window.location.hash = `#/recipe/${created.id}`;
    } catch (err) {
      alert('保存失败：' + err.message);
    }
  });
}

// ============ 启动 ============
// 监听 hash 变化与首次加载
window.addEventListener('hashchange', router);
window.addEventListener('DOMContentLoaded', router);
// 若脚本在 DOMContentLoaded 之后才执行，直接触发一次
if (document.readyState !== 'loading') router();
