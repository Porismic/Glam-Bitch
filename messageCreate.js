const { Events } = require('discord.js');
const { getDatabase } = require('../database/init');
const logger = require('../utils/logger');

module.exports = {
    name: Events.MessageCreate,
    async execute(message, client) {
        // Ignore bot messages and system messages
        if (message.author.bot || message.system) return;

        try {
            await handleAutoresponders(message);
            await handleStickyMessages(message);
        } catch (error) {
            logger.error('Error in messageCreate event:', error);
        }
    }
};

async function handleAutoresponders(message) {
    try {
        const db = getDatabase();
        
        // Get all active autoresponders for this guild
        const autoresponders = await new Promise((resolve, reject) => {
            db.all(`
                SELECT * FROM autoresponders 
                WHERE guild_id = ? AND enabled = 1
                ORDER BY id ASC
            `, [message.guild.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        if (autoresponders.length === 0) return;

        const messageContent = message.content.toLowerCase();
        
        for (const autoresponder of autoresponders) {
            const trigger = autoresponder.trigger_text.toLowerCase();
            let shouldRespond = false;

            // Check trigger type
            switch (autoresponder.trigger_type) {
                case 'exact':
                    shouldRespond = messageContent === trigger;
                    break;
                case 'starts':
                    shouldRespond = messageContent.startsWith(trigger);
                    break;
                case 'ends':
                    shouldRespond = messageContent.endsWith(trigger);
                    break;
                case 'contains':
                default:
                    shouldRespond = messageContent.includes(trigger);
                    break;
            }

            if (shouldRespond) {
                // Check if user has required permissions (if any)
                const requiredPermissions = JSON.parse(autoresponder.required_permissions || '[]');
                if (requiredPermissions.length > 0) {
                    const hasPermission = await checkAutoresponderPermissions(message.member, requiredPermissions);
                    if (!hasPermission) continue;
                }

                // Send the response
                try {
                    let response = autoresponder.response_text;
                    
                    // Replace placeholders
                    response = response.replace(/{user}/g, `${message.author}`);
                    response = response.replace(/{server}/g, message.guild.name);
                    response = response.replace(/{channel}/g, `${message.channel}`);
                    response = response.replace(/{username}/g, message.author.username);
                    response = response.replace(/{tag}/g, message.author.tag);

                    await message.channel.send(response);
                    
                    logger.info(`Autoresponder triggered: "${autoresponder.trigger_text}" -> "${autoresponder.response_text}" by ${message.author.tag}`);
                    
                    // Only respond to the first matching autoresponder
                    break;
                } catch (sendError) {
                    logger.error(`Failed to send autoresponder message:`, sendError);
                }
            }
        }
    } catch (error) {
        logger.error('Error handling autoresponders:', error);
    }
}

async function checkAutoresponderPermissions(member, requiredPermissions) {
    try {
        // If no permissions required, allow everyone
        if (!requiredPermissions || requiredPermissions.length === 0) {
            return true;
        }

        const db = getDatabase();
        
        // Check if member has any staff roles with required permissions
        const staffRoles = await new Promise((resolve, reject) => {
            db.all(`
                SELECT * FROM staff_roles WHERE guild_id = ?
            `, [member.guild.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        // Check if user has any staff role with the required permissions
        for (const staffRole of staffRoles) {
            if (member.roles.cache.has(staffRole.role_id)) {
                const rolePermissions = JSON.parse(staffRole.permissions || '[]');
                const hasRequiredPerm = requiredPermissions.some(perm => 
                    rolePermissions.includes(perm)
                );
                if (hasRequiredPerm) {
                    return true;
                }
            }
        }

        // Check if user has administrator permission
        if (member.permissions.has('Administrator')) {
            return true;
        }

        return false;
    } catch (error) {
        logger.error('Error checking autoresponder permissions:', error);
        return false;
    }
}

async function handleStickyMessages(message) {
    try {
        const db = getDatabase();
        
        // Get sticky message for this channel
        const stickyMessage = await new Promise((resolve, reject) => {
            db.get(`
                SELECT * FROM sticky_messages 
                WHERE guild_id = ? AND channel_id = ?
            `, [message.guild.id, message.channel.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (!stickyMessage) return;

        // Increment message count
        const newCount = (stickyMessage.message_count || 0) + 1;
        
        // Check if we should repost the sticky message
        if (newCount >= stickyMessage.message_interval) {
            // Delete the old sticky message if it exists
            if (stickyMessage.last_message_id) {
                try {
                    const oldMessage = await message.channel.messages.fetch(stickyMessage.last_message_id);
                    if (oldMessage && oldMessage.author.id === message.client.user.id) {
                        await oldMessage.delete();
                    }
                } catch (deleteError) {
                    logger.debug('Could not delete old sticky message (may already be deleted):', deleteError.message);
                }
            }

            // Post new sticky message
            const { EmbedBuilder } = require('discord.js');
            const stickyEmbed = new EmbedBuilder()
                .setColor('#ffff00')
                .setDescription(stickyMessage.message_content)
                .setFooter({ text: '📌 Sticky Message' })
                .setTimestamp();

            const newStickyMsg = await message.channel.send({ embeds: [stickyEmbed] });

            // Update database with new message ID and reset count
            await new Promise((resolve, reject) => {
                db.run(`
                    UPDATE sticky_messages 
                    SET last_message_id = ?, message_count = 0, updated_at = CURRENT_TIMESTAMP
                    WHERE guild_id = ? AND channel_id = ?
                `, [newStickyMsg.id, message.guild.id, message.channel.id], (err) => {
                    if (err) reject(err);
                    else resolve();
                });
            });
        } else {
            // Just update the count
            await new Promise((resolve, reject) => {
                db.run(`
                    UPDATE sticky_messages 
                    SET message_count = ?
                    WHERE guild_id = ? AND channel_id = ?
                `, [newCount, message.guild.id, message.channel.id], (err) => {
                    if (err) reject(err);
                    else resolve();
                });
            });
        }
    } catch (error) {
        logger.error('Error handling sticky messages:', error);
    }
}
