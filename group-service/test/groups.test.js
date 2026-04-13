'use strict'
require('dotenv').config()
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const buildApp = require('../src/app')
const supabase = require('../src/db')

let app
let adminToken
let testGroupId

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
    if (testGroupId) {
        await supabase.from('grupo_miembros').delete().eq('grupo_id', testGroupId)
        await supabase.from('grupos').delete().eq('id', testGroupId)
    }
    await app.close()
})

test('GET /groups - lista grupos del usuario', async () => {
    const res = await app.inject({
        method: 'GET',
        url: '/groups',
        headers: { authorization: `Bearer ${adminToken}` },
    })
    assert.equal(res.statusCode, 200)
    const body = JSON.parse(res.body)
    assert.equal(body.success, true)
    assert.ok(Array.isArray(body.data))
    assert.ok(body.data.length >= 1)
})

test('GET /groups - sin token retorna 401', async () => {
    const res = await app.inject({ method: 'GET', url: '/groups' })
    assert.equal(res.statusCode, 401)
})

test('POST /groups - crea grupo nuevo', async () => {
    const res = await app.inject({
        method: 'POST',
        url: '/groups',
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { nombre: `Grupo Test ${Date.now()}`, categoria: 'Tecnología', nivel: 'Básico' },
    })
    assert.equal(res.statusCode, 201)
    const body = JSON.parse(res.body)
    assert.equal(body.success, true)
    assert.ok(body.data.id)
    testGroupId = body.data.id
})

test('PUT /groups/:id - edita grupo', async () => {
    const res = await app.inject({
        method: 'PUT',
        url: `/groups/${testGroupId}`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { nombre: 'Grupo Editado', categoria: 'Marketing', nivel: 'Avanzado' },
    })
    assert.equal(res.statusCode, 200)
    const body = JSON.parse(res.body)
    assert.equal(body.data.nombre, 'Grupo Editado')
})

test('GET /groups/:id/members - lista miembros', async () => {
    const res = await app.inject({
        method: 'GET',
        url: `/groups/${testGroupId}/members`,
        headers: { authorization: `Bearer ${adminToken}` },
    })
    assert.equal(res.statusCode, 200)
    const body = JSON.parse(res.body)
    assert.ok(Array.isArray(body.data))
})

test('POST /groups/:id/members - añade miembro', async () => {
    const { data: usuario } = await supabase
        .from('usuarios')
        .select('id')
        .eq('email', 'usuario@miapp.com')
        .single()

    const res = await app.inject({
        method: 'POST',
        url: `/groups/${testGroupId}/members`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { usuario_id: usuario.id },
    })
    assert.equal(res.statusCode, 201)
    assert.equal(JSON.parse(res.body).success, true)
})

test('DELETE /groups/:id/members/:userId - quita miembro', async () => {
    const { data: usuario } = await supabase
        .from('usuarios')
        .select('id')
        .eq('email', 'usuario@miapp.com')
        .single()

    const res = await app.inject({
        method: 'DELETE',
        url: `/groups/${testGroupId}/members/${usuario.id}`,
        headers: { authorization: `Bearer ${adminToken}` },
    })
    assert.equal(res.statusCode, 200)
    assert.equal(JSON.parse(res.body).success, true)
})

test('DELETE /groups/:id - elimina grupo', async () => {
    const res = await app.inject({
        method: 'DELETE',
        url: `/groups/${testGroupId}`,
        headers: { authorization: `Bearer ${adminToken}` },
    })
    assert.equal(res.statusCode, 200)
    assert.equal(JSON.parse(res.body).success, true)
    testGroupId = null
})
