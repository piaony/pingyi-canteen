export type OrderStatus = 'pending_payment' | 'paid' | 'ready' | 'completed' | 'cancelled';

export interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  spec?: string;
  stock: number;
  active: boolean;
  sort: number;
  emoji?: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  price: number;
  qty: number;
  note?: string;
}

export interface Order {
  id: string;
  code: string;
  name: string;
  className: string;
  pickupPoint: string;
  phone: string;
  note?: string;
  total: number;
  status: OrderStatus;
  createdAt: string;
  items: OrderItem[];
}

export interface Settings {
  cutoff: string;
  pickup: string;
  pickupPoints: string[];
  announcement: string;
  paused: boolean;
  qrUrl: string;
}

export interface DB {
  products: Product[];
  orders: Order[];
  settings: Settings;
}

export interface CreateOrderInput {
  name: string;
  className: string;
  pickupPoint: string;
  phone?: string;
  note?: string;
  items: { productId: string; qty: number; note?: string }[];
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending_payment: '待付款',
  paid: '已付款',
  ready: '可取货',
  completed: '已完成',
  cancelled: '已取消',
};
