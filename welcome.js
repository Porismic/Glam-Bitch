const { SlashCommandBuilder, EmbedBuilder, ChannelType } = require('discord.js');
const { isStaff } = require('../utils/permissions');
const { getDatabase } = require('../database/init');
const logger = require('../utils/logger');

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

    async execute(interaction) {
        try {
            // Check if user is staff
            if (!await isStaff(interaction.member)) {
                return await interaction.reply({ 
                    content: '❌ You do not have permission to manage the welcome system.', 
                    ephemeral: true 
                });
            }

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
                    await interaction.reply({ 
                        content: '❌ Unknown welcome command.', 
                        ephemeral: true 
                    });
            }
        } catch (error) {
            logger.error('Error in welcome command:', error);
            const errorMsg = '❌ An error occurred while managing the welcome system.';
            if (interaction.replied || interaction.deferred) {
                await interaction.followUp({ content: errorMsg, ephemeral: true }).catch(() => {});
            } else {
                await interaction.reply({ content: errorMsg, ephemeral: true }).catch(() => {});
            }
        }
    }
};

async function handleChannel(interaction) {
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
                INSERT OR REPLACE INTO server_config (guild_id, welcome_channel_id, updated_at)
                VALUES (?, ?, CURRENT_TIMESTAMP)
            `, [interaction.guild.id, channel.id], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('Welcome Channel Set')
            .setDescription(`Welcome messages will now be sent to ${channel}`)
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });

        // Send a test message to the welcome channel
        const testEmbed = new EmbedBuilder()
            .setColor('#0099ff')
            .setTitle('Welcome Channel Configured')
            .setDescription('This channel has been set as the welcome channel.')
            .addFields({ name: 'Configured by', value: interaction.user.tag })
            .setTimestamp();

        await channel.send({ embeds: [testEmbed] });
        logger.info(`Welcome channel set to ${channel.name} by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error setting welcome channel:', error);
        await interaction.reply({ 
            content: '❌ Failed to set welcome channel.', 
            ephemeral: true 
        });
    }
}

async function handleMessage(interaction) {
    const message = interaction.options.getString('message');
    const db = getDatabase();

    try {
        await new Promise((resolve, reject) => {
            db.run(`
                INSERT OR REPLACE INTO server_config (guild_id, welcome_message, updated_at)
                VALUES (?, ?, CURRENT_TIMESTAMP)
            `, [interaction.guild.id, message], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('Welcome Message Set')
            .addFields({ 
                name: 'Message', 
                value: message.length > 1024 ? message.substring(0, 1021) + '...' : message, 
                inline: false 
            })
            .setFooter({ text: 'Use {user} for user mention, {server} for server name' })
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Welcome message updated by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error setting welcome message:', error);
        await interaction.reply({ 
            content: '❌ Failed to set welcome message.', 
            ephemeral: true 
        });
    }
}

async function handleMentionRole(interaction) {
    const role = interaction.options.getRole('role');
    const db = getDatabase();

    try {
        await new Promise((resolve, reject) => {
            db.run(`
                INSERT OR REPLACE INTO server_config (guild_id, welcome_mention_role, updated_at)
                VALUES (?, ?, CURRENT_TIMESTAMP)
            `, [interaction.guild.id, role.id], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('Welcome Mention Role Set')
            .setDescription(`${role} will be mentioned when new users join`)
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Welcome mention role set to ${role.name} by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error setting welcome mention role:', error);
        await interaction.reply({ 
            content: '❌ Failed to set welcome mention role.', 
            ephemeral: true 
        });
    }
}

async function handlePingOnJoin(interaction) {
    const enabled = interaction.options.getBoolean('enabled');
    const duration = interaction.options.getInteger('duration') || 300;
    const db = getDatabase();

    try {
        await new Promise((resolve, reject) => {
            db.run(`
                INSERT OR REPLACE INTO server_config (guild_id, ping_on_join, ping_duration, updated_at)
                VALUES (?, ?, ?, CURRENT_TIMESTAMP)
            `, [interaction.guild.id, enabled ? 1 : 0, duration], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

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
        await interaction.reply({ 
            content: '❌ Failed to update ping on join setting.', 
            ephemeral: true 
        });
    }
}

async function handleTest(interaction) {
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

        if (!config.welcome_channel_id) {
            return await interaction.reply({ 
                content: '❌ Welcome channel is not configured. Use `/welcome channel` to set it up.', 
                ephemeral: true 
            });
        }

        const welcomeChannel = interaction.guild.channels.cache.get(config.welcome_channel_id);
        if (!welcomeChannel) {
            return await interaction.reply({ 
                content: '❌ Configured welcome channel no longer exists.', 
                ephemeral: true 
            });
        }

        let welcomeMessage = config.welcome_message || 'Welcome to {server}, {user}!';
        welcomeMessage = welcomeMessage.replace('{user}', `${interaction.user}`);
        welcomeMessage = welcomeMessage.replace('{server}', interaction.guild.name);

        const embed = new EmbedBuilder()
            .setColor('#0099ff')
            .setTitle('🎉 Welcome Test')
            .setDescription(welcomeMessage)
            .setThumbnail(interaction.user.displayAvatarURL())
            .setFooter({ text: 'This is a test message' })
            .setTimestamp();

        let content = '';
        if (config.welcome_mention_role) {
            const mentionRole = interaction.guild.roles.cache.get(config.welcome_mention_role);
            if (mentionRole) {
                content = `${mentionRole}`;
            }
        }

        await welcomeChannel.send({ content, embeds: [embed] });

        await interaction.reply({ 
            content: `✅ Test welcome message sent to ${welcomeChannel}`, 
            ephemeral: true 
        });

        logger.info(`Welcome message tested by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error testing welcome message:', error);
        await interaction.reply({ 
            content: '❌ Failed to send test welcome message.', 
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

        const embed = new EmbedBuilder()
            .setColor('#0099ff')
            .setTitle(`Welcome Configuration - ${interaction.guild.name}`)
            .addFields(
                { 
                    name: 'Welcome Channel', 
                    value: config.welcome_channel_id ? `<#${config.welcome_channel_id}>` : 'Not set', 
                    inline: true 
                },
                { 
                    name: 'Mention Role', 
                    value: config.welcome_mention_role ? `<@&${config.welcome_mention_role}>` : 'Not set', 
                    inline: true 
                },
                { 
                    name: 'Ping on Join', 
                    value: config.ping_on_join ? `Enabled (${config.ping_duration || 300}s)` : 'Disabled', 
                    inline: true 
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
        } else {
            embed.addFields({ 
                name: 'Welcome Message', 
                value: 'Welcome to {server}, {user}! (default)', 
                inline: false 
            });
        }

        embed.setFooter({ text: 'Use {user} for user mention, {server} for server name' });

        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error viewing welcome configuration:', error);
        await interaction.reply({ 
            content: '❌ Failed to retrieve welcome configuration.', 
            ephemeral: true 
        });
    }
}

async function handleDisable(interaction) {
    const db = getDatabase();

    try {
        await new Promise((resolve, reject) => {
            db.run(`
                UPDATE server_config 
                SET welcome_channel_id = NULL, welcome_message = NULL, 
                    welcome_mention_role = NULL, ping_on_join = 0, updated_at = CURRENT_TIMESTAMP
                WHERE guild_id = ?
            `, [interaction.guild.id], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#ff9900')
            .setTitle('Welcome System Disabled')
            .setDescription('All welcome settings have been cleared.')
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Welcome system disabled by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error disabling welcome system:', error);
        await interaction.reply({ 
            content: '❌ Failed to disable welcome system.', 
            ephemeral: true 
        });
    }
}
