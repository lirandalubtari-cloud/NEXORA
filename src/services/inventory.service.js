// src/services/inventory.service.js — Stock Movements & Moving Weighted Average HPP
import { db } from '../core/db.js';

export async function recordStockMove({ productId, type, qty, unitCost = 0, refId = '', note = '', allowNegative = false }) {
  return db.transaction('rw', db.products, db.stock_moves, async () => {
    const product = await db.products.get(productId);
    if (!product) throw new Error('Produk tidak ditemukan');

    const oldStock = Number(product.stock) || 0;
    const oldHpp = Number(product.cost) || 0;
    let newStock = oldStock;
    let newHpp = oldHpp;

    if (type === 'in') {
      newStock = oldStock + qty;
      if (unitCost > 0 && newStock > 0) {
        newHpp = Math.round(((oldStock * oldHpp) + (qty * unitCost)) / newStock);
      }
    } else if (type === 'out') {
      newStock = oldStock - qty;
      if (!allowNegative && newStock < 0) {
        throw new Error(`Stok ${product.name} tidak mencukupi`);
      }
    } else if (type === 'opname') {
      newStock = qty;
    }

    await db.products.update(productId, { stock: newStock, cost: newHpp });
    await db.stock_moves.add({
      id: 'sm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      productId,
      type,
      qty,
      unitCost,
      refId,
      note,
      createdAt: new Date().toISOString()
    });

    return { newStock, newHpp };
  });
}
