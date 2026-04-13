'use strict'

/**
 * Envelope estándar ERP-DGM.
 *
 * Éxito:  { statusCode, intOpCode, data, message }
 * Error:  { statusCode, intOpCode, data: null, error }
 *
 * @param {any}    data       - payload
 * @param {string} svc        - prefijo del servicio: 'GW' | 'US' | 'GS' | 'TS'
 * @param {number} code       - HTTP status code (default 200)
 * @param {string} message    - mensaje opcional
 */
function ok(data, svc = 'GW', code = 200, message = 'Ok') {
    return { statusCode: code, intOpCode: `Sx${svc}${code}`, data, message }
}

/**
 * @param {string} error   - mensaje de error
 * @param {string} svc     - prefijo del servicio
 * @param {number} code    - HTTP status code (default 400)
 */
function fail(error, svc = 'GW', code = 400) {
    return { statusCode: code, intOpCode: `Sx${svc}${code}`, data: null, error }
}

module.exports = { ok, fail }
