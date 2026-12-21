/** @jest-environment node */
import mongoose from 'mongoose'
import Yo from '../models/yo'
import { connectToDatabase } from '../lib/mongoose'
import {
    insertAlias,
    updateAliasByLinkName,
    deleteAliasByLinkName,
    findAliases,
    findStatsSummary,
} from './yo-repository'

jest.setTimeout(30000)

const describeDatabase = process.env.MONGO_TEST_URI ? describe : describe.skip

describeDatabase('Alias Database Integration', () => {
    beforeAll(async () => {
        process.env.MONGO_URI = process.env.MONGO_TEST_URI
        await connectToDatabase()
        await Yo.init()
    })

    afterAll(async () => {
        await Yo.deleteMany({ linkName: 'migration-test' })
        await mongoose.disconnect()
    })

    test('Creates, updates, counts hits, lists, aggregates, and deletes aliases', async () => {
        const alias = await insertAlias({
            linkName: 'migration-test',
            originalUrl: 'https://example.com/before',
            shortUrl: 'https://example.org/migration-test',
        })
        expect(alias.createdAt).toBeInstanceOf(Date)
        expect(alias.urlHits).toBe(0)
        await expect(insertAlias({
            linkName: 'migration-test',
            originalUrl: 'https://example.com/duplicate',
            shortUrl: 'https://example.org/migration-test',
        })).rejects.toMatchObject({ code: 11000 })
        const updated = await updateAliasByLinkName({
            linkName: 'migration-test',
            originalUrl: 'https://example.com/after',
        })
        expect(updated.originalUrl).toBe('https://example.com/after')
        await Yo.updateOne({ _id: alias._id }, {
            $inc: { urlHits: 1 }, $set: { lastAccess: new Date() },
        })
        const result = await findAliases({
            page: 1, pageSize: 10, searchQuery: { linkName: 'migration-test' },
            sortBy: 'urlHits', sortDir: -1,
        })
        expect(result.totalItems).toBe(1)
        expect(result.items[0].urlHits).toBe(1)
        expect((await findStatsSummary({ recentThreshold: new Date(0) })).totals.totalHits).toBeGreaterThanOrEqual(1)
        expect((await deleteAliasByLinkName('migration-test')).linkName).toBe('migration-test')
        expect(await Yo.findOne({ linkName: 'migration-test' })).toBeNull()
    })
})
