const { dbGet, dbAll, dbRun, getServerConfig } = require('./utils/dbUtils');
const logger = require('./utils/logger');

/**
 * Update server configuration
 * @param {string} guildId - Guild ID
 * @param {object} updates - Configuration updates
 * @returns {Promise<boolean>}
 */
async function updateServerConfig(guildId, updates) {
    try {
        const fields = Object.keys(updates);
        const values = Object.values(updates);

        if (fields.length === 0) return false;

        const setClause = fields.map(field => `${field} = ?`).join(', ');
        const sql = `
            INSERT OR REPLACE INTO server_config (guild_id, ${fields.join(', ')}, updated_at)
            VALUES (?, ${values.map(() => '?').join(', ')}, CURRENT_TIMESTAMP)
        `;

        await dbRun(sql, [guildId, ...values]);
        return true;
    } catch (error) {
        logger.error('Error updating server config:', error);
        return false;
    }
}

/**
 * Get all staff roles for a guild
 * @param {string} guildId
 * @returns {Promise<Array>}
 */
async function getStaffRoles(guildId) {
    try {
        return await dbAll(
            `SELECT * FROM staff_roles WHERE guild_id = ? ORDER BY role_name ASC`,
            [guildId]
        );
    } catch (error) {
        logger.error('Error getting staff roles:', error);
        return [];
    }
}

/**
 * Add a staff role
 * @param {string} guildId
 * @param {string} roleId
 * @param {string} roleName
 * @param {Array} permissions
 * @returns {Promise<boolean>}
 */
async function addStaffRole(guildId, roleId, roleName, permissions = []) {
    try {
        await dbRun(`
            INSERT OR REPLACE INTO staff_roles (guild_id, role_id, role_name, permissions)
            VALUES (?, ?, ?, ?)
        `, [guildId, roleId, roleName, JSON.stringify(permissions)]);
        return true;
    } catch (error) {
        logger.error('Error adding staff role:', error);
        return false;
    }
}

/**
 * Remove a staff role
 * @param {string} guildId
 * @param {string} roleId
 * @returns {Promise<boolean>}
 */
async function removeStaffRole(guildId, roleId) {
    try {
        const result = await dbRun(
            `DELETE FROM staff_roles WHERE guild_id = ? AND role_id = ?`,
            [guildId, roleId]
        );
        return result.changes > 0;
    } catch (error) {
        logger.error('Error removing staff role:', error);
        return false;
    }
}

/**
 * Get all autoresponders for a guild
 * @param {string} guildId
 * @param {boolean} enabledOnly
 * @returns {Promise<Array>}
 */
async function getAutoresponders(guildId, enabledOnly = false) {
    try {
        const sql = enabledOnly
            ? `SELECT * FROM autoresponders WHERE guild_id = ? AND enabled = 1 ORDER BY id ASC`
            : `SELECT * FROM autoresponders WHERE guild_id = ? ORDER BY id ASC`;
        return await dbAll(sql, [guildId]);
    } catch (error) {
        logger.error('Error getting autoresponders:', error);
        return [];
    }
}

/**
 * Add an autoresponder
 * @param {string} guildId
 * @param {string} trigger
 * @param {string} response
 * @param {string} triggerType
 * @param {string} createdBy
 * @param {Array} permissions
 * @returns {Promise<number|null>}
 */
async function addAutoresponder(guildId, trigger, response, triggerType = 'contains', createdBy, permissions = []) {
    try {
        const result = await dbRun(`
            INSERT INTO autoresponders (guild_id, trigger_text, response_text, trigger_type, created_by, required_permissions)
            VALUES (?, ?, ?, ?, ?, ?)
        `, [guildId, trigger, response, triggerType, createdBy, JSON.stringify(permissions)]);
        return result.lastID;
    } catch (error) {
        logger.error('Error adding autoresponder:', error);
        return null;
    }
}

/**
 * Remove an autoresponder
 * @param {string} guildId
 * @param {number} autorespponderId
 * @returns {Promise<boolean>}
 */
async function removeAutoresponder(guildId, autorespponderId) {
    try {
        const result = await dbRun(
            `DELETE FROM autoresponders WHERE guild_id = ? AND id = ?`,
            [guildId, autorespponderId]
        );
        return result.changes > 0;
    } catch (error) {
        logger.error('Error removing autoresponder:', error);
        return false;
    }
}

/**
 * Get moderation logs for a user
 * @param {string} guildId
 * @param {string} userId
 * @param {number} limit
 * @returns {Promise<Array>}
 */
async function getModLogs(guildId, userId = null, limit = 50) {
    try {
        let sql = `SELECT * FROM mod_logs WHERE guild_id = ?`;
        const params = [guildId];

        if (userId) {
            sql += ` AND user_id = ?`;
            params.push(userId);
        }

        sql += ` ORDER BY created_at DESC LIMIT ?`;
        params.push(limit);

        return await dbAll(sql, params);
    } catch (error) {
        logger.error('Error getting mod logs:', error);
        return [];
    }
}

/**
 * Clean up old data (maintenance function)
 * @param {number} daysOld
 * @returns {Promise<object>}
 */
async function cleanupOldData(daysOld = 90) {
    try {
        const cutoffDate = new Date(Date.now() - (daysOld * 24 * 60 * 60 * 1000)).toISOString();
        const stats = {};

        const welcomeResult = await dbRun(`
            DELETE FROM welcome_tracking 
            WHERE created_at < ? AND ping_expires_at IS NULL
        `, [cutoffDate]);
        stats.welcomeTracking = welcomeResult.changes;

        const roleEditResult = await dbRun(`
            DELETE FROM role_edit_logs WHERE created_at < ?
        `, [cutoffDate]);
        stats.roleEditLogs = roleEditResult.changes;

        const expiredPingResult = await dbRun(`
            UPDATE welcome_tracking 
            SET ping_expires_at = NULL 
            WHERE ping_expires_at < datetime('now')
        `);
        stats.expiredPings = expiredPingResult.changes;

        logger.info('Database cleanup completed:', stats);
        return stats;
    } catch (error) {
        logger.error('Error during database cleanup:', error);
        return {};
    }
}

/**
 * Get database statistics
 * @returns {Promise<object>}
 */
async function getDatabaseStats() {
    try {
        const stats = {};
        const tables = [
            'server_config',
            'staff_roles',
            'autoresponders',
            'mod_logs',
            'invite_tracking',
            'welcome_tracking',
            'role_edit_logs'
        ];

        for (const table of tables) {
            const result = await dbGet(`SELECT COUNT(*) as count FROM ${table}`);
            stats[table] = result.count;
        }

        return stats;
    } catch (error) {
        logger.error('Error getting database stats:', error);
        return {};
    }
}

module.exports = {
    dbGet,
    dbAll,
    dbRun,
    getServerConfig,
    updateServerConfig,
    getStaffRoles,
    addStaffRole,
    removeStaffRole,
    getAutoresponders,
    addAutoresponder,
    removeAutoresponder,
    getModLogs,
    cleanupOldData,
    getDatabaseStats
};
