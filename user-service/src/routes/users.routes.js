'use strict'
const supabase = require('../db')
const { ok, fail } = require('../../../shared/response')
const { updateUserBody, permissionsBody } = require('../../../shared/schemas/user.schemas')
const { insertLog, upsertMetrica } = require('../../../shared/logger')

async function usersRoutes(fastify) {
    fastify.addHook('onRequest', async (request, reply) => {
        if (request.method === 'OPTIONS') return
        try {
            await request.jwtVerify()
        } catch {
            return reply.code(401).send(fail('Token inválido o ausente', 'US', 401))
        }
    })

    fastify.addHook('onResponse', async (request, reply) => {
        if (request.method === 'OPTIONS') return
        insertLog({
            servicio: 'user',
            metodo: request.method,
            endpoint: request.url.split('?')[0],
            usuarioId: request.user?.userId ?? null,
            ip: request.ip,
            statusCode: reply.statusCode,
            duracionMs: Math.round(reply.elapsedTime),
        })
        upsertMetrica({
            servicio: 'user',
            metodo: request.method,
            endpoint: request.url.split('?')[0],
            duracionMs: Math.round(reply.elapsedTime),
        })
    })

    // GET /users — lista todos (requiere users:view)
    fastify.get('/', async (request, reply) => {
        if (!request.user.permissions.includes('users:view')) {
            return reply.code(403).send(fail('Sin permiso', 'US', 403))
        }
        const { data, error } = await supabase
            .from('usuarios')
            .select('id, usuario, email, full_name, address, phone, birth_date, activo, created_at')
        if (error) return reply.code(500).send(fail('Error al obtener usuarios', 'US', 500))
        return reply.code(200).send(ok(data, 'US', 200))
    })

    // GET /users/:id
    fastify.get('/:id', async (request, reply) => {
        const { data, error } = await supabase
            .from('usuarios')
            .select('id, usuario, email, full_name, address, phone, birth_date, activo, created_at')
            .eq('id', request.params.id)
            .single()
        if (error || !data) return reply.code(404).send(fail('Usuario no encontrado', 'US', 404))
        return reply.code(200).send(ok(data, 'US', 200))
    })

    // PUT /users/:id
    fastify.put('/:id', {
        schema: { body: updateUserBody },
    }, async (request, reply) => {
        if (!request.user.permissions.includes('user:edit') && request.user.userId !== request.params.id) {
            return reply.code(403).send(fail('Sin permiso', 'US', 403))
        }
        const { full_name, address, phone, birth_date, activo } = request.body
        const { data, error } = await supabase
            .from('usuarios')
            .update({ full_name, address, phone, birth_date, activo })
            .eq('id', request.params.id)
            .select('id, usuario, email, full_name, address, phone, birth_date, activo, created_at')
            .single()
        if (error || !data) return reply.code(404).send(fail('Usuario no encontrado', 'US', 404))
        return reply.code(200).send(ok(data, 'US', 200))
    })

    // DELETE /users/:id (requiere user:delete)
    fastify.delete('/:id', async (request, reply) => {
        if (!request.user.permissions.includes('user:delete')) {
            return reply.code(403).send(fail('Sin permiso', 'US', 403))
        }
        const { error } = await supabase
            .from('usuarios')
            .delete()
            .eq('id', request.params.id)
        if (error) return reply.code(500).send(fail('Error al eliminar usuario', 'US', 500))
        return reply.code(200).send(ok(null, 'US', 200, 'Usuario eliminado'))
    })

    // GET /users/:id/permissions
    fastify.get('/:id/permissions', async (request, reply) => {
        const { data, error } = await supabase
            .from('usuario_permisos')
            .select('permisos(clave)')
            .eq('usuario_id', request.params.id)
        if (error) return reply.code(500).send(fail('Error al obtener permisos', 'US', 500))
        const permissions = (data || []).map((r) => r.permisos.clave)
        return reply.code(200).send(ok(permissions, 'US', 200))
    })

    // PUT /users/:id/permissions (requiere user:edit)
    fastify.put('/:id/permissions', {
        schema: { body: permissionsBody },
    }, async (request, reply) => {
        if (!request.user.permissions.includes('user:edit')) {
            return reply.code(403).send(fail('Sin permiso', 'US', 403))
        }
        const { permissions } = request.body

        const { data: permisoRows, error: permError } = await supabase
            .from('permisos')
            .select('id, clave')
            .in('clave', permissions)
        if (permError) return reply.code(500).send(fail('Error al obtener permisos', 'US', 500))

        await supabase.from('usuario_permisos').delete().eq('usuario_id', request.params.id)

        if (permisoRows && permisoRows.length > 0) {
            await supabase.from('usuario_permisos').insert(
                permisoRows.map((p) => ({ usuario_id: request.params.id, permiso_id: p.id }))
            )
        }

        return reply.code(200).send(ok({ permissions: (permisoRows || []).map((p) => p.clave) }, 'US', 200))
    })
}

module.exports = usersRoutes
