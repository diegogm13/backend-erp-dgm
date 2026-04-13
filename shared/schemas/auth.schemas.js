'use strict'

const loginBody = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'LoginBody',
    type: 'object',
    required: ['email', 'password'],
    properties: {
        email:    { type: 'string', format: 'email' },
        password: { type: 'string', minLength: 6 },
    },
    additionalProperties: false,
}

const registerBody = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'RegisterBody',
    type: 'object',
    required: ['usuario', 'email', 'password', 'full_name'],
    properties: {
        usuario:    { type: 'string', minLength: 3, maxLength: 50 },
        email:      { type: 'string', format: 'email' },
        password:   { type: 'string', minLength: 6 },
        full_name:  { type: 'string', minLength: 2, maxLength: 150 },
        address:    { type: 'string' },
        phone:      { type: 'string', maxLength: 20 },
        birth_date: { type: 'string', format: 'date' },
    },
    additionalProperties: false,
}

const tokenResponse = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'TokenResponse',
    type: 'object',
    properties: {
        success: { type: 'boolean' },
        message: { type: 'string' },
        data: {
            type: 'object',
            properties: {
                token: { type: 'string' },
                user: {
                    type: 'object',
                    properties: {
                        id:          { type: 'string' },
                        email:       { type: 'string' },
                        full_name:   { type: 'string' },
                        permissions: { type: 'array', items: { type: 'string' } },
                    },
                },
            },
        },
    },
}

module.exports = { loginBody, registerBody, tokenResponse }
