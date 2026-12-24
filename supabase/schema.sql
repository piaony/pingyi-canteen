-- 在 Supabase SQL Editor 中整段执行；服务端使用 service_role key，不暴露给前端。
create table if not exists products (
  id text primary key,
  name text not null,
  category text not null,
  price numeric not null default 0,
  spec text default '',
  stock int not null default 0,
  active boolean not null default true,
  sort int not null default 0,
  emoji text default '🍽️'
);

create table if not exists orders (
  id text primary key,
  code text unique not null,
  name text not null,
  class_name text not null,
  pickup_point text not null,
  phone text default '',
  note text default '',
  total numeric not null default 0,
  status text not null default 'pending_payment',
  created_at timestamptz not null default now()
);

create table if not exists order_items (
  id bigserial primary key,
  order_id text not null references orders(id) on delete cascade,
  product_id text not null,
  name text not null,
  price numeric not null,
  qty int not null,
  note text default ''
);

create table if not exists settings (
  id int primary key default 1,
  cutoff text not null default '11:30',
  pickup text not null default '12:10',
  pickup_points jsonb not null default '["东门","教学楼大厅"]'::jsonb,
  announcement text not null default '',
  paused boolean not null default false,
  qr_url text not null default ''
);

insert into settings (id) values (1) on conflict (id) do nothing;

-- 演示商品（可删）
insert into products (id, name, category, price, spec, stock, active, sort, emoji) values
('p-tanghulu-1','原味糖葫芦','糖葫芦',5,'1 串',50,true,1,'🍡'),
('p-tanghulu-2','草莓糖葫芦','糖葫芦',8,'1 串',30,true,2,'🍓'),
('p-mala-1','经典麻辣烫','麻辣烫',12,'小份',40,true,1,'🍜'),
('p-mala-2','番茄麻辣烫','麻辣烫',13,'小份',30,true,2,'🍲'),
('p-tea-1','珍珠奶茶','奶茶',8,'中杯',60,true,1,'🧋'),
('p-tea-2','芋圆奶茶','奶茶',10,'中杯',40,true,2,'🧋'),
('p-snack-1','烤肠','小吃',3,'1 根',80,true,1,'🌭'),
('p-snack-2','手抓饼','小吃',6,'1 份',40,true,2,'🥞')
on conflict (id) do nothing;

-- 下单：校验截单/暂停/库存，合并重复商品，扣库存，返回订单
create or replace function create_order(
  p_name text, p_class text, p_pickup text, p_phone text, p_note text, p_items jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s settings%rowtype;
  v_now text;
  v_item jsonb;
  v_prod products%rowtype;
  v_qty int;
  v_total numeric := 0;
  v_order orders%rowtype;
  v_code text;
  v_items jsonb := '[]'::jsonb;
  v_merged jsonb;
begin
  select * into s from settings where id = 1;
  if s.paused then raise exception '团长暂时关闭了下单，请稍后再试'; end if;
  v_now := to_char(now() at time zone 'Asia/Shanghai', 'HH24:MI');
  if v_now > s.cutoff then raise exception '今日已截单（%），明天请早', s.cutoff; end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then raise exception '购物车是空的'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception '请填写姓名'; end if;
  if coalesce(trim(p_class), '') = '' then raise exception '请填写班级'; end if;
  if coalesce(trim(p_pickup), '') = '' then raise exception '请选择取货点'; end if;

  select jsonb_agg(jsonb_build_object('productId', product_id, 'qty', qty, 'note', note))
  into v_merged
  from (
    select x->>'productId' as product_id,
           sum((x->>'qty')::int) as qty,
           max(x->>'note') as note
    from jsonb_array_elements(p_items) x
    group by x->>'productId'
  ) t;

  for v_item in select * from jsonb_array_elements(v_merged) loop
    v_qty := (v_item->>'qty')::int;
    if v_qty is null or v_qty <= 0 or v_qty > 99 then raise exception '商品数量不合法'; end if;
    select * into v_prod from products where id = v_item->>'productId' for update;
    if not found then raise exception '商品不存在或已下架'; end if;
    if not v_prod.active then raise exception '「%」已下架', v_prod.name; end if;
    if v_qty > v_prod.stock then raise exception '「%」库存不足，仅剩 % 份', v_prod.name, v_prod.stock; end if;
    update products set stock = stock - v_qty where id = v_prod.id;
    v_total := v_total + v_prod.price * v_qty;
    v_items := v_items || jsonb_build_object(
      'productId', v_prod.id, 'name', v_prod.name, 'price', v_prod.price,
      'qty', v_qty, 'note', coalesce(v_item->>'note', '')
    );
  end loop;

  loop
    v_code := lpad(floor(random() * 900000 + 100000)::text, 6, '0');
    exit when not exists (select 1 from orders where code = v_code);
  end loop;

  insert into orders (id, code, name, class_name, pickup_point, phone, note, total, status)
  values ('o-' || substr(md5(random()::text || clock_timestamp()::text), 1, 12),
          v_code, trim(p_name), trim(p_class), trim(p_pickup),
          coalesce(p_phone, ''), coalesce(p_note, ''), v_total, 'pending_payment')
  returning * into v_order;

  insert into order_items (order_id, product_id, name, price, qty, note)
  select v_order.id, x->>'productId', x->>'name', (x->>'price')::numeric, (x->>'qty')::int, x->>'note'
  from jsonb_array_elements(v_items) x;

  return jsonb_build_object('id', v_order.id, 'code', v_order.code, 'total', v_total, 'status', v_order.status);
end;
$$;

-- 更新订单状态：取消时回补库存，恢复时重新扣减
create or replace function update_order_status(p_id text, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  o orders%rowtype;
  it order_items%rowtype;
  p products%rowtype;
begin
  if p_status not in ('pending_payment','paid','ready','completed','cancelled') then
    raise exception '状态无效';
  end if;
  select * into o from orders where id = p_id for update;
  if not found then raise exception '订单不存在'; end if;

  if p_status = 'cancelled' and o.status <> 'cancelled' then
    for it in select * from order_items where order_id = o.id loop
      update products set stock = stock + it.qty where id = it.product_id;
    end loop;
  end if;

  if p_status <> 'cancelled' and o.status = 'cancelled' then
    for it in select * from order_items where order_id = o.id loop
      select * into p from products where id = it.product_id for update;
      if not found then raise exception '商品已不存在'; end if;
      if p.stock < it.qty then raise exception '「%」库存不足，无法恢复订单', p.name; end if;
    end loop;
    for it in select * from order_items where order_id = o.id loop
      update products set stock = stock - it.qty where id = it.product_id;
    end loop;
  end if;

  update orders set status = p_status where id = o.id;
end;
$$;

-- 安全：只允许服务端 service_role 访问；开启 RLS 且不建公开策略
alter table products enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table settings enable row level security;
