'use strict'

/**
 * Mapa de permisos requeridos por ruta del gateway.
 * Cada entrada: { method, pattern (RegExp), permission }
 * Si una ruta no aparece aquí, solo se valida el JWT (no permisos específicos).
 */
const ROUTE_PERMISSIONS = [
    // ── Tickets ────────────────────────────────────────
    { method: 'POST',   pattern: /^\/tickets$/,               permission: 'ticket:add' },
    { method: 'PUT',    pattern: /^\/tickets\/\d+$/,          permission: 'ticket:edit' },
    { method: 'PATCH',  pattern: /^\/tickets\/\d+\/estado$/,  permission: 'ticket:edit_state' },
    { method: 'DELETE', pattern: /^\/tickets\/\d+$/,          permission: 'ticket:delete' },
    // ── Groups ─────────────────────────────────────────
    { method: 'POST',   pattern: /^\/groups$/,                permission: 'group:add' },
    { method: 'PUT',    pattern: /^\/groups\/\d+$/,           permission: 'group:edit' },
    { method: 'DELETE', pattern: /^\/groups\/\d+$/,           permission: 'group:delete' },
    { method: 'POST',   pattern: /^\/groups\/\d+\/members$/,  permission: 'group:edit' },
    { method: 'DELETE', pattern: /^\/groups\/\d+\/members\/.+$/, permission: 'group:edit' },
    // ── Users ──────────────────────────────────────────
    { method: 'GET',    pattern: /^\/users$/,                 permission: 'users:view' },
    { method: 'PUT',    pattern: /^\/users\/.+$/,             permission: 'user:edit' },
    { method: 'DELETE', pattern: /^\/users\/.+$/,             permission: 'user:delete' },
    { method: 'PUT',    pattern: /^\/users\/.+\/permissions$/, permission: 'user:edit' },
]

/**
 * Devuelve el permiso requerido para method + url, o null si no aplica.
 * @param {string} method
 * @param {string} url  — solo el pathname, sin query string
 */
function requiredPermission(method, url) {
    const pathname = url.split('?')[0]
    const entry = ROUTE_PERMISSIONS.find(
        (r) => r.method === method && r.pattern.test(pathname)
    )
    return entry?.permission ?? null
}

module.exports = { requiredPermission }
