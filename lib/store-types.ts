import type { CreateOrderInput, Order, OrderStatus, Product, Settings } from './types';

export interface Store {
  getProducts(includeInactive?: boolean): Promise<Product[]>;
  createOrder(input: CreateOrderInput): Promise<Order>;
  findOrders(q: string): Promise<Order[]>;
  getAllOrders(): Promise<Order[]>;
  updateOrderStatus(id: string, status: OrderStatus): Promise<Order>;
  getSettings(): Promise<Settings>;
  saveSettings(settings: Settings): Promise<Settings>;
  saveProduct(product: Product): Promise<Product>;
  deleteProduct(id: string): Promise<void>;
}
