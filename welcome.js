const { SlashCommandBuilder, EmbedBuilder, ChannelType } = require('discord.js');
const { dbGet, dbRun, getServerConfig } = require('./utils/dbUtils');
const { requireStaff, replyError, hasBotChannelPerms, withErrorHandling, truncateText } = require('./utils/commandUtils');
const { successEmbed, infoEmbed } = require('./utils/embedUtils');
const logger = require('./utils/logger');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('welcome')
        .setDescription('Manage welcome system')
        .addSubcommand(subcommand =>
            subcommand
                .setName('channel')
                .setDescription('Set the welcome channel')
                .addChannelOption(option =>
                    option.setName('channel')
                        .setDescription('Channel for welcome messages')
                        .setRequired(true)
                        .addChannelTypes(ChannelType.GuildText)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('message')
                .setDescription('Set the welcome message')
                .addStringOption(option =>
                    option.setName('message')
                        .setDescription('Welcome message (use {user} for mention, {server} for server name)')
                        .setRequired(true)
                        .setMaxLength(2000)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('mention-role')
                .setDescription('Set a role to mention when users join')
                .addRoleOption(option =>
                    option.setName('role')
                        .setDescription('Role to mention on join')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('ping-on-join')
                .setDescription('Toggle ping on join functionality')
                .addBooleanOption(option =>
                    option.setName('enabled')
                        .setDescription('Enable or disable ping on join')
                        .setRequired(true))
                .addIntegerOption(option =>
                    option.setName('duration')
                        .setDescription('How long to keep the ping (in seconds)')
                        .setRequired(false)
                        .setMinValue(60)
                        .setMaxValue(3600)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('test')
                .setDescription('Test the welcome message'))
        .addSubcommand(subcommand =>
            subcommand
                .setName('view')
                .setDescription('View current welcome configuration'))
        .addSubcommand(subcommand =>
            subcommand
                .setName('disable')
                .setDescription('Disable the welcome system')),

    execute: withErrorHandling('welcome', async (interaction) => {
        if (!await requireStaff(interaction, null, '❌ You do not have permission to manage the welcome system.')) return;

        const subcommand = interaction.options.getSubcommand();

        switch (subcommand) {
            case 'channel':
                await handleChannel(interaction);
                break;
            case 'message':
                await handleMessage(interaction);
                break;
            case 'mention-role':
                await handleMentionRole(interaction);
                break;
            case 'ping-on-join':
                await handlePingOnJoin(interaction);
                break;
            case 'test':
                await handleTest(interaction);
                break;
            case 'view':
                await handleView(interaction);
                break;
            case 'disable':
                await handleDisable(interaction);
                break;
            default:
                await replyError(interaction, '❌ Unknown welcome command.');
        }
    })
};

async function handleChannel(interaction) {
    const channel = interaction.options.getChannel('channel');

    try {
        if (!hasBotChannelPerms(channel, interaction.guild)) {
            return await replyError(interaction, '❌ I do not have permission to send messages, view channel, or embed links in that channel.');
        }

        await dbRun(`
            INSERT OR REPLACE INTO server_config (guild_id, welcome_channel_id, updated_at)
            VALUES (?, ?, CURRENT_TIMESTAMP)
        `, [interaction.guild.id, channel.id]);

        const embed = successEmbed('Welcome Channel Set', `Welcome messages will now be sent to ${channel}`);
        await interaction.reply({ embeds: [embed] });

        const testEmbed = infoEmbed('Welcome Channel Configured', 'This channel has been set as the welcome channel.')
            .addFields({ name: 'Configured by', value: interaction.user.tag });
        await channel.send({ embeds: [testEmbed] });
        logger.info(`Welcome channel set to ${channel.name} by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error setting welcome channel:', error);
        await replyError(interaction, '❌ Failed to set welcome channel.');
    }
}

async function handleMessage(interaction) {
    const message = interaction.options.getString('message');

    try {
        await dbRun(`
            INSERT OR REPLACE INTO server_config (guild_id, welcome_message, updated_at)
            VALUES (?, ?, CURRENT_TIMESTAMP)
        `, [interaction.guild.id, message]);

        const embed = successEmbed('Welcome Message Set')
            .addFields({ name: 'Message', value: truncateText(message), inline: false })
            .setFooter({ text: 'Use {user} for user mention, {server} for server name' });

        await interaction.reply({ embeds: [embed] });
        logger.info(`Welcome message updated by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error setting welcome message:', error);
        await replyError(interaction, '❌ Failed to set welcome message.');
    }
}

async function handleMentionRole(interaction) {
    const role = interaction.options.getRole('role');

    try {
        await dbRun(`
            INSERT OR REPLACE INTO server_config (guild_id, welcome_mention_role, updated_at)
            VALUES (?, ?, CURRENT_TIMESTAMP)
        `, [interaction.guild.id, role.id]);

        const embed = successEmbed('Welcome Mention Role Set', `${role} will be mentioned when new users join`);
        await interaction.reply({ embeds: [embed] });
        logger.info(`Welcome mention role set to ${role.name} by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error setting welcome mention role:', error);
        await replyError(interaction, '❌ Failed to set welcome mention role.');
    }
}

async function handlePingOnJoin(interaction) {
    const enabled = interaction.options.getBoolean('enabled');
    const duration = interaction.options.getInteger('duration') || 300;

    try {
        await dbRun(`
            INSERT OR REPLACE INTO server_config (guild_id, ping_on_join, ping_duration, updated_at)
            VALUES (?, ?, ?, CURRENT_TIMESTAMP)
        `, [interaction.guild.id, enabled ? 1 : 0, duration]);

        const embed = new EmbedBuilder()
            .setColor(enabled ? '#00ff00' : '#ff0000')
            .setTitle('Ping on Join Updated')
            .addFields(
                { name: 'Status', value: enabled ? 'Enabled' : 'Disabled', inline: true },
                { name: 'Duration', value: `${duration} seconds`, inline: true }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Ping on join ${enabled ? 'enabled' : 'disabled'} by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error updating ping on join:', error);
        await replyError(interaction, '❌ Failed to update ping on join setting.');
    }
}

async function handleTest(interaction) {
    try {
        const config = await getServerConfig(interaction.guild.id);

        if (!config.welcome_channel_id) {
            return await replyError(interaction, '❌ Welcome channel is not configured. Use `/welcome channel` to set it up.');
        }

        const welcomeChannel = interaction.guild.channels.cache.get(config.welcome_channel_id);
        if (!welcomeChannel) {
            return await replyError(interaction, '❌ Configured welcome channel no longer exists.');
        }

        let welcomeMessage = config.welcome_message || 'Welcome to {server}, {user}!';
        welcomeMessage = welcomeMessage.replace('{user}', `${interaction.user}`);
        welcomeMessage = welcomeMessage.replace('{server}', interaction.guild.name);

        const embed = infoEmbed('🎉 Welcome Test', welcomeMessage)
            .setThumbnail(interaction.user.displayAvatarURL())
            .setFooter({ text: 'This is a test message' });

        let content = '';
        if (config.welcome_mention_role) {
            const mentionRole = interaction.guild.roles.cache.get(config.welcome_mention_role);
            if (mentionRole) {
                content = `${mentionRole}`;
            }
        }

        await welcomeChannel.send({ content, embeds: [embed] });
        await interaction.reply({ content: `✅ Test welcome message sent to ${welcomeChannel}`, ephemeral: true });
        logger.info(`Welcome message tested by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error testing welcome message:', error);
        await replyError(interaction, '❌ Failed to send test welcome message.');
    }
}

async function handleView(interaction) {
    try {
        const config = await getServerConfig(interaction.guild.id);

        const embed = infoEmbed(`Welcome Configuration - ${interaction.guild.name}`)
            .addFields(
                { name: 'Welcome Channel', value: config.welcome_channel_id ? `<#${config.welcome_channel_id}>` : 'Not set', inline: true },
                { name: 'Mention Role', value: config.welcome_mention_role ? `<@&${config.welcome_mention_role}>` : 'Not set', inline: true },
                { name: 'Ping on Join', value: config.ping_on_join ? `Enabled (${config.ping_duration || 300}s)` : 'Disabled', inline: true }
            );

        if (config.welcome_message) {
            embed.addFields({ name: 'Welcome Message', value: truncateText(config.welcome_message), inline: false });
        } else {
            embed.addFields({ name: 'Welcome Message', value: 'Welcome to {server}, {user}! (default)', inline: false });
        }

        embed.setFooter({ text: 'Use {user} for user mention, {server} for server name' });
        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error viewing welcome configuration:', error);
        await replyError(interaction, '❌ Failed to retrieve welcome configuration.');
    }
}

async function handleDisable(interaction) {
    try {
        await dbRun(`
            UPDATE server_config 
            SET welcome_channel_id = NULL, welcome_message = NULL, 
                welcome_mention_role = NULL, ping_on_join = 0, updated_at = CURRENT_TIMESTAMP
            WHERE guild_id = ?
        `, [interaction.guild.id]);

        const embed = new EmbedBuilder()
            .setColor('#ff9900')
            .setTitle('Welcome System Disabled')
            .setDescription('All welcome settings have been cleared.')
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Welcome system disabled by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error disabling welcome system:', error);
        await replyError(interaction, '❌ Failed to disable welcome system.');
    }
}
