const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { isStaff } = require('../utils/permissions');
const { getDatabase } = require('../database/init');
const logger = require('../utils/logger');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('boostmessage')
        .setDescription('Manage boost messages for the server')
        .addSubcommand(subcommand =>
            subcommand
                .setName('add')
                .setDescription('Add a boost message')
                .addStringOption(option =>
                    option.setName('message')
                        .setDescription('The boost message to send')
                        .setRequired(true))
                .addChannelOption(option =>
                    option.setName('channel')
                        .setDescription('Channel to send boost messages')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('list')
                .setDescription('List all boost messages'))
        .addSubcommand(subcommand =>
            subcommand
                .setName('delete')
                .setDescription('Delete a boost message')
                .addIntegerOption(option =>
                    option.setName('id')
                        .setDescription('ID of the boost message to delete')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('test')
                .setDescription('Test a boost message')
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('User to test the boost message with')
                        .setRequired(false))),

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
            case 'list':
                await handleList(interaction);
                break;
            case 'delete':
                await handleDelete(interaction);
                break;
            case 'test':
                await handleTest(interaction);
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
    const message = interaction.options.getString('message');
    const channel = interaction.options.getChannel('channel');
    
    const db = getDatabase();
    
    try {
        await new Promise((resolve, reject) => {
            db.run(`
                INSERT INTO boost_messages (guild_id, message_text, channel_id, created_by)
                VALUES (?, ?, ?, ?)
            `, [
                interaction.guild.id,
                message,
                channel?.id || null,
                interaction.user.id
            ], function(err) {
                if (err) reject(err);
                else resolve(this.lastID);
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('✅ Boost Message Added')
            .setDescription(`**Message:** ${message}`)
            .addFields(
                { name: 'Channel', value: channel ? `<#${channel.id}>` : 'Default boost channel', inline: true },
                { name: 'Created By', value: `<@${interaction.user.id}>`, inline: true }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Boost message added by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error adding boost message:', error);
        await interaction.reply({
            content: '❌ Failed to add boost message. Please try again.',
            ephemeral: true
        });
    }
}

async function handleList(interaction) {
    const db = getDatabase();
    
    try {
        const messages = await new Promise((resolve, reject) => {
            db.all(`
                SELECT * FROM boost_messages 
                WHERE guild_id = ? 
                ORDER BY created_at DESC
            `, [interaction.guild.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        if (messages.length === 0) {
            return await interaction.reply({
                content: '📭 No boost messages configured for this server.',
                ephemeral: true
            });
        }

        const embed = new EmbedBuilder()
            .setColor('#0099ff')
            .setTitle('🚀 Boost Messages')
            .setDescription(`Total: ${messages.length} boost message(s)`)
            .setTimestamp();

        messages.forEach((msg, index) => {
            const channel = msg.channel_id ? `<#${msg.channel_id}>` : 'Default';
            embed.addFields({
                name: `ID: ${msg.id}`,
                value: `**Message:** ${msg.message_text.substring(0, 100)}${msg.message_text.length > 100 ? '...' : ''}\n**Channel:** ${channel}`,
                inline: false
            });
        });

        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error listing boost messages:', error);
        await interaction.reply({
            content: '❌ Failed to list boost messages.',
            ephemeral: true
        });
    }
}

async function handleDelete(interaction) {
    const id = interaction.options.getInteger('id');
    const db = getDatabase();
    
    try {
        const result = await new Promise((resolve, reject) => {
            db.run(`
                DELETE FROM boost_messages 
                WHERE guild_id = ? AND id = ?
            `, [interaction.guild.id, id], function(err) {
                if (err) reject(err);
                else resolve(this.changes);
            });
        });

        if (result === 0) {
            return await interaction.reply({
                content: '❌ Boost message not found.',
                ephemeral: true
            });
        }

        await interaction.reply({
            content: `✅ Boost message with ID ${id} has been deleted.`
        });
        logger.info(`Boost message ${id} deleted by ${interaction.user.tag}`);
    } catch (error) {
        logger.error('Error deleting boost message:', error);
        await interaction.reply({
            content: '❌ Failed to delete boost message.',
            ephemeral: true
        });
    }
}

async function handleTest(interaction) {
    const testUser = interaction.options.getUser('user') || interaction.user;
    const db = getDatabase();
    
    try {
        const messages = await new Promise((resolve, reject) => {
            db.all(`
                SELECT * FROM boost_messages 
                WHERE guild_id = ? 
                ORDER BY RANDOM() 
                LIMIT 1
            `, [interaction.guild.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        if (messages.length === 0) {
            return await interaction.reply({
                content: '❌ No boost messages configured to test.',
                ephemeral: true
            });
        }

        const message = messages[0];
        const processedMessage = message.message_text
            .replace(/{user}/g, `<@${testUser.id}>`)
            .replace(/{user.mention}/g, `<@${testUser.id}>`)
            .replace(/{user.tag}/g, testUser.tag)
            .replace(/{user.username}/g, testUser.username)
            .replace(/{server}/g, interaction.guild.name)
            .replace(/{server.name}/g, interaction.guild.name);

        const embed = new EmbedBuilder()
            .setColor('#ff69b4')
            .setTitle('🚀 Boost Message Test')
            .setDescription(processedMessage)
            .setThumbnail(testUser.displayAvatarURL())
            .setFooter({ text: `Test for ${testUser.tag}` })
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error testing boost message:', error);
        await interaction.reply({
            content: '❌ Failed to test boost message.',
            ephemeral: true
        });
    }
}