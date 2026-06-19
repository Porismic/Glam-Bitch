const { getDatabase } = require('../database/init');
const logger = require('./logger');

/**
 * Execute a database query with parameters
 * @param {string} sql - SQL query
 * @param {Array} params - Query parameters
 * @returns {Promise<any>} - Query result
 */
function query(sql, params = []) {
    return new Promise((resolve, reject) => {
        const db = getDatabase();
        db.get(sql, params, (err, row) => {
            if (err) {
                logger.error('Database query error:', err);
                reject(err);
            } else {
                resolve(row);
            }
        });
    });
}

/**
 * Execute a database query that returns multiple rows
 * @param {string} sql - SQL query
 * @param {Array} params - Query parameters
 * @returns {Promise<Array>} - Query results
 */
function queryAll(sql, params = []) {
    return new Promise((resolve, reject) => {
        const db = getDatabase();
        db.all(sql, params, (err, rows) => {
            if (err) {
                logger.error('Database queryAll error:', err);
                reject(err);
            } else {
                resolve(rows || []);
            }
        });
    });
}

/**
 * Execute a database query that modifies data (INSERT, UPDATE, DELETE)
 * @param {string} sql - SQL query
 * @param {Array} params - Query parameters
 * @returns {Promise<object>} - Result with lastID and changes
 */
function run(sql, params = []) {
    return new Promise((resolve, reject) => {
        const db = getDatabase();
        db.run(sql, params, function(err) {
            if (err) {
                logger.error('Database run error:', err);
                reject(err);
            } else {
                resolve({
                    lastID: this.lastID,
                    changes: this.changes
                });
            }
        });
    });
}

/**
 * Get server configuration
 * @param {string} guildId - Guild ID
 * @returns {Promise<object>} - Server configuration
 */
