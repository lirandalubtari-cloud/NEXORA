// src/core/router.js — Internal SPA Router (No Full Reload)

const routes = new Map();

export function registerRoute(name, handler) {
  routes.set(name, handler);
}

export function navigate(name, params = {}) {
  const handler = routes.get(name);
  if (typeof handler === 'function') {
    handler(params);
  }
}
