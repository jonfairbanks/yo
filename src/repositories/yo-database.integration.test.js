/** @jest-environment node */
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const testDatabase = process.env.MONGO_TEST_URI ? test : test.skip

testDatabase(
    'Exercises Alias Operations Against MongoDB',
    async () => {
        await promisify(execFile)(
            process.execPath,
            ['scripts/database-integration.mjs'],
            {
                timeout: 45000,
                env: process.env,
            }
        )
    },
    50000
)
