'use strict'
const supabase = require('../db')
const { ok, fail } = require('../../../shared/response')
const { createGroupBody, memberBody } = require('../../../shared/schemas/group.schemas')
const { insertLog, upsertMetrica } = require('../../../shared/logger')

async function groupsRoutes(fastify) {
    fastify.addHook('onRequest', async (request, reply) => {
        if (request.method === 'OPTIONS') return
        try {
            await request.jwtVerify()
        } catch {
            return reply.code(401).send(fail('Token inválido o ausente', 'GS', 401))
        }
    })

    fastify.addHook('onResponse', async (request, reply) => {
        if (request.method === 'OPTIONS') return
        insertLog({
            servicio: 'group',
            metodo: request.method,
            endpoint: request.url.split('?')[0],
            usuarioId: request.user?.userId ?? null,
            ip: request.ip,
            statusCode: reply.statusCode,
            duracionMs: Math.round(reply.elapsedTime),
        })
        upsertMetrica({
            servicio: 'group',
            metodo: request.method,
            endpoint: request.url.split('?')[0],
            duracionMs: Math.round(reply.elapsedTime),
        })
    })

    // GET /groups — grupos del usuario actual
    fastify.get('/', async (request, reply) => {
        // Permitimos entrar a la ruta, el filtrado se encarga de la privacidad
        let query = supabase
            .from('grupos')
            .select('id, nombre, categoria, nivel, autor_id, created_at')

        // Si NO tiene permiso global group:view, filtramos por membresía o autoría
        if (!request.user.permissions.includes('group:view')) {
            const { data: membresias } = await supabase
                .from('grupo_miembros')
                .select('grupo_id')
                .eq('usuario_id', request.user.userId)

            const grupoIds = (membresias || []).map((m) => m.grupo_id)
            if (grupoIds.length > 0) {
                query = query.or(`id.in.(${grupoIds.join(',')}),autor_id.eq.${request.user.userId}`)
            } else {
                query = query.eq('autor_id', request.user.userId)
            }
        }

        const { data, error } = await query
        if (error) return reply.code(500).send(fail('Error al obtener grupos', 'GS', 500))
        return reply.code(200).send(ok(data, 'GS', 200))
    })

    // POST /groups — crear grupo
    fastify.post('/', {
        schema: { body: createGroupBody },
    }, async (request, reply) => {
        if (!request.user.permissions.includes('group:add')) {
            return reply.code(403).send(fail('Sin permiso', 'GS', 403))
        }
        const { nombre, categoria, nivel, autor_email } = request.body

        // Resolver autor_id: si se envía autor_email y el usuario tiene permisos, buscar ese usuario
        let autor_id = request.user.userId
        if (autor_email && request.user.permissions.includes('users:view')) {
            const { data: u } = await supabase
                .from('usuarios').select('id').eq('email', autor_email).maybeSingle()
            if (u) autor_id = u.id
        }

        const { data, error } = await supabase
            .from('grupos')
            .insert({ nombre, categoria, nivel, autor_id })
            .select('id, nombre, categoria, nivel, autor_id, created_at')
            .single()

        if (error) return reply.code(500).send(fail('Error al crear grupo', 'GS', 500))
        return reply.code(201).send(ok(data, 'GS', 201, 'Grupo creado exitosamente'))
    })

    // PUT /groups/:id — editar grupo
    fastify.put('/:id', {
        schema: { body: createGroupBody },
    }, async (request, reply) => {
        const { data: group } = await supabase
            .from('grupos').select('autor_id').eq('id', request.params.id).maybeSingle()

        const isAuthor = group?.autor_id === request.user.userId
        if (!request.user.permissions.includes('group:edit') && !isAuthor) {
            return reply.code(403).send(fail('Sin permiso', 'GS', 403))
        }
        const { nombre, categoria, nivel } = request.body
        const { data, error } = await supabase
            .from('grupos')
            .update({ nombre, categoria, nivel })
            .eq('id', request.params.id)
            .select('id, nombre, categoria, nivel, autor_id, created_at')
            .single()

        if (error || !data) return reply.code(404).send(fail('Grupo no encontrado', 'GS', 404))
        return reply.code(200).send(ok(data, 'GS', 200))
    })

    // DELETE /groups/:id — eliminar grupo
    fastify.delete('/:id', async (request, reply) => {
        const { data: group } = await supabase
            .from('grupos').select('autor_id').eq('id', request.params.id).maybeSingle()

        const isAuthor = group?.autor_id === request.user.userId
        if (!request.user.permissions.includes('group:delete') && !isAuthor) {
            return reply.code(403).send(fail('Sin permiso', 'GS', 403))
        }
        const { error } = await supabase
            .from('grupos')
            .delete()
            .eq('id', request.params.id)

        if (error) return reply.code(500).send(fail('Error al eliminar grupo', 'GS', 500))
        return reply.code(200).send(ok(null, 'GS', 200, 'Grupo eliminado'))
    })

    // GET /groups/:id/members
    fastify.get('/:id/members', async (request, reply) => {
        // Verificar si es miembro o tiene permiso global
        const { data: isMember } = await supabase
            .from('grupo_miembros')
            .select('id')
            .eq('grupo_id', request.params.id)
            .eq('usuario_id', request.user.userId)
            .maybeSingle()

        if (!request.user.permissions.includes('group:view') && !isMember) {
            return reply.code(403).send(fail('Sin permiso para ver miembros', 'GS', 403))
        }
        const { data, error } = await supabase
            .from('grupo_miembros')
            .select('id, usuario_id, usuarios(email, full_name)')
            .eq('grupo_id', request.params.id)

        if (error) return reply.code(500).send(fail('Error al obtener miembros', 'GS', 500))
        return reply.code(200).send(ok(data, 'GS', 200))
    })

    // POST /groups/:id/members — añadir miembro
    fastify.post('/:id/members', {
        schema: { body: memberBody },
    }, async (request, reply) => {
        const { data: group } = await supabase
            .from('grupos').select('autor_id').eq('id', request.params.id).maybeSingle()

        const isAuthor = group?.autor_id === request.user.userId
        if (!request.user.permissions.includes('group:edit') && !isAuthor) {
            return reply.code(403).send(fail('Sin permiso', 'GS', 403))
        }
        const { usuario_id } = request.body
        const { data, error } = await supabase
            .from('grupo_miembros')
            .insert({ grupo_id: Number(request.params.id), usuario_id })
            .select('id, grupo_id, usuario_id')
            .single()

        if (error) return reply.code(409).send(fail('El usuario ya es miembro o no existe', 'GS', 409))
        return reply.code(201).send(ok(data, 'GS', 201, 'Miembro añadido'))
    })

    // DELETE /groups/:id/members/:userId — quitar miembro
    fastify.delete('/:id/members/:userId', async (request, reply) => {
        const { data: group } = await supabase
            .from('grupos').select('autor_id').eq('id', request.params.id).maybeSingle()

        const isAuthor = group?.autor_id === request.user.userId
        if (!request.user.permissions.includes('group:edit') && !isAuthor) {
            return reply.code(403).send(fail('Sin permiso', 'GS', 403))
        }
        const { error } = await supabase
            .from('grupo_miembros')
            .delete()
            .eq('grupo_id', request.params.id)
            .eq('usuario_id', request.params.userId)

        if (error) return reply.code(500).send(fail('Error al quitar miembro', 'GS', 500))
        return reply.code(200).send(ok(null, 'GS', 200, 'Miembro eliminado'))
    })

    // GET /groups/:id/member-permissions/:userId — permisos de un miembro en un grupo
    fastify.get('/:id/member-permissions/:userId', async (request, reply) => {
        const { data: group } = await supabase
            .from('grupos').select('autor_id').eq('id', request.params.id).maybeSingle()

        const isAuthor = group?.autor_id === request.user.userId
        if (!request.user.permissions.includes('group:view') && !isAuthor) {
            return reply.code(403).send(fail('Sin permiso', 'GS', 403))
        }
        const { data, error } = await supabase
            .from('grupo_miembro_permisos')
            .select('permiso')
            .eq('grupo_id', request.params.id)
            .eq('usuario_id', request.params.userId)

        if (error) return reply.code(500).send(fail('Error al obtener permisos', 'GS', 500))
        return reply.code(200).send(ok((data || []).map(r => r.permiso), 'GS', 200))
    })

    // PUT /groups/:id/member-permissions/:userId — asignar permisos a un miembro en un grupo
    fastify.put('/:id/member-permissions/:userId', async (request, reply) => {
        const { data: group } = await supabase
            .from('grupos').select('autor_id').eq('id', request.params.id).maybeSingle()

        const isAuthor = group?.autor_id === request.user.userId
        if (!request.user.permissions.includes('group:edit') && !isAuthor) {
            return reply.code(403).send(fail('Sin permiso', 'GS', 403))
        }
        const { permissions } = request.body ?? {}
        if (!Array.isArray(permissions)) {
            return reply.code(400).send(fail('permissions debe ser un array', 'GS', 400))
        }
        const groupId = Number(request.params.id)
        const userId  = request.params.userId

        await supabase.from('grupo_miembro_permisos')
            .delete()
            .eq('grupo_id', groupId)
            .eq('usuario_id', userId)

        if (permissions.length > 0) {
            await supabase.from('grupo_miembro_permisos').insert(
                permissions.map((p) => ({ grupo_id: groupId, usuario_id: userId, permiso: p }))
            )
        }

        return reply.code(200).send(ok(permissions, 'GS', 200, 'Permisos actualizados'))
    })
}

module.exports = groupsRoutes
