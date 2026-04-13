'use strict'
const { createClient } = require('@supabase/supabase-js')

// El cliente se inicializa lazy para no bloquear si SUPABASE_URL no está disponible
let _supabase = null
function getDb() {
    if (!_supabase) {
        _supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_ANON_KEY
        )
    }
    return _supabase
}

/**
 * Inserta un registro de log en la tabla `logs`.
 * Fire-and-forget: no lanza excepciones.
 */
async function insertLog({ servicio, metodo, endpoint, usuarioId, ip, statusCode, duracionMs, errorMsg }) {
    try {
        await getDb().from('logs').insert({
            servicio,
            metodo,
            endpoint,
            usuario_id:  usuarioId ?? null,
            ip:          ip ?? null,
            status_code: statusCode,
            duracion_ms: duracionMs ?? null,
            error_msg:   errorMsg ?? null,
        })
    } catch (_) {
        // silencioso — no interrumpir el flujo principal
    }
}

/**
 * Actualiza (upsert) la fila de métricas para el endpoint dado.
 * Fire-and-forget: no lanza excepciones.
 */
async function upsertMetrica({ servicio, metodo, endpoint, duracionMs }) {
    try {
        const db = getDb()
        // Intentar incrementar si existe
        const { data } = await db
            .from('metricas')
            .select('id, total_requests, total_duracion')
            .eq('servicio', servicio)
            .eq('metodo', metodo)
            .eq('endpoint', endpoint)
            .maybeSingle()

        if (data) {
            await db.from('metricas').update({
                total_requests: data.total_requests + 1,
                total_duracion: data.total_duracion + (duracionMs ?? 0),
            }).eq('id', data.id)
        } else {
            await db.from('metricas').insert({
                servicio, metodo, endpoint,
                total_requests: 1,
                total_duracion: duracionMs ?? 0,
            })
        }
    } catch (_) {
        // silencioso
    }
}

module.exports = { insertLog, upsertMetrica }
