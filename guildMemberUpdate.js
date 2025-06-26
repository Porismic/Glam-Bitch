const { Events, EmbedBuilder } = require('discord.js');
const { getDatabase } = require('../database/init');
const { getServerConfig } = require('../utils/database');
const logger = require('../utils/logger');

module.exports = {
    name: Events.GuildMemberUpdate,
    async execute(oldMember, newMember, client) {
        try {
            // Check for new server boost
            await handleBoostDetection(oldMember, newMember);
        } catch (error) {
            logger.error('Error in guildMemberUpdate event:', error);
        }
    }
};

async function handleBoostDetection(oldMember, newMember) {
    try {
        // Check if this is a new boost (user started boosting)
        const wasBooster = oldMember.premiumSince !== null;
        const isBooster = newMember.premiumSince !== null;
        
        if (!wasBooster && isBooster) {
            // User just started boosting
            await sendBoostMessage(newMember);
            logger.info(`${newMember.user.tag} started boosting ${newMember.guild.name}`);
        } else if (wasBooster && !isBooster) {
            // User stopped boosting
            logger.info(`${newMember.user.tag} stopped boosting ${newMember.guild.name}`);
        }
    } catch (error) {
        logger.error('Error handling boost detection:', error);
    }
}

async function sendBoostMessage(member) {
    try {
        const db = getDatabase();
        
        // Get random boost message
        const boostMessages = await new Promise((resolve, reject) => {
            db.all(`
                SELECT * FROM boost_messages 
                WHERE guild_id = ? 
                ORDER BY RANDOM() 
                LIMIT 1
            `, [member.guild.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        if (boostMessages.length === 0) {
            // Send default boost message
            await sendDefaultBoostMessage(member);
            return;
        }

        const boostMessage = boostMessages[0];
        
        // Process message with placeholders
        let processedMessage = boostMessage.message_text
            .replace(/{user}/g, `${member.user}`)
            .replace(/{user.mention}/g, `${member.user}`)
            .replace(/{user.tag}/g, member.user.tag)
            .replace(/{user.username}/g, member.user.username)
            .replace(/{server}/g, member.guild.name)
            .replace(/{server.name}/g, member.guild.name)
            .replace(/{boost.count}/g, member.guild.premiumSubscriptionCount || 0)
            .replace(/{boost.tier}/g, member.guild.premiumTier || 0);

        // Determine which channel to send to
        let targetChannel = null;
        
        if (boostMessage.channel_id) {
            // Use specific channel for this boost message
            targetChannel = member.guild.channels.cache.get(boostMessage.channel_id);
        } else {
            // Try to find a boost channel, announcement channel, or general channel
            targetChannel = member.guild.channels.cache.find(channel => 
                channel.name.includes('boost') || 
                channel.name.includes('announcement') ||
                channel.name.includes('general')
            ) || member.guild.systemChannel;
        }

        if (!targetChannel || !targetChannel.isTextBased()) {
            logger.warn(`No suitable channel found for boost message in ${member.guild.name}`);
            return;
        }

        // Check bot permissions
        const permissions = targetChannel.permissionsFor(member.guild.members.me);
        if (!permissions.has(['SendMessages', 'ViewChannel', 'EmbedLinks'])) {
            logger.warn(`Missing permissions to send boost message in ${targetChannel.name}`);
            return;
        }

        // Create boost embed
        const embed = new EmbedBuilder()
            .setColor('#ff69b4')
            .setTitle('🚀 Server Boost!')
            .setDescription(processedMessage)
            .setThumbnail(member.user.displayAvatarURL())
            .addFields(
                { name: 'Booster', value: `${member.user}`, inline: true },
                { name: 'Total Boosts', value: `${member.guild.premiumSubscriptionCount || 0}`, inline: true },
                { name: 'Boost Tier', value: `Level ${member.guild.premiumTier || 0}`, inline: true }
            )
            .setFooter({ text: 'Thank you for boosting!' })
            .setTimestamp();

        await targetChannel.send({ embeds: [embed] });
        logger.info(`Boost message sent for ${member.user.tag} in ${member.guild.name}`);
        
    } catch (error) {
        logger.error('Error sending boost message:', error);
    }
}

async function sendDefaultBoostMessage(member) {
    try {
        // Find suitable channel
        let targetChannel = member.guild.channels.cache.find(channel => 
            channel.name.includes('boost') || 
            channel.name.includes('announcement') ||
            channel.name.includes('general')
        ) || member.guild.systemChannel;

        if (!targetChannel || !targetChannel.isTextBased()) {
            return;
        }

        const permissions = targetChannel.permissionsFor(member.guild.members.me);
        if (!permissions.has(['SendMessages', 'ViewChannel', 'EmbedLinks'])) {
            return;
        }

        const embed = new EmbedBuilder()
            .setColor('#ff69b4')
            .setTitle('🚀 Server Boost!')
            .setDescription(`Thank you ${member.user} for boosting **${member.guild.name}**! 🎉`)
            .setThumbnail(member.user.displayAvatarURL())
            .addFields(
                { name: 'Booster', value: `${member.user}`, inline: true },
                { name: 'Total Boosts', value: `${member.guild.premiumSubscriptionCount || 0}`, inline: true },
                { name: 'Boost Tier', value: `Level ${member.guild.premiumTier || 0}`, inline: true }
            )
            .setFooter({ text: 'Thank you for boosting!' })
            .setTimestamp();

        await targetChannel.send({ embeds: [embed] });
        
    } catch (error) {
        logger.error('Error sending default boost message:', error);
    }
}