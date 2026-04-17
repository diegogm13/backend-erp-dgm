'use strict'

const userResponse = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'UserResponse',
    type: 'object',
    properties: {
        success: { type: 'boolean' },
        message: { type: 'string' },
        data: {
            type: 'object',
            properties: {
                id:         { type: 'string' },
                usuario:    { type: 'string' },
                email:      { type: 'string' },
                full_name:  { type: 'string' },
                address:    { type: 'string' },
                phone:      { type: 'string' },
                birth_date: { type: 'string' },
                activo:     { type: 'boolean' },
                created_at: { type: 'string' },
            },
        },
    },
}

const updateUserBody = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'UpdateUserBody',
    type: 'object',
    properties: {
        full_name:  { type: 'string', minLength: 2, maxLength: 150 },
        address:    { type: 'string' },
        phone:      { type: 'string', maxLength: 20 },
        birth_date: { type: 'string', format: 'date' },
        activo:     { type: 'boolean' },
    },
    additionalProperties: false,
}

const permissionsBody = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'PermissionsBody',
    type: 'object',
    required: ['permissions'],
    properties: {
        permissions: {
            type: 'array',
            items: { type: 'string' },
            uniqueItems: true,
        },
    },
    additionalProperties: false,
}

const createUserBody = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'CreateUserBody',
    type: 'object',
    required: ['nombre', 'apellido', 'email'],
    properties: {
        nombre:   { type: 'string', minLength: 2, maxLength: 80 },
        apellido: { type: 'string', minLength: 2, maxLength: 80 },
        email:    { type: 'string', format: 'email' },
        activo:   { type: 'boolean' },
        grupo_id: { type: 'integer' },
    },
    additionalProperties: false,
}

module.exports = { userResponse, updateUserBody, permissionsBody, createUserBody }
