const { getDatabase } = require('../init');
const logger = require('./logger');

/**
 * Promise wrapper for db.get() - returns a single row
 * @param {string} sql - SQL query
 * @param {Array} params - Query parameters
 * @returns {Promise<object|undefined>}
 */
function dbGet(sql, params = []) {
    return new Promise((resolve, reject) => {
        const db = getDatabase();
        db.get(sql, params, (err, row) => {
            if (err) {
                logger.error('Database get error:', err);
                reject(err);
            } else {
                resolve(row);
            }
        });
    });
}

/**
 * Promise wrapper for db.all() - returns all matching rows
 * @param {string} sql - SQL query
 * @param {Array} params - Query parameters
 * @returns {Promise<Array>}
 */
function dbAll(sql, params = []) {
    return new Promise((resolve, reject) => {
        const db = getDatabase();
        db.all(sql, params, (err, rows) => {
            if (err) {
                logger.error('Database all error:', err);
                reject(err);
            } else {
                resolve(rows || []);
            }
        });
    });
}

/**
 * Promise wrapper for db.run() - executes INSERT/UPDATE/DELETE
 * @param {string} sql - SQL query
 * @param {Array} params - Query parameters
 * @returns {Promise<{lastID: number, changes: number}>}
 */
function dbRun(sql, params = []) {
    return new Promise((resolve, reject) => {
        const db = getDatabase();
        db.run(sql, params, function (err) {
            if (err) {
                logger.error('Database run error:', err);
                reject(err);
            } else {
                resolve({ lastID: this.lastID, changes: this.changes });
            }
        });
    });
}

/**
 * Get server configuration for a guild, with defaults
 * @param {string} guildId - Guild ID
 * @returns {Promise<object>}
 */
async function getServerConfig(guildId) {
    const config = await dbGet(
        `SELECT * FROM server_config WHERE guild_id = ?`,
        [guildId]
    );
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
}

module.exports = {
    dbGet,
    dbAll,
    dbRun,
    getServerConfig
};
