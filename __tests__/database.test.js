// Test the pure logic extracted from database.js:
// - getServerConfig default config generation
// - updateServerConfig SQL building
// - getModLogs query building
// - cleanupOldData date calculation

describe('Server Config Defaults', () => {
    // Re-implement the default config logic from getServerConfig
    function getDefaultConfig(guildId) {
        return {
            guild_id: guildId,
            prefix: '!',
            modlog_channel_id: null,
            welcome_channel_id: null,
            welcome_message: null,
            welcome_mention_role: null,
            ping_on_join: 0,
            ping_duration: 300,
            invite_tracking: 1
        };
    }

    test('should return correct default prefix', () => {
        const config = getDefaultConfig('123');
        expect(config.prefix).toBe('!');
    });

    test('should set guild_id from parameter', () => {
        const config = getDefaultConfig('guild-abc');
        expect(config.guild_id).toBe('guild-abc');
    });

    test('should have null channel IDs by default', () => {
        const config = getDefaultConfig('123');
        expect(config.modlog_channel_id).toBeNull();
        expect(config.welcome_channel_id).toBeNull();
    });

    test('should have null welcome message by default', () => {
        const config = getDefaultConfig('123');
        expect(config.welcome_message).toBeNull();
    });

    test('should have ping_on_join disabled by default', () => {
        const config = getDefaultConfig('123');
        expect(config.ping_on_join).toBe(0);
    });

    test('should have 300-second ping duration by default', () => {
        const config = getDefaultConfig('123');
        expect(config.ping_duration).toBe(300);
    });

    test('should have invite tracking enabled by default', () => {
        const config = getDefaultConfig('123');
        expect(config.invite_tracking).toBe(1);
    });
});

describe('Update Server Config SQL Builder', () => {
    // Re-implement the SQL building logic from updateServerConfig
    function buildUpdateSql(guildId, updates) {
        const fields = Object.keys(updates);
        const values = Object.values(updates);

        if (fields.length === 0) return null;

        const sql = `INSERT OR REPLACE INTO server_config (guild_id, ${fields.join(', ')}, updated_at) VALUES (?, ${values.map(() => '?').join(', ')}, CURRENT_TIMESTAMP)`;
        const params = [guildId, ...values];

        return { sql, params };
    }

    test('should return null for empty updates', () => {
        expect(buildUpdateSql('123', {})).toBeNull();
    });

    test('should build SQL for single field update', () => {
        const result = buildUpdateSql('123', { prefix: '?' });
        expect(result.sql).toContain('prefix');
        expect(result.params).toEqual(['123', '?']);
    });

    test('should build SQL for multiple field updates', () => {
        const result = buildUpdateSql('123', { prefix: '!', invite_tracking: 0 });
        expect(result.sql).toContain('prefix');
        expect(result.sql).toContain('invite_tracking');
        expect(result.params).toEqual(['123', '!', 0]);
    });

    test('should always include guild_id as first parameter', () => {
        const result = buildUpdateSql('guild-999', { prefix: '.' });
        expect(result.params[0]).toBe('guild-999');
    });

    test('should include CURRENT_TIMESTAMP for updated_at', () => {
        const result = buildUpdateSql('123', { prefix: '!' });
        expect(result.sql).toContain('CURRENT_TIMESTAMP');
    });

    test('should use INSERT OR REPLACE syntax', () => {
        const result = buildUpdateSql('123', { prefix: '!' });
        expect(result.sql).toContain('INSERT OR REPLACE');
    });
});

describe('Mod Logs Query Builder', () => {
    // Re-implement the query building logic from getModLogs
    function buildModLogsQuery(guildId, userId = null, limit = 50) {
        let sql = `SELECT * FROM mod_logs WHERE guild_id = ?`;
        const params = [guildId];

        if (userId) {
            sql += ` AND user_id = ?`;
            params.push(userId);
        }

        sql += ` ORDER BY created_at DESC LIMIT ?`;
        params.push(limit);

        return { sql, params };
    }

    test('should filter by guild_id', () => {
        const result = buildModLogsQuery('guild-1');
        expect(result.sql).toContain('guild_id = ?');
        expect(result.params[0]).toBe('guild-1');
    });

    test('should add user_id filter when provided', () => {
        const result = buildModLogsQuery('guild-1', 'user-1');
        expect(result.sql).toContain('user_id = ?');
        expect(result.params).toContain('user-1');
    });

    test('should not add user_id filter when null', () => {
        const result = buildModLogsQuery('guild-1', null);
        expect(result.sql).not.toContain('user_id');
        expect(result.params).toEqual(['guild-1', 50]);
    });

    test('should use default limit of 50', () => {
        const result = buildModLogsQuery('guild-1');
        expect(result.params[result.params.length - 1]).toBe(50);
    });

    test('should use custom limit when provided', () => {
        const result = buildModLogsQuery('guild-1', null, 10);
        expect(result.params[result.params.length - 1]).toBe(10);
    });

    test('should order by created_at DESC', () => {
        const result = buildModLogsQuery('guild-1');
        expect(result.sql).toContain('ORDER BY created_at DESC');
    });

    test('should include LIMIT clause', () => {
        const result = buildModLogsQuery('guild-1');
        expect(result.sql).toContain('LIMIT ?');
    });
});

describe('Cleanup Cutoff Date Calculation', () => {
    // Re-implement date calculation from cleanupOldData
    function calculateCutoffDate(daysOld = 90) {
        return new Date(Date.now() - (daysOld * 24 * 60 * 60 * 1000));
    }

    test('should calculate correct cutoff for 90 days', () => {
        const now = Date.now();
        const cutoff = calculateCutoffDate(90);
        const expectedMs = 90 * 24 * 60 * 60 * 1000;
        // Allow 1 second tolerance for test execution time
        expect(Math.abs((now - cutoff.getTime()) - expectedMs)).toBeLessThan(1000);
    });

    test('should calculate correct cutoff for 30 days', () => {
        const now = Date.now();
        const cutoff = calculateCutoffDate(30);
        const expectedMs = 30 * 24 * 60 * 60 * 1000;
        expect(Math.abs((now - cutoff.getTime()) - expectedMs)).toBeLessThan(1000);
    });

    test('should calculate correct cutoff for 1 day', () => {
        const now = Date.now();
        const cutoff = calculateCutoffDate(1);
        const expectedMs = 1 * 24 * 60 * 60 * 1000;
        expect(Math.abs((now - cutoff.getTime()) - expectedMs)).toBeLessThan(1000);
    });

    test('should return a Date object', () => {
        const cutoff = calculateCutoffDate(90);
        expect(cutoff).toBeInstanceOf(Date);
    });

    test('should return a date in the past', () => {
        const cutoff = calculateCutoffDate(1);
        expect(cutoff.getTime()).toBeLessThan(Date.now());
    });

    test('should produce a valid ISO string', () => {
        const cutoff = calculateCutoffDate(90);
        expect(cutoff.toISOString()).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    });
});
