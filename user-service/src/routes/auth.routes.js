'use strict'
const bcrypt   = require('bcryptjs')
const supabase = require('../db')
const { ok, fail } = require('../../../shared/response')
const { loginBody, registerBody } = require('../../../shared/schemas/auth.schemas')

async function getGlobalPermissions(userId) {
    const { data } = await supabase
        .from('usuario_permisos')
        .select('permisos(clave)')
        .eq('usuario_id', userId)
    return (data || []).map((r) => r.permisos.clave)
}

async function getGroupPermissions(userId) {
    const { data } = await supabase
        .from('grupo_miembro_permisos')
        .select('grupo_id, permiso')
        .eq('usuario_id', userId)
    const map = {}
    for (const row of (data || [])) {
        const key = String(row.grupo_id)
        if (!map[key]) map[key] = []
        map[key].push(row.permiso)
    }
    return map
}

async function authRoutes(fastify) {
    // POST /auth/login
    fastify.post('/auth/login', {
        schema: { body: loginBody },
    }, async (request, reply) => {
        const { email, password } = request.body

        const { data: usuario, error } = await supabase
            .from('usuarios')
            .select('id, email, full_name, password_hash, activo')
            .eq('email', email)
            .single()

        if (error || !usuario)
            return reply.code(401).send(fail('Credenciales inválidas', 'US', 401))

        if (!usuario.activo)
            return reply.code(401).send(fail('Usuario inactivo', 'US', 401))

        const valid = await bcrypt.compare(password, usuario.password_hash)
        if (!valid)
            return reply.code(401).send(fail('Credenciales inválidas', 'US', 401))

        const [permissions, groupPermissions] = await Promise.all([
            getGlobalPermissions(usuario.id),
            getGroupPermissions(usuario.id),
        ])

        const token = fastify.jwt.sign(
            { userId: usuario.id, email: usuario.email, permissions, groupPermissions },
            { expiresIn: '24h' }
        )

        return reply.code(200).send(ok({
            token,
            user: { id: usuario.id, email: usuario.email, full_name: usuario.full_name, permissions, groupPermissions },
        }, 'US', 200, 'Login exitoso'))
    })

    // POST /auth/register
    fastify.post('/auth/register', {
        schema: { body: registerBody },
    }, async (request, reply) => {
        const { usuario, email, password, full_name, address, phone, birth_date } = request.body

        const { data: exists } = await supabase
            .from('usuarios')
            .select('id')
            .or(`email.eq.${email},usuario.eq.${usuario}`)
            .limit(1)
            .maybeSingle()

        if (exists)
            return reply.code(409).send(fail('Email o usuario ya registrado', 'US', 409))

        const password_hash = await bcrypt.hash(password, 10)
        const { data: newUser, error } = await supabase
            .from('usuarios')
            .insert({ usuario, email, password_hash, full_name, address, phone, birth_date, activo: true })
            .select('id')
            .single()

        if (error)
            return reply.code(500).send(fail('Error al crear usuario', 'US', 500))

        const { data: defaultPerms } = await supabase
            .from('permisos')
            .select('id')
            .in('clave', ['group:view', 'ticket:view'])

        if (defaultPerms?.length > 0) {
            await supabase.from('usuario_permisos').insert(
                defaultPerms.map((p) => ({ usuario_id: newUser.id, permiso_id: p.id }))
            )
        }

        return reply.code(201).send(ok({ id: newUser.id }, 'US', 201, 'Usuario creado exitosamente'))
    })

    // GET /auth/permissions/group/:groupId — refrescar permisos de un grupo
    fastify.get('/auth/permissions/group/:groupId', async (request, reply) => {
        try {
            await request.jwtVerify()
        } catch {
            return reply.code(401).send(fail('Token inválido o ausente', 'US', 401))
        }
        const { groupId } = request.params
        const { data } = await supabase
            .from('grupo_miembro_permisos')
            .select('permiso')
            .eq('usuario_id', request.user.userId)
            .eq('grupo_id', groupId)

        const permisos = (data || []).map((r) => r.permiso)
        return reply.code(200).send(ok(permisos, 'US', 200))
    })

    // POST /auth/logout
    fastify.post('/auth/logout', async (request, reply) => {
        if (request.method === 'OPTIONS') return
        try {
            await request.jwtVerify()
        } catch {
            return reply.code(401).send(fail('Token inválido o ausente', 'US', 401))
        }
        return reply.code(200).send(ok(null, 'US', 200, 'Sesión cerrada'))
    })
}

module.exports = authRoutes
