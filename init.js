const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const logger = require('../utils/logger');

const dbPath = path.join(__dirname, '..', 'bot.db');
let db;

// Initialize database connection
function initializeDatabase() {
    return new Promise((resolve, reject) => {
        db = new sqlite3.Database(dbPath, (err) => {
            if (err) {
                logger.error('Error opening database:', err);
                reject(err);
                return;
            }
            logger.info('Connected to SQLite database');
            createTables().then(resolve).catch(reject);
        });
    });
}

// Create all necessary tables
function createTables() {
    return new Promise((resolve, reject) => {
        const tables = [
            // Server configuration table
            `CREATE TABLE IF NOT EXISTS server_config (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                guild_id TEXT UNIQUE NOT NULL,
                prefix TEXT DEFAULT '!',
                modlog_channel_id TEXT,
                welcome_channel_id TEXT,
                welcome_message TEXT,
                welcome_mention_role TEXT,
                ping_on_join BOOLEAN DEFAULT 0,
                ping_duration INTEGER DEFAULT 300,
                invite_tracking BOOLEAN DEFAULT 1,
                invite_tracking_channel_id TEXT,
                birthday_channel_id TEXT,
                birthday_message TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`,
            
            // Staff roles table
            `CREATE TABLE IF NOT EXISTS staff_roles (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                guild_id TEXT NOT NULL,
                role_id TEXT NOT NULL,
                role_name TEXT NOT NULL,
                permissions TEXT DEFAULT '[]',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(guild_id, role_id)
            )`,
            
            // Autoresponders table
            `CREATE TABLE IF NOT EXISTS autoresponders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                guild_id TEXT NOT NULL,
                trigger_text TEXT NOT NULL,
                response_text TEXT NOT NULL,
                trigger_type TEXT DEFAULT 'contains',
                required_permissions TEXT DEFAULT '[]',
                enabled BOOLEAN DEFAULT 1,
                created_by TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`,
            
            // Moderation logs table
            `CREATE TABLE IF NOT EXISTS mod_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                guild_id TEXT NOT NULL,
                user_id TEXT NOT NULL,
                moderator_id TEXT NOT NULL,
                action_type TEXT NOT NULL,
                reason TEXT,
                duration INTEGER,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`,
            
            // Invite tracking table - enhanced for better analytics
            `CREATE TABLE IF NOT EXISTS invite_tracking (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                guild_id TEXT NOT NULL,
                user_id TEXT NOT NULL,
                inviter_id TEXT,
                invite_code TEXT,
                joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                left_at DATETIME,
                UNIQUE(guild_id, user_id, joined_at)
            )`,
            
            // Welcome tracking table
            `CREATE TABLE IF NOT EXISTS welcome_tracking (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                guild_id TEXT NOT NULL,
                user_id TEXT NOT NULL,
                joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                ping_expires_at DATETIME,
                welcomed BOOLEAN DEFAULT 0
            )`,
            
            // Role edit logs table
            `CREATE TABLE IF NOT EXISTS role_edit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                guild_id TEXT NOT NULL,
                role_id TEXT NOT NULL,
                editor_id TEXT NOT NULL,
                changes TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`,
            
            // Boost messages table
            `CREATE TABLE IF NOT EXISTS boost_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                guild_id TEXT NOT NULL,
                message_text TEXT NOT NULL,
                channel_id TEXT,
                created_by TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`,
            
            // Sticky messages table
            `CREATE TABLE IF NOT EXISTS sticky_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                guild_id TEXT NOT NULL,
                channel_id TEXT NOT NULL,
                message_content TEXT NOT NULL,
                message_interval INTEGER DEFAULT 5,
                message_count INTEGER DEFAULT 0,
                last_message_id TEXT,
                created_by TEXT NOT NULL,
                updated_by TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(guild_id, channel_id)
            )`,
            
            // Birthday system table
            `CREATE TABLE IF NOT EXISTS birthdays (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                guild_id TEXT NOT NULL,
                user_id TEXT NOT NULL,
                birthday_date TEXT NOT NULL,
                birthday_year INTEGER,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(guild_id, user_id)
            )`,
            
            // Marriage system table
            `CREATE TABLE IF NOT EXISTS marriages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                guild_id TEXT NOT NULL,
                user1_id TEXT NOT NULL,
                user2_id TEXT NOT NULL,
                married_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(guild_id, user1_id, user2_id)
            )`,
            
            // Family relationships table
            `CREATE TABLE IF NOT EXISTS family_relationships (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                guild_id TEXT NOT NULL,
                user_id TEXT NOT NULL,
                related_user_id TEXT NOT NULL,
                relationship_type TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(guild_id, user_id, related_user_id, relationship_type)
            )`
        ];

        let completed = 0;
        const total = tables.length;

        tables.forEach((table, index) => {
            db.run(table, (err) => {
                if (err) {
                    logger.error(`Error creating table ${index + 1}:`, err);
                    reject(err);
                    return;
                }
                
                completed++;
                if (completed === total) {
                    logger.info('All database tables created successfully');
                    resolve();
                }
            });
        });
    });
}

// Get database instance
function getDatabase() {
    return db;
}

// Close database connection
function closeDatabase() {
    return new Promise((resolve) => {
        if (db) {
            db.close((err) => {
                if (err) {
                    logger.error('Error closing database:', err);
                } else {
                    logger.info('Database connection closed');
                }
                resolve();
            });
        } else {
            resolve();
        }
    });
}

module.exports = {
    initializeDatabase,
    getDatabase,
    closeDatabase
};
