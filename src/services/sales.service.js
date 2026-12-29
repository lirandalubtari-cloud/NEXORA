// src/services/sales.service.js — Atomic POS Checkout & Void
import { db } from '../core/db.js';
import { verifyPinHash } from '../core/auth.js';

export async function completeSaleAtomic({ shiftId, customerId = 'umum', items, discount = 0, paymentMethod = 'cash', paidAmount = 0, userId = 'kasir' }) {
  if (!shiftId) throw new Error('POS membutuhkan shift aktif');
  if (!items || !items.length) throw new Error('Keranjang kosong');

  return db.transaction('rw', db.sales, db.sale_items, db.products, db.stock_moves, db.cash_moves, async () => {
    const saleId = 'trx_' + Date.now().toString(36);
    const createdAt = new Date().toISOString();
    const subtotal = items.reduce((s, it) => s + (it.sell * it.qty), 0);
    const total = Math.max(0, subtotal - discount);
    const totalHpp = items.reduce((s, it) => s + ((it.cost || 0) * it.qty), 0);
    const status = paymentMethod === 'kasbon' && paidAmount < total ? 'kasbon' : 'lunas';

    await db.sales.add({
      id: saleId, shiftId, customerId, subtotal, discount, total, totalHpp,
      paymentMethod, paidAmount, status, userId, createdAt
    });

    for (const it of items) {
      const p = await db.products.get(it.prodId);
      if (p) {
        await db.products.update(p.id, { stock: (p.stock || 0) - it.qty });
        await db.stock_moves.add({
          id: 'sm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
          productId: p.id, type: 'out', qty: it.qty, unitCost: p.cost || 0,
          refId: saleId, note: 'Penjualan POS', createdAt
        });
      }
      await db.sale_items.add({
        id: 'si_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
        saleId, productId: it.prodId, name: it.name, qty: it.qty,
        price: it.sell, hpp: it.cost || 0
      });
    }

    if (paymentMethod !== 'kasbon' && paidAmount > 0) {
      await db.cash_moves.add({
        id: 'cm_' + Date.now().toString(36),
        accountId: paymentMethod === 'cash' ? 'acc_laci' : 'acc_bank',
        type: 'in', amount: total, refId: saleId, note: 'Penjualan POS', createdAt
      });
    }

    return saleId;
  });
}

export async function voidSaleAtomic({ saleId, adminPinHash, inputPin }) {
  const ok = await verifyPinHash(inputPin, adminPinHash);
  if (!ok) throw new Error('PIN Admin tidak valid untuk Void');

  return db.transaction('rw', db.sales, db.sale_items, db.products, db.stock_moves, async () => {
    const sale = await db.sales.get(saleId);
    if (!sale || sale.status === 'void') throw new Error('Transaksi tidak dapat di-void');

    const items = await db.sale_items.where('saleId').equals(saleId).toArray();
    const createdAt = new Date().toISOString();
    for (const it of items) {
      const p = await db.products.get(it.productId);
      if (p) {
        await db.products.update(p.id, { stock: (p.stock || 0) + it.qty });
        await db.stock_moves.add({
          id: 'sm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
          productId: p.id, type: 'in', qty: it.qty, unitCost: it.hpp || 0,
          refId: saleId, note: 'Void Penjualan', createdAt
        });
      }
    }
    await db.sales.update(saleId, { status: 'void' });
  });
}
