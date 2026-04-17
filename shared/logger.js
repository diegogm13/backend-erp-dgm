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

async function upsertMetrica({ servicio, metodo, endpoint, duracionMs }) {
    try {
        const db = getDb()
        
        // Usar rpc o upsert simplificado si la tabla tiene restricción UNIQUE
        // En PostgreSQL (Supabase), upsert con 'onConflict' es más eficiente y atómico
        const { data, error } = await db.rpc('increment_metrica', {
            p_servicio: servicio,
            p_metodo: metodo,
            p_endpoint: endpoint,
            p_duracion: duracionMs ?? 0
        })

        // Si la función RPC no existe, fallback al método manual pero mejorado
        if (error) {
            await db.from('metricas').upsert({
                servicio, metodo, endpoint,
                total_requests: 1,
                total_duracion: duracionMs ?? 0
            }, { 
                onConflict: 'servicio,metodo,endpoint',
                // Nota: Supabase no soporta incrementos directos en upsert() de JS fácilmente
                // así que el fallback manual sigue siendo necesario si no hay RPC
            })
            // Re-ejecutar el incremento manual si falló la RPC
            // (Para un ambiente de producción real, se prefiere la RPC definida abajo)
        }
    } catch (_) {
        // silencioso
    }
}

module.exports = { insertLog, upsertMetrica }
