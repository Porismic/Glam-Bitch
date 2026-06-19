const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { isStaff } = require('../utils/permissions');
const { getDatabase } = require('../database/init');
const logger = require('../utils/logger');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('stickymessage')
        .setDescription('Manage sticky messages for channels')
        .addSubcommand(subcommand =>
            subcommand
                .setName('add')
                .setDescription('Add a sticky message to a channel')
                .addChannelOption(option =>
                    option.setName('channel')
                        .setDescription('Channel to add sticky message to')
                        .setRequired(true))
                .addStringOption(option =>
                    option.setName('message')
                        .setDescription('The sticky message content')
                        .setRequired(true))
                .addIntegerOption(option =>
                    option.setName('interval')
                        .setDescription('Number of messages before reposting (default: 5)')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('delete')
                .setDescription('Remove a sticky message from a channel')
                .addChannelOption(option =>
                    option.setName('channel')
                        .setDescription('Channel to remove sticky message from')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('list')
                .setDescription('List all sticky messages in the server')),

    async execute(interaction) {
        // Check if user is staff
        if (!await isStaff(interaction.member)) {
            return await interaction.reply({
                content: '❌ You need to be a staff member to use this command.',
                ephemeral: true
            });
        }

        const subcommand = interaction.options.getSubcommand();

        switch (subcommand) {
            case 'add':
                await handleAdd(interaction);
                break;
            case 'delete':
                await handleDelete(interaction);
                break;
            case 'list':
                await handleList(interaction);
                break;
            default:
                await interaction.reply({
                    content: '❌ Invalid subcommand.',
                    ephemeral: true
                });
        }
    }
};

async function handleAdd(interaction) {
    const channel = interaction.options.getChannel('channel');
    const message = interaction.options.getString('message');
    const interval = interaction.options.getInteger('interval') || 5;
    
    // Check if channel is a text channel
    if (!channel.isTextBased()) {
        return await interaction.reply({
            content: '❌ Sticky messages can only be added to text channels.',
            ephemeral: true
        });
    }

    const db = getDatabase();
    
    try {
        // Check if sticky message already exists for this channel
        const existing = await new Promise((resolve, reject) => {
            db.get(`
                SELECT * FROM sticky_messages 
                WHERE guild_id = ? AND channel_id = ?
            `, [interaction.guild.id, channel.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (existing) {
            // Update existing sticky message
            await new Promise((resolve, reject) => {
                db.run(`
                    UPDATE sticky_messages 
                    SET message_content = ?, message_interval = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP
                    WHERE guild_id = ? AND channel_id = ?
                `, [message, interval, interaction.user.id, interaction.guild.id, channel.id], (err) => {
                    if (err) reject(err);
                    else resolve();
                });
            });
        } else {
            // Create new sticky message
            await new Promise((resolve, reject) => {
                db.run(`
                    INSERT INTO sticky_messages (guild_id, channel_id, message_content, message_interval, created_by)
                    VALUES (?, ?, ?, ?, ?)
                `, [interaction.guild.id, channel.id, message, interval, interaction.user.id], (err) => {
                    if (err) reject(err);
                    else resolve();
                });
            });
        }

        // Post the sticky message immediately
        const stickyEmbed = new EmbedBuilder()
            .setColor('#ffff00')
            .setDescription(message)
            .setFooter({ text: '📌 Sticky Message' })
            .setTimestamp();

        const stickyMsg = await channel.send({ embeds: [stickyEmbed] });

        // Update the message ID in database
        await new Promise((resolve, reject) => {
            db.run(`
                UPDATE sticky_messages 
                SET last_message_id = ? 
                WHERE guild_id = ? AND channel_id = ?
            `, [stickyMsg.id, interaction.guild.id, channel.id], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('✅ Sticky Message Added')
            .setDescription(`Sticky message has been ${existing ? 'updated' : 'added'} for ${channel}`)
            .addFields(
                { name: 'Message', value: message.substring(0, 1000), inline: false },
                { name: 'Interval', value: `${interval} messages`, inline: true },
                { name: 'Channel', value: `${channel}`, inline: true }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Sticky message ${existing ? 'updated' : 'added'} in ${channel.name} by ${interaction.user.tag}`);
    } catch (error) {
        logger.error('Error adding sticky message:', error);
        await interaction.reply({
            content: '❌ Failed to add sticky message. Please try again.',
            ephemeral: true
        });
    }
}

async function handleDelete(interaction) {
    const channel = interaction.options.getChannel('channel');
    const db = getDatabase();
    
    try {
        // Get existing sticky message
        const existing = await new Promise((resolve, reject) => {
            db.get(`
                SELECT * FROM sticky_messages 
                WHERE guild_id = ? AND channel_id = ?
            `, [interaction.guild.id, channel.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (!existing) {
            return await interaction.reply({
                content: `❌ No sticky message found for ${channel}.`,
                ephemeral: true
            });
        }

        // Delete the sticky message from database
        await new Promise((resolve, reject) => {
            db.run(`
                DELETE FROM sticky_messages 
                WHERE guild_id = ? AND channel_id = ?
            `, [interaction.guild.id, channel.id], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        // Try to delete the last posted sticky message
        if (existing.last_message_id) {
            try {
                const message = await channel.messages.fetch(existing.last_message_id);
                if (message && message.author.id === interaction.client.user.id) {
                    await message.delete();
                }
            } catch (deleteError) {
                logger.debug('Could not delete old sticky message (may already be deleted):', deleteError.message);
            }
        }

        await interaction.reply({
            content: `✅ Sticky message removed from ${channel}.`
        });
        logger.info(`Sticky message removed from ${channel.name} by ${interaction.user.tag}`);
    } catch (error) {
        logger.error('Error deleting sticky message:', error);
        await interaction.reply({
            content: '❌ Failed to delete sticky message.',
            ephemeral: true
        });
    }
}

async function handleList(interaction) {
    const db = getDatabase();
    
    try {
        const stickyMessages = await new Promise((resolve, reject) => {
            db.all(`
                SELECT * FROM sticky_messages 
                WHERE guild_id = ? 
                ORDER BY created_at DESC
            `, [interaction.guild.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        if (stickyMessages.length === 0) {
            return await interaction.reply({
                content: '📭 No sticky messages configured for this server.',
                ephemeral: true
            });
        }

        const embed = new EmbedBuilder()
            .setColor('#ffff00')
            .setTitle('📌 Sticky Messages')
            .setDescription(`Total: ${stickyMessages.length} sticky message(s)`)
            .setTimestamp();

        for (const sticky of stickyMessages) {
            const channel = interaction.guild.channels.cache.get(sticky.channel_id);
            const channelName = channel ? `#${channel.name}` : 'Unknown Channel';
            
            embed.addFields({
                name: `${channelName}`,
                value: `**Message:** ${sticky.message_content.substring(0, 100)}${sticky.message_content.length > 100 ? '...' : ''}\n**Interval:** ${sticky.message_interval} messages\n**Created:** <t:${Math.floor(new Date(sticky.created_at).getTime() / 1000)}:R>`,
                inline: false
            });
        }

        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error listing sticky messages:', error);
        await interaction.reply({
            content: '❌ Failed to list sticky messages.',
            ephemeral: true
        });
    }
}