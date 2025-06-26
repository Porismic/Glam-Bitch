const { Events, EmbedBuilder } = require('discord.js');
const { getDatabase } = require('../database/init');
const logger = require('../utils/logger');

module.exports = {
    name: Events.GuildMemberRemove,
    async execute(member, client) {
        try {
            const db = getDatabase();
            
            // Get server configuration
            const config = await new Promise((resolve, reject) => {
                db.get(`
                    SELECT * FROM server_config WHERE guild_id = ?
                `, [member.guild.id], (err, row) => {
                    if (err) reject(err);
                    else resolve(row || {});
                });
            });

            // Clean up welcome tracking data
            await cleanupWelcomeTracking(member);

            // Log member leave
            await logMemberLeave(member, config);

        } catch (error) {
            logger.error('Error in guildMemberRemove event:', error);
        }
    }
};

async function cleanupWelcomeTracking(member) {
    try {
        const db = getDatabase();
        
        await new Promise((resolve, reject) => {
            db.run(`
                DELETE FROM welcome_tracking 
                WHERE guild_id = ? AND user_id = ?
            `, [member.guild.id, member.user.id], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        logger.info(`Cleaned up welcome tracking data for ${member.user.tag}`);
    } catch (error) {
        logger.error('Error cleaning up welcome tracking:', error);
    }
}

async function logMemberLeave(member, config) {
    try {
        if (!config.modlog_channel_id) return;

        const modlogChannel = member.guild.channels.cache.get(config.modlog_channel_id);
        if (!modlogChannel) return;

        const permissions = modlogChannel.permissionsFor(member.guild.members.me);
        if (!permissions.has(['SendMessages', 'ViewChannel', 'EmbedLinks'])) return;

        // Get member roles before they left
        const roles = member.roles.cache
            .filter(role => role.name !== '@everyone')
            .map(role => role.name)
            .join(', ') || 'None';

        // Check if this was a kick/ban by checking audit logs
        let leaveType = 'Left';
        let moderator = null;
        let reason = null;

        try {
            const auditLogs = await member.guild.fetchAuditLogs({
                limit: 5,
                type: 20 // MEMBER_KICK
            });

            const kickLog = auditLogs.entries.first();
            if (kickLog && kickLog.target.id === member.user.id && Date.now() - kickLog.createdTimestamp < 5000) {
                leaveType = 'Kicked';
                moderator = kickLog.executor;
                reason = kickLog.reason;
            } else {
                // Check for ban
                const banLogs = await member.guild.fetchAuditLogs({
                    limit: 5,
                    type: 22 // MEMBER_BAN_ADD
                });

                const banLog = banLogs.entries.first();
                if (banLog && banLog.target.id === member.user.id && Date.now() - banLog.createdTimestamp < 5000) {
                    leaveType = 'Banned';
                    moderator = banLog.executor;
                    reason = banLog.reason;
                }
            }
        } catch (auditError) {
            logger.warn('Could not fetch audit logs for member leave:', auditError.message);
        }

        const embed = new EmbedBuilder()
            .setColor('#ff0000')
            .setTitle(`Member ${leaveType}`)
            .addFields(
                { name: 'User', value: `${member.user.tag} (${member.user.id})`, inline: true },
                { name: 'Member Count', value: member.guild.memberCount.toString(), inline: true },
                { name: 'Joined', value: member.joinedAt ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : 'Unknown', inline: true },
                { name: 'Roles', value: roles.length > 1024 ? roles.substring(0, 1021) + '...' : roles, inline: false }
            )
            .setThumbnail(member.user.displayAvatarURL())
            .setTimestamp();

        if (moderator) {
            embed.addFields({ name: 'Moderator', value: `${moderator.tag}`, inline: true });
        }

        if (reason) {
            embed.addFields({ name: 'Reason', value: reason, inline: false });
        }

        await modlogChannel.send({ embeds: [embed] });
        logger.info(`Member leave logged: ${member.user.tag} (${leaveType})`);
    } catch (error) {
        logger.error('Error logging member leave:', error);
    }
}
