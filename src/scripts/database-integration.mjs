import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { randomUUID } from 'node:crypto'

// Run the application modules outside Jest's VM so BSON uses native globals.
registerHooks({
    resolve(specifier, context, nextResolve) {
        try {
            return nextResolve(specifier, context)
        } catch (error) {
            if (
                error.code === 'ERR_MODULE_NOT_FOUND' &&
                specifier.startsWith('.')
            ) {
                return nextResolve(`${specifier}.js`, context)
            }
            throw error
        }
    },
})

assert.equal(
    process.env.MONGO_TEST_URI,
    'mongodb://127.0.0.1:27017/yo_integration'
)
process.env.MONGO_URI = process.env.MONGO_TEST_URI
const { default: mongoose } = await import('mongoose')
const { default: Yo } = await import('../models/yo.js')
const { connectToDatabase } = await import('../lib/mongoose.js')
const {
    insertAlias,
    updateAliasByLinkName,
    deleteAliasByLinkName,
    findAliases,
    findStatsSummary,
} = await import('../repositories/yo-repository.js')
const linkName = `migration-${randomUUID()}`
try {
    await connectToDatabase()
    await Yo.init()
    const alias = await insertAlias({
        linkName: linkName,
        originalUrl: 'https://example.com/before',
        shortUrl: 'https://example.org/migration-test',
    })
    assert.ok(alias.createdAt instanceof Date)
    assert.equal(alias.urlHits, 0)
    await assert.rejects(
        insertAlias({
            linkName: linkName,
            originalUrl: 'https://example.com/duplicate',
            shortUrl: 'https://example.org/migration-test',
        }),
        { code: 11000 }
    )
    const updated = await updateAliasByLinkName({
        linkName: linkName,
        originalUrl: 'https://example.com/after',
    })
    assert.equal(updated.originalUrl, 'https://example.com/after')
    await Yo.updateOne(
        { _id: alias._id },
        {
            $inc: { urlHits: 1 },
            $set: { lastAccess: new Date() },
        }
    )
    const result = await findAliases({
        page: 1,
        pageSize: 10,
        searchQuery: { linkName: linkName },
        sortBy: 'urlHits',
        sortDir: -1,
    })
    assert.equal(result.totalItems, 1)
    assert.equal(result.items[0].urlHits, 1)
    assert.ok(
        (await findStatsSummary({ recentThreshold: new Date(0) })).totals
            .totalHits >= 1
    )
    assert.equal((await deleteAliasByLinkName(linkName)).linkName, linkName)
    assert.equal(await Yo.findOne({ linkName }), null)
} finally {
    if (mongoose.connection.readyState === 1) await Yo.deleteOne({ linkName })
    await mongoose.disconnect()
}
