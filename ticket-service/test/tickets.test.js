'use strict'
require('dotenv').config()
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const buildApp = require('../src/app')
const supabase = require('../src/db')

let app
let adminToken
let testTicketId

before(async () => {
    app = buildApp({ logger: false })
    await app.ready()

    const { data: usuario } = await supabase
        .from('usuarios')
        .select('id, email')
        .eq('email', 'admin@miapp.com')
        .single()

    const { data: permisoRows } = await supabase
        .from('usuario_permisos')
        .select('permisos(clave)')
        .eq('usuario_id', usuario.id)

    const permissions = permisoRows.map((r) => r.permisos.clave)
    adminToken = app.jwt.sign(
        { userId: usuario.id, email: usuario.email, permissions },
        { expiresIn: '1h' }
    )
})

after(async () => {
    if (testTicketId) {
        await supabase.from('ticket_comentarios').delete().eq('ticket_id', testTicketId)
        await supabase.from('ticket_historial').delete().eq('ticket_id', testTicketId)
        await supabase.from('tickets').delete().eq('id', testTicketId)
    }
    await app.close()
})

test('GET /tickets - sin token retorna 401', async () => {
    const res = await app.inject({ method: 'GET', url: '/tickets' })
    assert.equal(res.statusCode, 401)
})

test('GET /tickets?grupoId=1 - lista tickets del grupo', async () => {
    const res = await app.inject({
        method: 'GET',
        url: '/tickets?grupoId=1',
        headers: { authorization: `Bearer ${adminToken}` },
    })
    assert.equal(res.statusCode, 200)
    const body = JSON.parse(res.body)
    assert.equal(body.success, true)
    assert.ok(Array.isArray(body.data))
    assert.ok(body.data.length >= 1)
})

test('POST /tickets - crea ticket nuevo', async () => {
    const res = await app.inject({
        method: 'POST',
        url: '/tickets',
        headers: { authorization: `Bearer ${adminToken}` },
        payload: {
            titulo:       `Ticket Test ${Date.now()}`,
            descripcion:  'Descripción de prueba para test automatizado',
            prioridad:    'Media',
            fecha_limite: '2026-12-31',
            grupo_id:     1,
        },
    })
    assert.equal(res.statusCode, 201)
    const body = JSON.parse(res.body)
    assert.equal(body.success, true)
    assert.ok(body.data.id)
    testTicketId = body.data.id
})

test('PUT /tickets/:id - edita ticket', async () => {
    const res = await app.inject({
        method: 'PUT',
        url: `/tickets/${testTicketId}`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { titulo: 'Ticket Editado', descripcion: 'Descripción actualizada en test' },
    })
    assert.equal(res.statusCode, 200)
    const body = JSON.parse(res.body)
    assert.equal(body.data.titulo, 'Ticket Editado')
})

test('PATCH /tickets/:id/estado - cambia estado a En Progreso', async () => {
    const res = await app.inject({
        method: 'PATCH',
        url: `/tickets/${testTicketId}/estado`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { estado_id: 2 },  // 2 = En Progreso
    })
    assert.equal(res.statusCode, 200)
    const body = JSON.parse(res.body)
    assert.equal(body.data.estado_id, 2)
})

test('POST /tickets/:id/comments - añade comentario', async () => {
    const res = await app.inject({
        method: 'POST',
        url: `/tickets/${testTicketId}/comments`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { texto: 'Comentario de prueba desde test automatizado' },
    })
    assert.equal(res.statusCode, 201)
    const body = JSON.parse(res.body)
    assert.equal(body.success, true)
    assert.ok(body.data.id)
})

test('GET /tickets/:id/history - ver historial', async () => {
    const res = await app.inject({
        method: 'GET',
        url: `/tickets/${testTicketId}/history`,
        headers: { authorization: `Bearer ${adminToken}` },
    })
    assert.equal(res.statusCode, 200)
    const body = JSON.parse(res.body)
    assert.ok(Array.isArray(body.data))
    assert.ok(body.data.length >= 1)
})

test('DELETE /tickets/:id - elimina ticket', async () => {
    const res = await app.inject({
        method: 'DELETE',
        url: `/tickets/${testTicketId}`,
        headers: { authorization: `Bearer ${adminToken}` },
    })
    assert.equal(res.statusCode, 200)
    assert.equal(JSON.parse(res.body).success, true)
    testTicketId = null
})
