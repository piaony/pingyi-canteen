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
      paused: false, qrUrl: '', qrFileId: '', announcementImage: '', contact: '', deliveryFee: 2,
      riderQuestions: ['你是否能保证按时送到？', '你熟悉的楼栋/班级是？'],
      pickupTimes: [
        { label: '早上', time: '07:00' },
        { label: '中午', time: '12:10' },
        { label: '晚上', time: '18:00' },
      ],
      morningFee: { base: 1, included: 3, extra: 0.25 },
      otherFeePerUnit: 0.8,
      notify: { channel: 'pushplus', token: '', events: { orders: true, leaders: true, riders: true, submissions: true } },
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
      {"id": "p-1", "name": "厚切炒酸奶", "category": "炒酸奶", "merchantId": "m-1", "price": 15.0, "spec": "", "stock": 50, "active": true, "sort": 1, "slots": ["早上", "晚上"], "emoji": "🍧", "options": [{"name": "份量", "choices": [{"label": "中份", "price": 15.0}, {"label": "大份", "price": 20.0}, {"label": "超大份", "price": 25.0}]}], "flavors": ["多肉葡萄", "茉香青提", "杨枝甘露", "玲珑蜜瓜", "生椰西瓜", "凤梨百香果", "蓝莓浆果", "酷黑桑葚", "椰香芒芒", "蜜桃啵啵", "荔枝白富美", "脏脏椰子灰", "海盐芝士血糯米", "奥利奥风暴", "抹茶奥利奥", "奶茶三兄弟", "黑天鹅巧克力", "芋泥大满贯"]},
      {"id": "p-2", "name": "金桔菠萝泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "price": 15.0, "spec": "", "stock": 50, "active": true, "sort": 2, "slots": ["早上", "晚上"], "emoji": "🍧"},
      {"id": "p-3", "name": "大颗蓝莓泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "price": 18.0, "spec": "", "stock": 50, "active": true, "sort": 3, "slots": ["早上", "晚上"], "emoji": "🍧"},
      {"id": "p-4", "name": "杨枝甘露泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "price": 15.0, "spec": "", "stock": 50, "active": true, "sort": 4, "slots": ["早上", "晚上"], "emoji": "🍧"},
      {"id": "p-5", "name": "草莓甜心泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "price": 15.0, "spec": "", "stock": 50, "active": true, "sort": 5, "slots": ["早上", "晚上"], "emoji": "🍧"},
      {"id": "p-6", "name": "酷黑桑葚泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "price": 15.0, "spec": "", "stock": 50, "active": true, "sort": 6, "slots": ["早上", "晚上"], "emoji": "🍧"},
      {"id": "p-7", "name": "老盐话梅泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "price": 15.0, "spec": "", "stock": 50, "active": true, "sort": 7, "slots": ["早上", "晚上"], "emoji": "🍧"},
      {"id": "p-8", "name": "海盐奥利奥泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "price": 18.0, "spec": "", "stock": 50, "active": true, "sort": 8, "slots": ["早上", "晚上"], "emoji": "🍧"},
      {"id": "p-9", "name": "抹茶奥利奥泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "price": 15.0, "spec": "", "stock": 50, "active": true, "sort": 9, "slots": ["早上", "晚上"], "emoji": "🍧"},
      {"id": "p-10", "name": "红心芭乐泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "price": 20.0, "spec": "", "stock": 50, "active": true, "sort": 10, "slots": ["早上", "晚上"], "emoji": "🍧"},
      {"id": "p-11", "name": "黑巧脆脆泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "price": 18.0, "spec": "", "stock": 50, "active": true, "sort": 11, "slots": ["早上", "晚上"], "emoji": "🍧"},
      {"id": "p-12", "name": "牛油果泥泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "price": 20.0, "spec": "", "stock": 50, "active": true, "sort": 12, "slots": ["早上", "晚上"], "emoji": "🍧"},
      {"id": "p-13", "name": "杨梅多肉泥", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "price": 18.0, "spec": "", "stock": 50, "active": true, "sort": 13, "slots": ["早上", "晚上"], "emoji": "🍧"},
      {"id": "p-14", "name": "鲜牛奶", "category": "呆牛牛·厚切炒酸奶", "merchantId": "m-1", "price": 3.5, "spec": "", "stock": 50, "active": true, "sort": 14, "slots": ["早上", "晚上"], "emoji": "🍧"},
      {"id": "p-15", "name": "冷萃酸奶罐罐", "category": "酸奶罐罐", "merchantId": "m-2", "price": 11.9, "spec": "", "stock": 50, "active": true, "sort": 15, "slots": ["早上", "晚上"], "emoji": "🥛", "options": [{"name": "规格", "choices": [{"label": "100g", "price": 11.9}, {"label": "150g", "price": 16.9}]}], "flavors": ["经典原味", "蓝莓", "树莓桑葚", "红心芭乐", "薄荷黑巧", "杨枝甘露", "藻蓝椰香", "藻蓝蛋白", "奥利奥", "抹茶奥利奥", "抹茶", "草莓", "香芋", "葡萄", "芒果", "百香果"]},
      {"id": "p-16", "name": "鲜肉馄饨", "category": "馄饨", "merchantId": "m-3", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 16, "slots": ["早上", "晚上"], "emoji": "🥟"},
      {"id": "p-17", "name": "玉米鲜肉", "category": "馄饨", "merchantId": "m-3", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 17, "slots": ["早上", "晚上"], "emoji": "🥟"},
      {"id": "p-18", "name": "皮蛋鲜肉", "category": "馄饨", "merchantId": "m-3", "price": 13.0, "spec": "", "stock": 50, "active": true, "sort": 18, "slots": ["早上", "晚上"], "emoji": "🥟"},
      {"id": "p-19", "name": "蛋黄鲜肉", "category": "馄饨", "merchantId": "m-3", "price": 15.0, "spec": "", "stock": 50, "active": true, "sort": 19, "slots": ["早上", "晚上"], "emoji": "🥟"},
      {"id": "p-20", "name": "虾仁鲜肉", "category": "馄饨", "merchantId": "m-3", "price": 18.0, "spec": "", "stock": 50, "active": true, "sort": 20, "slots": ["早上", "晚上"], "emoji": "🥟"},
      {"id": "p-21", "name": "梅干菜扣肉饼", "category": "梅干菜扣肉饼", "merchantId": "m-4", "price": 4.0, "spec": "", "stock": 50, "active": true, "sort": 21, "slots": ["早上", "晚上"], "emoji": "🫓"},
      {"id": "p-22", "name": "肠5荤6素（麻辣烫/香锅）", "category": "刁四麻辣烫•麻辣香锅", "merchantId": "m-5", "price": 15.5, "spec": "", "stock": 50, "active": true, "sort": 22, "slots": ["早上", "晚上"], "emoji": "🍲"},
      {"id": "p-23", "name": "鸡柳6荤6素（麻辣烫/香锅）", "category": "刁四麻辣烫•麻辣香锅", "merchantId": "m-5", "price": 16.5, "spec": "", "stock": 50, "active": true, "sort": 23, "slots": ["早上", "晚上"], "emoji": "🍲"},
      {"id": "p-24", "name": "煎蛋6荤6素（麻辣烫/香锅）", "category": "刁四麻辣烫•麻辣香锅", "merchantId": "m-5", "price": 16.5, "spec": "", "stock": 50, "active": true, "sort": 24, "slots": ["早上", "晚上"], "emoji": "🍲"},
      {"id": "p-25", "name": "五花肉6荤6素（麻辣烫/香锅）", "category": "刁四麻辣烫•麻辣香锅", "merchantId": "m-5", "price": 16.5, "spec": "", "stock": 50, "active": true, "sort": 25, "slots": ["早上", "晚上"], "emoji": "🍲"},
      {"id": "p-26", "name": "鸡爪6荤6素（麻辣烫/香锅）", "category": "刁四麻辣烫•麻辣香锅", "merchantId": "m-5", "price": 16.5, "spec": "", "stock": 50, "active": true, "sort": 26, "slots": ["早上", "晚上"], "emoji": "🍲"},
      {"id": "p-27", "name": "澄心煎蛋香锅拌饭", "category": "刁四麻辣烫•麻辣香锅", "merchantId": "m-5", "price": 15.5, "spec": "", "stock": 50, "active": true, "sort": 27, "slots": ["早上", "晚上"], "emoji": "🍲"},
      {"id": "p-28", "name": "焦香鸡排香锅拌饭", "category": "刁四麻辣烫•麻辣香锅", "merchantId": "m-5", "price": 15.5, "spec": "", "stock": 50, "active": true, "sort": 28, "slots": ["早上", "晚上"], "emoji": "🍲"},
      {"id": "p-29", "name": "炙香奥尔良鸡条香锅拌饭", "category": "刁四麻辣烫•麻辣香锅", "merchantId": "m-5", "price": 15.5, "spec": "", "stock": 50, "active": true, "sort": 29, "slots": ["早上", "晚上"], "emoji": "🍲"},
      {"id": "p-30", "name": "多加面", "category": "刁四麻辣烫•麻辣香锅", "merchantId": "m-5", "price": 1.0, "spec": "", "stock": 50, "active": true, "sort": 30, "slots": ["早上", "晚上"], "emoji": "🍲"},
      {"id": "p-31", "name": "多加米", "category": "刁四麻辣烫•麻辣香锅", "merchantId": "m-5", "price": 2.0, "spec": "", "stock": 50, "active": true, "sort": 31, "slots": ["早上", "晚上"], "emoji": "🍲"},
      {"id": "p-32", "name": "奥尔良鸡排三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "price": 8.0, "spec": "", "stock": 50, "active": true, "sort": 32, "slots": ["早上", "晚上"], "emoji": "🥪"},
      {"id": "p-33", "name": "脆皮大鸡排三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "price": 8.0, "spec": "", "stock": 50, "active": true, "sort": 33, "slots": ["早上", "晚上"], "emoji": "🥪"},
      {"id": "p-34", "name": "培根肉松三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "price": 8.0, "spec": "", "stock": 50, "active": true, "sort": 34, "slots": ["早上", "晚上"], "emoji": "🥪"},
      {"id": "p-35", "name": "烤肠肉松三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "price": 8.0, "spec": "", "stock": 50, "active": true, "sort": 35, "slots": ["早上", "晚上"], "emoji": "🥪"},
      {"id": "p-36", "name": "土豆泥烤肠三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "price": 9.0, "spec": "", "stock": 50, "active": true, "sort": 36, "slots": ["早上", "晚上"], "emoji": "🥪"},
      {"id": "p-37", "name": "贝贝南瓜三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "price": 9.0, "spec": "", "stock": 50, "active": true, "sort": 37, "slots": ["早上", "晚上"], "emoji": "🥪"},
      {"id": "p-38", "name": "蜜薯鸡排三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "price": 9.0, "spec": "", "stock": 50, "active": true, "sort": 38, "slots": ["早上", "晚上"], "emoji": "🥪"},
      {"id": "p-39", "name": "紫薯鸡排三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "price": 9.0, "spec": "", "stock": 50, "active": true, "sort": 39, "slots": ["早上", "晚上"], "emoji": "🥪"},
      {"id": "p-40", "name": "无骨鸡柳三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "price": 9.0, "spec": "", "stock": 50, "active": true, "sort": 40, "slots": ["早上", "晚上"], "emoji": "🥪"},
      {"id": "p-41", "name": "火鸡面三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "price": 9.0, "spec": "", "stock": 50, "active": true, "sort": 41, "slots": ["早上", "晚上"], "emoji": "🥪"},
      {"id": "p-42", "name": "低脂蔬菜三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 42, "slots": ["早上", "晚上"], "emoji": "🥪"},
      {"id": "p-43", "name": "低脂豆皮三明治", "category": "麦饱饱·三明治", "merchantId": "m-6", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 43, "slots": ["早上", "晚上"], "emoji": "🥪"},
      {"id": "p-44", "name": "草莓啵啵冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 44, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-45", "name": "茉莉青提冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 45, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-46", "name": "杨枝甘露冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 46, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-47", "name": "蓝莓桑葚冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 47, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-48", "name": "抹茶水果冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 48, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-49", "name": "生巧可可冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 49, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-50", "name": "四季蜜桃冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 50, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-51", "name": "金枕榴莲冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 51, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-52", "name": "开心果冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 14.0, "spec": "", "stock": 50, "active": true, "sort": 52, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-53", "name": "薄荷生巧冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 53, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-54", "name": "伯爵红茶冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 14.0, "spec": "", "stock": 50, "active": true, "sort": 54, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-55", "name": "布蕾冻啃奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 15.0, "spec": "", "stock": 50, "active": true, "sort": 55, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-56", "name": "草莓啵啵水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 56, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-57", "name": "茉莉青提水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 57, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-58", "name": "杨枝甘露水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 11.0, "spec": "", "stock": 50, "active": true, "sort": 58, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-59", "name": "蓝莓桑葚水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 11.0, "spec": "", "stock": 50, "active": true, "sort": 59, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-60", "name": "四季蜜桃水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 11.0, "spec": "", "stock": 50, "active": true, "sort": 60, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-61", "name": "金枕榴莲水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 61, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-62", "name": "抹茶水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 62, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-63", "name": "生巧可可水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 63, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-64", "name": "开心果水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 14.0, "spec": "", "stock": 50, "active": true, "sort": 64, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-65", "name": "薄荷生巧水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 14.0, "spec": "", "stock": 50, "active": true, "sort": 65, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-66", "name": "伯爵红茶水果奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 14.0, "spec": "", "stock": 50, "active": true, "sort": 66, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-67", "name": "奶酪水果布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 15.0, "spec": "", "stock": 50, "active": true, "sort": 67, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-68", "name": "草莓啵啵奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 68, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-69", "name": "茉莉青提奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 69, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-70", "name": "杨枝甘露奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 70, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-71", "name": "蓝莓桑葚奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 71, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-72", "name": "四季蜜桃奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 72, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-73", "name": "薄荷生巧奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 14.0, "spec": "", "stock": 50, "active": true, "sort": 73, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-74", "name": "抹茶奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 74, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-75", "name": "生巧可可奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 75, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-76", "name": "金枕榴莲奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 76, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-77", "name": "伯爵红茶奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 14.0, "spec": "", "stock": 50, "active": true, "sort": 77, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-78", "name": "海南椰椰奶酪布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 14.0, "spec": "", "stock": 50, "active": true, "sort": 78, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-79", "name": "加料·肉松", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 2.0, "spec": "", "stock": 50, "active": true, "sort": 79, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-80", "name": "加料·雪糯米", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 2.0, "spec": "", "stock": 50, "active": true, "sort": 80, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-81", "name": "加料·芋泥", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 2.0, "spec": "", "stock": 50, "active": true, "sort": 81, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-82", "name": "加料·奥利奥", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 2.0, "spec": "", "stock": 50, "active": true, "sort": 82, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-83", "name": "加料·水果", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 2.0, "spec": "", "stock": 50, "active": true, "sort": 83, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-84", "name": "加料·布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 3.0, "spec": "", "stock": 50, "active": true, "sort": 84, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-85", "name": "加料·奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 3.0, "spec": "", "stock": 50, "active": true, "sort": 85, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-86", "name": "加料·开心果碎", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 3.0, "spec": "", "stock": 50, "active": true, "sort": 86, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-87", "name": "芋泥血糯米", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 6.0, "spec": "", "stock": 50, "active": true, "sort": 87, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-88", "name": "芋泥奥利奥", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 6.0, "spec": "", "stock": 50, "active": true, "sort": 88, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-89", "name": "血糯米奥利奥", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 6.0, "spec": "", "stock": 50, "active": true, "sort": 89, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-90", "name": "血糯米水果", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 6.0, "spec": "", "stock": 50, "active": true, "sort": 90, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-91", "name": "血糯米布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 6.0, "spec": "", "stock": 50, "active": true, "sort": 91, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-92", "name": "血糯米奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 8.0, "spec": "", "stock": 50, "active": true, "sort": 92, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-93", "name": "芋泥肉松", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 6.0, "spec": "", "stock": 50, "active": true, "sort": 93, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-94", "name": "血糯米肉松", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 6.0, "spec": "", "stock": 50, "active": true, "sort": 94, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-95", "name": "芋泥水果", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 6.0, "spec": "", "stock": 50, "active": true, "sort": 95, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-96", "name": "芋泥布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 8.0, "spec": "", "stock": 50, "active": true, "sort": 96, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-97", "name": "芋泥奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 8.0, "spec": "", "stock": 50, "active": true, "sort": 97, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-98", "name": "芋泥血糯米肉松", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 8.0, "spec": "", "stock": 50, "active": true, "sort": 98, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-99", "name": "芋泥血糯米奥利奥", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 8.0, "spec": "", "stock": 50, "active": true, "sort": 99, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-100", "name": "芋泥肉松奥利奥", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 8.0, "spec": "", "stock": 50, "active": true, "sort": 100, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-101", "name": "血糯米肉松奥利奥", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 8.0, "spec": "", "stock": 50, "active": true, "sort": 101, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-102", "name": "芋泥血糯米水果", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 8.0, "spec": "", "stock": 50, "active": true, "sort": 102, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-103", "name": "芋泥血糯米布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 103, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-104", "name": "芋泥血糯米奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 104, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-105", "name": "芋泥血糯米肉松奥利奥", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 105, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-106", "name": "芋泥血糯米肉松奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 106, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-107", "name": "芋泥血糯米奥利奥奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 107, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-108", "name": "芋泥血糯米肉松布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 108, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-109", "name": "芋泥血糯米奥利奥布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 109, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-110", "name": "芋泥血糯米肉松布蕾", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 110, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-111", "name": "芋泥+血糯米+任选一种奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 14.0, "spec": "", "stock": 50, "active": true, "sort": 111, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-112", "name": "芋泥+血糯米+任选两种奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 16.0, "spec": "", "stock": 50, "active": true, "sort": 112, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-113", "name": "芋泥+血糯米+任选三种奶酪", "category": "乔乔一团麻糍", "merchantId": "m-7", "price": 18.0, "spec": "", "stock": 50, "active": true, "sort": 113, "slots": ["早上", "晚上"], "emoji": "🍡"},
      {"id": "p-114", "name": "奥尔良烤肉芝士焗饭", "category": "焗饭系列", "merchantId": "m-8", "price": 13.0, "spec": "", "stock": 50, "active": true, "sort": 114, "slots": ["早上", "晚上"], "emoji": "🍚", "options": [{"name": "份量", "choices": [{"label": "小份", "price": 13.0}, {"label": "大份", "price": 15.0}]}]},
      {"id": "p-115", "name": "脆皮鸡排芝士焗饭", "category": "焗饭系列", "merchantId": "m-8", "price": 14.0, "spec": "", "stock": 50, "active": true, "sort": 115, "slots": ["早上", "晚上"], "emoji": "🍚", "options": [{"name": "份量", "choices": [{"label": "小份", "price": 14.0}, {"label": "大份", "price": 15.0}]}]},
      {"id": "p-116", "name": "照烧鸡腿芝士焗饭", "category": "焗饭系列", "merchantId": "m-8", "price": 15.0, "spec": "", "stock": 50, "active": true, "sort": 116, "slots": ["早上", "晚上"], "emoji": "🍚", "options": [{"name": "份量", "choices": [{"label": "小份", "price": 15.0}, {"label": "大份", "price": 16.0}]}]},
      {"id": "p-117", "name": "香煎鸡排芝士焗饭", "category": "焗饭系列", "merchantId": "m-8", "price": 15.0, "spec": "", "stock": 50, "active": true, "sort": 117, "slots": ["早上", "晚上"], "emoji": "🍚", "options": [{"name": "份量", "choices": [{"label": "小份", "price": 15.0}, {"label": "大份", "price": 16.0}]}]},
      {"id": "p-118", "name": "培根火腿芝士焗饭", "category": "焗饭系列", "merchantId": "m-8", "price": 14.0, "spec": "", "stock": 50, "active": true, "sort": 118, "slots": ["早上", "晚上"], "emoji": "🍚", "options": [{"name": "份量", "choices": [{"label": "小份", "price": 14.0}, {"label": "大份", "price": 15.0}]}]},
      {"id": "p-119", "name": "黑椒肉肠芝士焗饭", "category": "焗饭系列", "merchantId": "m-8", "price": 16.0, "spec": "", "stock": 50, "active": true, "sort": 119, "slots": ["早上", "晚上"], "emoji": "🍚", "options": [{"name": "份量", "choices": [{"label": "小份", "price": 16.0}, {"label": "大份", "price": 17.0}]}]},
      {"id": "p-120", "name": "小肥羊芝士焗饭", "category": "焗饭系列", "merchantId": "m-8", "price": 16.0, "spec": "", "stock": 50, "active": true, "sort": 120, "slots": ["早上", "晚上"], "emoji": "🍚", "options": [{"name": "份量", "choices": [{"label": "小份", "price": 16.0}, {"label": "大份", "price": 18.0}]}]},
      {"id": "p-121", "name": "虾仁烤肉芝士焗饭", "category": "焗饭系列", "merchantId": "m-8", "price": 18.0, "spec": "", "stock": 50, "active": true, "sort": 121, "slots": ["早上", "晚上"], "emoji": "🍚", "options": [{"name": "份量", "choices": [{"label": "小份", "price": 18.0}, {"label": "大份", "price": 20.0}]}]},
      {"id": "p-122", "name": "黑椒牛肉芝士焗饭", "category": "焗饭系列", "merchantId": "m-8", "price": 17.0, "spec": "", "stock": 50, "active": true, "sort": 122, "slots": ["早上", "晚上"], "emoji": "🍚", "options": [{"name": "份量", "choices": [{"label": "小份", "price": 17.0}, {"label": "大份", "price": 20.0}]}]},
      {"id": "p-123", "name": "奥尔良烤鸡披萨", "category": "披萨系列", "merchantId": "m-8", "price": 18.0, "spec": "", "stock": 50, "active": true, "sort": 123, "slots": ["早上", "晚上"], "emoji": "🍚", "options": [{"name": "份量", "choices": [{"label": "6寸", "price": 18.0}, {"label": "9寸", "price": 23.0}]}]},
      {"id": "p-124", "name": "黄金玉米粒披萨", "category": "披萨系列", "merchantId": "m-8", "price": 16.0, "spec": "", "stock": 50, "active": true, "sort": 124, "slots": ["早上", "晚上"], "emoji": "🍚", "options": [{"name": "份量", "choices": [{"label": "6寸", "price": 16.0}, {"label": "9寸", "price": 20.0}]}]},
      {"id": "p-125", "name": "培根火腿披萨", "category": "披萨系列", "merchantId": "m-8", "price": 18.0, "spec": "", "stock": 50, "active": true, "sort": 125, "slots": ["早上", "晚上"], "emoji": "🍚", "options": [{"name": "份量", "choices": [{"label": "6寸", "price": 18.0}, {"label": "9寸", "price": 23.0}]}]},
      {"id": "p-126", "name": "法式牛肉披萨", "category": "披萨系列", "merchantId": "m-8", "price": 19.0, "spec": "", "stock": 50, "active": true, "sort": 126, "slots": ["早上", "晚上"], "emoji": "🍚", "options": [{"name": "份量", "choices": [{"label": "6寸", "price": 19.0}, {"label": "9寸", "price": 26.0}]}]},
      {"id": "p-127", "name": "虾仁烤肉披萨", "category": "披萨系列", "merchantId": "m-8", "price": 19.0, "spec": "", "stock": 50, "active": true, "sort": 127, "slots": ["早上", "晚上"], "emoji": "🍚", "options": [{"name": "份量", "choices": [{"label": "6寸", "price": 19.0}, {"label": "9寸", "price": 26.0}]}]},
      {"id": "p-128", "name": "烤肉拌饭", "category": "拌饭系列", "merchantId": "m-8", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 128, "slots": ["早上", "晚上"], "emoji": "🍚"},
      {"id": "p-129", "name": "烤肉拌饭+煎蛋", "category": "拌饭系列", "merchantId": "m-8", "price": 11.0, "spec": "", "stock": 50, "active": true, "sort": 129, "slots": ["早上", "晚上"], "emoji": "🍚"},
      {"id": "p-130", "name": "鸡排拌饭", "category": "拌饭系列", "merchantId": "m-8", "price": 11.0, "spec": "", "stock": 50, "active": true, "sort": 130, "slots": ["早上", "晚上"], "emoji": "🍚"},
      {"id": "p-131", "name": "鸡排拌饭+煎蛋", "category": "拌饭系列", "merchantId": "m-8", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 131, "slots": ["早上", "晚上"], "emoji": "🍚"},
      {"id": "p-132", "name": "香煎鸡排拌饭", "category": "拌饭系列", "merchantId": "m-8", "price": 11.0, "spec": "", "stock": 50, "active": true, "sort": 132, "slots": ["早上", "晚上"], "emoji": "🍚"},
      {"id": "p-133", "name": "香煎鸡排拌饭+煎蛋", "category": "拌饭系列", "merchantId": "m-8", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 133, "slots": ["早上", "晚上"], "emoji": "🍚"},
      {"id": "p-134", "name": "芝士焗火鸡面（三养）", "category": "塞牙缝系列", "merchantId": "m-8", "price": 13.0, "spec": "", "stock": 50, "active": true, "sort": 134, "slots": ["早上", "晚上"], "emoji": "🍚"},
      {"id": "p-135", "name": "芝士焗玉米", "category": "塞牙缝系列", "merchantId": "m-8", "price": 11.0, "spec": "", "stock": 50, "active": true, "sort": 135, "slots": ["早上", "晚上"], "emoji": "🍚"},
      {"id": "p-136", "name": "煎蛋", "category": "另外加料", "merchantId": "m-8", "price": 2.0, "spec": "", "stock": 50, "active": true, "sort": 136, "slots": ["早上", "晚上"], "emoji": "🍚"},
      {"id": "p-137", "name": "黑椒肉肠", "category": "另外加料", "merchantId": "m-8", "price": 4.0, "spec": "", "stock": 50, "active": true, "sort": 137, "slots": ["早上", "晚上"], "emoji": "🍚"},
      {"id": "p-138", "name": "玉米粒", "category": "另外加料", "merchantId": "m-8", "price": 2.0, "spec": "", "stock": 50, "active": true, "sort": 138, "slots": ["早上", "晚上"], "emoji": "🍚"},
      {"id": "p-139", "name": "芝士（加料）", "category": "另外加料", "merchantId": "m-8", "price": 2.0, "spec": "", "stock": 50, "active": true, "sort": 139, "slots": ["早上", "晚上"], "emoji": "🍚"},
      {"id": "p-140", "name": "烤肉（加料）", "category": "另外加料", "merchantId": "m-8", "price": 2.0, "spec": "", "stock": 50, "active": true, "sort": 140, "slots": ["早上", "晚上"], "emoji": "🍚"},
      {"id": "p-141", "name": "培根（加料）", "category": "另外加料", "merchantId": "m-8", "price": 2.0, "spec": "", "stock": 50, "active": true, "sort": 141, "slots": ["早上", "晚上"], "emoji": "🍚"},
      {"id": "p-142", "name": "烤肠（加料）", "category": "另外加料", "merchantId": "m-8", "price": 2.0, "spec": "", "stock": 50, "active": true, "sort": 142, "slots": ["早上", "晚上"], "emoji": "🍚"},
      {"id": "p-143", "name": "隆江猪脚饭", "category": "招牌简餐", "merchantId": "m-8", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 143, "slots": ["早上", "晚上"], "emoji": "🍚"},
      {"id": "p-144", "name": "照烧鸡腿饭", "category": "招牌简餐", "merchantId": "m-8", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 144, "slots": ["早上", "晚上"], "emoji": "🍚"},
      {"id": "p-145", "name": "秘制鸡腿饭", "category": "招牌简餐", "merchantId": "m-8", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 145, "slots": ["早上", "晚上"], "emoji": "🍚"},
      {"id": "p-146", "name": "鱼香肉丝饭", "category": "招牌简餐", "merchantId": "m-8", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 146, "slots": ["早上", "晚上"], "emoji": "🍚"},
      {"id": "p-147", "name": "肉酱米线", "category": "招牌简餐", "merchantId": "m-8", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 147, "slots": ["早上", "晚上"], "emoji": "🍚"},
      {"id": "p-148", "name": "荔枝桃桃", "category": "进店必点", "merchantId": "m-9", "price": 9.0, "spec": "", "stock": 50, "active": true, "sort": 148, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-149", "name": "多肉粉荔", "category": "进店必点", "merchantId": "m-9", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 149, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-150", "name": "杨枝甘露", "category": "进店必点", "merchantId": "m-9", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 150, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-151", "name": "草莓椰子糖", "category": "进店必点", "merchantId": "m-9", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 151, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-152", "name": "芭乐牛乳茶", "category": "进店必点", "merchantId": "m-9", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 152, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-153", "name": "多肉粉荔", "category": "招牌推荐", "merchantId": "m-9", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 153, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-154", "name": "海盐荔枝冰奶", "category": "招牌推荐", "merchantId": "m-9", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 154, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-155", "name": "仲夏夜薄荷", "category": "招牌推荐", "merchantId": "m-9", "price": 9.0, "spec": "", "stock": 50, "active": true, "sort": 155, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-156", "name": "海盐荔枝冰", "category": "招牌推荐", "merchantId": "m-9", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 156, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-157", "name": "芭乐冰冰茶", "category": "招牌推荐", "merchantId": "m-9", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 157, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-158", "name": "伯牙茉莉", "category": "轻乳鲜茶", "merchantId": "m-9", "price": 4.0, "spec": "", "stock": 50, "active": true, "sort": 158, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-159", "name": "栀子花开", "category": "轻乳鲜茶", "merchantId": "m-9", "price": 9.0, "spec": "", "stock": 50, "active": true, "sort": 159, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-160", "name": "桂花引", "category": "轻乳鲜茶", "merchantId": "m-9", "price": 9.0, "spec": "", "stock": 50, "active": true, "sort": 160, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-161", "name": "薄荷奶绿", "category": "轻乳鲜茶", "merchantId": "m-9", "price": 9.0, "spec": "", "stock": 50, "active": true, "sort": 161, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-162", "name": "抹茶茉莉冰奶", "category": "轻乳鲜茶", "merchantId": "m-9", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 162, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-163", "name": "冰鲜柠檬水", "category": "水果鲜茶", "merchantId": "m-9", "price": 4.0, "spec": "", "stock": 50, "active": true, "sort": 163, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-164", "name": "棒打鲜橙", "category": "水果鲜茶", "merchantId": "m-9", "price": 9.0, "spec": "", "stock": 50, "active": true, "sort": 164, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-165", "name": "荔枝桃桃", "category": "水果鲜茶", "merchantId": "m-9", "price": 9.0, "spec": "", "stock": 50, "active": true, "sort": 165, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-166", "name": "仲夏夜薄荷", "category": "水果鲜茶", "merchantId": "m-9", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 166, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-167", "name": "海盐荔枝冰", "category": "水果鲜茶", "merchantId": "m-9", "price": 9.0, "spec": "", "stock": 50, "active": true, "sort": 167, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-168", "name": "阳光玫瑰提", "category": "水果鲜茶", "merchantId": "m-9", "price": 9.0, "spec": "", "stock": 50, "active": true, "sort": 168, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-169", "name": "桃芝夭夭", "category": "水果鲜茶", "merchantId": "m-9", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 169, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-170", "name": "荔枝西瓜", "category": "水果鲜茶", "merchantId": "m-9", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 170, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-171", "name": "话梅茉香绿茶", "category": "水果鲜茶", "merchantId": "m-9", "price": 13.0, "spec": "", "stock": 50, "active": true, "sort": 171, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-172", "name": "多肉葡萄", "category": "水果鲜茶", "merchantId": "m-9", "price": 13.0, "spec": "", "stock": 50, "active": true, "sort": 172, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-173", "name": "百香金凤梨", "category": "水果鲜茶", "merchantId": "m-9", "price": 13.0, "spec": "", "stock": 50, "active": true, "sort": 173, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-174", "name": "茉香玫珑蜜瓜", "category": "水果鲜茶", "merchantId": "m-9", "price": 13.0, "spec": "", "stock": 50, "active": true, "sort": 174, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-175", "name": "超A芝士葡萄", "category": "水果鲜茶", "merchantId": "m-9", "price": 13.0, "spec": "", "stock": 50, "active": true, "sort": 175, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-176", "name": "柠檬白月光", "category": "风味果奶", "merchantId": "m-9", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 176, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-177", "name": "桃香茉莉", "category": "风味果奶", "merchantId": "m-9", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 177, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-178", "name": "粉荔啵啵奶姬", "category": "风味果奶", "merchantId": "m-9", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 178, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-179", "name": "蜜瓜冰奶", "category": "风味果奶", "merchantId": "m-9", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 179, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-180", "name": "老盐话梅奶糖", "category": "风味果奶", "merchantId": "m-9", "price": 12.0, "spec": "", "stock": 50, "active": true, "sort": 180, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-181", "name": "柠檬气泡水", "category": "噗呲气泡", "merchantId": "m-9", "price": 9.0, "spec": "", "stock": 50, "active": true, "sort": 181, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-182", "name": "蜜桃泡泡", "category": "噗呲气泡", "merchantId": "m-9", "price": 9.0, "spec": "", "stock": 50, "active": true, "sort": 182, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-183", "name": "老盐话梅泡泡", "category": "噗呲气泡", "merchantId": "m-9", "price": 9.0, "spec": "", "stock": 50, "active": true, "sort": 183, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-184", "name": "粉荔泡泡", "category": "噗呲气泡", "merchantId": "m-9", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 184, "slots": ["早上", "晚上"], "emoji": "🧋"},
      {"id": "p-185", "name": "酷爽青提泡泡", "category": "噗呲气泡", "merchantId": "m-9", "price": 10.0, "spec": "", "stock": 50, "active": true, "sort": 185, "slots": ["早上", "晚上"], "emoji": "🧋"},
    ],
    services: [],
    submissions: [],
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
  const row = await env.DB.prepare('SELECT value, COALESCE(ver, 0) AS ver FROM kv WHERE key = ?').bind('db').first();
  if (!row) {
    const db = seedBase();
    db.users.push(await makeUser({ role: 'director', username: 'piaopiaony', password: 'pyyznb666', name: '董事', status: 'active' }));
    db.__ver = 0;
    await writeDB(env, db);
    return db;
  }
  const db = JSON.parse(row.value);
  db.__ver = Number(row.ver || 0);
  db.users = db.users || []; db.invites = db.invites || []; db.logs = db.logs || []; db.loginFails = db.loginFails || {};
  db.settings = { ...seedBase().settings, ...db.settings };
  if (!Array.isArray(db.settings.pickupTimes) || db.settings.pickupTimes.length === 0) db.settings.pickupTimes = seedBase().settings.pickupTimes;
  if (!Array.isArray(db.settings.categories) || db.settings.categories.length === 0) db.settings.categories = seedBase().settings.categories;
  db.merchants = db.merchants || seedBase().merchants;
  db.services = db.services || [];
  db.submissions = db.submissions || [];
  const slotLabels = (db.settings.pickupTimes || []).map((t) => t.label);
  db.products = (db.products || []).map((pr) => {
    const valid = (Array.isArray(pr.slots) ? pr.slots : []).filter((x) => slotLabels.includes(x));
    return { topCategory: '商品', merchantId: '', ...pr, slots: valid.length ? valid : slotLabels };
  });
  if (!db.users.some((u) => u.role === 'director')) {
    db.users.push(await makeUser({ role: 'director', username: 'piaopiaony', password: 'pyyznb666', name: '董事', status: 'active' }));
    await writeDB(env, db);
  }
  return db;
}
async function writeDB(env, db) {
  const ver = Number(db.__ver ?? 0);
  const { __ver, ...clean } = db;
  const payload = JSON.stringify(clean);
  if (ver === 0) {
    await env.DB.prepare('INSERT INTO kv (key, value, ver) VALUES (?, ?, 1) ON CONFLICT(key) DO NOTHING').bind('db', payload).run();
    const chk = await env.DB.prepare('SELECT COALESCE(ver, 0) AS ver FROM kv WHERE key = ?').bind('db').first();
    if (!chk || Number(chk.ver) !== 1) throw new Error('CONFLICT');
    db.__ver = 1;
    return;
  }
  const res = await env.DB.prepare('UPDATE kv SET value = ?, ver = COALESCE(ver, 0) + 1 WHERE key = ? AND COALESCE(ver, 0) = ?').bind(payload, 'db', ver).run();
  const changes = res?.meta?.changes ?? 0;
  if (!changes) throw new Error('CONFLICT');
  db.__ver = ver + 1;
}
async function saveFile(env, dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) throw new Error('图片格式不正确');
  const m = dataUrl.match(/^data:(image\/(?:jpeg|png|webp|jpg));base64,(.+)$/s);
  if (!m) throw new Error('只支持 jpg/png/webp 图片');
  const b64 = m[2];
  if (b64.length > 2_000_000) throw new Error('图片太大，请压缩后再上传（不超过 1.5MB）');
  const id = rid('f');
  await env.DB.prepare('INSERT INTO files (id, mime, data, created_at) VALUES (?, ?, ?, ?)').bind(id, m[1], b64, new Date().toISOString()).run();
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
    const option = it.option ? String(it.option) : '';
    const flavor = it.flavor ? String(it.flavor) : '';
    const key = `${it.productId}|${option}|${flavor}`;
    const prev = merged.get(key);
    merged.set(key, { product, qty: (prev?.qty ?? 0) + qty, note: it.note ?? prev?.note, option, flavor });
  }
  const resolved = [];
  for (const v of merged.values()) {
    const { product } = v;
    let price = product.price;
    if (product.options && product.options.length) {
      const opt = product.options[0];
      const choice = opt.choices.find((c) => c.label === v.option);
      if (!choice) throw new Error(`请选择「${product.name}」的${opt.name}`);
      price = choice.price;
    }
    if (product.flavors && product.flavors.length && !product.flavors.includes(v.flavor)) {
      throw new Error(`请选择「${product.name}」的口味`);
    }
    if (v.qty > product.stock) throw new Error(`「${product.name}」库存不足，仅剩 ${product.stock} 份`);
    const per = Math.max(1, Math.floor(Number(product.perUnit) || 1));
    resolved.push({ ...v, price, units: Math.ceil(v.qty / per) });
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
function addLog(db, user, action, detail) {
  db.logs = db.logs || [];
  db.logs.push({ time: new Date().toISOString(), user: user?.name || user?.username || 'system', role: user?.role || '', action, detail: String(detail || '').slice(0, 200) });
  if (db.logs.length > 300) db.logs = db.logs.slice(-300);
}
function snapshotTemplate(db) {
  const date = todayCN();
  db.templates = db.templates || {};
  const snap = {};
  for (const p of db.products) snap[p.id] = { active: !!p.active, slots: p.slots || [] };
  db.templates[date] = snap;
  const keys = Object.keys(db.templates).sort();
  while (keys.length > 14) delete db.templates[keys.shift()];
}
function checkPasswordStrength(pw) {
  if (String(pw).length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) throw new Error('密码至少 8 位，且要包含字母和数字');
}

async function sendPush(notifyCfg, title, content) {
  if (!notifyCfg || !notifyCfg.token) return;
  const ch = notifyCfg.channel || 'pushplus';
  try {
    if (ch === 'pushplus') {
      await fetch('https://www.pushplus.plus/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: notifyCfg.token, title, content, template: 'txt' }),
      });
    } else if (ch === 'serverchan') {
      const url = `https://sctapi.ftqq.com/${encodeURIComponent(notifyCfg.token)}.send`;
      await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ title, desp: content }).toString() });
    } else if (ch === 'wecom') {
      await fetch(notifyCfg.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ msgtype: 'text', text: { content: `${title}\n${content}` } }),
      });
    }
  } catch {}
}
function pushEvent(env, ctx, db, event, title, content) {
  const n = db.settings?.notify;
  if (!n || !n.token) return;
  if (n.events && n.events[event] === false) return;
  const p = sendPush(n, title, content);
  if (ctx && ctx.waitUntil) ctx.waitUntil(p); else p.catch(() => {});
}

async function handleApi(request, env, url, ctx) {
  const p = url.pathname;
  const method = request.method;

  // ---- public ----
  if (p === '/api/services' && method === 'GET') {
    const db = await readDB(env);
    return json({ services: (db.services || []).filter((s) => s.active).sort((a, b) => (a.sort || 0) - (b.sort || 0)) });
  }
  if (p === '/api/bootstrap' && method === 'GET') {
    const cache = caches.default;
    const key = new Request(new URL('/api/bootstrap', url.origin).toString());
    let res = await cache.match(key);
    if (!res) {
      const db = await readDB(env);
      const sales = {};
      for (const o of db.orders) {
        if (o.status === 'cancelled') continue;
        for (const it of o.items) sales[it.productId] = (sales[it.productId] || 0) + it.qty;
      }
      const payload = {
        products: db.products.filter((x) => x.active).sort((a, b) => a.category.localeCompare(b.category, 'zh') || a.sort - b.sort),
        settings: db.settings,
        merchants: (db.merchants || []).filter((m) => m.active).sort((a, b) => (a.sort || 0) - (b.sort || 0)),
        services: (db.services || []).filter((s) => s.active).sort((a, b) => (a.sort || 0) - (b.sort || 0)),
        sales,
        now: nowHM(),
      };
      res = new Response(JSON.stringify(payload), { headers: { ...JSON_H, 'cache-control': 'public, max-age=30, stale-while-revalidate=60' } });
      await cache.put(key, res.clone());
    }
    return res;
  }
  if (p === '/api/hot' && method === 'GET') {
    const db = await readDB(env);
    const sales = {};
    for (const o of db.orders) {
      if (o.status === 'cancelled') continue;
      for (const it of o.items) sales[it.productId] = (sales[it.productId] || 0) + it.qty;
    }
    const top = Object.entries(sales).map(([productId, qty]) => ({ productId, qty: Number(qty) })).sort((a, b) => b.qty - a.qty).slice(0, 20);
    return json({ sales, top });
  }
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
    const recent = db.orders.filter((o) => o.status !== 'cancelled' && Date.now() - new Date(o.createdAt).getTime() < 60000 && ((body.phone && o.phone === String(body.phone).trim()) || (o.name === String(body.name || '').trim() && o.className === String(body.className || '').trim())));
    if (recent.length > 0) throw new Error('下单太频繁，请 1 分钟后再试');
    if (!body.name?.trim()) throw new Error('请填写姓名');
    if (!body.className?.trim()) throw new Error('请填写班级');
    if (!body.pickupPoint?.trim()) throw new Error('请选择取货点');
    if (body.pickupPoint && !db.settings.pickupPoints.includes(body.pickupPoint)) throw new Error('取货点无效');
    const paymentMethod = body.paymentMethod === 'cash' ? 'cash' : 'scan';
    if (!body.proofId) throw new Error('必须上传付款凭证（带时间的截图），否则视为未付款');
    const file = await env.DB.prepare('SELECT id FROM files WHERE id = ?').bind(body.proofId).first();
    if (!file) throw new Error('付款凭证无效，请重新上传');
    const deliveryMethod = body.deliveryMethod === 'delivery' ? 'delivery' : 'pickup';
    if (deliveryMethod === 'delivery' && !String(body.deliveryAddress || '').trim()) throw new Error('请填写送货地址（班级/座位）');
    let cashGiven = null, cashChange = null;
    const resolved = validateItems(db, body.items);
    const items = resolved.map((r) => ({
      productId: r.product.id,
      name: r.product.name + (r.option ? `（${r.option}${r.flavor ? '/' + r.flavor : ''}）` : r.flavor ? `（${r.flavor}）` : ''),
      price: r.price, qty: r.qty, note: r.note, option: r.option, flavor: r.flavor,
    }));
    const goodsTotal = Math.round(items.reduce((s, it) => s + it.price * it.qty, 0) * 100) / 100;
    const units = resolved.reduce((s, r) => s + r.units, 0);
    let deliveryFee = 0;
    const slot = (db.settings.pickupTimes || []).find((x) => x.time === body.pickupTime);
    if (!slot) throw new Error('请选择取餐时间');
    if (deliveryMethod === 'delivery') {
      const mf = db.settings.morningFee || { base: 1, included: 3, extra: 0.25 };
      if (slot.label === '早上') {
        deliveryFee = units <= Number(mf.included) ? Number(mf.base) : Number(mf.base) + (units - Number(mf.included)) * Number(mf.extra);
      } else {
        deliveryFee = units * (Number(db.settings.otherFeePerUnit) || 0);
      }
      deliveryFee = Math.round(deliveryFee * 100) / 100;
    }
    const total = Math.round((goodsTotal + deliveryFee) * 100) / 100;
    if (paymentMethod === 'cash') {
      cashGiven = Number(body.cashGiven); cashChange = Number(body.cashChange);
      if (!Number.isFinite(cashGiven) || cashGiven < 0) throw new Error('请填写给了多少钱');
      if (!Number.isFinite(cashChange) || cashChange < 0) throw new Error('请填写应找多少钱');
      if (Math.round((cashGiven - cashChange) * 100) / 100 !== total) throw new Error(`给的钱和找零对不上，订单合计 ¥${total}`);
    }
    const preorder = !!body.preorder;
    let pickupDate = '', pickupTime = '', pickupLabel = '';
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
      deliveryMethod, deliveryFee, deliveryUnits: units, deliveryAddress: String(body.deliveryAddress || '').trim().slice(0, 60),
      preorder, pickupDate, pickupTime, pickupLabel, riderId: '', completedAt: '',
    };
    for (const r of resolved) r.product.stock -= r.qty;
    db.orders.push(order);
    await writeDB(env, db);
    pushEvent(env, ctx, db, 'orders', '🔔 新订单', `${order.code} · ${order.name}（${order.className}）· ¥${order.total} · ${order.paymentMethod === 'cash' ? '现金' : '扫码'} · ${order.deliveryMethod === 'delivery' ? '送货上门' : '自取'} · ${order.pickupLabel || ''} ${order.pickupTime || ''}`);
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
    const uname = String(body.username || '').trim();
    const lf = (db.loginFails || {})[uname.toLowerCase()];
    if (lf && lf.until > Date.now()) return fail(`尝试次数过多，请 ${Math.ceil((lf.until - Date.now()) / 60000)} 分钟后再试`, 429);
    const u = db.users.find((x) => x.username === uname);
    if (!u) return fail('账号或密码错误', 401);
    if ((await hashPassword(String(body.password || ''), u.salt)) !== u.passwordHash) {
      const prev = lf && lf.count ? lf.count : 0;
      const count = prev + 1;
      db.loginFails = { ...(db.loginFails || {}), [uname.toLowerCase()]: { count, until: count >= 5 ? Date.now() + 600000 : 0 } };
      await writeDB(env, db);
      return fail('账号或密码错误', 401);
    }
    if (db.loginFails && db.loginFails[uname.toLowerCase()]) { delete db.loginFails[uname.toLowerCase()]; await writeDB(env, db); }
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
    try { checkPasswordStrength(body.password); } catch (e) { return fail(e.message, 400); }
    const u = await makeUser({ role: 'leader', username, password: String(body.password), name: String(body.name || '').trim(), phone: String(body.phone || '').trim(), status: 'pending' });
    db.users.push(u);
    inv.used = true; inv.usedBy = u.id;
    await writeDB(env, db);
    pushEvent(env, ctx, db, 'leaders', '👤 团长申请', `${u.name || u.username}（${u.username}）申请成为团长，请到后台审核`);
    return json({ ok: true, message: '注册成功，等待董事审核' });
  }
  if (p === '/api/auth/register-rider' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const db = await readDB(env);
    const username = String(body.username || '').trim();
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) return fail('用户名需为 3-20 位字母数字下划线', 400);
    if (db.users.some((u) => u.username === username)) return fail('用户名已存在', 400);
    try { checkPasswordStrength(body.password); } catch (e) { return fail(e.message, 400); }
    const qs = db.settings.riderQuestions || [];
    const answers = Array.isArray(body.answers) ? body.answers.map((x) => String(x).slice(0, 200)) : [];
    if (qs.some((_, i) => !String(answers[i] || '').trim())) return fail('请回答全部问题', 400);
    const u = await makeUser({ role: 'rider', username, password: String(body.password), name: String(body.name || '').trim(), phone: String(body.phone || '').trim(), className: String(body.className || '').trim(), status: 'pending', answers });
    db.users.push(u);
    await writeDB(env, db);
    pushEvent(env, ctx, db, 'riders', '🛵 送货员申请', `${u.name || u.username}（${u.username}）申请成为送货员，请到后台审核`);
    return json({ ok: true, message: '注册成功，等待审核' });
  }

  if (p === '/api/my-orders' && method === 'GET') {
    const codes = (url.searchParams.get('codes') || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 20);
    const db = await readDB(env);
    const orders = db.orders.filter((o) => codes.includes(o.code)).map((o) => ({ id: o.id, code: o.code, status: o.status, name: o.name, className: o.className, pickupPoint: o.pickupPoint, pickupLabel: o.pickupLabel, pickupTime: o.pickupTime, pickupDate: o.pickupDate, deliveryMethod: o.deliveryMethod, deliveryAddress: o.deliveryAddress, preorder: o.preorder, total: o.total }));
    return json({ orders });
  }
  if (p === '/api/orders/cancel' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const db = await readDB(env);
    const order = db.orders.find((o) => o.id === body.id && o.code === String(body.code || ''));
    if (!order) return fail('订单不存在', 404);
    if (order.status !== 'pending_payment') return fail('只有待付款订单可以取消', 400);
    order.status = 'cancelled';
    for (const it of order.items) { const pr = db.products.find((x) => x.id === it.productId); if (pr) pr.stock += it.qty; }
    await writeDB(env, db);
    return json({ ok: true, order });
  }
  if (p === '/api/orders/confirm' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const db = await readDB(env);
    const order = db.orders.find((o) => o.id === body.id && o.code === String(body.code || ''));
    if (!order) return fail('订单不存在', 404);
    if (order.status !== 'ready') return fail('订单还未可取货', 400);
    order.status = 'completed';
    order.completedAt = new Date().toISOString();
    await writeDB(env, db);
    return json({ ok: true, order });
  }
  if (p === '/api/submissions' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const type = body.type === 'merchant' ? 'merchant' : 'student';
    const name = String(body.name || '').trim().slice(0, 30);
    const contact = String(body.contact || '').trim().slice(0, 40);
    const content = String(body.content || '').trim().slice(0, 500);
    if (!content) return fail('请填写内容', 400);
    if (type === 'merchant' && !name) return fail('请填写店名', 400);
    const db = await readDB(env);
    const recent = db.submissions.filter((x) => Date.now() - new Date(x.createdAt).getTime() < 30000 && x.content === content);
    if (recent.length > 0) return fail('提交太频繁，请稍后再试', 429);
    const item = { id: rid('sub'), type, name, contact, content, status: 'pending', createdAt: new Date().toISOString() };
    db.submissions.push(item);
    if (db.submissions.length > 300) db.submissions = db.submissions.slice(-300);
    await writeDB(env, db);
    pushEvent(env, ctx, db, 'submissions', type === 'merchant' ? '🏪 商家入驻申请' : '📝 新投稿', `${name || '匿名'}：${content}`);
    return json({ ok: true, submission: item }, 201);
  }
  if (p === '/api/orders/rate' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const db = await readDB(env);
    const order = db.orders.find((o) => o.id === body.id && o.code === String(body.code || ''));
    if (!order) return fail('订单不存在', 404);
    const stars = Number(body.stars);
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) return fail('评分需为 1-5 星', 400);
    order.rating = { stars, comment: String(body.comment || '').slice(0, 200), at: new Date().toISOString() };
    await writeDB(env, db);
    return json({ ok: true, order });
  }

  // ---- rider ----
  if (p === '/api/rider/data' && method === 'GET') {
    const a = await authUser(request, env);
    if (!a || a.user.role !== 'rider') return fail('请先登录送货员账号', 401);
    const orders = a.db.orders;
    const pending = orders.filter((o) => o.deliveryMethod === 'delivery' && ['paid', 'ready'].includes(o.status) && !o.riderId).sort((x, y) => y.createdAt.localeCompare(x.createdAt));
    const mine = orders.filter((o) => o.riderId === a.user.id && o.status !== 'cancelled').sort((x, y) => (y.acceptedAt || y.createdAt).localeCompare(x.acceptedAt || x.createdAt));
    return json({ user: publicUser(a.user), pending, mine });
  }
  if (p === '/api/rider/action' && method === 'POST') {
    const a = await authUser(request, env);
    if (!a || a.user.role !== 'rider') return fail('请先登录送货员账号', 401);
    const body = await request.json().catch(() => ({}));
    const order = a.db.orders.find((o) => o.id === body.orderId);
    if (!order) return fail('订单不存在', 404);
    if (order.deliveryMethod !== 'delivery') return fail('不是送货订单', 400);
    if (body.action === 'accept') {
      if (order.riderId && order.riderId !== a.user.id) return fail('该订单已被其他骑手接单', 400);
      if (!['paid', 'ready'].includes(order.status)) return fail('订单状态不可接单', 400);
      order.riderId = a.user.id;
      order.acceptedAt = new Date().toISOString();
      await writeDB(env, a.db);
      return json({ ok: true, order });
    }
    if (order.riderId !== a.user.id) return fail('请先接单', 400);
    if (!['paid', 'ready'].includes(order.status)) return fail('订单状态不可配送', 400);
    order.status = 'completed';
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
  if (p === '/api/admin/notify' && method === 'GET') {
    const db = a.db;
    const orders = [...db.orders].sort((x, y) => y.createdAt.localeCompare(x.createdAt));
    const pendingLeaders = db.users.filter((u) => u.role === 'leader' && u.status === 'pending');
    const pendingRiders = db.users.filter((u) => u.role === 'rider' && u.status === 'pending');
    return json({
      orderCount: orders.length,
      pendingPayment: orders.filter((o) => o.status === 'pending_payment').length,
      readyCount: orders.filter((o) => o.status === 'ready').length,
      pendingLeaders: pendingLeaders.length,
      pendingRiders: pendingRiders.length,
      pendingSubmissions: (db.submissions || []).filter((x) => x.status === 'pending').length,
      latestOrder: orders[0] ? { code: orders[0].code, name: orders[0].name, total: orders[0].total, createdAt: orders[0].createdAt } : null,
    });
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
      services: db.services || [],
      submissions: [...(db.submissions || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      logs: (db.logs || []).slice(-100).reverse(),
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
      addLog(db, a.user, 'order-status', `${order.code} -> ${body.status}`);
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
      addLog(db, a.user, 'cash-proof', order.code);
      await writeDB(env, db);
      return json({ order });
    }
    if (body.action === 'settings') {
      const s = body.settings || {};
      const cur = db.settings;
      const next = { ...cur };
      if (s.cutoff !== undefined) next.cutoff = /^\d{2}:\d{2}$/.test(s.cutoff) ? s.cutoff : cur.cutoff;
      if (s.pickup !== undefined) next.pickup = /^\d{2}:\d{2}$/.test(s.pickup) ? s.pickup : cur.pickup;
      if (s.pickupPoints !== undefined) next.pickupPoints = (Array.isArray(s.pickupPoints) ? s.pickupPoints : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 10);
      if (s.announcement !== undefined) next.announcement = String(s.announcement || '').slice(0, 300);
      if (s.announcementImage !== undefined) next.announcementImage = String(s.announcementImage || '').slice(0, 80);
      if (s.contact !== undefined) next.contact = String(s.contact || '').slice(0, 60);
      if (s.paused !== undefined) next.paused = !!s.paused;
      if (s.qrUrl !== undefined) next.qrUrl = String(s.qrUrl || '').slice(0, 500);
      if (s.qrFileId !== undefined) next.qrFileId = String(s.qrFileId || '').slice(0, 80);
      if (s.deliveryFee !== undefined) next.deliveryFee = Math.max(0, Number(s.deliveryFee) || 0);
      if (s.morningFee !== undefined) {
        const mf = s.morningFee || {};
        next.morningFee = { base: Math.max(0, Number(mf.base) || 0), included: Math.max(0, Math.floor(Number(mf.included) || 0)), extra: Math.max(0, Number(mf.extra) || 0) };
      }
      if (s.otherFeePerUnit !== undefined) next.otherFeePerUnit = Math.max(0, Number(s.otherFeePerUnit) || 0);
      if (s.notify !== undefined) {
        const n = s.notify || {};
        next.notify = {
          channel: ['pushplus', 'serverchan', 'wecom', 'none'].includes(n.channel) ? n.channel : 'pushplus',
          token: String(n.token || '').slice(0, 300),
          events: {
            orders: n.events?.orders !== false,
            leaders: n.events?.leaders !== false,
            riders: n.events?.riders !== false,
            submissions: n.events?.submissions !== false,
          },
        };
      }
      if (s.riderQuestions !== undefined) next.riderQuestions = (Array.isArray(s.riderQuestions) ? s.riderQuestions : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 10);
      if (s.pickupTimes !== undefined) next.pickupTimes = (Array.isArray(s.pickupTimes) ? s.pickupTimes : []).map((x) => ({ label: String(x.label || '').trim().slice(0, 12), time: String(x.time || '') })).filter((x) => x.label && /^\d{2}:\d{2}$/.test(x.time)).slice(0, 12);
      if (s.categories !== undefined) next.categories = (Array.isArray(s.categories) ? s.categories : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 20);
      if (next.pickupPoints.length === 0) next.pickupPoints = ['东门'];
      if (next.pickupTimes.length === 0) next.pickupTimes = [{ label: '取货', time: '12:10' }];
      if (next.categories.length === 0) next.categories = ['商品'];
      db.settings = next;
      const labels = next.pickupTimes.map((t) => t.label);
      const oldLabels = (cur.pickupTimes || []).map((t) => t.label);
      const added = labels.filter((l) => !oldLabels.includes(l));
      db.products = db.products.map((pr) => {
        const valid = (Array.isArray(pr.slots) ? pr.slots : []).filter((x) => labels.includes(x));
        const merged = Array.from(new Set([...valid, ...added]));
        return { ...pr, slots: merged.length ? merged : labels };
      });
      addLog(db, a.user, 'settings', Object.keys(s).join(','));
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
        options: Array.isArray(product.options) ? product.options.map((o) => ({
          name: String(o.name || '').slice(0, 10),
          choices: (Array.isArray(o.choices) ? o.choices : []).map((c) => ({ label: String(c.label || '').slice(0, 16), price: Math.max(0, Number(c.price) || 0) })).filter((c) => c.label).slice(0, 20),
        })).filter((o) => o.name && o.choices.length).slice(0, 3) : [],
        flavors: Array.isArray(product.flavors) ? product.flavors.map((x) => String(x).trim().slice(0, 20)).filter(Boolean).slice(0, 60) : [],
        image: String(product.image || '').slice(0, 80),
        perUnit: Math.max(1, Math.floor(Number(product.perUnit) || 1)),
      };
      if (!clean.name || !clean.category) throw new Error('商品名称和分类必填');
      const idx = db.products.findIndex((x) => x.id === clean.id);
      if (idx >= 0) db.products[idx] = clean; else db.products.push(clean);
      snapshotTemplate(db);
      addLog(db, a.user, 'product-save', clean.name);
      await writeDB(env, db);
      return json({ product: clean });
    }
    if (body.action === 'product-delete') {
      db.products = db.products.filter((x) => x.id !== body.id);
      snapshotTemplate(db);
      addLog(db, a.user, 'product-delete', body.id);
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
      addLog(db, a.user, 'merchant-save', clean.name);
      await writeDB(env, db);
      return json({ merchant: clean });
    }
    if (body.action === 'merchant-delete') {
      db.merchants = db.merchants.filter((x) => x.id !== body.id);
      db.products = db.products.map((x) => (x.merchantId === body.id ? { ...x, merchantId: '' } : x));
      addLog(db, a.user, 'merchant-delete', body.id);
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
      addLog(db, a.user, body.action, u.username);
      await writeDB(env, db);
      return json({ ok: true });
    }
    if (body.action === 'notify-test') {
      const n = db.settings?.notify;
      if (!n || !n.token) throw new Error('请先填写并保存推送 token');
      await sendPush(n, '✅ 测试通知', '校园美食站后台通知测试成功，收到这条说明配置正确。');
      return json({ ok: true });
    }
    if (body.action === 'submission-status') {
      const it = (db.submissions || []).find((x) => x.id === body.id);
      if (!it) throw new Error('投稿不存在');
      it.status = body.status === 'done' ? 'done' : 'pending';
      addLog(db, a.user, 'submission-status', it.id);
      await writeDB(env, db);
      return json({ ok: true });
    }
    if (body.action === 'submission-delete') {
      db.submissions = (db.submissions || []).filter((x) => x.id !== body.id);
      addLog(db, a.user, 'submission-delete', String(body.id));
      await writeDB(env, db);
      return json({ ok: true });
    }
    if (body.action === 'service-save') {
      const m = body.service || {};
      const clean = {
        id: m.id || `s-${Date.now().toString(36)}`,
        name: String(m.name || '').trim().slice(0, 30),
        emoji: String(m.emoji || '✨').slice(0, 8),
        desc: String(m.desc || '').slice(0, 80),
        content: String(m.content || '').slice(0, 1000),
        image: String(m.image || '').slice(0, 80),
        link: String(m.link || '').slice(0, 300),
        active: m.active !== false,
        sort: Math.floor(Number(m.sort) || 0),
      };
      if (!clean.name) throw new Error('模块名称必填');
      db.services = db.services || [];
  db.submissions = db.submissions || [];
      const idx = db.services.findIndex((x) => x.id === clean.id);
      if (idx >= 0) db.services[idx] = clean; else db.services.push(clean);
      addLog(db, a.user, 'service-save', clean.name);
      await writeDB(env, db);
      return json({ service: clean });
    }
    if (body.action === 'service-delete') {
      db.services = (db.services || []).filter((x) => x.id !== body.id);
      addLog(db, a.user, 'service-delete', String(body.id));
      await writeDB(env, db);
      return json({ ok: true });
    }
    if (body.action === 'merchant-publish') {
      const m = db.merchants.find((x) => x.id === body.id);
      if (!m) throw new Error('商家不存在');
      m.active = !!body.active;
      db.products = db.products.map((pr) => (pr.merchantId === m.id ? { ...pr, active: !!body.active } : pr));
      snapshotTemplate(db);
      addLog(db, a.user, body.active ? 'merchant-publish' : 'merchant-unpublish', m.name);
      await writeDB(env, db);
      return json({ ok: true });
    }
    if (body.action === 'reset-password') {
      if (a.user.role !== 'director') throw new Error('只有董事可以重置密码');
      const u = db.users.find((x) => x.id === body.userId);
      if (!u) throw new Error('用户不存在');
      try { checkPasswordStrength(body.newPassword); } catch (e) { throw new Error(e.message); }
      u.salt = randomSalt();
      u.passwordHash = await hashPassword(String(body.newPassword), u.salt);
      addLog(db, a.user, 'reset-password', u.username);
      await writeDB(env, db);
      return json({ ok: true });
    }
    if (body.action === 'cleanup-files') {
      const used = new Set();
      for (const o of db.orders) { if (o.proofFileId) used.add(o.proofFileId); if (o.cashProofFileId) used.add(o.cashProofFileId); }
      if (db.settings.qrFileId) used.add(db.settings.qrFileId);
      if (db.settings.announcementImage) used.add(db.settings.announcementImage);
      for (const p of db.products) if (p.image) used.add(p.image);
      const rows = await env.DB.prepare('SELECT id FROM files').all();
      let removed = 0;
      for (const r of (rows.results || [])) {
        if (!used.has(r.id)) { await env.DB.prepare('DELETE FROM files WHERE id = ?').bind(r.id).run(); removed++; }
      }
      addLog(db, a.user, 'cleanup-files', `removed ${removed}`);
      return json({ removed });
    }
    if (body.action === 'restore-template') {
      const templates = db.templates || {};
      const dates = Object.keys(templates).sort();
      const today = todayCN();
      const prev = [...dates].reverse().find((d) => d !== today);
      if (!prev) throw new Error('没有可用的历史模板（至少需要前一天的数据）');
      const snap = templates[prev];
      let count = 0;
      db.products = db.products.map((p) => {
        if (snap[p.id]) { count++; return { ...p, active: !!snap[p.id].active, slots: Array.isArray(snap[p.id].slots) ? snap[p.id].slots : p.slots }; }
        return p;
      });
      snapshotTemplate(db);
      addLog(db, a.user, 'restore-template', prev);
      await writeDB(env, db);
      return json({ ok: true, date: prev, count });
    }
    if (body.action === 'import-products') {
      const list = Array.isArray(body.products) ? body.products : [];
      if (list.length === 0) throw new Error('没有可导入的商品');
      const labels = db.settings.pickupTimes.map((t) => t.label);
      const clean = list.map((pr, i) => ({
        id: String(pr.id || `p-${Date.now().toString(36)}-${i}`),
        name: String(pr.name || '').trim().slice(0, 40),
        category: String(pr.category || '').trim().slice(0, 20),
        merchantId: String(pr.merchantId || '').slice(0, 40),
        price: Math.max(0, Number(pr.price) || 0),
        spec: String(pr.spec || '').slice(0, 40),
        stock: Math.max(0, Math.floor(Number(pr.stock) || 50)),
        active: pr.active !== false,
        sort: i + 1,
        emoji: String(pr.emoji || '🍽️').slice(0, 8),
        slots: Array.isArray(pr.slots) && pr.slots.length ? pr.slots.filter((x) => labels.includes(x)) : labels,
        options: Array.isArray(pr.options) ? pr.options.map((o) => ({ name: String(o.name || '').slice(0, 10), choices: (Array.isArray(o.choices) ? o.choices : []).map((c) => ({ label: String(c.label || '').slice(0, 16), price: Math.max(0, Number(c.price) || 0) })).filter((c) => c.label).slice(0, 20) })).filter((o) => o.name && o.choices.length).slice(0, 3) : [],
        flavors: Array.isArray(pr.flavors) ? pr.flavors.map((x) => String(x).trim().slice(0, 20)).filter(Boolean).slice(0, 60) : [],
        image: String(pr.image || '').slice(0, 80),
        perUnit: Number(pr.perUnit) > 0 ? Math.max(1, Math.floor(Number(pr.perUnit))) : (/包子|饼/.test(String(pr.name || '')) ? 3 : 1),
      })).filter((x) => x.name && x.price > 0);
      if (clean.length === 0) throw new Error('没有有效的商品行');
      if (body.replace) {
        const ms = Array.isArray(body.merchants) ? body.merchants : [];
        db.merchants = ms.map((m, i) => ({ id: String(m.id || `m-${Date.now().toString(36)}-${i}`), name: String(m.name || '').trim().slice(0, 30), emoji: String(m.emoji || '🏪').slice(0, 8), desc: String(m.desc || '').slice(0, 60), active: m.active !== false, sort: i + 1 })).filter((m) => m.name);
        db.products = clean;
      } else {
        const existingIds = new Set(db.products.map((p) => p.id));
        db.products = [...db.products.filter((p) => !clean.some((c) => c.id === p.id)), ...clean];
      }
      snapshotTemplate(db);
      addLog(db, a.user, 'import-products', `${clean.length} products`);
      await writeDB(env, db);
      return json({ ok: true, count: clean.length });
    }
    if (body.action === 'restore') {
      if (a.user.role !== 'director') throw new Error('只有董事可以恢复数据');
      const data = body.data;
      if (!data || typeof data !== 'object' || !Array.isArray(data.products) || !Array.isArray(data.orders) || !data.settings) throw new Error('备份文件格式不正确');
      const keepUsers = db.users; const keepFails = db.loginFails;
      db.products = data.products; db.orders = data.orders; db.settings = { ...seedBase().settings, ...data.settings };
      db.merchants = Array.isArray(data.merchants) ? data.merchants : db.merchants;
      db.users = keepUsers; db.loginFails = keepFails;
      addLog(db, a.user, 'restore', `products ${data.products.length}, orders ${data.orders.length}`);
      await writeDB(env, db);
      return json({ ok: true });
    }
    return fail('未知操作');
  }
  if (p === '/api/admin/backup' && method === 'GET') {
    const db = a.db;
    return json({ backup: { settings: db.settings, products: db.products, merchants: db.merchants, orders: db.orders, exportedAt: new Date().toISOString() } });
  }
  return fail('接口不存在', 404);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    for (let i = 0; i < 4; i++) {
      try { return await handleApi(request.clone(), env, url, ctx); }
      catch (e) {
        if (e instanceof Error && e.message === 'CONFLICT') { await new Promise((r) => setTimeout(r, 20 + Math.random() * 60)); continue; }
        return fail(e instanceof Error ? e.message : '服务器开小差了', 400);
      }
    }
    return fail('系统繁忙，请重试', 409);
  },
};
