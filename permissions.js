const { PermissionFlagsBits } = require('discord.js');
const { getDatabase } = require('../database/init');
const logger = require('./logger');

/**
 * Check if a member is staff based on configured staff roles
 * @param {GuildMember} member - The guild member to check
 * @param {string} permission - Optional specific permission to check
 * @returns {Promise<boolean>} - Whether the member is staff
 */
async function isStaff(member, permission = null) {
    try {
        // Administrator always has access
        if (member.permissions.has(PermissionFlagsBits.Administrator)) {
            return true;
        }

        const db = getDatabase();
        
        // Get all staff roles for this guild
        const staffRoles = await new Promise((resolve, reject) => {
            db.all(`
                SELECT * FROM staff_roles WHERE guild_id = ?
            `, [member.guild.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        // Check if member has any staff role
        for (const staffRole of staffRoles) {
            if (member.roles.cache.has(staffRole.role_id)) {
                // If no specific permission is required, any staff role is sufficient
                if (!permission) {
                    return true;
                }
                
                // Check if this staff role has the required permission
                const rolePermissions = JSON.parse(staffRole.permissions || '[]');
                if (rolePermissions.includes(permission)) {
                    return true;
                }
            }
        }

        return false;
    } catch (error) {
        logger.error('Error checking staff status:', error);
        return false;
    }
}

/**
 * Check if a member has a specific staff permission
 * @param {GuildMember} member - The guild member to check
 * @param {string} permission - The permission to check for
 * @returns {Promise<boolean>} - Whether the member has the permission
 */
async function hasStaffPermission(member, permission) {
    return await isStaff(member, permission);
}

/**
 * Get all permissions for a staff member
 * @param {GuildMember} member - The guild member to check
 * @returns {Promise<string[]>} - Array of permissions
 */
async function getStaffPermissions(member) {
    try {
        // Administrator has all permissions
        if (member.permissions.has(PermissionFlagsBits.Administrator)) {
            return ['ban', 'kick', 'warn', 'clear', 'config', 'autoresponder', 'welcome'];
        }

        const db = getDatabase();
        
        // Get all staff roles for this guild
        const staffRoles = await new Promise((resolve, reject) => {
            db.all(`
                SELECT * FROM staff_roles WHERE guild_id = ?
            `, [member.guild.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        const permissions = new Set();

        // Collect permissions from all staff roles the member has
        for (const staffRole of staffRoles) {
            if (member.roles.cache.has(staffRole.role_id)) {
                const rolePermissions = JSON.parse(staffRole.permissions || '[]');
                rolePermissions.forEach(perm => permissions.add(perm));
            }
        }

        return Array.from(permissions);
    } catch (error) {
        logger.error('Error getting staff permissions:', error);
        return [];
    }
}

/**
 * Log a moderation action to the database and modlog channel
 * @param {string} guildId - Guild ID
 * @param {string} userId - Target user ID
 * @param {string} moderatorId - Moderator user ID
 * @param {string} action - Action type
 * @param {string} reason - Reason for action
 * @param {number} duration - Duration in minutes (optional)
 */
async function logModAction(guildId, userId, moderatorId, action, reason, duration = null) {
    try {
        const db = getDatabase();
        
        // Log to database
        await new Promise((resolve, reject) => {
            db.run(`
                INSERT INTO mod_logs (guild_id, user_id, moderator_id, action_type, reason, duration)
                VALUES (?, ?, ?, ?, ?, ?)
            `, [guildId, userId, moderatorId, action, reason, duration], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        // Send to modlog channel if configured
        await sendToModlogChannel(guildId, userId, moderatorId, action, reason, duration);
        
        logger.info(`Moderation action logged: ${action} on ${userId} by ${moderatorId}`);
    } catch (error) {
        logger.error('Error logging moderation action:', error);
    }
}

/**
 * Send moderation action to the configured modlog channel
 * @param {string} guildId - Guild ID
 * @param {string} userId - Target user ID
 * @param {string} moderatorId - Moderator user ID
 * @param {string} action - Action type
 * @param {string} reason - Reason for action
 * @param {number} duration - Duration in minutes (optional)
 */
async function sendToModlogChannel(guildId, userId, moderatorId, action, reason, duration) {
    try {
        const { EmbedBuilder } = require('discord.js');
        const client = require('../index');
        const db = getDatabase();

        // Get server configuration
        const config = await new Promise((resolve, reject) => {
            db.get(`
                SELECT modlog_channel_id FROM server_config WHERE guild_id = ?
            `, [guildId], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (!config || !config.modlog_channel_id) return;

        const guild = client.guilds.cache.get(guildId);
        if (!guild) return;

        const modlogChannel = guild.channels.cache.get(config.modlog_channel_id);
        if (!modlogChannel) return;

        const permissions = modlogChannel.permissionsFor(guild.members.me);
        if (!permissions.has(['SendMessages', 'ViewChannel', 'EmbedLinks'])) return;

        // Get user and moderator info
        const targetUser = await client.users.fetch(userId).catch(() => null);
        const moderator = await client.users.fetch(moderatorId).catch(() => null);

        // Color based on action type
        const colors = {
            ban: '#ff0000',
            kick: '#ff9900',
            timeout: '#ffff00',
            warn: '#ffaa00',
            unban: '#00ff00',
            clear: '#0099ff'
        };

        const embed = new EmbedBuilder()
            .setColor(colors[action] || '#0099ff')
            .setTitle(`Moderation Action: ${action.charAt(0).toUpperCase() + action.slice(1)}`)
            .addFields(
                { 
                    name: 'Target User', 
                    value: targetUser ? `${targetUser.tag} (${targetUser.id})` : `Unknown User (${userId})`, 
                    inline: true 
                },
                { 
                    name: 'Moderator', 
                    value: moderator ? `${moderator.tag}` : `Unknown Moderator`, 
                    inline: true 
                }
            )
            .setTimestamp();

        if (reason) {
            embed.addFields({ name: 'Reason', value: reason, inline: false });
        }

        if (duration) {
            embed.addFields({ name: 'Duration', value: `${duration} minutes`, inline: true });
        }

        if (targetUser) {
            embed.setThumbnail(targetUser.displayAvatarURL());
        }

        await modlogChannel.send({ embeds: [embed] });
    } catch (error) {
        logger.error('Error sending to modlog channel:', error);
    }
}

/**
 * Log role edit action
 * @param {string} guildId - Guild ID
 * @param {string} roleId - Role ID
 * @param {string} editorId - Editor user ID
 * @param {object} changes - Changes made to the role
 */
async function logRoleEdit(guildId, roleId, editorId, changes) {
    try {
        const db = getDatabase();
        
        await new Promise((resolve, reject) => {
            db.run(`
                INSERT INTO role_edit_logs (guild_id, role_id, editor_id, changes)
                VALUES (?, ?, ?, ?)
            `, [guildId, roleId, editorId, JSON.stringify(changes)], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        logger.info(`Role edit logged: ${roleId} by ${editorId}`);
    } catch (error) {
        logger.error('Error logging role edit:', error);
    }
}

/**
 * Get moderation logs for a user
 * @param {string} guildId - Guild ID
 * @param {string} userId - User ID
 * @param {number} limit - Number of logs to retrieve
 * @returns {Promise<Array>} - Array of mod logs
 */
async function getModLogs(guildId, userId, limit = 10) {
    try {
        const db = getDatabase();
        
        return await new Promise((resolve, reject) => {
            db.all(`
                SELECT * FROM mod_logs 
                WHERE guild_id = ? AND user_id = ? 
                ORDER BY created_at DESC 
                LIMIT ?
            `, [guildId, userId, limit], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });
    } catch (error) {
        logger.error('Error getting mod logs:', error);
        return [];
    }
}

/**
 * Get server prefix
 * @param {string} guildId - Guild ID
 * @returns {Promise<string>} - Server prefix
 */
async function getServerPrefix(guildId) {
    try {
        const db = getDatabase();
        
        const config = await new Promise((resolve, reject) => {
            db.get(`
                SELECT prefix FROM server_config WHERE guild_id = ?
            `, [guildId], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        return config?.prefix || '!';
    } catch (error) {
        logger.error('Error getting server prefix:', error);
        return '!';
    }
}

module.exports = {
    isStaff,
    hasStaffPermission,
    getStaffPermissions,
    logModAction,
    logRoleEdit,
    getModLogs,
    getServerPrefix,
    sendToModlogChannel
};
