const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ChannelType } = require('discord.js');
const { dbGet, dbAll, dbRun, getServerConfig } = require('./utils/dbUtils');
const { requireStaff, replyError, hasBotChannelPerms, withErrorHandling } = require('./utils/commandUtils');
const { successEmbed, infoEmbed } = require('./utils/embedUtils');
const logger = require('./utils/logger');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('config')
        .setDescription('Server configuration commands')
        .addSubcommand(subcommand =>
            subcommand
                .setName('prefix')
                .setDescription('Set the bot prefix')
                .addStringOption(option =>
                    option.setName('prefix')
                        .setDescription('New prefix for the bot')
                        .setRequired(true)
                        .setMaxLength(10)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('modlog')
                .setDescription('Set the moderation log channel')
                .addChannelOption(option =>
                    option.setName('channel')
                        .setDescription('Channel for moderation logs')
                        .setRequired(true)
                        .addChannelTypes(ChannelType.GuildText)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('invite-tracking')
                .setDescription('Toggle invite tracking')
                .addBooleanOption(option =>
                    option.setName('enabled')
                        .setDescription('Enable or disable invite tracking')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('view')
                .setDescription('View current server configuration'))
        .addSubcommand(subcommand =>
            subcommand
                .setName('reset')
                .setDescription('Reset server configuration to defaults')),

    execute: withErrorHandling('config', async (interaction) => {
        if (!await requireStaff(interaction, null, '❌ You do not have permission to use configuration commands.')) return;

        const subcommand = interaction.options.getSubcommand();

        switch (subcommand) {
            case 'prefix':
                await handlePrefix(interaction);
                break;
            case 'modlog':
                await handleModlog(interaction);
                break;
            case 'invite-tracking':
                await handleInviteTracking(interaction);
                break;
            case 'view':
                await handleView(interaction);
                break;
            case 'reset':
                await handleReset(interaction);
                break;
            default:
                await replyError(interaction, '❌ Unknown configuration command.');
        }
    })
};

async function handlePrefix(interaction) {
    const newPrefix = interaction.options.getString('prefix');

    try {
        await dbRun(`
            INSERT OR REPLACE INTO server_config (guild_id, prefix, updated_at)
            VALUES (?, ?, CURRENT_TIMESTAMP)
        `, [interaction.guild.id, newPrefix]);

        const embed = successEmbed('Prefix Updated', `Bot prefix has been changed to: \`${newPrefix}\``);
        await interaction.reply({ embeds: [embed] });
        logger.info(`Prefix updated to "${newPrefix}" by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error updating prefix:', error);
        await replyError(interaction, '❌ Failed to update prefix.');
    }
}

async function handleModlog(interaction) {
    const channel = interaction.options.getChannel('channel');

    try {
        if (!hasBotChannelPerms(channel, interaction.guild)) {
            return await replyError(interaction, '❌ I do not have permission to send messages, view channel, or embed links in that channel.');
        }

        await dbRun(`
            INSERT OR REPLACE INTO server_config (guild_id, modlog_channel_id, updated_at)
            VALUES (?, ?, CURRENT_TIMESTAMP)
        `, [interaction.guild.id, channel.id]);

        const embed = successEmbed('Modlog Channel Updated', `Moderation logs will now be sent to ${channel}`);
        await interaction.reply({ embeds: [embed] });

        const testEmbed = infoEmbed('Modlog Channel Configured', 'This channel has been set as the moderation log channel.')
            .addFields({ name: 'Configured by', value: interaction.user.tag });
        await channel.send({ embeds: [testEmbed] });
        logger.info(`Modlog channel set to ${channel.name} by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error setting modlog channel:', error);
        await replyError(interaction, '❌ Failed to set modlog channel.');
    }
}

async function handleInviteTracking(interaction) {
    const enabled = interaction.options.getBoolean('enabled');

    try {
        await dbRun(`
            INSERT OR REPLACE INTO server_config (guild_id, invite_tracking, updated_at)
            VALUES (?, ?, CURRENT_TIMESTAMP)
        `, [interaction.guild.id, enabled ? 1 : 0]);

        const embed = new EmbedBuilder()
            .setColor(enabled ? '#00ff00' : '#ff0000')
            .setTitle('Invite Tracking Updated')
            .setDescription(`Invite tracking has been ${enabled ? 'enabled' : 'disabled'}`)
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Invite tracking ${enabled ? 'enabled' : 'disabled'} by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error updating invite tracking:', error);
        await replyError(interaction, '❌ Failed to update invite tracking setting.');
    }
}

async function handleView(interaction) {
    try {
        const config = await getServerConfig(interaction.guild.id);

        const staffRoles = await dbAll(`
            SELECT role_name FROM staff_roles WHERE guild_id = ?
        `, [interaction.guild.id]);

        const embed = infoEmbed(`Server Configuration - ${interaction.guild.name}`)
            .addFields(
                { name: 'Prefix', value: config.prefix || '!', inline: true },
                { name: 'Modlog Channel', value: config.modlog_channel_id ? `<#${config.modlog_channel_id}>` : 'Not set', inline: true },
                { name: 'Welcome Channel', value: config.welcome_channel_id ? `<#${config.welcome_channel_id}>` : 'Not set', inline: true },
                { name: 'Invite Tracking', value: config.invite_tracking ? 'Enabled' : 'Disabled', inline: true },
                { name: 'Ping on Join', value: config.ping_on_join ? 'Enabled' : 'Disabled', inline: true },
                { name: 'Ping Duration', value: `${config.ping_duration || 300} seconds`, inline: true },
                { name: 'Staff Roles', value: staffRoles.length > 0 ? staffRoles.map(r => r.role_name).join(', ') : 'None configured', inline: false }
            );

        if (config.welcome_message) {
            const { truncateText } = require('./utils/commandUtils');
            embed.addFields({ name: 'Welcome Message', value: truncateText(config.welcome_message), inline: false });
        }

        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error viewing configuration:', error);
        await replyError(interaction, '❌ Failed to retrieve server configuration.');
    }
}

async function handleReset(interaction) {
    try {
        await dbRun(`DELETE FROM server_config WHERE guild_id = ?`, [interaction.guild.id]);

        const embed = new EmbedBuilder()
            .setColor('#ff9900')
            .setTitle('Configuration Reset')
            .setDescription('Server configuration has been reset to defaults.')
            .addFields(
                { name: 'Prefix', value: '!', inline: true },
                { name: 'Modlog Channel', value: 'Not set', inline: true },
                { name: 'Welcome Channel', value: 'Not set', inline: true },
                { name: 'Invite Tracking', value: 'Enabled', inline: true },
                { name: 'Ping on Join', value: 'Disabled', inline: true }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Configuration reset by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error resetting configuration:', error);
        await replyError(interaction, '❌ Failed to reset server configuration.');
    }
}
