'use strict'
require('dotenv').config()
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const buildApp = require('../src/app')
const supabase = require('../src/db')

const TEST_EMAIL = `auth-test-${Date.now()}@test.com`
const TEST_PASS  = 'Test@12345'
let app

before(async () => {
    app = buildApp({ logger: false })
    await app.ready()

    const bcrypt = require('bcryptjs')
    const hash = await bcrypt.hash(TEST_PASS, 10)
    await supabase.from('usuarios').insert({
        usuario:       `testauth${Date.now()}`,
        email:         TEST_EMAIL,
        password_hash: hash,
        full_name:     'Test Auth User',
        activo:        true,
    })
})

after(async () => {
    const { data } = await supabase.from('usuarios').select('id').eq('email', TEST_EMAIL).single()
    if (data) {
        await supabase.from('usuario_permisos').delete().eq('usuario_id', data.id)
        await supabase.from('usuarios').delete().eq('id', data.id)
    }
    await app.close()
})

test('POST /auth/login - credenciales válidas retorna token', async () => {
    const res = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { email: TEST_EMAIL, password: TEST_PASS },
    })
    assert.equal(res.statusCode, 200)
    const body = JSON.parse(res.body)
    assert.equal(body.success, true)
    assert.ok(body.data.token, 'debe incluir token')
    assert.equal(body.data.user.email, TEST_EMAIL)
    assert.ok(Array.isArray(body.data.user.permissions))
})

test('POST /auth/login - password incorrecto retorna 401', async () => {
    const res = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { email: TEST_EMAIL, password: 'wrongpass' },
    })
    assert.equal(res.statusCode, 401)
    const body = JSON.parse(res.body)
    assert.equal(body.success, false)
})

test('POST /auth/login - email inexistente retorna 401', async () => {
    const res = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { email: 'noexiste@test.com', password: TEST_PASS },
    })
    assert.equal(res.statusCode, 401)
})

test('POST /auth/register - usuario nuevo creado correctamente', async () => {
    const newEmail = `new-${Date.now()}@test.com`
    const res = await app.inject({
        method: 'POST',
        url: '/auth/register',
        payload: {
            usuario:   `newuser${Date.now()}`,
            email:     newEmail,
            password:  'New@12345',
            full_name: 'Nuevo Usuario',
        },
    })
    assert.equal(res.statusCode, 201)
    const body = JSON.parse(res.body)
    assert.equal(body.success, true)
    assert.ok(body.data.id)
    await supabase.from('usuario_permisos').delete().eq('usuario_id', body.data.id)
    await supabase.from('usuarios').delete().eq('id', body.data.id)
})

test('POST /auth/register - email duplicado retorna 409', async () => {
    const res = await app.inject({
        method: 'POST',
        url: '/auth/register',
        payload: {
            usuario:   `dup${Date.now()}`,
            email:     TEST_EMAIL,
            password:  'Dup@12345',
            full_name: 'Duplicado',
        },
    })
    assert.equal(res.statusCode, 409)
    const body = JSON.parse(res.body)
    assert.equal(body.success, false)
})

test('POST /auth/logout - retorna 200 con token válido', async () => {
    const loginRes = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { email: TEST_EMAIL, password: TEST_PASS },
    })
    const { token } = JSON.parse(loginRes.body).data

    const logoutRes = await app.inject({
        method: 'POST',
        url: '/auth/logout',
        headers: { authorization: `Bearer ${token}` },
    })
    assert.equal(logoutRes.statusCode, 200)
    const body = JSON.parse(logoutRes.body)
    assert.equal(body.success, true)
})
