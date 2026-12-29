// src/services/reports.service.js — Single Source of Truth for Dashboard & Reports
import { db } from '../core/db.js';

export async function getSummaryMetrics({ fromISO = '', toISO = '' } = {}) {
  const allSales = await db.sales.toArray();
  const validSales = allSales.filter(s => {
    if (s.status === 'void') return false;
    if (fromISO && s.createdAt < fromISO) return false;
    if (toISO && s.createdAt > toISO) return false;
    return true;
  });

  const omzet = validSales.reduce((sum, s) => sum + (s.total || 0), 0);
  const totalHpp = validSales.reduce((sum, s) => sum + (s.totalHpp || 0), 0);
  const labaKotor = omzet - totalHpp;

  const cashMoves = await db.cash_moves.toArray();
  const biayaOperasional = cashMoves
    .filter(m => m.type === 'expense' && (!fromISO || m.createdAt >= fromISO) && (!toISO || m.createdAt <= toISO))
    .reduce((sum, m) => sum + (m.amount || 0), 0);

  const labaBersih = labaKotor - biayaOperasional;

  return {
    omzet,
    totalHpp,
    labaKotor,
    biayaOperasional,
    labaBersih,
    txCount: validSales.length
  };
}
