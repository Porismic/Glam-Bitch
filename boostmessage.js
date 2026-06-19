const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { dbAll, dbRun } = require('./utils/dbUtils');
const { requireStaff, replyError, withErrorHandling } = require('./utils/commandUtils');
const { successEmbed, infoEmbed } = require('./utils/embedUtils');
const logger = require('./utils/logger');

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

    execute: withErrorHandling('boostmessage', async (interaction) => {
        if (!await requireStaff(interaction)) return;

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
                await replyError(interaction, '❌ Invalid subcommand.');
        }
    })
};

async function handleAdd(interaction) {
    const message = interaction.options.getString('message');
    const channel = interaction.options.getChannel('channel');

    try {
        await dbRun(`
            INSERT INTO boost_messages (guild_id, message_text, channel_id, created_by)
            VALUES (?, ?, ?, ?)
        `, [interaction.guild.id, message, channel?.id || null, interaction.user.id]);

        const embed = successEmbed('✅ Boost Message Added')
            .setDescription(`**Message:** ${message}`)
            .addFields(
                { name: 'Channel', value: channel ? `<#${channel.id}>` : 'Default boost channel', inline: true },
                { name: 'Created By', value: `<@${interaction.user.id}>`, inline: true }
            );

        await interaction.reply({ embeds: [embed] });
        logger.info(`Boost message added by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error adding boost message:', error);
        await replyError(interaction, '❌ Failed to add boost message. Please try again.');
    }
}

async function handleList(interaction) {
    try {
        const messages = await dbAll(`
            SELECT * FROM boost_messages 
            WHERE guild_id = ? 
            ORDER BY created_at DESC
        `, [interaction.guild.id]);

        if (messages.length === 0) {
            return await interaction.reply({ content: '📭 No boost messages configured for this server.', ephemeral: true });
        }

        const embed = infoEmbed('🚀 Boost Messages')
            .setDescription(`Total: ${messages.length} boost message(s)`);

        messages.forEach(msg => {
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
        await replyError(interaction, '❌ Failed to list boost messages.');
    }
}

async function handleDelete(interaction) {
    const id = interaction.options.getInteger('id');

    try {
        const result = await dbRun(`
            DELETE FROM boost_messages 
            WHERE guild_id = ? AND id = ?
        `, [interaction.guild.id, id]);

        if (result.changes === 0) {
            return await replyError(interaction, '❌ Boost message not found.');
        }

        await interaction.reply({ content: `✅ Boost message with ID ${id} has been deleted.` });
        logger.info(`Boost message ${id} deleted by ${interaction.user.tag}`);
    } catch (error) {
        logger.error('Error deleting boost message:', error);
        await replyError(interaction, '❌ Failed to delete boost message.');
    }
}

async function handleTest(interaction) {
    const testUser = interaction.options.getUser('user') || interaction.user;

    try {
        const messages = await dbAll(`
            SELECT * FROM boost_messages 
            WHERE guild_id = ? 
            ORDER BY RANDOM() 
            LIMIT 1
        `, [interaction.guild.id]);

        if (messages.length === 0) {
            return await replyError(interaction, '❌ No boost messages configured to test.');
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
        await replyError(interaction, '❌ Failed to test boost message.');
    }
}
