import type { DB } from './types';

export function seedDB(): DB {
  return {
    settings: {
      cutoff: '11:30',
      pickup: '12:10',
      pickupPoints: ['东门', '西门', '教学楼大厅', '宿舍楼下'],
      announcement: '今日 11:30 截单，12:10 东门取货。下单后凭订单号向团长付款。',
      paused: false,
      qrUrl: '',
    },
    products: [
      { id: 'p-tanghulu-1', name: '原味糖葫芦', category: '糖葫芦', price: 5, spec: '1 串', stock: 50, active: true, sort: 1, emoji: '🍡' },
      { id: 'p-tanghulu-2', name: '草莓糖葫芦', category: '糖葫芦', price: 8, spec: '1 串', stock: 30, active: true, sort: 2, emoji: '🍓' },
      { id: 'p-tanghulu-3', name: '山楂夹心糖葫芦', category: '糖葫芦', price: 6, spec: '1 串', stock: 30, active: true, sort: 3, emoji: '🍡' },
      { id: 'p-mala-1', name: '经典麻辣烫', category: '麻辣烫', price: 12, spec: '小份', stock: 40, active: true, sort: 1, emoji: '🍜' },
      { id: 'p-mala-2', name: '番茄麻辣烫', category: '麻辣烫', price: 13, spec: '小份', stock: 30, active: true, sort: 2, emoji: '🍲' },
      { id: 'p-mala-3', name: '麻辣拌', category: '麻辣烫', price: 11, spec: '小份', stock: 30, active: true, sort: 3, emoji: '🥘' },
      { id: 'p-tea-1', name: '珍珠奶茶', category: '奶茶', price: 8, spec: '中杯', stock: 60, active: true, sort: 1, emoji: '🧋' },
      { id: 'p-tea-2', name: '芋圆奶茶', category: '奶茶', price: 10, spec: '中杯', stock: 40, active: true, sort: 2, emoji: '🧋' },
      { id: 'p-tea-3', name: '手打柠檬茶', category: '奶茶', price: 7, spec: '中杯', stock: 50, active: true, sort: 3, emoji: '🍋' },
      { id: 'p-snack-1', name: '烤肠', category: '小吃', price: 3, spec: '1 根', stock: 80, active: true, sort: 1, emoji: '🌭' },
      { id: 'p-snack-2', name: '手抓饼', category: '小吃', price: 6, spec: '1 份', stock: 40, active: true, sort: 2, emoji: '🥞' },
      { id: 'p-snack-3', name: '关东煮', category: '小吃', price: 8, spec: '1 份', stock: 30, active: true, sort: 3, emoji: '🍢' },
    ],
    orders: [],
  };
}
