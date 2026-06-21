// db.js —— 数据持久化层
// 使用 Node 24 内置的 node:sqlite（DatabaseSync）实现，无任何第三方依赖。
// 多表结构：recipes（菜谱主表） + ingredients（食材表，一对多），通过多次查询组合。

import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// 计算数据库文件的绝对路径，使其始终落在本项目目录下（避免受运行目录影响）
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_FILE = path.join(__dirname, 'recipes.db');

// 打开（或创建）数据库文件，DatabaseSync 是同步 API，使用简单且无需回调
const db = new DatabaseSync(DB_FILE);

/**
 * 初始化数据库：建表 + 首次运行时填充示例数据。
 * recipes：菜谱主表；ingredients：食材表（外键 recipe_id 关联 recipes.id）。
 */
export function initDB() {
  // 开启外键约束，保证删除菜谱时能级联清理食材
  db.exec('PRAGMA foreign_keys = ON;');

  // 菜谱主表：封面 emoji、分类、时长、难度、步骤（多行文本）、是否收藏、创建时间
  db.exec(`
    CREATE TABLE IF NOT EXISTS recipes (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT    NOT NULL,
      category    TEXT    NOT NULL,
      cover_emoji TEXT    DEFAULT '🍽️',
      minutes     INTEGER DEFAULT 0,
      difficulty  TEXT    DEFAULT '简单',
      steps       TEXT    DEFAULT '',
      is_fav      INTEGER DEFAULT 0,
      created_at  TEXT    DEFAULT (datetime('now','localtime'))
    );
  `);

  // 食材表：一道菜对应多条食材记录（一对多）
  db.exec(`
    CREATE TABLE IF NOT EXISTS ingredients (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      recipe_id INTEGER NOT NULL,
      name      TEXT    NOT NULL,
      amount    TEXT    DEFAULT '',
      FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE
    );
  `);

  // 若主表为空（首次运行），插入示例菜谱，便于演示与截图
  const { c } = db.prepare('SELECT COUNT(*) AS c FROM recipes').get();
  if (c === 0) {
    seedData();
  }
}

/**
 * 填充 7 条分类多样的示例菜谱（含各自的食材与步骤）。
 */
