'use strict'
const supabase = require('../db')
const { ok, fail } = require('../../../shared/response')
const { updateUserBody, permissionsBody, createUserBody } = require('../../../shared/schemas/user.schemas')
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

    // POST /users — crear usuario (requiere user:add)
    fastify.post('/', {
        schema: { body: createUserBody },
    }, async (request, reply) => {
        if (!request.user.permissions.includes('user:add')) {
            return reply.code(403).send(fail('Sin permiso', 'US', 403))
        }
        const bcrypt = require('bcryptjs')
        const { nombre, apellido, email, activo = true, grupo_id } = request.body
        const full_name = `${nombre} ${apellido}`

        const { data: exists } = await supabase
            .from('usuarios').select('id').eq('email', email).maybeSingle()
        if (exists) return reply.code(409).send(fail('Email ya registrado', 'US', 409))

        // Auto-generate unique usuario from email prefix
        const base = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '_')
        let usuario = base, suffix = 1
        while (true) {
            const { data: taken } = await supabase
                .from('usuarios').select('id').eq('usuario', usuario).maybeSingle()
            if (!taken) break
            usuario = `${base}${suffix++}`
        }

        const password_hash = await bcrypt.hash('Temp@12345', 10)
        const { data: newUser, error } = await supabase
            .from('usuarios')
            .insert({ usuario, email, password_hash, full_name, activo })
            .select('id, usuario, email, full_name, activo')
            .single()
        if (error) return reply.code(500).send(fail('Error al crear usuario', 'US', 500))

        // Asignar permisos por defecto
        const { data: defaultPerms } = await supabase
            .from('permisos').select('id').in('clave', ['group:view', 'ticket:view'])
        if (defaultPerms?.length > 0) {
            await supabase.from('usuario_permisos').insert(
                defaultPerms.map((p) => ({ usuario_id: newUser.id, permiso_id: p.id }))
            )
        }

        // Añadir al grupo si se especificó
        if (grupo_id) {
            await supabase.from('grupo_miembros')
                .insert({ grupo_id: Number(grupo_id), usuario_id: newUser.id })
        }

        return reply.code(201).send(ok(newUser, 'US', 201, 'Usuario creado. Contraseña temporal: Temp@12345'))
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
    // GET /permissions — lista todos los permisos disponibles en el sistema
    fastify.get('/permissions', async (request, reply) => {
        const { data, error } = await supabase
            .from('permisos')
            .select('id, clave, descripcion')
        if (error) return reply.code(500).send(fail('Error al obtener catálogo de permisos', 'US', 500))
        return reply.code(200).send(ok(data, 'US', 200))
    })
}

module.exports = usersRoutes
