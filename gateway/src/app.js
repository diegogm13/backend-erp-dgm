'use strict'
const fastify     = require('fastify')
const httpProxy   = require('@fastify/http-proxy')
const { ok, fail }            = require('../../shared/response')
const { requiredPermission }  = require('./permissions')
const { insertLog, upsertMetrica } = require('../../shared/logger')

const PUBLIC_URLS = ['/auth/login', '/auth/register']

function buildApp(opts = {}) {
    const app = fastify({ logger: opts.logger ?? true })

    // ── CORS ────────────────────────────────────────────────────────────────
    app.register(require('@fastify/cors'), {
        origin: 'http://localhost:4200',
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
        credentials: true,
    })

    // ── Rate limiting ────────────────────────────────────────────────────────
    app.register(require('@fastify/rate-limit'), {
        max: 100,
        timeWindow: '1 minute',
        errorResponseBuilder: () => fail('Too many requests', 'GW', 429),
    })

    // ── JWT ──────────────────────────────────────────────────────────────────
    app.register(require('@fastify/jwt'), {
        secret: process.env.JWT_SECRET || 'dev_secret',
    })

    // ── Health endpoint ──────────────────────────────────────────────────────
    app.get('/health', async (_req, reply) => {
        return reply.code(200).send(ok({ status: 'ok', ts: new Date().toISOString() }, 'GW', 200, 'Gateway healthy'))
    })

    // ── Auth + Permission hook ───────────────────────────────────────────────
    app.addHook('onRequest', async (request, reply) => {
        if (request.method === 'OPTIONS') return
        if (request.url === '/health') return

        const isPublic = PUBLIC_URLS.includes(request.url.split('?')[0])
        if (isPublic) return

        // 1. Validar JWT
        try {
            await request.jwtVerify()
        } catch {
            return reply.code(401).send(fail('Token inválido o ausente', 'GW', 401))
        }

        // 2. Verificar permiso específico del endpoint
        const required = requiredPermission(request.method, request.url)
        if (required) {
            const perms = request.user?.permissions ?? []
            if (!perms.includes(required)) {
                return reply.code(403).send(fail(`Permiso requerido: ${required}`, 'GW', 403))
            }
        }
    })

    // ── Log + Métrica hook (fire-and-forget) ─────────────────────────────────
    app.addHook('onResponse', async (request, reply) => {
        if (request.method === 'OPTIONS' || request.url === '/health') return
        const duracion = Math.round(reply.elapsedTime)
        const usuarioId = request.user?.userId ?? null
        const ip = request.ip

        insertLog({
            servicio:   'gateway',
            metodo:     request.method,
            endpoint:   request.url.split('?')[0],
            usuarioId,
            ip,
            statusCode: reply.statusCode,
            duracionMs: duracion,
            errorMsg:   reply.statusCode >= 400 ? reply.raw.statusMessage ?? null : null,
        })

        upsertMetrica({
            servicio:  'gateway',
            metodo:    request.method,
            endpoint:  request.url.split('?')[0],
            duracionMs: duracion,
        })
    })

    // ── Proxies ───────────────────────────────────────────────────────────────
    const userUrl   = process.env.USER_SERVICE_URL   || 'http://localhost:3001'
    const groupUrl  = process.env.GROUP_SERVICE_URL  || 'http://localhost:3002'
    const ticketUrl = process.env.TICKET_SERVICE_URL || 'http://localhost:3003'

    app.register(httpProxy, { upstream: userUrl,   prefix: '/auth',    rewritePrefix: '/auth'    })
    app.register(httpProxy, { upstream: userUrl,   prefix: '/users',   rewritePrefix: '/users'   })
    app.register(httpProxy, { upstream: groupUrl,  prefix: '/groups',  rewritePrefix: '/groups'  })
    app.register(httpProxy, { upstream: ticketUrl, prefix: '/tickets', rewritePrefix: '/tickets' })

    return app
}

module.exports = buildApp