function seedData() {
  const samples = [
    {
      name: '番茄炒蛋', category: '家常菜', cover_emoji: '🍅', minutes: 15, difficulty: '简单',
      steps: '鸡蛋打散加少许盐\n热油下蛋液炒至凝固盛出\n番茄切块下锅炒出汁\n倒入鸡蛋翻炒，加糖调味\n撒葱花出锅',
      ingredients: [
        { name: '番茄', amount: '2 个' }, { name: '鸡蛋', amount: '3 个' },
        { name: '葱花', amount: '适量' }, { name: '盐', amount: '适量' }, { name: '糖', amount: '1 勺' },
      ],
    },
    {
      name: '红烧排骨', category: '家常菜', cover_emoji: '🍖', minutes: 50, difficulty: '中等',
      steps: '排骨冷水下锅焯水去血沫\n热油炒糖色至枣红\n下排骨翻炒上色\n加生抽老抽料酒和热水\n小火炖 40 分钟收汁',
      ingredients: [
        { name: '排骨', amount: '500 克' }, { name: '冰糖', amount: '20 克' },
        { name: '生抽', amount: '2 勺' }, { name: '老抽', amount: '1 勺' }, { name: '料酒', amount: '2 勺' },
      ],
    },
    {
      name: '西红柿鸡蛋汤', category: '汤羹', cover_emoji: '🍲', minutes: 20, difficulty: '简单',
      steps: '番茄切块炒出汁\n加水煮沸\n淋入蛋液成蛋花\n勾薄芡，加盐和香油\n撒葱花出锅',
      ingredients: [
        { name: '番茄', amount: '2 个' }, { name: '鸡蛋', amount: '2 个' },
        { name: '淀粉', amount: '1 勺' }, { name: '香油', amount: '几滴' },
      ],
    },
    {
      name: '紫菜蛋花汤', category: '汤羹', cover_emoji: '🥣', minutes: 10, difficulty: '简单',
      steps: '紫菜撕碎放碗中\n锅中水烧开\n淋入蛋液\n加盐和虾皮调味\n冲入紫菜碗中即可',
      ingredients: [
        { name: '紫菜', amount: '1 小把' }, { name: '鸡蛋', amount: '1 个' }, { name: '虾皮', amount: '少许' },
      ],
    },
    {
      name: '提拉米苏', category: '甜点', cover_emoji: '🍰', minutes: 90, difficulty: '困难',
      steps: '蛋黄加糖打发\n加入马斯卡彭奶酪拌匀\n手指饼蘸咖啡酒液铺底\n铺一层奶酪糊\n冷藏 4 小时后撒可可粉',
      ingredients: [
        { name: '马斯卡彭奶酪', amount: '250 克' }, { name: '手指饼干', amount: '12 根' },
        { name: '蛋黄', amount: '3 个' }, { name: '浓缩咖啡', amount: '100 毫升' }, { name: '可可粉', amount: '适量' },
      ],
    },
    {
      name: '皮蛋瘦肉粥', category: '早餐', cover_emoji: '🥣', minutes: 60, difficulty: '中等',
      steps: '大米淘洗后浸泡30分钟\n瘦肉切丝腌制\n大米加水熬成粥底\n下皮蛋丁和肉丝\n煮至软烂，加盐和葱花',
      ingredients: [
        { name: '大米', amount: '1 杯' }, { name: '皮蛋', amount: '2 个' },
        { name: '瘦肉', amount: '100 克' }, { name: '姜丝', amount: '少许' },
      ],
    },
    {
      name: '蒜蓉西兰花', category: '快手菜', cover_emoji: '🥦', minutes: 12, difficulty: '简单',
      steps: '西兰花掰小朵焯水\n热油爆香蒜末\n下西兰花快速翻炒\n加盐和少许蚝油\n翻匀出锅',
      ingredients: [
        { name: '西兰花', amount: '1 棵' }, { name: '蒜', amount: '4 瓣' }, { name: '蚝油', amount: '1 勺' },
      ],
    },
  ];

  // 主表与食材表分别插入，保持一对多关系
  const insertRecipe = db.prepare(
    `INSERT INTO recipes (name, category, cover_emoji, minutes, difficulty, steps)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const insertIng = db.prepare(
    `INSERT INTO ingredients (recipe_id, name, amount) VALUES (?, ?, ?)`
  );

  for (const r of samples) {
    const info = insertRecipe.run(r.name, r.category, r.cover_emoji, r.minutes, r.difficulty, r.steps);
    const rid = info.lastInsertRowid;
    for (const ing of r.ingredients) {
      insertIng.run(rid, ing.name, ing.amount);
    }
  }
}

/**
 * 查询菜谱列表，支持按菜名模糊搜索（q）与按分类过滤（category）。
 * 列表页不返回食材明细，保持轻量。
 */
export function listRecipes({ q = '', category = '', onlyFav = false } = {}) {
  const where = [];
  const params = [];
  if (q) { where.push('name LIKE ?'); params.push(`%${q}%`); }
  if (category) { where.push('category = ?'); params.push(category); }
  if (onlyFav) { where.push('is_fav = 1'); }

  const sql =
    'SELECT id, name, category, cover_emoji, minutes, difficulty, is_fav FROM recipes' +
    (where.length ? ' WHERE ' + where.join(' AND ') : '') +
    ' ORDER BY created_at DESC, id DESC';

  return db.prepare(sql).all(...params);
}

/**
 * 查询单条菜谱详情，组合其食材清单（多次查询拼装一对多关系）。
 * 返回 null 表示不存在。
 */
export function getRecipe(id) {
  const recipe = db.prepare('SELECT * FROM recipes WHERE id = ?').get(id);
  if (!recipe) return null;
  // 关联查询该菜谱的所有食材
  recipe.ingredients = db
    .prepare('SELECT id, name, amount FROM ingredients WHERE recipe_id = ? ORDER BY id')
    .all(id);
  return recipe;
}

/**
 * 新增菜谱：先写主表拿到自增 id，再批量写入食材表。
 * @returns 新菜谱的完整详情对象
 */
export function createRecipe(data) {
  const {
    name, category, cover_emoji = '🍽️', minutes = 0,
    difficulty = '简单', steps = '', ingredients = [],
  } = data;

  const info = db
    .prepare(
      `INSERT INTO recipes (name, category, cover_emoji, minutes, difficulty, steps)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(name, category, cover_emoji, Number(minutes) || 0, difficulty, steps);

  const rid = info.lastInsertRowid;
  const insertIng = db.prepare(
    'INSERT INTO ingredients (recipe_id, name, amount) VALUES (?, ?, ?)'
  );
  for (const ing of ingredients) {
    if (ing && ing.name) insertIng.run(rid, ing.name, ing.amount || '');
  }
  return getRecipe(rid);
}

/**
 * 切换收藏状态（is_fav 在 0/1 间翻转），返回切换后的状态。
 */
export function toggleFav(id) {
  const row = db.prepare('SELECT is_fav FROM recipes WHERE id = ?').get(id);
  if (!row) return null;
  const next = row.is_fav ? 0 : 1;
  db.prepare('UPDATE recipes SET is_fav = ? WHERE id = ?').run(next, id);
  return next;
}

/**
 * 删除菜谱（食材表通过外键 ON DELETE CASCADE 自动清理）。
 */
export function deleteRecipe(id) {
  const info = db.prepare('DELETE FROM recipes WHERE id = ?').run(id);
  return info.changes > 0;
}
