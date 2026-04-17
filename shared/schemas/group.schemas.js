'use strict'

const groupResponse = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'GroupResponse',
    type: 'object',
    properties: {
        success: { type: 'boolean' },
        message: { type: 'string' },
        data: {
            type: 'object',
            properties: {
                id:         { type: 'integer' },
                nombre:     { type: 'string' },
                categoria:  { type: 'string' },
                nivel:      { type: 'string' },
                autor_id:   { type: 'string' },
                created_at: { type: 'string' },
            },
        },
    },
}

const createGroupBody = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'CreateGroupBody',
    type: 'object',
    required: ['nombre', 'categoria', 'nivel'],
    properties: {
        nombre:      { type: 'string', minLength: 2, maxLength: 100 },
        categoria:   { type: 'string', enum: ['Tecnología', 'Marketing', 'Ventas', 'Operaciones'] },
        nivel:       { type: 'string', enum: ['Básico', 'Intermedio', 'Avanzado'] },
        autor_email: { type: 'string', format: 'email' },
    },
    additionalProperties: false,
}

const memberBody = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'MemberBody',
    type: 'object',
    required: ['usuario_id'],
    properties: {
        usuario_id: { type: 'string', format: 'uuid' },
    },
    additionalProperties: false,
}

module.exports = { groupResponse, createGroupBody, memberBody }
