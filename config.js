const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ChannelType } = require('discord.js');
const { isStaff } = require('../utils/permissions');
const { getDatabase } = require('../database/init');
const logger = require('../utils/logger');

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

    async execute(interaction) {
        try {
            // Check if user is staff
            if (!await isStaff(interaction.member)) {
                return await interaction.reply({ 
                    content: '❌ You do not have permission to use configuration commands.', 
                    ephemeral: true 
                });
            }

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
                    await interaction.reply({ 
                        content: '❌ Unknown configuration command.', 
                        ephemeral: true 
                    });
            }
        } catch (error) {
            logger.error('Error in config command:', error);
            const errorMsg = '❌ An error occurred while executing the configuration command.';
            if (interaction.replied || interaction.deferred) {
                await interaction.followUp({ content: errorMsg, ephemeral: true }).catch(() => {});
            } else {
                await interaction.reply({ content: errorMsg, ephemeral: true }).catch(() => {});
            }
        }
    }
};

async function handlePrefix(interaction) {
    const newPrefix = interaction.options.getString('prefix');
    const db = getDatabase();

    try {
        await new Promise((resolve, reject) => {
            db.run(`
                INSERT OR REPLACE INTO server_config (guild_id, prefix, updated_at)
                VALUES (?, ?, CURRENT_TIMESTAMP)
            `, [interaction.guild.id, newPrefix], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('Prefix Updated')
            .setDescription(`Bot prefix has been changed to: \`${newPrefix}\``)
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Prefix updated to "${newPrefix}" by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error updating prefix:', error);
        await interaction.reply({ 
            content: '❌ Failed to update prefix.', 
            ephemeral: true 
        });
    }
}

async function handleModlog(interaction) {
    const channel = interaction.options.getChannel('channel');
    const db = getDatabase();

    try {
        // Check if bot has permissions to send messages in the channel
        const permissions = channel.permissionsFor(interaction.guild.members.me);
        if (!permissions.has(['SendMessages', 'ViewChannel', 'EmbedLinks'])) {
            return await interaction.reply({ 
                content: '❌ I do not have permission to send messages, view channel, or embed links in that channel.', 
                ephemeral: true 
            });
        }

        await new Promise((resolve, reject) => {
            db.run(`
                INSERT OR REPLACE INTO server_config (guild_id, modlog_channel_id, updated_at)
                VALUES (?, ?, CURRENT_TIMESTAMP)
            `, [interaction.guild.id, channel.id], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('Modlog Channel Updated')
            .setDescription(`Moderation logs will now be sent to ${channel}`)
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });

        // Send a test message to the modlog channel
        const testEmbed = new EmbedBuilder()
            .setColor('#0099ff')
            .setTitle('Modlog Channel Configured')
            .setDescription('This channel has been set as the moderation log channel.')
            .addFields({ name: 'Configured by', value: interaction.user.tag })
            .setTimestamp();

        await channel.send({ embeds: [testEmbed] });
        logger.info(`Modlog channel set to ${channel.name} by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error setting modlog channel:', error);
        await interaction.reply({ 
            content: '❌ Failed to set modlog channel.', 
            ephemeral: true 
        });
    }
}

async function handleInviteTracking(interaction) {
    const enabled = interaction.options.getBoolean('enabled');
    const db = getDatabase();

    try {
        await new Promise((resolve, reject) => {
            db.run(`
                INSERT OR REPLACE INTO server_config (guild_id, invite_tracking, updated_at)
                VALUES (?, ?, CURRENT_TIMESTAMP)
            `, [interaction.guild.id, enabled ? 1 : 0], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        const embed = new EmbedBuilder()
            .setColor(enabled ? '#00ff00' : '#ff0000')
            .setTitle('Invite Tracking Updated')
            .setDescription(`Invite tracking has been ${enabled ? 'enabled' : 'disabled'}`)
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Invite tracking ${enabled ? 'enabled' : 'disabled'} by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error updating invite tracking:', error);
        await interaction.reply({ 
            content: '❌ Failed to update invite tracking setting.', 
            ephemeral: true 
        });
    }
}

async function handleView(interaction) {
    const db = getDatabase();

    try {
        const config = await new Promise((resolve, reject) => {
            db.get(`
                SELECT * FROM server_config WHERE guild_id = ?
            `, [interaction.guild.id], (err, row) => {
                if (err) reject(err);
                else resolve(row || {});
            });
        });

        const staffRoles = await new Promise((resolve, reject) => {
            db.all(`
                SELECT role_name FROM staff_roles WHERE guild_id = ?
            `, [interaction.guild.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#0099ff')
            .setTitle(`Server Configuration - ${interaction.guild.name}`)
            .addFields(
                { 
                    name: 'Prefix', 
                    value: config.prefix || '!', 
                    inline: true 
                },
                { 
                    name: 'Modlog Channel', 
                    value: config.modlog_channel_id ? `<#${config.modlog_channel_id}>` : 'Not set', 
                    inline: true 
                },
                { 
                    name: 'Welcome Channel', 
                    value: config.welcome_channel_id ? `<#${config.welcome_channel_id}>` : 'Not set', 
                    inline: true 
                },
                { 
                    name: 'Invite Tracking', 
                    value: config.invite_tracking ? 'Enabled' : 'Disabled', 
                    inline: true 
                },
                { 
                    name: 'Ping on Join', 
                    value: config.ping_on_join ? 'Enabled' : 'Disabled', 
                    inline: true 
                },
                { 
                    name: 'Ping Duration', 
                    value: `${config.ping_duration || 300} seconds`, 
                    inline: true 
                },
                { 
                    name: 'Staff Roles', 
                    value: staffRoles.length > 0 ? staffRoles.map(r => r.role_name).join(', ') : 'None configured', 
                    inline: false 
                }
            )
            .setTimestamp();

        if (config.welcome_message) {
            embed.addFields({ 
                name: 'Welcome Message', 
                value: config.welcome_message.length > 1024 ? 
                    config.welcome_message.substring(0, 1021) + '...' : 
                    config.welcome_message, 
                inline: false 
            });
        }

        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error viewing configuration:', error);
        await interaction.reply({ 
            content: '❌ Failed to retrieve server configuration.', 
            ephemeral: true 
        });
    }
}

async function handleReset(interaction) {
    const db = getDatabase();

    try {
        await new Promise((resolve, reject) => {
            db.run(`
                DELETE FROM server_config WHERE guild_id = ?
            `, [interaction.guild.id], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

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
        await interaction.reply({ 
            content: '❌ Failed to reset server configuration.', 
            ephemeral: true 
        });
    }
}
