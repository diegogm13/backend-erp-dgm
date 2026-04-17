'use strict'
const supabase = require('../db')
const { ok, fail } = require('../../../shared/response')
const { createTicketBody, updateTicketBody, estadoBody, comentarioBody } = require('../../../shared/schemas/ticket.schemas')
const { insertLog, upsertMetrica } = require('../../../shared/logger')

async function ticketsRoutes(fastify) {
    fastify.addHook('onRequest', async (request, reply) => {
        if (request.method === 'OPTIONS') return
        try {
            await request.jwtVerify()
        } catch {
            return reply.code(401).send(fail('Token inválido o ausente', 'TS', 401))
        }
    })

    fastify.addHook('onResponse', async (request, reply) => {
        if (request.method === 'OPTIONS') return
        insertLog({
            servicio: 'ticket',
            metodo: request.method,
            endpoint: request.url.split('?')[0],
            usuarioId: request.user?.userId ?? null,
            ip: request.ip,
            statusCode: reply.statusCode,
            duracionMs: Math.round(reply.elapsedTime),
        })
        upsertMetrica({
            servicio: 'ticket',
            metodo: request.method,
            endpoint: request.url.split('?')[0],
            duracionMs: Math.round(reply.elapsedTime),
        })
    })

    // GET /tickets?grupoId= — tickets de un grupo
    fastify.get('/', async (request, reply) => {
        const { grupoId, mine } = request.query

        // Verificar si tiene permiso para este grupo específico (Modelo Estricto: el grupo manda)
        const groupPerms = request.user.groupPermissions?.[String(grupoId)] ?? []
        
        if (grupoId) {
            if (!groupPerms.includes('ticket:view')) {
                return reply.code(403).send(fail('Sin permiso para ver este grupo (se requiere ticket:view en el grupo)', 'TS', 403))
            }
        } else {
            // Si no hay grupoId, se requiere permiso global
            if (!request.user.permissions.includes('ticket:view')) {
                return reply.code(403).send(fail('Sin permiso global para ver tickets', 'TS', 403))
            }
        }

        let query = supabase
            .from('tickets')
            .select('id, titulo, descripcion, estado_id, ticket_estados(nombre), prioridad, asignado_a, creador_id, fecha_creacion, fecha_limite, grupo_id')

        if (grupoId) query = query.eq('grupo_id', grupoId)

        // ?mine=true → tickets donde el usuario es asignado O creador
        if (mine === 'true') {
            const uid = request.user.userId
            query = query.or(`asignado_a.eq.${uid},creador_id.eq.${uid}`)
        }

        const { data, error } = await query
        if (error) return reply.code(500).send(fail('Error al obtener tickets', 'TS', 500))
        return reply.code(200).send(ok(data, 'TS', 200))
    })

    // POST /tickets — crear ticket
    fastify.post('/', {
        schema: { body: createTicketBody },
    }, async (request, reply) => {
        const { titulo, descripcion, prioridad, asignado_a, fecha_limite, grupo_id } = request.body
        const groupPerms = request.user.groupPermissions?.[String(grupo_id)] ?? []
 
        if (!groupPerms.includes('ticket:add')) {
            return reply.code(403).send(fail('Sin permiso para añadir tickets en este grupo (se requiere ticket:add en el grupo)', 'TS', 403))
        }

        // estado_id 1 = Pendiente por defecto
        const { data, error } = await supabase
            .from('tickets')
            .insert({
                titulo, descripcion,
                prioridad: prioridad || 'Media',
                asignado_a: asignado_a || null,
                creador_id: request.user.userId,
                fecha_limite,
                grupo_id,
                estado_id: 1,
            })
            .select('id, titulo, descripcion, estado_id, prioridad, asignado_a, creador_id, fecha_creacion, fecha_limite, grupo_id')
            .single()

        if (error) return reply.code(500).send(fail('Error al crear ticket', 'TS', 500))

        // Registrar en historial
        await supabase.from('ticket_historial').insert({
            ticket_id: data.id,
            autor_id: request.user.userId,
            cambio: 'Ticket creado',
        })

        return reply.code(201).send(ok(data, 'TS', 201, 'Ticket creado exitosamente'))
    })

    // PUT /tickets/:id — editar ticket
    fastify.put('/:id', {
        schema: { body: updateTicketBody },
    }, async (request, reply) => {
        // Fetch ticket first to check ownership and group
        const { data: existing } = await supabase
            .from('tickets')
            .select('creador_id, grupo_id')
            .eq('id', request.params.id)
            .single()

        if (!existing) return reply.code(404).send(fail('Ticket no encontrado', 'TS', 404))

        const groupPerms = request.user.groupPermissions?.[String(existing.grupo_id)] ?? []
        const canEdit    = groupPerms.includes('ticket:edit')

        if (!canEdit) {
            return reply.code(403).send(fail('Sin permiso para editar este ticket (se requiere ticket:edit)', 'TS', 403))
        }

        const { titulo, descripcion, prioridad, asignado_a, fecha_limite } = request.body
        const { data, error } = await supabase
            .from('tickets')
            .update({ titulo, descripcion, prioridad, asignado_a, fecha_limite })
            .eq('id', request.params.id)
            .select('id, titulo, descripcion, estado_id, prioridad, asignado_a, creador_id, fecha_creacion, fecha_limite, grupo_id')
            .single()

        if (error || !data) return reply.code(404).send(fail('Ticket no encontrado', 'TS', 404))

        await supabase.from('ticket_historial').insert({
            ticket_id: data.id,
            autor_id: request.user.userId,
            cambio: 'Ticket actualizado',
        })

        return reply.code(200).send(ok(data, 'TS', 200))
    })

    // PATCH /tickets/:id/estado — cambiar estado
    fastify.patch('/:id/estado', {
        schema: { body: estadoBody },
    }, async (request, reply) => {
        const { estado_id } = request.body

        // Fetch ticket to check ownership and group
        const { data: existing } = await supabase
            .from('tickets')
            .select('creador_id, asignado_a, grupo_id')
            .eq('id', request.params.id)
            .single()

        if (!existing) return reply.code(404).send(fail('Ticket no encontrado', 'TS', 404))

        const groupPerms   = request.user.groupPermissions?.[String(existing.grupo_id)] ?? []
        const canEditState = groupPerms.includes('ticket:edit_state')

        if (!canEditState) {
            return reply.code(403).send(fail('Sin permiso para cambiar el estado (se requiere ticket:edit_state)', 'TS', 403))
        }

        // Verificar que el estado existe
        const { data: estado } = await supabase
            .from('ticket_estados')
            .select('nombre')
            .eq('id', estado_id)
            .single()

        if (!estado) return reply.code(400).send(fail('Estado no válido', 'TS', 400))

        const { data, error } = await supabase
            .from('tickets')
            .update({ estado_id })
            .eq('id', request.params.id)
            .select('id, titulo, estado_id, prioridad, grupo_id')
            .single()

        if (error || !data) return reply.code(404).send(fail('Ticket no encontrado', 'TS', 404))

        await supabase.from('ticket_historial').insert({
            ticket_id: data.id,
            autor_id: request.user.userId,
            cambio: `Estado cambiado a ${estado.nombre}`,
        })

        return reply.code(200).send(ok(data, 'TS', 200))
    })

    // DELETE /tickets/:id — eliminar ticket
    fastify.delete('/:id', async (request, reply) => {
        const { data: existing } = await supabase
            .from('tickets')
            .select('creador_id, grupo_id')
            .eq('id', request.params.id)
            .single()

        if (!existing) return reply.code(404).send(fail('Ticket no encontrado', 'TS', 404))

        const groupPerms = request.user.groupPermissions?.[String(existing.grupo_id)] ?? []
        const canDelete  = groupPerms.includes('ticket:delete')

        if (!canDelete) {
            return reply.code(403).send(fail('Sin permiso para eliminar este ticket (se requiere ticket:delete)', 'TS', 403))
        }
        const { error } = await supabase
            .from('tickets')
            .delete()
            .eq('id', request.params.id)

        if (error) return reply.code(500).send(fail('Error al eliminar ticket', 'TS', 500))
        return reply.code(200).send(ok(null, 'TS', 200, 'Ticket eliminado'))
    })

    // POST /tickets/:id/comments — añadir comentario
    fastify.post('/:id/comments', {
        schema: { body: comentarioBody },
    }, async (request, reply) => {
        // Fetch ticket to check group permissions
        const { data: ticket } = await supabase
            .from('tickets')
            .select('grupo_id')
            .eq('id', request.params.id)
            .single()

        if (!ticket) return reply.code(404).send(fail('Ticket no encontrado', 'TS', 404))

        const groupPerms  = request.user.groupPermissions?.[String(ticket.grupo_id)] ?? []
        const hasViewPerm = request.user.permissions.includes('ticket:view') || groupPerms.includes('ticket:view')

        if (!hasViewPerm) {
            return reply.code(403).send(fail('Sin permiso para comentar (se requiere ticket:view)', 'TS', 403))
        }

        const { texto } = request.body
        const { data, error } = await supabase
            .from('ticket_comentarios')
            .insert({
                ticket_id: Number(request.params.id),
                autor_id: request.user.userId,
                texto,
            })
            .select('id, ticket_id, autor_id, texto, fecha')
            .single()

        if (error) return reply.code(500).send(fail('Error al añadir comentario', 'TS', 500))

        await supabase.from('ticket_historial').insert({
            ticket_id: Number(request.params.id),
            autor_id: request.user.userId,
            cambio: 'Comentario añadido',
        })

        return reply.code(201).send(ok(data, 'TS', 201, 'Comentario añadido'))
    })

    // GET /tickets/:id/history — ver historial
    fastify.get('/:id/history', async (request, reply) => {
        if (!request.user.permissions.includes('ticket:view')) {
            return reply.code(403).send(fail('Sin permiso', 'TS', 403))
        }
        const { data, error } = await supabase
            .from('ticket_historial')
            .select('id, ticket_id, autor_id, cambio, fecha, usuarios(email, full_name)')
            .eq('ticket_id', request.params.id)
            .order('fecha', { ascending: true })

        if (error) return reply.code(500).send(fail('Error al obtener historial', 'TS', 500))
        return reply.code(200).send(ok(data, 'TS', 200))
    })
}

module.exports = ticketsRoutes
