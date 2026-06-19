const { PermissionFlagsBits } = require('discord.js');
const { dbGet, dbAll, dbRun, getServerConfig } = require('./utils/dbUtils');
const logger = require('./utils/logger');

/**
 * Check if a member is staff based on configured staff roles
 * @param {GuildMember} member - The guild member to check
 * @param {string} permission - Optional specific permission to check
 * @returns {Promise<boolean>}
 */
async function isStaff(member, permission = null) {
    try {
        if (member.permissions.has(PermissionFlagsBits.Administrator)) {
            return true;
        }

        const staffRoles = await dbAll(
            `SELECT * FROM staff_roles WHERE guild_id = ?`,
            [member.guild.id]
        );

        for (const staffRole of staffRoles) {
            if (member.roles.cache.has(staffRole.role_id)) {
                if (!permission) return true;

                const rolePermissions = JSON.parse(staffRole.permissions || '[]');
                if (rolePermissions.includes(permission)) return true;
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
 * @param {GuildMember} member
 * @param {string} permission
 * @returns {Promise<boolean>}
 */
async function hasStaffPermission(member, permission) {
    return await isStaff(member, permission);
}

/**
 * Get all permissions for a staff member
 * @param {GuildMember} member
 * @returns {Promise<string[]>}
 */
async function getStaffPermissions(member) {
    try {
        if (member.permissions.has(PermissionFlagsBits.Administrator)) {
            return ['ban', 'kick', 'warn', 'clear', 'config', 'autoresponder', 'welcome'];
        }

        const staffRoles = await dbAll(
            `SELECT * FROM staff_roles WHERE guild_id = ?`,
            [member.guild.id]
        );

        const permissions = new Set();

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
 * @param {string} guildId
 * @param {string} userId
 * @param {string} moderatorId
 * @param {string} action
 * @param {string} reason
 * @param {number} duration - Duration in minutes (optional)
 */
async function logModAction(guildId, userId, moderatorId, action, reason, duration = null) {
    try {
        await dbRun(`
            INSERT INTO mod_logs (guild_id, user_id, moderator_id, action_type, reason, duration)
            VALUES (?, ?, ?, ?, ?, ?)
        `, [guildId, userId, moderatorId, action, reason, duration]);

        await sendToModlogChannel(guildId, userId, moderatorId, action, reason, duration);
        logger.info(`Moderation action logged: ${action} on ${userId} by ${moderatorId}`);
    } catch (error) {
        logger.error('Error logging moderation action:', error);
    }
}

/**
 * Send moderation action to the configured modlog channel
 */
async function sendToModlogChannel(guildId, userId, moderatorId, action, reason, duration) {
    try {
        const { EmbedBuilder } = require('discord.js');
        const client = require('./index');

        const config = await dbGet(
            `SELECT modlog_channel_id FROM server_config WHERE guild_id = ?`,
            [guildId]
        );

        if (!config || !config.modlog_channel_id) return;

        const guild = client.guilds.cache.get(guildId);
        if (!guild) return;

        const modlogChannel = guild.channels.cache.get(config.modlog_channel_id);
        if (!modlogChannel) return;

        const permissions = modlogChannel.permissionsFor(guild.members.me);
        if (!permissions.has(['SendMessages', 'ViewChannel', 'EmbedLinks'])) return;

        const targetUser = await client.users.fetch(userId).catch(() => null);
        const moderator = await client.users.fetch(moderatorId).catch(() => null);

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
 */
async function logRoleEdit(guildId, roleId, editorId, changes) {
    try {
        await dbRun(`
            INSERT INTO role_edit_logs (guild_id, role_id, editor_id, changes)
            VALUES (?, ?, ?, ?)
        `, [guildId, roleId, editorId, JSON.stringify(changes)]);

        logger.info(`Role edit logged: ${roleId} by ${editorId}`);
    } catch (error) {
        logger.error('Error logging role edit:', error);
    }
}

/**
 * Get moderation logs for a user
 * @param {string} guildId
 * @param {string} userId
 * @param {number} limit
 * @returns {Promise<Array>}
 */
async function getModLogs(guildId, userId, limit = 10) {
    try {
        return await dbAll(`
            SELECT * FROM mod_logs 
            WHERE guild_id = ? AND user_id = ? 
            ORDER BY created_at DESC 
            LIMIT ?
        `, [guildId, userId, limit]);
    } catch (error) {
        logger.error('Error getting mod logs:', error);
        return [];
    }
}

/**
 * Get server prefix
 * @param {string} guildId
 * @returns {Promise<string>}
 */
async function getServerPrefix(guildId) {
    try {
        const config = await dbGet(
            `SELECT prefix FROM server_config WHERE guild_id = ?`,
            [guildId]
        );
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
