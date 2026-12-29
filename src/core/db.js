// src/core/db.js — IndexedDB via Dexie.js (NEXORA Cetak Biru Schema)
import Dexie from 'dexie';

export const db = new Dexie('nexora_retail_lite_db');

db.version(1).stores({
  settings: 'key',
  users: 'id, username, role',
  categories: 'id, name',
  products: 'id, sku, barcode, name, categoryId, supplierId',
  stock_moves: 'id, productId, type, refId, createdAt',
  suppliers: 'id, name',
  purchases: 'id, supplierId, status, dueDate, createdAt',
  purchase_items: 'id, purchaseId, productId',
  customers: 'id, name, phone',
  sales: 'id, shiftId, customerId, status, paymentMethod, createdAt',
  sale_items: 'id, saleId, productId',
  accounts: 'id, name, type',
  cash_moves: 'id, accountId, type, refId, createdAt',
  shifts: 'id, userId, status, openedAt',
  audit_log: 'id, userId, action, createdAt'
});

export async function initDefaultAccounts() {
  const count = await db.accounts.count();
  if (count === 0) {
    await db.accounts.bulkAdd([
      { id: 'acc_laci', name: 'Kas Laci', type: 'cash', balance: 0 },
      { id: 'acc_brankas', name: 'Brankas', type: 'vault', balance: 0 },
      { id: 'acc_bank', name: 'Bank / QRIS', type: 'bank', balance: 0 }
    ]);
  }
}