async function getServerConfig(guildId) {
    try {
        const config = await query(`
            SELECT * FROM server_config WHERE guild_id = ?
        `, [guildId]);
        
        return config || {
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
    } catch (error) {
        logger.error('Error getting server config:', error);
        return null;
    }
}

/**
 * Update server configuration
 * @param {string} guildId - Guild ID
 * @param {object} updates - Configuration updates
 * @returns {Promise<boolean>} - Success status
 */
const VALID_CONFIG_FIELDS = new Set([
    'prefix', 'modlog_channel_id', 'welcome_channel_id', 'welcome_message',
    'welcome_mention_role', 'ping_on_join', 'ping_duration', 'invite_tracking',
    'invite_tracking_channel_id', 'birthday_channel_id', 'birthday_message',
    'boost_channel_id', 'boost_message'
]);

async function updateServerConfig(guildId, updates) {
    try {
        const fields = Object.keys(updates).filter(f => VALID_CONFIG_FIELDS.has(f));
        const values = fields.map(f => updates[f]);
        
        if (fields.length === 0) return false;
        
        const setClause = fields.map(field => `${field} = ?`).join(', ');
        const sql = `
            INSERT OR REPLACE INTO server_config (guild_id, ${fields.join(', ')}, updated_at)
            VALUES (?, ${values.map(() => '?').join(', ')}, CURRENT_TIMESTAMP)
        `;
        
        await run(sql, [guildId, ...values]);
        return true;
    } catch (error) {
        logger.error('Error updating server config:', error);
        return false;
    }
}

/**
 * Get all staff roles for a guild
 * @param {string} guildId - Guild ID
 * @returns {Promise<Array>} - Staff roles
 */
async function getStaffRoles(guildId) {
    try {
        return await queryAll(`
            SELECT * FROM staff_roles WHERE guild_id = ? ORDER BY role_name ASC
        `, [guildId]);
    } catch (error) {
        logger.error('Error getting staff roles:', error);
        return [];
    }
}

/**
 * Add a staff role
 * @param {string} guildId - Guild ID
 * @param {string} roleId - Role ID
 * @param {string} roleName - Role name
 * @param {Array} permissions - Role permissions
 * @returns {Promise<boolean>} - Success status
 */
async function addStaffRole(guildId, roleId, roleName, permissions = []) {
    try {
        await run(`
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
 * @param {string} guildId - Guild ID
 * @param {string} roleId - Role ID
 * @returns {Promise<boolean>} - Success status
 */
async function removeStaffRole(guildId, roleId) {
    try {
        const result = await run(`
            DELETE FROM staff_roles WHERE guild_id = ? AND role_id = ?
        `, [guildId, roleId]);
        return result.changes > 0;
    } catch (error) {
        logger.error('Error removing staff role:', error);
        return false;
    }
}

/**
 * Get all autoresponders for a guild
 * @param {string} guildId - Guild ID
 * @param {boolean} enabledOnly - Only get enabled autoresponders
 * @returns {Promise<Array>} - Autoresponders
 */
async function getAutoresponders(guildId, enabledOnly = false) {
    try {
        const sql = enabledOnly 
            ? `SELECT * FROM autoresponders WHERE guild_id = ? AND enabled = 1 ORDER BY id ASC`
            : `SELECT * FROM autoresponders WHERE guild_id = ? ORDER BY id ASC`;
        
        return await queryAll(sql, [guildId]);
    } catch (error) {
        logger.error('Error getting autoresponders:', error);
        return [];
    }
}

/**
 * Add an autoresponder
 * @param {string} guildId - Guild ID
 * @param {string} trigger - Trigger text
 * @param {string} response - Response text
 * @param {string} triggerType - Trigger type
 * @param {string} createdBy - Creator user ID
 * @param {Array} permissions - Required permissions
 * @returns {Promise<number|null>} - Autoresponder ID
 */
async function addAutoresponder(guildId, trigger, response, triggerType = 'contains', createdBy, permissions = []) {
    try {
        const result = await run(`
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
 * @param {string} guildId - Guild ID
 * @param {number} autorespponderId - Autoresponder ID
 * @returns {Promise<boolean>} - Success status
 */
async function removeAutoresponder(guildId, autorespponderId) {
    try {
        const result = await run(`
            DELETE FROM autoresponders WHERE guild_id = ? AND id = ?
        `, [guildId, autorespponderId]);
        return result.changes > 0;
    } catch (error) {
        logger.error('Error removing autoresponder:', error);
        return false;
    }
}

/**
 * Get moderation logs for a user
 * @param {string} guildId - Guild ID
 * @param {string} userId - Target user ID
 * @param {number} limit - Limit number of results
 * @returns {Promise<Array>} - Moderation logs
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
        
        return await queryAll(sql, params);
    } catch (error) {
        logger.error('Error getting mod logs:', error);
        return [];
    }
}

/**
 * Clean up old data (maintenance function)
 * @param {number} daysOld - Days old to consider for cleanup
 * @returns {Promise<object>} - Cleanup statistics
 */
async function cleanupOldData(daysOld = 90) {
    try {
        const cutoffDate = new Date(Date.now() - (daysOld * 24 * 60 * 60 * 1000)).toISOString();
        const stats = {};
        
        // Clean up old welcome tracking data
        const welcomeResult = await run(`
            DELETE FROM welcome_tracking 
            WHERE created_at < ? AND ping_expires_at IS NULL
        `, [cutoffDate]);
        stats.welcomeTracking = welcomeResult.changes;
        
        // Clean up old role edit logs
        const roleEditResult = await run(`
            DELETE FROM role_edit_logs 
            WHERE created_at < ?
        `, [cutoffDate]);
        stats.roleEditLogs = roleEditResult.changes;
        
        // Clean up expired ping tracking
        const expiredPingResult = await run(`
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
 * @returns {Promise<object>} - Database statistics
 */
async function getDatabaseStats() {
    try {
        const stats = {};
        
        // Count records in each table
        const tables = [
            'server_config',
            'staff_roles', 
            'autoresponders',
            'mod_logs',
            'invite_tracking',
            'welcome_tracking',
            'role_edit_logs'
        ];
        
        const VALID_TABLES = new Set([
            'server_config', 'staff_roles', 'autoresponders',
            'mod_logs', 'invite_tracking', 'welcome_tracking', 'role_edit_logs'
        ]);

        for (const table of tables) {
            if (!VALID_TABLES.has(table)) continue;
            const result = await query(`SELECT COUNT(*) as count FROM ${table}`);
            stats[table] = result.count;
        }
        
        return stats;
    } catch (error) {
        logger.error('Error getting database stats:', error);
        return {};
    }
}

module.exports = {
    query,
    queryAll,
    run,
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
