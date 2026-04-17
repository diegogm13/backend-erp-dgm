'use strict'

const ticketResponse = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'TicketResponse',
    type: 'object',
    properties: {
        success: { type: 'boolean' },
        message: { type: 'string' },
        data: {
            type: 'object',
            properties: {
                id:             { type: 'integer' },
                titulo:         { type: 'string' },
                descripcion:    { type: 'string' },
                estado_id:      { type: 'integer' },
                prioridad:      { type: 'string' },
                asignado_a:     { type: 'string' },
                creador_id:     { type: 'string' },
                fecha_creacion: { type: 'string' },
                fecha_limite:   { type: 'string' },
                grupo_id:       { type: 'integer' },
            },
        },
    },
}

const createTicketBody = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'CreateTicketBody',
    type: 'object',
    required: ['titulo', 'descripcion', 'fecha_limite', 'grupo_id'],
    properties: {
        titulo:       { type: 'string', minLength: 3, maxLength: 200 },
        descripcion:  { type: 'string', minLength: 5 },
        prioridad:    { type: 'string', enum: ['Baja', 'Media', 'Alta', 'Crítica'] },
        asignado_a:   { anyOf: [{ type: 'string', format: 'uuid' }, { type: 'null' }] },
        fecha_limite: { type: 'string', format: 'date' },
        grupo_id:     { type: 'integer' },
    },
    additionalProperties: false,
}

const updateTicketBody = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'UpdateTicketBody',
    type: 'object',
    properties: {
        titulo:       { type: 'string', minLength: 3, maxLength: 200 },
        descripcion:  { type: 'string', minLength: 5 },
        prioridad:    { type: 'string', enum: ['Baja', 'Media', 'Alta', 'Crítica'] },
        asignado_a:   { anyOf: [{ type: 'string', format: 'uuid' }, { type: 'null' }] },
        fecha_limite: { type: 'string', format: 'date' },
    },
    additionalProperties: false,
}

const estadoBody = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'EstadoBody',
    type: 'object',
    required: ['estado_id'],
    properties: {
        estado_id: { type: 'integer', minimum: 1 },
    },
    additionalProperties: false,
}

const comentarioBody = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'ComentarioBody',
    type: 'object',
    required: ['texto'],
    properties: {
        texto: { type: 'string', minLength: 1 },
    },
    additionalProperties: false,
}

module.exports = { ticketResponse, createTicketBody, updateTicketBody, estadoBody, comentarioBody }
