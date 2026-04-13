'use strict'
require('dotenv').config()
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const buildApp = require('../src/app')
const supabase = require('../src/db')

let app
let adminToken
let testUserId

before(async () => {
    app = buildApp({ logger: false })
    await app.ready()

    const loginRes = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { email: 'admin@miapp.com', password: 'Admin@12345' },
    })
    adminToken = JSON.parse(loginRes.body).data.token

    const bcrypt = require('bcryptjs')
    const hash = await bcrypt.hash('Crud@12345', 10)
    const { data } = await supabase
        .from('usuarios')
        .insert({
            usuario:       `crud${Date.now()}`,
            email:         `crud-${Date.now()}@test.com`,
            password_hash: hash,
            full_name:     'CRUD Test User',
            activo:        true,
        })
        .select('id')
        .single()
    testUserId = data.id
})

after(async () => {
    await supabase.from('usuario_permisos').delete().eq('usuario_id', testUserId)
    await supabase.from('usuarios').delete().eq('id', testUserId)
    await app.close()
})

test('GET /users - lista todos los usuarios', async () => {
    const res = await app.inject({
        method: 'GET',
        url: '/users',
        headers: { authorization: `Bearer ${adminToken}` },
    })
    assert.equal(res.statusCode, 200)
    const body = JSON.parse(res.body)
    assert.equal(body.success, true)
    assert.ok(Array.isArray(body.data))
    assert.ok(body.data.length >= 1)
})

test('GET /users - sin token retorna 401', async () => {
    const res = await app.inject({ method: 'GET', url: '/users' })
    assert.equal(res.statusCode, 401)
})

test('GET /users/:id - retorna usuario por id', async () => {
    const res = await app.inject({
        method: 'GET',
        url: `/users/${testUserId}`,
        headers: { authorization: `Bearer ${adminToken}` },
    })
    assert.equal(res.statusCode, 200)
    const body = JSON.parse(res.body)
    assert.equal(body.success, true)
    assert.equal(body.data.id, testUserId)
    assert.ok(!body.data.password_hash, 'no debe exponer el hash')
})

test('PUT /users/:id - actualiza full_name', async () => {
    const res = await app.inject({
        method: 'PUT',
        url: `/users/${testUserId}`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { full_name: 'CRUD Updated' },
    })
    assert.equal(res.statusCode, 200)
    const body = JSON.parse(res.body)
    assert.equal(body.data.full_name, 'CRUD Updated')
})

test('GET /users/:id/permissions - lista permisos del usuario', async () => {
    const res = await app.inject({
        method: 'GET',
        url: `/users/${testUserId}/permissions`,
        headers: { authorization: `Bearer ${adminToken}` },
    })
    assert.equal(res.statusCode, 200)
    const body = JSON.parse(res.body)
    assert.ok(Array.isArray(body.data))
})

test('PUT /users/:id/permissions - asigna permisos', async () => {
    const res = await app.inject({
        method: 'PUT',
        url: `/users/${testUserId}/permissions`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { permissions: ['group:view', 'ticket:view'] },
    })
    assert.equal(res.statusCode, 200)
    const body = JSON.parse(res.body)
    assert.ok(body.data.permissions.includes('group:view'))
    assert.ok(body.data.permissions.includes('ticket:view'))
})

test('DELETE /users/:id - elimina usuario', async () => {
    const bcrypt = require('bcryptjs')
    const hash = await bcrypt.hash('Del@12345', 10)
    const { data } = await supabase
        .from('usuarios')
        .insert({ usuario: `del${Date.now()}`, email: `del-${Date.now()}@test.com`, password_hash: hash, full_name: 'Del User', activo: true })
        .select('id')
        .single()

    const res = await app.inject({
        method: 'DELETE',
        url: `/users/${data.id}`,
        headers: { authorization: `Bearer ${adminToken}` },
    })
    assert.equal(res.statusCode, 200)
    assert.equal(JSON.parse(res.body).success, true)
})
