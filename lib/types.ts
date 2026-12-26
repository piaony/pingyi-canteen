export type OrderStatus = 'pending_payment' | 'paid' | 'ready' | 'completed' | 'cancelled';

export interface Merchant {
  id: string;
  name: string;
  emoji?: string;
  desc?: string;
  active: boolean;
  sort?: number;
}

export interface ServiceModule {
  id: string;
  name: string;
  emoji?: string;
  desc?: string;
  content?: string;
  image?: string;
  link?: string;
  active: boolean;
  sort?: number;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  topCategory?: string;
  merchantId?: string;
  slots?: string[];
  options?: { name: string; choices: { label: string; price: number }[] }[];
  flavors?: string[];
  perUnit?: number;
  image?: string;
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
  option?: string;
  flavor?: string;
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
  paymentMethod?: 'scan' | 'cash';
  cashGiven?: number | null;
  cashChange?: number | null;
  proofFileId?: string;
  cashProofFileId?: string;
  deliveryMethod?: 'pickup' | 'delivery';
  deliveryFee?: number;
  deliveryUnits?: number;
  deliveryAddress?: string;
  preorder?: boolean;
  pickupDate?: string;
  pickupTime?: string;
  pickupLabel?: string;
  riderId?: string;
  acceptedAt?: string;
  completedAt?: string;
  rating?: { stars: number; comment?: string; at?: string };
}

export interface Settings {
  cutoff: string;
  pickup: string;
  pickupPoints: string[];
  announcement: string;
  paused: boolean;
  qrUrl: string;
  qrFileId?: string;
  announcementImage?: string;
  contact?: string;
  deliveryFee?: number;
  morningFee?: { base: number; included: number; extra: number };
  otherFeePerUnit?: number;
  notify?: { channel: string; token: string; events: { orders: boolean; leaders: boolean; riders: boolean; submissions: boolean } };
  riderQuestions?: string[];
  pickupTimes?: { label: string; time: string }[];
  categories?: string[];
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
