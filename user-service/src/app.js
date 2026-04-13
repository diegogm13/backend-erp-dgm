'use strict'
const fastify = require('fastify')

function buildApp(opts = {}) {
    const app = fastify({ logger: opts.logger ?? true })

    app.register(require('@fastify/jwt'), {
        secret: process.env.JWT_SECRET || 'dev_secret',
    })

    app.register(require('./routes/auth.routes'))
    app.register(require('./routes/users.routes'), { prefix: '/users' })

    return app
}

module.exports = buildApp
