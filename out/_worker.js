// Cloudflare Pages Worker：静态资源 + /api 接口 + D1 存储
const JSON_H = { 'content-type': 'application/json; charset=utf-8' };
const enc = new TextEncoder();

function json(data, status = 200, extra = {}) { return new Response(JSON.stringify(data), { status, headers: { ...JSON_H, ...extra } }); }
function fail(message, status = 400) { return json({ error: message }, status); }
function rid(prefix) { return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; }
function bytesToHex(buf) { return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
function hexToBytes(hex) { const a = new Uint8Array(hex.length / 2); for (let i = 0; i < a.length; i++) a[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16); return a; }
function b64url(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function unb64url(s) { return decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))); }

function seedBase() {
  return {
    settings: {
      cutoff: '11:30', pickup: '12:10',
      pickupPoints: ['东门', '西门', '教学楼大厅', '宿舍楼下'],
      announcement: '今日 11:30 截单，12:10 东门取货。下单后凭订单号向团长付款。',
      paused: false, qrUrl: '', qrFileId: '', deliveryFee: 2,
      riderQuestions: ['你是否能保证按时送到？', '你熟悉的楼栋/班级是？'],
      pickupTimes: [
        { label: '早餐', time: '07:00' },
        { label: '午餐', time: '12:10' },
        { label: '晚餐', time: '18:00' },
        { label: '宵夜', time: '21:30' },
      ],
      categories: ['早餐', '午餐', '晚餐', '学习用具', '商品'],
    },
    merchants: [
      {"id": "m-1", "name": "呆牛牛·厚切炒酸奶", "emoji": "🍧", "desc": "纯手工、0添加；炒酸奶可双拼/三拼，分中份/大份/超大份；另售酸奶泥泥。", "active": true, "sort": 1},
      {"id": "m-2", "name": "冷萃酸奶罐罐", "emoji": "🥛", "desc": "分100g、150g两种规格。", "active": true, "sort": 2},
      {"id": "m-3", "name": "馄饨", "emoji": "🥟", "desc": "", "active": true, "sort": 3},
      {"id": "m-4", "name": "梅干菜扣肉饼", "emoji": "🫓", "desc": "4元1个。", "active": true, "sort": 4},
      {"id": "m-5", "name": "刁四麻辣烫•麻辣香锅", "emoji": "🍲", "desc": "汤底四选一（鲜汤味/鲜辣味/番茄味/麻辣味），汤底不另计价；除标注外套餐价格待补。", "active": true, "sort": 5},
      {"id": "m-6", "name": "麦饱饱·三明治", "emoji": "🥪", "desc": "新鲜食材当天制作，拒不隔夜。", "active": true, "sort": 6},
      {"id": "m-7", "name": "乔乔一团麻糍", "emoji": "🍡", "desc": "冻啃麻糍系列可免费加一份芋泥/血糯米；布蕾口味任选（焦糖、椰子、芒果、抹茶、生巧薄荷、伯爵红茶）；免费外皮裹粉：黄油薄脆、草莓薄脆、巧克力薄脆、奥利奥、肉松、豆乳、椰蓉。", "active": true, "sort": 7},
      {"id": "m-8", "name": "芝士焗饭·今日饭搭子", "emoji": "🍚", "desc": "打包费1元；周边学校免费配送（详情请问老板）；免费加酱：沙拉、番茄、甜辣。", "active": true, "sort": 8},
      {"id": "m-9", "name": "甜氧奶茶", "emoji": "🧋", "desc": "", "active": true, "sort": 9},
    ],
    products: [
      {"id": "p-1", "name": "多肉葡萄（中份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "多肉葡萄（中份）", "stock": 50, "active": true, "sort": 1, "emoji": "🍧"},
      {"id": "p-2", "name": "多肉葡萄（大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "多肉葡萄（大份）", "stock": 50, "active": true, "sort": 2, "emoji": "🍧"},
      {"id": "p-3", "name": "多肉葡萄（超大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 25.0, "spec": "多肉葡萄（超大份）", "stock": 50, "active": true, "sort": 3, "emoji": "🍧"},
      {"id": "p-4", "name": "茉香青提（中份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "茉香青提（中份）", "stock": 50, "active": true, "sort": 4, "emoji": "🍧"},
      {"id": "p-5", "name": "茉香青提（大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "茉香青提（大份）", "stock": 50, "active": true, "sort": 5, "emoji": "🍧"},
      {"id": "p-6", "name": "茉香青提（超大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 25.0, "spec": "茉香青提（超大份）", "stock": 50, "active": true, "sort": 6, "emoji": "🍧"},
      {"id": "p-7", "name": "杨枝甘露（中份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "杨枝甘露（中份）", "stock": 50, "active": true, "sort": 7, "emoji": "🍧"},
      {"id": "p-8", "name": "杨枝甘露（大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "杨枝甘露（大份）", "stock": 50, "active": true, "sort": 8, "emoji": "🍧"},
      {"id": "p-9", "name": "杨枝甘露（超大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 25.0, "spec": "杨枝甘露（超大份）", "stock": 50, "active": true, "sort": 9, "emoji": "🍧"},
      {"id": "p-10", "name": "玲珑蜜瓜（中份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "玲珑蜜瓜（中份）", "stock": 50, "active": true, "sort": 10, "emoji": "🍧"},
      {"id": "p-11", "name": "玲珑蜜瓜（大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "玲珑蜜瓜（大份）", "stock": 50, "active": true, "sort": 11, "emoji": "🍧"},
      {"id": "p-12", "name": "玲珑蜜瓜（超大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 25.0, "spec": "玲珑蜜瓜（超大份）", "stock": 50, "active": true, "sort": 12, "emoji": "🍧"},
      {"id": "p-13", "name": "生椰西瓜（中份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "生椰西瓜（中份）", "stock": 50, "active": true, "sort": 13, "emoji": "🍧"},
      {"id": "p-14", "name": "生椰西瓜（大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "生椰西瓜（大份）", "stock": 50, "active": true, "sort": 14, "emoji": "🍧"},
      {"id": "p-15", "name": "生椰西瓜（超大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 25.0, "spec": "生椰西瓜（超大份）", "stock": 50, "active": true, "sort": 15, "emoji": "🍧"},
      {"id": "p-16", "name": "凤梨百香果（中份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "凤梨百香果（中份）", "stock": 50, "active": true, "sort": 16, "emoji": "🍧"},
      {"id": "p-17", "name": "凤梨百香果（大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "凤梨百香果（大份）", "stock": 50, "active": true, "sort": 17, "emoji": "🍧"},
      {"id": "p-18", "name": "凤梨百香果（超大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 25.0, "spec": "凤梨百香果（超大份）", "stock": 50, "active": true, "sort": 18, "emoji": "🍧"},
      {"id": "p-19", "name": "蓝莓浆果（中份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "蓝莓浆果（中份）", "stock": 50, "active": true, "sort": 19, "emoji": "🍧"},
      {"id": "p-20", "name": "蓝莓浆果（大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "蓝莓浆果（大份）", "stock": 50, "active": true, "sort": 20, "emoji": "🍧"},
      {"id": "p-21", "name": "蓝莓浆果（超大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 25.0, "spec": "蓝莓浆果（超大份）", "stock": 50, "active": true, "sort": 21, "emoji": "🍧"},
      {"id": "p-22", "name": "酷黑桑葚（中份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "酷黑桑葚（中份）", "stock": 50, "active": true, "sort": 22, "emoji": "🍧"},
      {"id": "p-23", "name": "酷黑桑葚（大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "酷黑桑葚（大份）", "stock": 50, "active": true, "sort": 23, "emoji": "🍧"},
      {"id": "p-24", "name": "酷黑桑葚（超大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 25.0, "spec": "酷黑桑葚（超大份）", "stock": 50, "active": true, "sort": 24, "emoji": "🍧"},
      {"id": "p-25", "name": "椰香芒芒（中份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "椰香芒芒（中份）", "stock": 50, "active": true, "sort": 25, "emoji": "🍧"},
      {"id": "p-26", "name": "椰香芒芒（大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "椰香芒芒（大份）", "stock": 50, "active": true, "sort": 26, "emoji": "🍧"},
      {"id": "p-27", "name": "椰香芒芒（超大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 25.0, "spec": "椰香芒芒（超大份）", "stock": 50, "active": true, "sort": 27, "emoji": "🍧"},
      {"id": "p-28", "name": "蜜桃啵啵（中份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "蜜桃啵啵（中份）", "stock": 50, "active": true, "sort": 28, "emoji": "🍧"},
      {"id": "p-29", "name": "蜜桃啵啵（大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "蜜桃啵啵（大份）", "stock": 50, "active": true, "sort": 29, "emoji": "🍧"},
      {"id": "p-30", "name": "蜜桃啵啵（超大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 25.0, "spec": "蜜桃啵啵（超大份）", "stock": 50, "active": true, "sort": 30, "emoji": "🍧"},
      {"id": "p-31", "name": "荔枝白富美（中份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "荔枝白富美（中份）", "stock": 50, "active": true, "sort": 31, "emoji": "🍧"},
      {"id": "p-32", "name": "荔枝白富美（大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "荔枝白富美（大份）", "stock": 50, "active": true, "sort": 32, "emoji": "🍧"},
      {"id": "p-33", "name": "荔枝白富美（超大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 25.0, "spec": "荔枝白富美（超大份）", "stock": 50, "active": true, "sort": 33, "emoji": "🍧"},
      {"id": "p-34", "name": "脏脏椰子灰（中份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "脏脏椰子灰（中份）", "stock": 50, "active": true, "sort": 34, "emoji": "🍧"},
      {"id": "p-35", "name": "脏脏椰子灰（大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "脏脏椰子灰（大份）", "stock": 50, "active": true, "sort": 35, "emoji": "🍧"},
      {"id": "p-36", "name": "脏脏椰子灰（超大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 25.0, "spec": "脏脏椰子灰（超大份）", "stock": 50, "active": true, "sort": 36, "emoji": "🍧"},
      {"id": "p-37", "name": "海盐芝士血糯米（中份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "海盐芝士血糯米（中份）", "stock": 50, "active": true, "sort": 37, "emoji": "🍧"},
      {"id": "p-38", "name": "海盐芝士血糯米（大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "海盐芝士血糯米（大份）", "stock": 50, "active": true, "sort": 38, "emoji": "🍧"},
      {"id": "p-39", "name": "海盐芝士血糯米（超大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 25.0, "spec": "海盐芝士血糯米（超大份）", "stock": 50, "active": true, "sort": 39, "emoji": "🍧"},
      {"id": "p-40", "name": "奥利奥风暴（中份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "奥利奥风暴（中份）", "stock": 50, "active": true, "sort": 40, "emoji": "🍧"},
      {"id": "p-41", "name": "奥利奥风暴（大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "奥利奥风暴（大份）", "stock": 50, "active": true, "sort": 41, "emoji": "🍧"},
      {"id": "p-42", "name": "奥利奥风暴（超大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 25.0, "spec": "奥利奥风暴（超大份）", "stock": 50, "active": true, "sort": 42, "emoji": "🍧"},
      {"id": "p-43", "name": "抹茶奥利奥（中份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "抹茶奥利奥（中份）", "stock": 50, "active": true, "sort": 43, "emoji": "🍧"},
      {"id": "p-44", "name": "抹茶奥利奥（大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "抹茶奥利奥（大份）", "stock": 50, "active": true, "sort": 44, "emoji": "🍧"},
      {"id": "p-45", "name": "抹茶奥利奥（超大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 25.0, "spec": "抹茶奥利奥（超大份）", "stock": 50, "active": true, "sort": 45, "emoji": "🍧"},
      {"id": "p-46", "name": "奶茶三兄弟（中份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "奶茶三兄弟（中份）", "stock": 50, "active": true, "sort": 46, "emoji": "🍧"},
      {"id": "p-47", "name": "奶茶三兄弟（大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "奶茶三兄弟（大份）", "stock": 50, "active": true, "sort": 47, "emoji": "🍧"},
      {"id": "p-48", "name": "奶茶三兄弟（超大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 25.0, "spec": "奶茶三兄弟（超大份）", "stock": 50, "active": true, "sort": 48, "emoji": "🍧"},
      {"id": "p-49", "name": "黑天鹅巧克力（中份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "黑天鹅巧克力（中份）", "stock": 50, "active": true, "sort": 49, "emoji": "🍧"},
      {"id": "p-50", "name": "黑天鹅巧克力（大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "黑天鹅巧克力（大份）", "stock": 50, "active": true, "sort": 50, "emoji": "🍧"},
      {"id": "p-51", "name": "黑天鹅巧克力（超大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 25.0, "spec": "黑天鹅巧克力（超大份）", "stock": 50, "active": true, "sort": 51, "emoji": "🍧"},
      {"id": "p-52", "name": "芋泥大满贯（中份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "芋泥大满贯（中份）", "stock": 50, "active": true, "sort": 52, "emoji": "🍧"},
      {"id": "p-53", "name": "芋泥大满贯（大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "芋泥大满贯（大份）", "stock": 50, "active": true, "sort": 53, "emoji": "🍧"},
      {"id": "p-54", "name": "芋泥大满贯（超大份）", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 25.0, "spec": "芋泥大满贯（超大份）", "stock": 50, "active": true, "sort": 54, "emoji": "🍧"},
      {"id": "p-55", "name": "金桔菠萝泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "金桔菠萝泥", "stock": 50, "active": true, "sort": 55, "emoji": "🍧"},
      {"id": "p-56", "name": "大颗蓝莓泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 18.0, "spec": "大颗蓝莓泥", "stock": 50, "active": true, "sort": 56, "emoji": "🍧"},
      {"id": "p-57", "name": "杨枝甘露泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "杨枝甘露泥", "stock": 50, "active": true, "sort": 57, "emoji": "🍧"},
      {"id": "p-58", "name": "草莓甜心泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "草莓甜心泥", "stock": 50, "active": true, "sort": 58, "emoji": "🍧"},
      {"id": "p-59", "name": "酷黑桑葚泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "酷黑桑葚泥", "stock": 50, "active": true, "sort": 59, "emoji": "🍧"},
      {"id": "p-60", "name": "老盐话梅泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "老盐话梅泥", "stock": 50, "active": true, "sort": 60, "emoji": "🍧"},
      {"id": "p-61", "name": "海盐奥利奥泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 18.0, "spec": "海盐奥利奥泥", "stock": 50, "active": true, "sort": 61, "emoji": "🍧"},
      {"id": "p-62", "name": "抹茶奥利奥泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "抹茶奥利奥泥", "stock": 50, "active": true, "sort": 62, "emoji": "🍧"},
      {"id": "p-63", "name": "红心芭乐泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "红心芭乐泥", "stock": 50, "active": true, "sort": 63, "emoji": "🍧"},
      {"id": "p-64", "name": "黑巧脆脆泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 18.0, "spec": "黑巧脆脆泥", "stock": 50, "active": true, "sort": 64, "emoji": "🍧"},
      {"id": "p-65", "name": "牛油果泥泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "牛油果泥泥", "stock": 50, "active": true, "sort": 65, "emoji": "🍧"},
      {"id": "p-66", "name": "杨梅多肉泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 18.0, "spec": "杨梅多肉泥", "stock": 50, "active": true, "sort": 66, "emoji": "🍧"},
      {"id": "p-67", "name": "鲜牛奶", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 3.5, "spec": "鲜牛奶", "stock": 50, "active": true, "sort": 67, "emoji": "🍧"},
      {"id": "p-68", "name": "经典原味-100g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.9, "spec": "经典原味-100g", "stock": 50, "active": true, "sort": 68, "emoji": "🥛"},
      {"id": "p-69", "name": "经典原味-150g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.9, "spec": "经典原味-150g", "stock": 50, "active": true, "sort": 69, "emoji": "🥛"},
      {"id": "p-70", "name": "蓝莓-100g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.9, "spec": "蓝莓-100g", "stock": 50, "active": true, "sort": 70, "emoji": "🥛"},
      {"id": "p-71", "name": "蓝莓-150g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.9, "spec": "蓝莓-150g", "stock": 50, "active": true, "sort": 71, "emoji": "🥛"},
      {"id": "p-72", "name": "树莓桑葚-100g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.9, "spec": "树莓桑葚-100g", "stock": 50, "active": true, "sort": 72, "emoji": "🥛"},
      {"id": "p-73", "name": "树莓桑葚-150g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.9, "spec": "树莓桑葚-150g", "stock": 50, "active": true, "sort": 73, "emoji": "🥛"},
      {"id": "p-74", "name": "红心芭乐-100g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.9, "spec": "红心芭乐-100g", "stock": 50, "active": true, "sort": 74, "emoji": "🥛"},
      {"id": "p-75", "name": "红心芭乐-150g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.9, "spec": "红心芭乐-150g", "stock": 50, "active": true, "sort": 75, "emoji": "🥛"},
      {"id": "p-76", "name": "薄荷黑巧-100g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.9, "spec": "薄荷黑巧-100g", "stock": 50, "active": true, "sort": 76, "emoji": "🥛"},
      {"id": "p-77", "name": "薄荷黑巧-150g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.9, "spec": "薄荷黑巧-150g", "stock": 50, "active": true, "sort": 77, "emoji": "🥛"},
      {"id": "p-78", "name": "杨枝甘露-100g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.9, "spec": "杨枝甘露-100g", "stock": 50, "active": true, "sort": 78, "emoji": "🥛"},
      {"id": "p-79", "name": "杨枝甘露-150g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.9, "spec": "杨枝甘露-150g", "stock": 50, "active": true, "sort": 79, "emoji": "🥛"},
      {"id": "p-80", "name": "藻蓝椰香-100g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.9, "spec": "藻蓝椰香-100g", "stock": 50, "active": true, "sort": 80, "emoji": "🥛"},
      {"id": "p-81", "name": "藻蓝椰香-150g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.9, "spec": "藻蓝椰香-150g", "stock": 50, "active": true, "sort": 81, "emoji": "🥛"},
      {"id": "p-82", "name": "藻蓝蛋白-100g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.9, "spec": "藻蓝蛋白-100g", "stock": 50, "active": true, "sort": 82, "emoji": "🥛"},
      {"id": "p-83", "name": "藻蓝蛋白-150g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.9, "spec": "藻蓝蛋白-150g", "stock": 50, "active": true, "sort": 83, "emoji": "🥛"},
      {"id": "p-84", "name": "奥利奥-100g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.9, "spec": "奥利奥-100g", "stock": 50, "active": true, "sort": 84, "emoji": "🥛"},
      {"id": "p-85", "name": "奥利奥-150g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.9, "spec": "奥利奥-150g", "stock": 50, "active": true, "sort": 85, "emoji": "🥛"},
      {"id": "p-86", "name": "抹茶奥利奥-100g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.9, "spec": "抹茶奥利奥-100g", "stock": 50, "active": true, "sort": 86, "emoji": "🥛"},
      {"id": "p-87", "name": "抹茶奥利奥-150g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.9, "spec": "抹茶奥利奥-150g", "stock": 50, "active": true, "sort": 87, "emoji": "🥛"},
      {"id": "p-88", "name": "抹茶-100g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.9, "spec": "抹茶-100g", "stock": 50, "active": true, "sort": 88, "emoji": "🥛"},
      {"id": "p-89", "name": "抹茶-150g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.9, "spec": "抹茶-150g", "stock": 50, "active": true, "sort": 89, "emoji": "🥛"},
      {"id": "p-90", "name": "草莓-100g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.9, "spec": "草莓-100g", "stock": 50, "active": true, "sort": 90, "emoji": "🥛"},
      {"id": "p-91", "name": "草莓-150g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.9, "spec": "草莓-150g", "stock": 50, "active": true, "sort": 91, "emoji": "🥛"},
      {"id": "p-92", "name": "香芋-100g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.9, "spec": "香芋-100g", "stock": 50, "active": true, "sort": 92, "emoji": "🥛"},
      {"id": "p-93", "name": "香芋-150g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.9, "spec": "香芋-150g", "stock": 50, "active": true, "sort": 93, "emoji": "🥛"},
      {"id": "p-94", "name": "葡萄-100g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.9, "spec": "葡萄-100g", "stock": 50, "active": true, "sort": 94, "emoji": "🥛"},
      {"id": "p-95", "name": "葡萄-150g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.9, "spec": "葡萄-150g", "stock": 50, "active": true, "sort": 95, "emoji": "🥛"},
      {"id": "p-96", "name": "芒果-100g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.9, "spec": "芒果-100g", "stock": 50, "active": true, "sort": 96, "emoji": "🥛"},
      {"id": "p-97", "name": "芒果-150g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.9, "spec": "芒果-150g", "stock": 50, "active": true, "sort": 97, "emoji": "🥛"},
      {"id": "p-98", "name": "百香果-100g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.9, "spec": "百香果-100g", "stock": 50, "active": true, "sort": 98, "emoji": "🥛"},
      {"id": "p-99", "name": "百香果-150g", "category": "冷萃酸奶罐罐", "merchantId": "m-2", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.9, "spec": "百香果-150g", "stock": 50, "active": true, "sort": 99, "emoji": "🥛"},
      {"id": "p-100", "name": "鲜肉馄饨", "category": "馄饨", "merchantId": "m-3", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "鲜肉馄饨", "stock": 50, "active": true, "sort": 100, "emoji": "🥟"},
      {"id": "p-101", "name": "玉米鲜肉", "category": "馄饨", "merchantId": "m-3", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "玉米鲜肉", "stock": 50, "active": true, "sort": 101, "emoji": "🥟"},
      {"id": "p-102", "name": "皮蛋鲜肉", "category": "馄饨", "merchantId": "m-3", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 13.0, "spec": "皮蛋鲜肉", "stock": 50, "active": true, "sort": 102, "emoji": "🥟"},
      {"id": "p-103", "name": "蛋黄鲜肉", "category": "馄饨", "merchantId": "m-3", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "蛋黄鲜肉", "stock": 50, "active": true, "sort": 103, "emoji": "🥟"},
      {"id": "p-104", "name": "虾仁鲜肉", "category": "馄饨", "merchantId": "m-3", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 18.0, "spec": "虾仁鲜肉", "stock": 50, "active": true, "sort": 104, "emoji": "🥟"},
      {"id": "p-105", "name": "梅干菜扣肉饼", "category": "梅干菜扣肉饼", "merchantId": "m-4", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 4.0, "spec": "梅干菜扣肉饼", "stock": 50, "active": true, "sort": 105, "emoji": "🫓"},
      {"id": "p-106", "name": "肠5荤6素（麻辣烫/香锅）", "category": "刁四麻辣烫•麻辣香锅", "merchantId": "m-5", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.5, "spec": "肠5荤6素（麻辣烫/香锅）", "stock": 50, "active": true, "sort": 106, "emoji": "🍲"},
      {"id": "p-107", "name": "鸡柳6荤6素（麻辣烫/香锅）", "category": "刁四麻辣烫•麻辣香锅", "merchantId": "m-5", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.5, "spec": "鸡柳6荤6素（麻辣烫/香锅）", "stock": 50, "active": true, "sort": 107, "emoji": "🍲"},
      {"id": "p-108", "name": "煎蛋6荤6素（麻辣烫/香锅）", "category": "刁四麻辣烫•麻辣香锅", "merchantId": "m-5", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.5, "spec": "煎蛋6荤6素（麻辣烫/香锅）", "stock": 50, "active": true, "sort": 108, "emoji": "🍲"},
      {"id": "p-109", "name": "五花肉6荤6素（麻辣烫/香锅）", "category": "刁四麻辣烫•麻辣香锅", "merchantId": "m-5", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.5, "spec": "五花肉6荤6素（麻辣烫/香锅）", "stock": 50, "active": true, "sort": 109, "emoji": "🍲"},
      {"id": "p-110", "name": "鸡爪6荤6素（麻辣烫/香锅）", "category": "刁四麻辣烫•麻辣香锅", "merchantId": "m-5", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.5, "spec": "鸡爪6荤6素（麻辣烫/香锅）", "stock": 50, "active": true, "sort": 110, "emoji": "🍲"},
      {"id": "p-111", "name": "澄心煎蛋香锅拌饭", "category": "刁四麻辣烫•麻辣香锅", "merchantId": "m-5", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.5, "spec": "澄心煎蛋香锅拌饭", "stock": 50, "active": true, "sort": 111, "emoji": "🍲"},
      {"id": "p-112", "name": "焦香鸡排香锅拌饭", "category": "刁四麻辣烫•麻辣香锅", "merchantId": "m-5", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.5, "spec": "焦香鸡排香锅拌饭", "stock": 50, "active": true, "sort": 112, "emoji": "🍲"},
      {"id": "p-113", "name": "炙香奥尔良鸡条香锅拌饭", "category": "刁四麻辣烫•麻辣香锅", "merchantId": "m-5", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.5, "spec": "炙香奥尔良鸡条香锅拌饭", "stock": 50, "active": true, "sort": 113, "emoji": "🍲"},
      {"id": "p-114", "name": "多加面", "category": "刁四麻辣烫•麻辣香锅", "merchantId": "m-5", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 1.0, "spec": "多加面", "stock": 50, "active": true, "sort": 114, "emoji": "🍲"},
      {"id": "p-115", "name": "多加米", "category": "刁四麻辣烫•麻辣香锅", "merchantId": "m-5", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 2.0, "spec": "多加米", "stock": 50, "active": true, "sort": 115, "emoji": "🍲"},
      {"id": "p-116", "name": "奥尔良鸡排三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 8.0, "spec": "奥尔良鸡排三明治", "stock": 50, "active": true, "sort": 116, "emoji": "🥪"},
      {"id": "p-117", "name": "脆皮大鸡排三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 8.0, "spec": "脆皮大鸡排三明治", "stock": 50, "active": true, "sort": 117, "emoji": "🥪"},
      {"id": "p-118", "name": "培根肉松三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 8.0, "spec": "培根肉松三明治", "stock": 50, "active": true, "sort": 118, "emoji": "🥪"},
      {"id": "p-119", "name": "烤肠肉松三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 8.0, "spec": "烤肠肉松三明治", "stock": 50, "active": true, "sort": 119, "emoji": "🥪"},
      {"id": "p-120", "name": "土豆泥烤肠三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 9.0, "spec": "土豆泥烤肠三明治", "stock": 50, "active": true, "sort": 120, "emoji": "🥪"},
      {"id": "p-121", "name": "贝贝南瓜三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 9.0, "spec": "贝贝南瓜三明治", "stock": 50, "active": true, "sort": 121, "emoji": "🥪"},
      {"id": "p-122", "name": "蜜薯鸡排三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 9.0, "spec": "蜜薯鸡排三明治", "stock": 50, "active": true, "sort": 122, "emoji": "🥪"},
      {"id": "p-123", "name": "紫薯鸡排三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 9.0, "spec": "紫薯鸡排三明治", "stock": 50, "active": true, "sort": 123, "emoji": "🥪"},
      {"id": "p-124", "name": "无骨鸡柳三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 9.0, "spec": "无骨鸡柳三明治", "stock": 50, "active": true, "sort": 124, "emoji": "🥪"},
      {"id": "p-125", "name": "火鸡面三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 9.0, "spec": "火鸡面三明治", "stock": 50, "active": true, "sort": 125, "emoji": "🥪"},
      {"id": "p-126", "name": "低脂蔬菜三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "低脂蔬菜三明治", "stock": 50, "active": true, "sort": 126, "emoji": "🥪"},
      {"id": "p-127", "name": "低脂豆皮三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "低脂豆皮三明治", "stock": 50, "active": true, "sort": 127, "emoji": "🥪"},
      {"id": "p-128", "name": "草莓啵啵冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "草莓啵啵冻啃奶酪", "stock": 50, "active": true, "sort": 128, "emoji": "🍡"},
      {"id": "p-129", "name": "茉莉青提冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "茉莉青提冻啃奶酪", "stock": 50, "active": true, "sort": 129, "emoji": "🍡"},
      {"id": "p-130", "name": "杨枝甘露冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "杨枝甘露冻啃奶酪", "stock": 50, "active": true, "sort": 130, "emoji": "🍡"},
      {"id": "p-131", "name": "蓝莓桑葚冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "蓝莓桑葚冻啃奶酪", "stock": 50, "active": true, "sort": 131, "emoji": "🍡"},
      {"id": "p-132", "name": "抹茶水果冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "抹茶水果冻啃奶酪", "stock": 50, "active": true, "sort": 132, "emoji": "🍡"},
      {"id": "p-133", "name": "生巧可可冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "生巧可可冻啃奶酪", "stock": 50, "active": true, "sort": 133, "emoji": "🍡"},
      {"id": "p-134", "name": "四季蜜桃冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "四季蜜桃冻啃奶酪", "stock": 50, "active": true, "sort": 134, "emoji": "🍡"},
      {"id": "p-135", "name": "金枕榴莲冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "金枕榴莲冻啃奶酪", "stock": 50, "active": true, "sort": 135, "emoji": "🍡"},
      {"id": "p-136", "name": "开心果冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 14.0, "spec": "开心果冻啃奶酪", "stock": 50, "active": true, "sort": 136, "emoji": "🍡"},
      {"id": "p-137", "name": "薄荷生巧冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "薄荷生巧冻啃奶酪", "stock": 50, "active": true, "sort": 137, "emoji": "🍡"},
      {"id": "p-138", "name": "伯爵红茶冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 14.0, "spec": "伯爵红茶冻啃奶酪", "stock": 50, "active": true, "sort": 138, "emoji": "🍡"},
      {"id": "p-139", "name": "布蕾冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "布蕾冻啃奶酪", "stock": 50, "active": true, "sort": 139, "emoji": "🍡"},
      {"id": "p-140", "name": "草莓啵啵水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "草莓啵啵水果奶酪", "stock": 50, "active": true, "sort": 140, "emoji": "🍡"},
      {"id": "p-141", "name": "茉莉青提水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "茉莉青提水果奶酪", "stock": 50, "active": true, "sort": 141, "emoji": "🍡"},
      {"id": "p-142", "name": "杨枝甘露水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.0, "spec": "杨枝甘露水果奶酪", "stock": 50, "active": true, "sort": 142, "emoji": "🍡"},
      {"id": "p-143", "name": "蓝莓桑葚水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.0, "spec": "蓝莓桑葚水果奶酪", "stock": 50, "active": true, "sort": 143, "emoji": "🍡"},
      {"id": "p-144", "name": "四季蜜桃水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.0, "spec": "四季蜜桃水果奶酪", "stock": 50, "active": true, "sort": 144, "emoji": "🍡"},
      {"id": "p-145", "name": "金枕榴莲水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "金枕榴莲水果奶酪", "stock": 50, "active": true, "sort": 145, "emoji": "🍡"},
      {"id": "p-146", "name": "抹茶水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "抹茶水果奶酪", "stock": 50, "active": true, "sort": 146, "emoji": "🍡"},
      {"id": "p-147", "name": "生巧可可水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "生巧可可水果奶酪", "stock": 50, "active": true, "sort": 147, "emoji": "🍡"},
      {"id": "p-148", "name": "开心果水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 14.0, "spec": "开心果水果奶酪", "stock": 50, "active": true, "sort": 148, "emoji": "🍡"},
      {"id": "p-149", "name": "薄荷生巧水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 14.0, "spec": "薄荷生巧水果奶酪", "stock": 50, "active": true, "sort": 149, "emoji": "🍡"},
      {"id": "p-150", "name": "伯爵红茶水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 14.0, "spec": "伯爵红茶水果奶酪", "stock": 50, "active": true, "sort": 150, "emoji": "🍡"},
      {"id": "p-151", "name": "奶酪水果布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "奶酪水果布蕾", "stock": 50, "active": true, "sort": 151, "emoji": "🍡"},
      {"id": "p-152", "name": "草莓啵啵奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "草莓啵啵奶酪布蕾", "stock": 50, "active": true, "sort": 152, "emoji": "🍡"},
      {"id": "p-153", "name": "茉莉青提奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "茉莉青提奶酪布蕾", "stock": 50, "active": true, "sort": 153, "emoji": "🍡"},
      {"id": "p-154", "name": "杨枝甘露奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "杨枝甘露奶酪布蕾", "stock": 50, "active": true, "sort": 154, "emoji": "🍡"},
      {"id": "p-155", "name": "蓝莓桑葚奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "蓝莓桑葚奶酪布蕾", "stock": 50, "active": true, "sort": 155, "emoji": "🍡"},
      {"id": "p-156", "name": "四季蜜桃奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "四季蜜桃奶酪布蕾", "stock": 50, "active": true, "sort": 156, "emoji": "🍡"},
      {"id": "p-157", "name": "薄荷生巧奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 14.0, "spec": "薄荷生巧奶酪布蕾", "stock": 50, "active": true, "sort": 157, "emoji": "🍡"},
      {"id": "p-158", "name": "抹茶奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "抹茶奶酪布蕾", "stock": 50, "active": true, "sort": 158, "emoji": "🍡"},
      {"id": "p-159", "name": "生巧可可奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "生巧可可奶酪布蕾", "stock": 50, "active": true, "sort": 159, "emoji": "🍡"},
      {"id": "p-160", "name": "金枕榴莲奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "金枕榴莲奶酪布蕾", "stock": 50, "active": true, "sort": 160, "emoji": "🍡"},
      {"id": "p-161", "name": "伯爵红茶奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 14.0, "spec": "伯爵红茶奶酪布蕾", "stock": 50, "active": true, "sort": 161, "emoji": "🍡"},
      {"id": "p-162", "name": "海南椰椰奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 14.0, "spec": "海南椰椰奶酪布蕾", "stock": 50, "active": true, "sort": 162, "emoji": "🍡"},
      {"id": "p-163", "name": "加料·肉松", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 2.0, "spec": "加料·肉松", "stock": 50, "active": true, "sort": 163, "emoji": "🍡"},
      {"id": "p-164", "name": "加料·雪糯米", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 2.0, "spec": "加料·雪糯米", "stock": 50, "active": true, "sort": 164, "emoji": "🍡"},
      {"id": "p-165", "name": "加料·芋泥", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 2.0, "spec": "加料·芋泥", "stock": 50, "active": true, "sort": 165, "emoji": "🍡"},
      {"id": "p-166", "name": "加料·奥利奥", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 2.0, "spec": "加料·奥利奥", "stock": 50, "active": true, "sort": 166, "emoji": "🍡"},
      {"id": "p-167", "name": "加料·水果", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 2.0, "spec": "加料·水果", "stock": 50, "active": true, "sort": 167, "emoji": "🍡"},
      {"id": "p-168", "name": "加料·布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 3.0, "spec": "加料·布蕾", "stock": 50, "active": true, "sort": 168, "emoji": "🍡"},
      {"id": "p-169", "name": "加料·奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 3.0, "spec": "加料·奶酪", "stock": 50, "active": true, "sort": 169, "emoji": "🍡"},
      {"id": "p-170", "name": "加料·开心果碎", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 3.0, "spec": "加料·开心果碎", "stock": 50, "active": true, "sort": 170, "emoji": "🍡"},
      {"id": "p-171", "name": "芋泥血糯米", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 6.0, "spec": "芋泥血糯米", "stock": 50, "active": true, "sort": 171, "emoji": "🍡"},
      {"id": "p-172", "name": "芋泥奥利奥", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 6.0, "spec": "芋泥奥利奥", "stock": 50, "active": true, "sort": 172, "emoji": "🍡"},
      {"id": "p-173", "name": "血糯米奥利奥", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 6.0, "spec": "血糯米奥利奥", "stock": 50, "active": true, "sort": 173, "emoji": "🍡"},
      {"id": "p-174", "name": "血糯米水果", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 6.0, "spec": "血糯米水果", "stock": 50, "active": true, "sort": 174, "emoji": "🍡"},
      {"id": "p-175", "name": "血糯米布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 6.0, "spec": "血糯米布蕾", "stock": 50, "active": true, "sort": 175, "emoji": "🍡"},
      {"id": "p-176", "name": "血糯米奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 8.0, "spec": "血糯米奶酪", "stock": 50, "active": true, "sort": 176, "emoji": "🍡"},
      {"id": "p-177", "name": "芋泥肉松", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 6.0, "spec": "芋泥肉松", "stock": 50, "active": true, "sort": 177, "emoji": "🍡"},
      {"id": "p-178", "name": "血糯米肉松", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 6.0, "spec": "血糯米肉松", "stock": 50, "active": true, "sort": 178, "emoji": "🍡"},
      {"id": "p-179", "name": "芋泥水果", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 6.0, "spec": "芋泥水果", "stock": 50, "active": true, "sort": 179, "emoji": "🍡"},
      {"id": "p-180", "name": "芋泥布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 8.0, "spec": "芋泥布蕾", "stock": 50, "active": true, "sort": 180, "emoji": "🍡"},
      {"id": "p-181", "name": "芋泥奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 8.0, "spec": "芋泥奶酪", "stock": 50, "active": true, "sort": 181, "emoji": "🍡"},
      {"id": "p-182", "name": "芋泥血糯米肉松", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 8.0, "spec": "芋泥血糯米肉松", "stock": 50, "active": true, "sort": 182, "emoji": "🍡"},
      {"id": "p-183", "name": "芋泥血糯米奥利奥", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 8.0, "spec": "芋泥血糯米奥利奥", "stock": 50, "active": true, "sort": 183, "emoji": "🍡"},
      {"id": "p-184", "name": "芋泥肉松奥利奥", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 8.0, "spec": "芋泥肉松奥利奥", "stock": 50, "active": true, "sort": 184, "emoji": "🍡"},
      {"id": "p-185", "name": "血糯米肉松奥利奥", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 8.0, "spec": "血糯米肉松奥利奥", "stock": 50, "active": true, "sort": 185, "emoji": "🍡"},
      {"id": "p-186", "name": "芋泥血糯米水果", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 8.0, "spec": "芋泥血糯米水果", "stock": 50, "active": true, "sort": 186, "emoji": "🍡"},
      {"id": "p-187", "name": "芋泥血糯米布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "芋泥血糯米布蕾", "stock": 50, "active": true, "sort": 187, "emoji": "🍡"},
      {"id": "p-188", "name": "芋泥血糯米奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "芋泥血糯米奶酪", "stock": 50, "active": true, "sort": 188, "emoji": "🍡"},
      {"id": "p-189", "name": "芋泥血糯米肉松奥利奥", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "芋泥血糯米肉松奥利奥", "stock": 50, "active": true, "sort": 189, "emoji": "🍡"},
      {"id": "p-190", "name": "芋泥血糯米肉松奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "芋泥血糯米肉松奶酪", "stock": 50, "active": true, "sort": 190, "emoji": "🍡"},
      {"id": "p-191", "name": "芋泥血糯米奥利奥奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "芋泥血糯米奥利奥奶酪", "stock": 50, "active": true, "sort": 191, "emoji": "🍡"},
      {"id": "p-192", "name": "芋泥血糯米肉松布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "芋泥血糯米肉松布蕾", "stock": 50, "active": true, "sort": 192, "emoji": "🍡"},
      {"id": "p-193", "name": "芋泥血糯米奥利奥布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "芋泥血糯米奥利奥布蕾", "stock": 50, "active": true, "sort": 193, "emoji": "🍡"},
      {"id": "p-194", "name": "芋泥血糯米肉松布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "芋泥血糯米肉松布蕾", "stock": 50, "active": true, "sort": 194, "emoji": "🍡"},
      {"id": "p-195", "name": "芋泥+血糯米+任选一种奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 14.0, "spec": "芋泥+血糯米+任选一种奶酪", "stock": 50, "active": true, "sort": 195, "emoji": "🍡"},
      {"id": "p-196", "name": "芋泥+血糯米+任选两种奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.0, "spec": "芋泥+血糯米+任选两种奶酪", "stock": 50, "active": true, "sort": 196, "emoji": "🍡"},
      {"id": "p-197", "name": "芋泥+血糯米+任选三种奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 18.0, "spec": "芋泥+血糯米+任选三种奶酪", "stock": 50, "active": true, "sort": 197, "emoji": "🍡"},
      {"id": "p-198", "name": "奥尔良烤肉芝士焗饭（小份）", "category": "焗饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 13.0, "spec": "奥尔良烤肉芝士焗饭（小份）", "stock": 50, "active": true, "sort": 198, "emoji": "🍚"},
      {"id": "p-199", "name": "奥尔良烤肉芝士焗饭（大份）", "category": "焗饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "奥尔良烤肉芝士焗饭（大份）", "stock": 50, "active": true, "sort": 199, "emoji": "🍚"},
      {"id": "p-200", "name": "脆皮鸡排芝士焗饭（小份）", "category": "焗饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 14.0, "spec": "脆皮鸡排芝士焗饭（小份）", "stock": 50, "active": true, "sort": 200, "emoji": "🍚"},
      {"id": "p-201", "name": "脆皮鸡排芝士焗饭（大份）", "category": "焗饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "脆皮鸡排芝士焗饭（大份）", "stock": 50, "active": true, "sort": 201, "emoji": "🍚"},
      {"id": "p-202", "name": "照烧鸡腿芝士焗饭（小份）", "category": "焗饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "照烧鸡腿芝士焗饭（小份）", "stock": 50, "active": true, "sort": 202, "emoji": "🍚"},
      {"id": "p-203", "name": "照烧鸡腿芝士焗饭（大份）", "category": "焗饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.0, "spec": "照烧鸡腿芝士焗饭（大份）", "stock": 50, "active": true, "sort": 203, "emoji": "🍚"},
      {"id": "p-204", "name": "香煎鸡排芝士焗饭（小份）", "category": "焗饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "香煎鸡排芝士焗饭（小份）", "stock": 50, "active": true, "sort": 204, "emoji": "🍚"},
      {"id": "p-205", "name": "香煎鸡排芝士焗饭（大份）", "category": "焗饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.0, "spec": "香煎鸡排芝士焗饭（大份）", "stock": 50, "active": true, "sort": 205, "emoji": "🍚"},
      {"id": "p-206", "name": "培根火腿芝士焗饭（小份）", "category": "焗饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 14.0, "spec": "培根火腿芝士焗饭（小份）", "stock": 50, "active": true, "sort": 206, "emoji": "🍚"},
      {"id": "p-207", "name": "培根火腿芝士焗饭（大份）", "category": "焗饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 15.0, "spec": "培根火腿芝士焗饭（大份）", "stock": 50, "active": true, "sort": 207, "emoji": "🍚"},
      {"id": "p-208", "name": "黑椒肉肠芝士焗饭（小份）", "category": "焗饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.0, "spec": "黑椒肉肠芝士焗饭（小份）", "stock": 50, "active": true, "sort": 208, "emoji": "🍚"},
      {"id": "p-209", "name": "黑椒肉肠芝士焗饭（大份）", "category": "焗饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 17.0, "spec": "黑椒肉肠芝士焗饭（大份）", "stock": 50, "active": true, "sort": 209, "emoji": "🍚"},
      {"id": "p-210", "name": "小肥羊芝士焗饭（小份）", "category": "焗饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.0, "spec": "小肥羊芝士焗饭（小份）", "stock": 50, "active": true, "sort": 210, "emoji": "🍚"},
      {"id": "p-211", "name": "小肥羊芝士焗饭（大份）", "category": "焗饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 18.0, "spec": "小肥羊芝士焗饭（大份）", "stock": 50, "active": true, "sort": 211, "emoji": "🍚"},
      {"id": "p-212", "name": "虾仁烤肉芝士焗饭（小份）", "category": "焗饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 18.0, "spec": "虾仁烤肉芝士焗饭（小份）", "stock": 50, "active": true, "sort": 212, "emoji": "🍚"},
      {"id": "p-213", "name": "虾仁烤肉芝士焗饭（大份）", "category": "焗饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "虾仁烤肉芝士焗饭（大份）", "stock": 50, "active": true, "sort": 213, "emoji": "🍚"},
      {"id": "p-214", "name": "黑椒牛肉芝士焗饭（小份）", "category": "焗饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 17.0, "spec": "黑椒牛肉芝士焗饭（小份）", "stock": 50, "active": true, "sort": 214, "emoji": "🍚"},
      {"id": "p-215", "name": "黑椒牛肉芝士焗饭（大份）", "category": "焗饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "黑椒牛肉芝士焗饭（大份）", "stock": 50, "active": true, "sort": 215, "emoji": "🍚"},
      {"id": "p-216", "name": "奥尔良烤鸡披萨（6寸）", "category": "披萨系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 18.0, "spec": "奥尔良烤鸡披萨（6寸）", "stock": 50, "active": true, "sort": 216, "emoji": "🍚"},
      {"id": "p-217", "name": "奥尔良烤鸡披萨（9寸）", "category": "披萨系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 23.0, "spec": "奥尔良烤鸡披萨（9寸）", "stock": 50, "active": true, "sort": 217, "emoji": "🍚"},
      {"id": "p-218", "name": "黄金玉米粒披萨（6寸）", "category": "披萨系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 16.0, "spec": "黄金玉米粒披萨（6寸）", "stock": 50, "active": true, "sort": 218, "emoji": "🍚"},
      {"id": "p-219", "name": "黄金玉米粒披萨（9寸）", "category": "披萨系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 20.0, "spec": "黄金玉米粒披萨（9寸）", "stock": 50, "active": true, "sort": 219, "emoji": "🍚"},
      {"id": "p-220", "name": "培根火腿披萨（6寸）", "category": "披萨系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 18.0, "spec": "培根火腿披萨（6寸）", "stock": 50, "active": true, "sort": 220, "emoji": "🍚"},
      {"id": "p-221", "name": "培根火腿披萨（9寸）", "category": "披萨系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 23.0, "spec": "培根火腿披萨（9寸）", "stock": 50, "active": true, "sort": 221, "emoji": "🍚"},
      {"id": "p-222", "name": "法式牛肉披萨（6寸）", "category": "披萨系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 19.0, "spec": "法式牛肉披萨（6寸）", "stock": 50, "active": true, "sort": 222, "emoji": "🍚"},
      {"id": "p-223", "name": "法式牛肉披萨（9寸）", "category": "披萨系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 26.0, "spec": "法式牛肉披萨（9寸）", "stock": 50, "active": true, "sort": 223, "emoji": "🍚"},
      {"id": "p-224", "name": "虾仁烤肉披萨（6寸）", "category": "披萨系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 19.0, "spec": "虾仁烤肉披萨（6寸）", "stock": 50, "active": true, "sort": 224, "emoji": "🍚"},
      {"id": "p-225", "name": "虾仁烤肉披萨（9寸）", "category": "披萨系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 26.0, "spec": "虾仁烤肉披萨（9寸）", "stock": 50, "active": true, "sort": 225, "emoji": "🍚"},
      {"id": "p-226", "name": "烤肉拌饭", "category": "拌饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "烤肉拌饭", "stock": 50, "active": true, "sort": 226, "emoji": "🍚"},
      {"id": "p-227", "name": "烤肉拌饭+煎蛋", "category": "拌饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.0, "spec": "烤肉拌饭+煎蛋", "stock": 50, "active": true, "sort": 227, "emoji": "🍚"},
      {"id": "p-228", "name": "鸡排拌饭", "category": "拌饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.0, "spec": "鸡排拌饭", "stock": 50, "active": true, "sort": 228, "emoji": "🍚"},
      {"id": "p-229", "name": "鸡排拌饭+煎蛋", "category": "拌饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "鸡排拌饭+煎蛋", "stock": 50, "active": true, "sort": 229, "emoji": "🍚"},
      {"id": "p-230", "name": "香煎鸡排拌饭", "category": "拌饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.0, "spec": "香煎鸡排拌饭", "stock": 50, "active": true, "sort": 230, "emoji": "🍚"},
      {"id": "p-231", "name": "香煎鸡排拌饭+煎蛋", "category": "拌饭系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "香煎鸡排拌饭+煎蛋", "stock": 50, "active": true, "sort": 231, "emoji": "🍚"},
      {"id": "p-232", "name": "芝士焗火鸡面（三养）", "category": "塞牙缝系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 13.0, "spec": "芝士焗火鸡面（三养）", "stock": 50, "active": true, "sort": 232, "emoji": "🍚"},
      {"id": "p-233", "name": "芝士焗玉米", "category": "塞牙缝系列", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 11.0, "spec": "芝士焗玉米", "stock": 50, "active": true, "sort": 233, "emoji": "🍚"},
      {"id": "p-234", "name": "煎蛋", "category": "另外加料", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 2.0, "spec": "煎蛋", "stock": 50, "active": true, "sort": 234, "emoji": "🍚"},
      {"id": "p-235", "name": "黑椒肉肠", "category": "另外加料", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 4.0, "spec": "黑椒肉肠", "stock": 50, "active": true, "sort": 235, "emoji": "🍚"},
      {"id": "p-236", "name": "玉米粒", "category": "另外加料", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 2.0, "spec": "玉米粒（2-5元）", "stock": 50, "active": true, "sort": 236, "emoji": "🍚"},
      {"id": "p-237", "name": "芝士（加料）", "category": "另外加料", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 2.0, "spec": "芝士（加料）（2-5元）", "stock": 50, "active": true, "sort": 237, "emoji": "🍚"},
      {"id": "p-238", "name": "烤肉（加料）", "category": "另外加料", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 2.0, "spec": "烤肉（加料）（2-9元）", "stock": 50, "active": true, "sort": 238, "emoji": "🍚"},
      {"id": "p-239", "name": "培根（加料）", "category": "另外加料", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 2.0, "spec": "培根（加料）", "stock": 50, "active": true, "sort": 239, "emoji": "🍚"},
      {"id": "p-240", "name": "烤肠（加料）", "category": "另外加料", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 2.0, "spec": "烤肠（加料）", "stock": 50, "active": true, "sort": 240, "emoji": "🍚"},
      {"id": "p-241", "name": "隆江猪脚饭", "category": "招牌简餐", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "隆江猪脚饭", "stock": 50, "active": true, "sort": 241, "emoji": "🍚"},
      {"id": "p-242", "name": "照烧鸡腿饭", "category": "招牌简餐", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "照烧鸡腿饭", "stock": 50, "active": true, "sort": 242, "emoji": "🍚"},
      {"id": "p-243", "name": "秘制鸡腿饭", "category": "招牌简餐", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "秘制鸡腿饭", "stock": 50, "active": true, "sort": 243, "emoji": "🍚"},
      {"id": "p-244", "name": "鱼香肉丝饭", "category": "招牌简餐", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "鱼香肉丝饭", "stock": 50, "active": true, "sort": 244, "emoji": "🍚"},
      {"id": "p-245", "name": "肉酱米线", "category": "招牌简餐", "merchantId": "m-8", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "肉酱米线", "stock": 50, "active": true, "sort": 245, "emoji": "🍚"},
      {"id": "p-246", "name": "荔枝桃桃（大杯）", "category": "进店必点", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 9.0, "spec": "荔枝桃桃（大杯）", "stock": 50, "active": true, "sort": 246, "emoji": "🧋"},
      {"id": "p-247", "name": "多肉粉荔（大杯）", "category": "进店必点", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "多肉粉荔（大杯）", "stock": 50, "active": true, "sort": 247, "emoji": "🧋"},
      {"id": "p-248", "name": "杨枝甘露（中杯）", "category": "进店必点", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "杨枝甘露（中杯）", "stock": 50, "active": true, "sort": 248, "emoji": "🧋"},
      {"id": "p-249", "name": "草莓椰子糖（中杯）", "category": "进店必点", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "草莓椰子糖（中杯）", "stock": 50, "active": true, "sort": 249, "emoji": "🧋"},
      {"id": "p-250", "name": "芭乐牛乳茶（中杯）", "category": "进店必点", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "芭乐牛乳茶（中杯）", "stock": 50, "active": true, "sort": 250, "emoji": "🧋"},
      {"id": "p-251", "name": "多肉粉荔", "category": "招牌推荐", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "多肉粉荔", "stock": 50, "active": true, "sort": 251, "emoji": "🧋"},
      {"id": "p-252", "name": "海盐荔枝冰奶", "category": "招牌推荐", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "海盐荔枝冰奶", "stock": 50, "active": true, "sort": 252, "emoji": "🧋"},
      {"id": "p-253", "name": "仲夏夜薄荷", "category": "招牌推荐", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 9.0, "spec": "仲夏夜薄荷", "stock": 50, "active": true, "sort": 253, "emoji": "🧋"},
      {"id": "p-254", "name": "海盐荔枝冰", "category": "招牌推荐", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "海盐荔枝冰", "stock": 50, "active": true, "sort": 254, "emoji": "🧋"},
      {"id": "p-255", "name": "芭乐冰冰茶", "category": "招牌推荐", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "芭乐冰冰茶", "stock": 50, "active": true, "sort": 255, "emoji": "🧋"},
      {"id": "p-256", "name": "伯牙茉莉", "category": "轻乳鲜茶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 4.0, "spec": "伯牙茉莉", "stock": 50, "active": true, "sort": 256, "emoji": "🧋"},
      {"id": "p-257", "name": "栀子花开", "category": "轻乳鲜茶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 9.0, "spec": "栀子花开", "stock": 50, "active": true, "sort": 257, "emoji": "🧋"},
      {"id": "p-258", "name": "桂花引", "category": "轻乳鲜茶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 9.0, "spec": "桂花引", "stock": 50, "active": true, "sort": 258, "emoji": "🧋"},
      {"id": "p-259", "name": "薄荷奶绿", "category": "轻乳鲜茶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 9.0, "spec": "薄荷奶绿", "stock": 50, "active": true, "sort": 259, "emoji": "🧋"},
      {"id": "p-260", "name": "抹茶茉莉冰奶", "category": "轻乳鲜茶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "抹茶茉莉冰奶", "stock": 50, "active": true, "sort": 260, "emoji": "🧋"},
      {"id": "p-261", "name": "冰鲜柠檬水", "category": "水果鲜茶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 4.0, "spec": "冰鲜柠檬水", "stock": 50, "active": true, "sort": 261, "emoji": "🧋"},
      {"id": "p-262", "name": "棒打鲜橙", "category": "水果鲜茶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 9.0, "spec": "棒打鲜橙", "stock": 50, "active": true, "sort": 262, "emoji": "🧋"},
      {"id": "p-263", "name": "荔枝桃桃", "category": "水果鲜茶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 9.0, "spec": "荔枝桃桃", "stock": 50, "active": true, "sort": 263, "emoji": "🧋"},
      {"id": "p-264", "name": "多肉粉荔", "category": "水果鲜茶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "多肉粉荔", "stock": 50, "active": true, "sort": 264, "emoji": "🧋"},
      {"id": "p-265", "name": "仲夏夜薄荷", "category": "水果鲜茶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "仲夏夜薄荷", "stock": 50, "active": true, "sort": 265, "emoji": "🧋"},
      {"id": "p-266", "name": "海盐荔枝冰", "category": "水果鲜茶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 9.0, "spec": "海盐荔枝冰", "stock": 50, "active": true, "sort": 266, "emoji": "🧋"},
      {"id": "p-267", "name": "阳光玫瑰提", "category": "水果鲜茶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 9.0, "spec": "阳光玫瑰提", "stock": 50, "active": true, "sort": 267, "emoji": "🧋"},
      {"id": "p-268", "name": "桃芝夭夭", "category": "水果鲜茶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "桃芝夭夭", "stock": 50, "active": true, "sort": 268, "emoji": "🧋"},
      {"id": "p-269", "name": "荔枝西瓜", "category": "水果鲜茶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "荔枝西瓜", "stock": 50, "active": true, "sort": 269, "emoji": "🧋"},
      {"id": "p-270", "name": "话梅茉香绿茶", "category": "水果鲜茶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 13.0, "spec": "话梅茉香绿茶", "stock": 50, "active": true, "sort": 270, "emoji": "🧋"},
      {"id": "p-271", "name": "多肉葡萄", "category": "水果鲜茶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 13.0, "spec": "多肉葡萄", "stock": 50, "active": true, "sort": 271, "emoji": "🧋"},
      {"id": "p-272", "name": "百香金凤梨", "category": "水果鲜茶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 13.0, "spec": "百香金凤梨", "stock": 50, "active": true, "sort": 272, "emoji": "🧋"},
      {"id": "p-273", "name": "茉香玫珑蜜瓜", "category": "水果鲜茶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 13.0, "spec": "茉香玫珑蜜瓜", "stock": 50, "active": true, "sort": 273, "emoji": "🧋"},
      {"id": "p-274", "name": "超A芝士葡萄", "category": "水果鲜茶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 13.0, "spec": "超A芝士葡萄", "stock": 50, "active": true, "sort": 274, "emoji": "🧋"},
      {"id": "p-275", "name": "柠檬白月光", "category": "风味果奶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "柠檬白月光", "stock": 50, "active": true, "sort": 275, "emoji": "🧋"},
      {"id": "p-276", "name": "桃香茉莉", "category": "风味果奶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "桃香茉莉", "stock": 50, "active": true, "sort": 276, "emoji": "🧋"},
      {"id": "p-277", "name": "粉荔啵啵奶姬", "category": "风味果奶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "粉荔啵啵奶姬", "stock": 50, "active": true, "sort": 277, "emoji": "🧋"},
      {"id": "p-278", "name": "蜜瓜冰奶", "category": "风味果奶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "蜜瓜冰奶", "stock": 50, "active": true, "sort": 278, "emoji": "🧋"},
      {"id": "p-279", "name": "老盐话梅奶糖", "category": "风味果奶", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 12.0, "spec": "老盐话梅奶糖", "stock": 50, "active": true, "sort": 279, "emoji": "🧋"},
      {"id": "p-280", "name": "柠檬气泡水", "category": "噗呲气泡", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 9.0, "spec": "柠檬气泡水", "stock": 50, "active": true, "sort": 280, "emoji": "🧋"},
      {"id": "p-281", "name": "蜜桃泡泡", "category": "噗呲气泡", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 9.0, "spec": "蜜桃泡泡", "stock": 50, "active": true, "sort": 281, "emoji": "🧋"},
      {"id": "p-282", "name": "老盐话梅泡泡", "category": "噗呲气泡", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 9.0, "spec": "老盐话梅泡泡", "stock": 50, "active": true, "sort": 282, "emoji": "🧋"},
      {"id": "p-283", "name": "粉荔泡泡", "category": "噗呲气泡", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "粉荔泡泡", "stock": 50, "active": true, "sort": 283, "emoji": "🧋"},
      {"id": "p-284", "name": "酷爽青提泡泡", "category": "噗呲气泡", "merchantId": "m-9", "slots": ["早餐", "午餐", "晚餐", "宵夜"], "price": 10.0, "spec": "酷爽青提泡泡", "stock": 50, "active": true, "sort": 284, "emoji": "🧋"},
    ],
    orders: [], users: [], invites: [],
  };
}

async function hashPassword(password, saltHex) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: hexToBytes(saltHex), iterations: 12000, hash: 'SHA-256' }, key, 256);
  return bytesToHex(bits);
}
function randomSalt() { const a = new Uint8Array(16); crypto.getRandomValues(a); return bytesToHex(a); }
async function makeUser({ role, username, password, name, phone, className, status = 'active', answers = [] }) {
  const salt = randomSalt();
  return { id: rid('u'), role, username, salt, passwordHash: await hashPassword(password, salt), name: name || '', phone: phone || '', className: className || '', status, answers, earnings: 0, createdAt: new Date().toISOString() };
}

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return bytesToHex(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}
async function signSession(payload, secret) { return b64url(JSON.stringify(payload)) + '.' + (await hmac(secret, b64url(JSON.stringify(payload)))); }
async function verifySession(token, secret) {
  const [p, sig] = (token || '').split('.');
  if (!p || !sig) return null;
  if ((await hmac(secret, p)) !== sig) return null;
  try { const data = JSON.parse(unb64url(p)); if (!data.exp || data.exp < Date.now()) return null; return data; } catch { return null; }
}
function sessionSecret(env) { return env.ADMIN_SECRET || 'pingyi-salt'; }
function cookieOf(request, name) { const m = (request.headers.get('cookie') || '').match(new RegExp(`${name}=([^;]+)`)); return m ? m[1] : ''; }

async function readDB(env) {
  const row = await env.DB.prepare('SELECT value FROM kv WHERE key = ?').bind('db').first();
  if (!row) {
    const db = seedBase();
    db.users.push(await makeUser({ role: 'director', username: 'piaopiaony', password: 'pyyznb666', name: '董事', status: 'active' }));
    await writeDB(env, db);
    return db;
  }
  const db = JSON.parse(row.value);
  db.users = db.users || []; db.invites = db.invites || [];
  db.settings = { ...seedBase().settings, ...db.settings };
  if (!Array.isArray(db.settings.pickupTimes) || db.settings.pickupTimes.length === 0) db.settings.pickupTimes = seedBase().settings.pickupTimes;
  if (!Array.isArray(db.settings.categories) || db.settings.categories.length === 0) db.settings.categories = seedBase().settings.categories;
  db.merchants = db.merchants || seedBase().merchants;
  const slotLabels = (db.settings.pickupTimes || []).map((t) => t.label);
  db.products = (db.products || []).map((pr) => ({ topCategory: '商品', merchantId: '', slots: slotLabels, ...pr }));
  if (!db.users.some((u) => u.role === 'director')) {
    db.users.push(await makeUser({ role: 'director', username: 'piaopiaony', password: 'pyyznb666', name: '董事', status: 'active' }));
    await writeDB(env, db);
  }
  return db;
}
async function writeDB(env, db) {
  await env.DB.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind('db', JSON.stringify(db)).run();
}
async function saveFile(env, dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) throw new Error('图片格式不正确');
  const m = dataUrl.match(/^data:(image\/(?:jpeg|png|webp|jpg));base64,(.+)$/s);
  if (!m) throw new Error('只支持 jpg/png/webp 图片');
  const b64 = m[2];
  if (b64.length > 2_000_000) throw new Error('图片太大，请压缩后再上传（不超过 1.5MB）');
  const id = rid('f');
  await env.DB.prepare('INSERT INTO files (id, mime, data) VALUES (?, ?, ?)').bind(id, m[1], b64).run();
  return id;
}
async function readFile(env, id) {
  const row = await env.DB.prepare('SELECT mime, data FROM files WHERE id = ?').bind(id).first();
  if (!row) return null;
  const bin = Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0));
  return new Response(bin, { headers: { 'content-type': row.mime, 'cache-control': 'private, max-age=86400' } });
}

function nowHM() {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
  return `${parts.find((p) => p.type === 'hour')?.value ?? '00'}:${parts.find((p) => p.type === 'minute')?.value ?? '00'}`;
}
function todayCN() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date()); }
function tomorrowCN() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date(Date.now() + 86400000)); }

function makeCode(orders) {
  for (let i = 0; i < 100; i++) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    if (!orders.some((o) => o.code === code)) return code;
  }
  throw new Error('生成订单号失败，请重试');
}
function validateItems(db, items) {
  if (!Array.isArray(items) || items.length === 0) throw new Error('购物车是空的');
  const merged = new Map();
  for (const it of items) {
    const qty = Number(it.qty);
    if (!it.productId || !Number.isInteger(qty) || qty <= 0 || qty > 99) throw new Error('商品数量不合法');
    const product = db.products.find((p) => p.id === it.productId);
    if (!product) throw new Error('商品不存在或已下架');
    if (!product.active) throw new Error(`「${product.name}」已下架`);
    const prev = merged.get(it.productId);
    merged.set(it.productId, { qty: (prev?.qty ?? 0) + qty, note: it.note ?? prev?.note });
  }
  const resolved = [];
  for (const [productId, v] of merged) {
    const product = db.products.find((p) => p.id === productId);
    if (v.qty > product.stock) throw new Error(`「${product.name}」库存不足，仅剩 ${product.stock} 份`);
    resolved.push({ product, qty: v.qty, note: v.note });
  }
  return resolved;
}
function buildSummary(orders) {
  const map = new Map();
  for (const o of orders) {
    if (o.status === 'cancelled') continue;
    for (const it of o.items) {
      const row = map.get(it.productId) ?? { productId: it.productId, name: it.name, qty: 0, amount: 0, notes: [] };
      row.qty += it.qty; row.amount = Math.round((row.amount + it.price * it.qty) * 100) / 100;
      if (it.note) row.notes.push(it.note);
      map.set(it.productId, row);
    }
  }
  return [...map.values()].sort((a, b) => b.qty - a.qty);
}
function orderStats(orders) {
  const active = orders.filter((o) => o.status !== 'cancelled');
  return {
    total: active.length,
    pending: active.filter((o) => o.status === 'pending_payment').length,
    paid: active.filter((o) => o.status === 'paid').length,
    ready: active.filter((o) => o.status === 'ready').length,
    completed: active.filter((o) => o.status === 'completed').length,
    revenue: Math.round(active.reduce((s, o) => s + o.total, 0) * 100) / 100,
  };
}
function toCSV(orders) {
  const head = ['订单号', '下单时间', '姓名', '班级', '取货点/地址', '电话', '商品', '数量', '单价', '小计', '商品备注', '付款方式', '实付', '找零', '配送', '预订', '订单备注', '订单总价', '状态'];
  const rows = [];
  for (const o of orders) for (const it of o.items) rows.push([
    o.code, new Date(o.createdAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }),
    o.name, o.className, o.deliveryMethod === 'delivery' ? (o.deliveryAddress || '') : o.pickupPoint, o.phone,
    it.name, String(it.qty), String(it.price), String(it.price * it.qty), it.note ?? '',
    o.paymentMethod === 'cash' ? '现金' : '扫码', o.cashGiven ?? '', o.cashChange ?? '',
    o.deliveryMethod === 'delivery' ? `送货(¥${o.deliveryFee || 0})` : '自取', o.preorder ? `${o.pickupDate} ${o.pickupTime}` : '现在',
    o.note ?? '', String(o.total), o.status,
  ]);
  const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
  return '\uFEFF' + [head, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
}

async function authUser(request, env) {
  const s = await verifySession(cookieOf(request, 'py_session'), sessionSecret(env));
  if (!s) return null;
  const db = await readDB(env);
  const u = db.users.find((x) => x.id === s.uid);
  if (!u || u.status !== 'active') return null;
  return { user: u, db };
}
function publicUser(u) { return { id: u.id, role: u.role, username: u.username, name: u.name, status: u.status, phone: u.phone, className: u.className, earnings: u.earnings || 0 }; }

async function handleApi(request, env, url) {
  const p = url.pathname;
  const method = request.method;

  // ---- public ----
  if (p === '/api/merchants' && method === 'GET') {
    const db = await readDB(env);
    return json({ merchants: (db.merchants || []).filter((m) => m.active).sort((a, b) => (a.sort || 0) - (b.sort || 0)) });
  }
  if (p === '/api/products' && method === 'GET') {
    const db = await readDB(env);
    return json({ products: db.products.filter((x) => x.active).sort((a, b) => a.category.localeCompare(b.category, 'zh') || a.sort - b.sort) });
  }
  if (p === '/api/settings' && method === 'GET') {
    const db = await readDB(env);
    return json({ settings: db.settings, now: nowHM() });
  }
  if (p === '/api/orders' && method === 'GET') {
    const q = (url.searchParams.get('q') || '').trim();
    const db = await readDB(env);
    const orders = q ? db.orders.filter((o) => o.code === q || (o.phone && o.phone === q)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : [];
    return json({ orders, settings: db.settings });
  }
  if (p === '/api/orders' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const db = await readDB(env);
    if (db.settings.paused) throw new Error('团长暂时关闭了下单，请稍后再试');
    if (!body.name?.trim()) throw new Error('请填写姓名');
    if (!body.className?.trim()) throw new Error('请填写班级');
    if (!body.pickupPoint?.trim()) throw new Error('请选择取货点');
    if (body.pickupPoint && !db.settings.pickupPoints.includes(body.pickupPoint)) throw new Error('取货点无效');
    const paymentMethod = body.paymentMethod === 'cash' ? 'cash' : 'scan';
    if (!body.proofId) throw new Error('必须上传付款凭证（带时间的截图），否则视为未付款');
    const file = await env.DB.prepare('SELECT id FROM files WHERE id = ?').bind(body.proofId).first();
    if (!file) throw new Error('付款凭证无效，请重新上传');
    const deliveryMethod = body.deliveryMethod === 'delivery' ? 'delivery' : 'pickup';
    const deliveryFee = deliveryMethod === 'delivery' ? Number(db.settings.deliveryFee) || 0 : 0;
    if (deliveryMethod === 'delivery' && !String(body.deliveryAddress || '').trim()) throw new Error('请填写送货地址（班级/座位）');
    let cashGiven = null, cashChange = null;
    const resolved = validateItems(db, body.items);
    const items = resolved.map((r) => ({ productId: r.product.id, name: r.product.name, price: r.product.price, qty: r.qty, note: r.note }));
    const goodsTotal = Math.round(items.reduce((s, it) => s + it.price * it.qty, 0) * 100) / 100;
    const total = Math.round((goodsTotal + deliveryFee) * 100) / 100;
    if (paymentMethod === 'cash') {
      cashGiven = Number(body.cashGiven); cashChange = Number(body.cashChange);
      if (!Number.isFinite(cashGiven) || cashGiven < 0) throw new Error('请填写给了多少钱');
      if (!Number.isFinite(cashChange) || cashChange < 0) throw new Error('请填写应找多少钱');
      if (Math.round((cashGiven - cashChange) * 100) / 100 !== total) throw new Error(`给的钱和找零对不上，订单合计 ¥${total}`);
    }
    const preorder = !!body.preorder;
    let pickupDate = '', pickupTime = '', pickupLabel = '';
    const slot = (db.settings.pickupTimes || []).find((x) => x.time === body.pickupTime);
    if (!slot) throw new Error('请选择取餐时间');
    pickupTime = slot.time; pickupLabel = slot.label;
    if (preorder) {
      pickupDate = String(body.pickupDate || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(pickupDate)) throw new Error('请选择预订日期');
      if (pickupDate < todayCN() || (pickupDate === todayCN() && pickupTime <= nowHM())) throw new Error('预订时间必须在未来');
    } else {
      pickupDate = pickupTime > nowHM() ? todayCN() : tomorrowCN();
    }
    const order = {
      id: rid('o'), code: makeCode(db.orders),
      name: String(body.name).trim().slice(0, 20), className: String(body.className).trim().slice(0, 20),
      pickupPoint: body.pickupPoint, phone: String(body.phone || '').trim().slice(0, 20),
      note: String(body.note || '').trim().slice(0, 100),
      total, goodsTotal, status: 'pending_payment', createdAt: new Date().toISOString(), items,
      paymentMethod, cashGiven, cashChange, proofFileId: body.proofId, cashProofFileId: '',
      deliveryMethod, deliveryFee, deliveryAddress: String(body.deliveryAddress || '').trim().slice(0, 60),
      preorder, pickupDate, pickupTime, pickupLabel, riderId: '', completedAt: '',
    };
    for (const r of resolved) r.product.stock -= r.qty;
    db.orders.push(order);
    await writeDB(env, db);
    return json({ order }, 201);
  }
  if (p === '/api/upload' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const id = await saveFile(env, body.dataUrl);
    return json({ id, url: `/api/file?id=${id}` });
  }
  if (p === '/api/file' && method === 'GET') {
    const res = await readFile(env, url.searchParams.get('id') || '');
    return res || fail('文件不存在', 404);
  }

  // ---- auth ----
  if (p === '/api/auth/login' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const db = await readDB(env);
    const u = db.users.find((x) => x.username === String(body.username || '').trim());
    if (!u) return fail('账号或密码错误', 401);
    if ((await hashPassword(String(body.password || ''), u.salt)) !== u.passwordHash) return fail('账号或密码错误', 401);
    if (u.status === 'pending') return fail('账号待审核，请等待董事/团长通过', 403);
    if (u.status !== 'active') return fail('账号未通过审核', 403);
    const token = await signSession({ uid: u.id, exp: Date.now() + 7 * 86400000 }, sessionSecret(env));
    return json({ user: publicUser(u) }, 200, { 'set-cookie': `py_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800` });
  }
  if (p === '/api/auth/logout' && method === 'POST') {
    return json({ ok: true }, 200, { 'set-cookie': 'py_session=; Path=/; Max-Age=0' });
  }
  if (p === '/api/auth/me' && method === 'GET') {
    const a = await authUser(request, env);
    return json({ user: a ? publicUser(a.user) : null });
  }
  if (p === '/api/auth/register-leader' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const db = await readDB(env);
    const inv = db.invites.find((x) => x.token === String(body.token || '') && !x.used);
    if (!inv) return fail('邀请链接无效或已使用', 400);
    const username = String(body.username || '').trim();
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) return fail('用户名需为 3-20 位字母数字下划线', 400);
    if (db.users.some((u) => u.username === username)) return fail('用户名已存在', 400);
    if (String(body.password || '').length < 6) return fail('密码至少 6 位', 400);
    const u = await makeUser({ role: 'leader', username, password: String(body.password), name: String(body.name || '').trim(), phone: String(body.phone || '').trim(), status: 'pending' });
    db.users.push(u);
    inv.used = true; inv.usedBy = u.id;
    await writeDB(env, db);
    return json({ ok: true, message: '注册成功，等待董事审核' });
  }
  if (p === '/api/auth/register-rider' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const db = await readDB(env);
    const username = String(body.username || '').trim();
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) return fail('用户名需为 3-20 位字母数字下划线', 400);
    if (db.users.some((u) => u.username === username)) return fail('用户名已存在', 400);
    if (String(body.password || '').length < 6) return fail('密码至少 6 位', 400);
    const qs = db.settings.riderQuestions || [];
    const answers = Array.isArray(body.answers) ? body.answers.map((x) => String(x).slice(0, 200)) : [];
    if (qs.some((_, i) => !String(answers[i] || '').trim())) return fail('请回答全部问题', 400);
    const u = await makeUser({ role: 'rider', username, password: String(body.password), name: String(body.name || '').trim(), phone: String(body.phone || '').trim(), className: String(body.className || '').trim(), status: 'pending', answers });
    db.users.push(u);
    await writeDB(env, db);
    return json({ ok: true, message: '注册成功，等待审核' });
  }

  // ---- rider ----
  if (p === '/api/rider/data' && method === 'GET') {
    const a = await authUser(request, env);
    if (!a || a.user.role !== 'rider') return fail('请先登录送货员账号', 401);
    const orders = a.db.orders;
    const pending = orders.filter((o) => o.deliveryMethod === 'delivery' && ['paid', 'ready'].includes(o.status)).sort((x, y) => y.createdAt.localeCompare(x.createdAt));
    const mine = orders.filter((o) => o.riderId === a.user.id && o.status === 'completed').sort((x, y) => (y.completedAt || '').localeCompare(x.completedAt || ''));
    return json({ user: publicUser(a.user), pending, mine });
  }
  if (p === '/api/rider/action' && method === 'POST') {
    const a = await authUser(request, env);
    if (!a || a.user.role !== 'rider') return fail('请先登录送货员账号', 401);
    const body = await request.json().catch(() => ({}));
    const order = a.db.orders.find((o) => o.id === body.orderId);
    if (!order) return fail('订单不存在', 404);
    if (order.deliveryMethod !== 'delivery') return fail('不是送货订单', 400);
    if (!['paid', 'ready'].includes(order.status)) return fail('订单状态不可配送', 400);
    order.status = 'completed';
    order.riderId = a.user.id;
    order.completedAt = new Date().toISOString();
    a.user.earnings = Math.round(((a.user.earnings || 0) + (order.deliveryFee || 0)) * 100) / 100;
    await writeDB(env, a.db);
    return json({ ok: true, order });
  }

  // ---- admin (leader/director) ----
  const a = await authUser(request, env);
  if (p.startsWith('/api/admin/') || p === '/api/invite') {
    if (!a || !['leader', 'director'].includes(a.user.role)) return fail('未登录或无权限', 401);
  }
  if (p === '/api/invite' && method === 'POST') {
    const inv = { token: rid('inv').replace(/[^a-z0-9-]/gi, ''), role: 'leader', createdBy: a.user.id, used: false, usedBy: '', createdAt: new Date().toISOString() };
    a.db.invites.push(inv);
    await writeDB(env, a.db);
    return json({ token: inv.token, url: `${url.origin}/register-leader/?token=${inv.token}` });
  }
  if (p === '/api/admin/data' && method === 'GET') {
    const db = a.db;
    return json({
      user: publicUser(a.user), merchants: db.merchants || [], products: db.products, orders: [...db.orders].sort((x, y) => y.createdAt.localeCompare(x.createdAt)),
      settings: db.settings, summary: buildSummary(db.orders), stats: orderStats(db.orders), now: nowHM(),
      pendingLeaders: db.users.filter((u) => u.role === 'leader' && u.status === 'pending').map(publicUser),
      pendingRiders: db.users.filter((u) => u.role === 'rider' && u.status === 'pending').map((u) => ({ ...publicUser(u), answers: u.answers })),
      riders: db.users.filter((u) => u.role === 'rider' && u.status === 'active').map(publicUser),
      invites: db.invites.slice(-20).reverse(),
      isDirector: a.user.role === 'director',
    });
  }
  if (p === '/api/admin/export' && method === 'GET') {
    return new Response(toCSV(a.db.orders), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="orders.csv"' } });
  }
  if (p === '/api/admin/action' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const db = a.db;
    if (body.action === 'order-status') {
      const order = db.orders.find((o) => o.id === body.id);
      if (!order) throw new Error('订单不存在');
      if (!['pending_payment', 'paid', 'ready', 'completed', 'cancelled'].includes(body.status)) throw new Error('状态无效');
      if (body.status === 'cancelled' && order.status !== 'cancelled') {
        for (const it of order.items) { const pr = db.products.find((x) => x.id === it.productId); if (pr) pr.stock += it.qty; }
      }
      if (body.status !== 'cancelled' && order.status === 'cancelled') {
        for (const it of order.items) { const pr = db.products.find((x) => x.id === it.productId); if (!pr) throw new Error('商品已不存在'); if (pr.stock < it.qty) throw new Error(`「${pr.name}」库存不足，无法恢复订单`); }
        for (const it of order.items) { const pr = db.products.find((x) => x.id === it.productId); pr.stock -= it.qty; }
      }
      order.status = body.status;
      await writeDB(env, db);
      return json({ order });
    }
    if (body.action === 'order-cash-proof') {
      const order = db.orders.find((o) => o.id === body.id);
      if (!order) throw new Error('订单不存在');
      if (order.paymentMethod !== 'cash') throw new Error('只有现金订单需要团长收款凭证');
      if (!body.fileId) throw new Error('请先上传收款照片');
      const f = await env.DB.prepare('SELECT id FROM files WHERE id = ?').bind(body.fileId).first();
      if (!f) throw new Error('文件不存在');
      order.cashProofFileId = body.fileId;
      await writeDB(env, db);
      return json({ order });
    }
    if (body.action === 'settings') {
      const s = body.settings || {};
      db.settings = {
        cutoff: /^\d{2}:\d{2}$/.test(s.cutoff) ? s.cutoff : '11:30',
        pickup: /^\d{2}:\d{2}$/.test(s.pickup) ? s.pickup : '12:10',
        pickupPoints: (Array.isArray(s.pickupPoints) ? s.pickupPoints : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 10),
        announcement: String(s.announcement || '').slice(0, 300),
        paused: !!s.paused,
        qrUrl: String(s.qrUrl || '').slice(0, 500),
        qrFileId: String(s.qrFileId || '').slice(0, 80),
        deliveryFee: Math.max(0, Number(s.deliveryFee) || 0),
        riderQuestions: (Array.isArray(s.riderQuestions) ? s.riderQuestions : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 10),
        pickupTimes: (Array.isArray(s.pickupTimes) ? s.pickupTimes : [])
          .map((x) => ({ label: String(x.label || '').trim().slice(0, 12), time: String(x.time || '') }))
          .filter((x) => x.label && /^\d{2}:\d{2}$/.test(x.time)).slice(0, 12),
        categories: (Array.isArray(s.categories) ? s.categories : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 20),
      };
      if (db.settings.pickupPoints.length === 0) db.settings.pickupPoints = ['东门'];
      if (db.settings.pickupTimes.length === 0) db.settings.pickupTimes = [{ label: '取货', time: '12:10' }];
      if (db.settings.categories.length === 0) db.settings.categories = ['商品'];
      await writeDB(env, db);
      return json({ settings: db.settings });
    }
    if (body.action === 'product-save') {
      const product = body.product || {};
      const clean = {
        id: product.id || `p-${Date.now().toString(36)}`,
        name: String(product.name || '').trim().slice(0, 30), category: String(product.category || '').trim().slice(0, 20),
        price: Math.max(0, Number(product.price) || 0), spec: String(product.spec || '').slice(0, 20),
        stock: Math.max(0, Math.floor(Number(product.stock) || 0)), active: !!product.active,
        sort: Math.floor(Number(product.sort) || 0), emoji: String(product.emoji || '🍽️').slice(0, 8),
        topCategory: String(product.topCategory || '').trim().slice(0, 20) || '商品',
        merchantId: String(product.merchantId || '').slice(0, 40),
        slots: Array.isArray(product.slots) ? product.slots.map((x) => String(x).slice(0, 12)).slice(0, 12) : [],
      };
      if (!clean.name || !clean.category) throw new Error('商品名称和分类必填');
      const idx = db.products.findIndex((x) => x.id === clean.id);
      if (idx >= 0) db.products[idx] = clean; else db.products.push(clean);
      await writeDB(env, db);
      return json({ product: clean });
    }
    if (body.action === 'product-delete') {
      db.products = db.products.filter((x) => x.id !== body.id);
      await writeDB(env, db);
      return json({ ok: true });
    }
    if (body.action === 'merchant-save') {
      const m = body.merchant || {};
      const clean = {
        id: m.id || `m-${Date.now().toString(36)}`,
        name: String(m.name || '').trim().slice(0, 30),
        emoji: String(m.emoji || '🏪').slice(0, 8),
        desc: String(m.desc || '').slice(0, 60),
        active: !!m.active,
        sort: Math.floor(Number(m.sort) || 0),
      };
      if (!clean.name) throw new Error('商家名称必填');
      const idx = db.merchants.findIndex((x) => x.id === clean.id);
      if (idx >= 0) db.merchants[idx] = clean; else db.merchants.push(clean);
      await writeDB(env, db);
      return json({ merchant: clean });
    }
    if (body.action === 'merchant-delete') {
      db.merchants = db.merchants.filter((x) => x.id !== body.id);
      db.products = db.products.map((x) => (x.merchantId === body.id ? { ...x, merchantId: '' } : x));
      await writeDB(env, db);
      return json({ ok: true });
    }
    if (body.action === 'approve-user' || body.action === 'reject-user') {
      const u = db.users.find((x) => x.id === body.userId);
      if (!u) throw new Error('用户不存在');
      if (u.role === 'director') throw new Error('不能审核董事');
      if (u.role === 'leader' && a.user.role !== 'director') throw new Error('只有董事可以审核团长');
      if (u.role === 'rider' && !['leader', 'director'].includes(a.user.role)) throw new Error('无权限');
      u.status = body.action === 'approve-user' ? 'active' : 'rejected';
      await writeDB(env, db);
      return json({ ok: true });
    }
    return fail('未知操作');
  }
  return fail('接口不存在', 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try { return await handleApi(request, env, url); }
    catch (e) { return fail(e instanceof Error ? e.message : '服务器开小差了', 400); }
  },
};
