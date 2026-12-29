// src/app.js — NEXORA Modular Entrypoint
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import { db, initDefaultAccounts } from './core/db.js';
import { hashPin, verifyPinHash, canAccess } from './core/auth.js';
import { registerRoute, navigate } from './core/router.js';
import { recordStockMove } from './services/inventory.service.js';
import { completeSaleAtomic, voidSaleAtomic } from './services/sales.service.js';
import { getSummaryMetrics } from './services/reports.service.js';

export async function bootstrapNexora() {
  await initDefaultAccounts();
  console.info('NEXORA by AXIRON — Core & Dexie.js initialized');
}

window.NEXORA = {
  db,
  hashPin,
  verifyPinHash,
  canAccess,
  registerRoute,
  navigate,
  bootstrapNexora,
  services: {
    recordStockMove,
    completeSaleAtomic,
    voidSaleAtomic,
    getSummaryMetrics
  }
};
