const { Events, EmbedBuilder } = require('discord.js');
const { getDatabase } = require('../database/init');
const logger = require('../utils/logger');

module.exports = {
    name: Events.GuildMemberAdd,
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

            // Handle invite tracking
            if (config.invite_tracking) {
                await handleInviteTracking(member, client);
            }

            // Handle welcome message
            if (config.welcome_channel_id) {
                await handleWelcomeMessage(member, config);
            }

            // Handle ping on join
            if (config.ping_on_join) {
                await handlePingOnJoin(member, config);
            }

            // Log member join
            await logMemberJoin(member, config);

        } catch (error) {
            logger.error('Error in guildMemberAdd event:', error);
        }
    }
};

async function handleInviteTracking(member, client) {
    try {
        const guild = member.guild;
        const db = getDatabase();

        // Fetch current invites
        const currentInvites = await guild.invites.fetch();
        const cachedInvites = client.inviteCache || new Map();

        // Find which invite was used
        let usedInvite = null;
        
        for (const [code, invite] of currentInvites) {
            const cachedInvite = cachedInvites.get(code);
            
            if (cachedInvite && invite.uses > cachedInvite.uses) {
                usedInvite = {
                    code: code,
                    inviter: invite.inviter,
                    uses: invite.uses,
                    maxUses: invite.maxUses
                };
                break;
            }
        }

        // Update invite cache
        currentInvites.forEach(invite => {
            client.inviteCache.set(invite.code, {
                uses: invite.uses,
                inviterId: invite.inviterId,
                maxUses: invite.maxUses,
                createdAt: invite.createdAt
            });
        });

        // Store invite tracking data
        if (usedInvite) {
            await new Promise((resolve, reject) => {
                db.run(`
                    INSERT OR REPLACE INTO invite_tracking 
                    (guild_id, invite_code, inviter_id, uses_count, max_uses)
                    VALUES (?, ?, ?, ?, ?)
                `, [
                    guild.id, 
                    usedInvite.code, 
                    usedInvite.inviter?.id || 'unknown', 
                    usedInvite.uses, 
                    usedInvite.maxUses
                ], (err) => {
                    if (err) reject(err);
                    else resolve();
                });
            });

            logger.info(`Member ${member.user.tag} joined using invite ${usedInvite.code} by ${usedInvite.inviter?.tag || 'Unknown'}`);
        }

    } catch (error) {
        logger.error('Error tracking invite:', error);
    }
}

async function handleWelcomeMessage(member, config) {
    try {
        const welcomeChannel = member.guild.channels.cache.get(config.welcome_channel_id);
        if (!welcomeChannel) {
            logger.warn(`Welcome channel ${config.welcome_channel_id} not found`);
            return;
        }

        // Check if bot has permissions
        const permissions = welcomeChannel.permissionsFor(member.guild.members.me);
        if (!permissions.has(['SendMessages', 'ViewChannel', 'EmbedLinks'])) {
            logger.warn(`No permission to send welcome message in ${welcomeChannel.name}`);
            return;
        }

        // Prepare welcome message
        let welcomeMessage = config.welcome_message || 'Welcome to {server}, {user}!';
        welcomeMessage = welcomeMessage.replace('{user}', `${member}`);
        welcomeMessage = welcomeMessage.replace('{server}', member.guild.name);

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('🎉 Welcome!')
            .setDescription(welcomeMessage)
            .setThumbnail(member.user.displayAvatarURL())
            .addFields(
                { name: 'Member Count', value: member.guild.memberCount.toString(), inline: true },
                { name: 'Account Created', value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true }
            )
            .setTimestamp();

        let content = '';
        if (config.welcome_mention_role) {
            const mentionRole = member.guild.roles.cache.get(config.welcome_mention_role);
            if (mentionRole) {
                content = `${mentionRole}`;
            }
        }

        await welcomeChannel.send({ content, embeds: [embed] });

        // Mark as welcomed in database
        const db = getDatabase();
        await new Promise((resolve, reject) => {
            db.run(`
                INSERT INTO welcome_tracking (guild_id, user_id, welcomed)
                VALUES (?, ?, 1)
            `, [member.guild.id, member.user.id], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        logger.info(`Welcome message sent for ${member.user.tag} in ${member.guild.name}`);
    } catch (error) {
        logger.error('Error sending welcome message:', error);
    }
}

async function handlePingOnJoin(member, config) {
    try {
        const db = getDatabase();
        const pingDuration = config.ping_duration || 300; // Default 5 minutes
        const expiresAt = new Date(Date.now() + pingDuration * 1000);

        await new Promise((resolve, reject) => {
            db.run(`
                INSERT OR REPLACE INTO welcome_tracking 
                (guild_id, user_id, ping_expires_at)
                VALUES (?, ?, ?)
            `, [member.guild.id, member.user.id, expiresAt.toISOString()], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        // Set timeout to remove ping
        setTimeout(async () => {
            try {
                await new Promise((resolve, reject) => {
                    db.run(`
                        UPDATE welcome_tracking 
                        SET ping_expires_at = NULL 
                        WHERE guild_id = ? AND user_id = ?
                    `, [member.guild.id, member.user.id], (err) => {
                        if (err) reject(err);
                        else resolve();
                    });
                });
                
                logger.info(`Ping expired for ${member.user.tag} in ${member.guild.name}`);
            } catch (error) {
                logger.error('Error expiring ping:', error);
            }
        }, pingDuration * 1000);

        logger.info(`Ping on join activated for ${member.user.tag} (expires in ${pingDuration}s)`);
    } catch (error) {
        logger.error('Error setting ping on join:', error);
    }
}

async function logMemberJoin(member, config) {
    try {
        if (!config.modlog_channel_id) return;

        const modlogChannel = member.guild.channels.cache.get(config.modlog_channel_id);
        if (!modlogChannel) return;

        const permissions = modlogChannel.permissionsFor(member.guild.members.me);
        if (!permissions.has(['SendMessages', 'ViewChannel', 'EmbedLinks'])) return;

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('Member Joined')
            .addFields(
                { name: 'User', value: `${member.user.tag} (${member.user.id})`, inline: true },
                { name: 'Account Created', value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
                { name: 'Member Count', value: member.guild.memberCount.toString(), inline: true }
            )
            .setThumbnail(member.user.displayAvatarURL())
            .setTimestamp();

        await modlogChannel.send({ embeds: [embed] });
    } catch (error) {
        logger.error('Error logging member join:', error);
    }
}
