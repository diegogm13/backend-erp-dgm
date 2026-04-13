'use strict'
require('dotenv').config()
const buildApp = require('./src/app')

const start = async () => {
    const app = buildApp()
    await app.listen({ port: Number(process.env.PORT) || 3002, host: '0.0.0.0' })
    console.log(`Group Service corriendo en http://localhost:${process.env.PORT || 3002}`)
}

start().catch((err) => {
    console.error(err)
    process.exit(1)
})
