// src/core/auth.js — PIN Hashing (SHA-256) & Role Permissions

export async function hashPin(pin) {
  const data = new TextEncoder().encode(String(pin));
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifyPinHash(inputPin, storedHash) {
  const h = await hashPin(inputPin);
  return h === storedHash;
}

export function canAccess(role, feature) {
  if (role === 'admin') return true;
  const cashierAllowed = ['dashboard_basic', 'pos', 'products_view', 'customers_view'];
  return cashierAllowed.includes(feature);
}
