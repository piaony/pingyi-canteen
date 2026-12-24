# 平邑一中 · 代购下单（H5）

手机优先的校园代购下单网站：菜单展示 → 购物车 → 下单 → 团长后台自动汇总 / 标记付款 / 导出 Excel。
Next.js 15（App Router）+ 本地 JSON 存储（开箱即用）或 Supabase（云端部署）。

## 一、本地启动

```bash
pnpm install
pnpm dev        # 打开 http://localhost:3000
```

生产模式：

```bash
pnpm build && pnpm start
```

同一 Wi-Fi 下手机访问：`http://<电脑或手机IP>:3000`（启动参数已监听 0.0.0.0）。

## 二、后台口令

默认口令 `admin123`。正式使用前创建 `.env.local`：

```
ADMIN_PASSWORD=你的口令
ADMIN_SECRET=随便一串随机字符
```

后台地址 `/admin`。设置页可改：截单时间、取货时间、取货点、公告、收款码图片链接、暂停接单。
商品页可改价格/库存/上下架，可新增和删除商品。

## 三、功能清单

- 学生端：分类菜单、库存显示、购物车、备注（少辣/去冰）、取货点、订单号查询
- 团长端：登录、采购汇总（按商品合并数量+备注）、订单状态（待付款→已付款→可取货→已完成/取消）、库存自动扣减与取消回补、导出 CSV（Excel 可打开）、截单后自动拒单
- 默认菜单：糖葫芦 / 麻辣烫 / 奶茶 / 小吃 共 12 个示例商品

## 四、部署到公网（免费）

### 方式 1：Vercel + Supabase（推荐，链接可直接发微信群）

1. 在 supabase.com 新建项目 → SQL Editor 执行 `supabase/schema.sql`。
2. 在 Vercel 导入本仓库，环境变量填：
   - `SUPABASE_URL`（Supabase 项目 URL）
   - `SUPABASE_SERVICE_ROLE_KEY`（Supabase service_role key，只放服务端）
   - `ADMIN_PASSWORD`、`ADMIN_SECRET`
3. 部署完成后得到 `https://xxx.vercel.app` 链接。

注意：Vercel 的文件系统不持久，**部署到 Vercel 必须配置 Supabase**；未配置时自动使用本地 `data/db.json`，仅适合本机/局域网运行。

### 方式 2：本机/校园电脑长期运行（零成本）

`pnpm build && pnpm start`，用内网 IP 或内网穿透给同学访问。数据保存在 `data/db.json`，备份该文件即可。

## 五、目录结构

```
app/                 页面与 API 路由
  page.tsx           菜单首页
  checkout/          结算页
  orders/            订单查询
  admin/             团长后台
  api/               接口（products / orders / settings / admin）
lib/                 类型、存储层、汇总导出、时间、鉴权
supabase/schema.sql  云端数据库脚本（含下单事务函数）
data/db.json         本地数据（自动生成）
```

## 六、注意事项

- 截单判断用北京时间（Asia/Shanghai），不依赖服务器时区。
- 库存与订单在本地模式下串行写入，避免并发超卖；云端模式由 `create_order` 事务函数保证。
- 微信支付个人无资质，本方案采用「收款码 + 团长后台手动标记已付款」。
- 建议把截单/取货时间安排在午休、放学时段，避免影响上课。

## 七、Cloudflare Pages + D1 部署（线上使用）

线上地址：**https://pingyi-canteen.pages.dev**

- 前端静态导出（`NEXT_OUTPUT=export`），接口由 `cf/worker.js` 处理，数据存 Cloudflare D1（`wrangler.toml` 已绑定）。
- 构建并部署：

```bash
./scripts/build-cf.sh
CLOUDFLARE_API_TOKEN=xxx wrangler pages deploy out --project-name=pingyi-canteen --branch=main
```

- 后台口令与签名盐通过 Pages 密钥设置：`wrangler pages secret put ADMIN_PASSWORD`、`ADMIN_SECRET`（改完需重新部署生效）。
- 当前线上后台口令：`pingyi2026`（建议尽快更换）。
- D1 首次读取会自动写入示例菜单；后台设置里可改截单时间、取货时间、取货点、公告和收款码。

## 八、账号体系与业务规则（第二版）

- **董事**：最高权限，初始账号 `piaopiaony` / `pyyznb666`；可审核团长，也可做团长的所有操作。
- **团长**：通过后台「邀请」生成邀请链接注册，需董事审核；账号登录 `/admin/`。
- **送货员**：学生页「注册送货员」进入 `/rider/`，回答团长设置的问题，经团长/董事审核后可接送货单，完成得固定小费。
- **学生**：无需登录；下单必须上传带时间的付款凭证（现金/扫码都一样），现金需填给多少钱/应找多少，团长收到现金后需拍照上传凭证。
- **配送**：到点自取免费；送货上门收固定小费（团长在设置里配置）。
- **预订**：下单时可选择未来日期和时间取货。
- **公告**：团长在设置里填写，学生打开首页即显示。
