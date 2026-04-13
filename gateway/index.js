'use strict'
require('dotenv').config()
const buildApp = require('./src/app')

const start = async () => {
    const app = buildApp()
    await app.listen({ port: Number(process.env.PORT) || 3000, host: '0.0.0.0' })
    console.log(`API Gateway corriendo en http://localhost:${process.env.PORT || 3000}`)
}

start().catch((err) => {
    console.error(err)
    process.exit(1)
})
