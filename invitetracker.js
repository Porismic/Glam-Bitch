const { SlashCommandBuilder, EmbedBuilder, ChannelType } = require('discord.js');
const { isStaff } = require('../utils/permissions');
const { updateServerConfig, getServerConfig } = require('../utils/database');
const logger = require('../utils/logger');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('invitetracker')
        .setDescription('Configure invite tracking settings')
        .addSubcommand(subcommand =>
            subcommand
                .setName('set')
                .setDescription('Set the invite tracking channel')
                .addChannelOption(option =>
                    option.setName('channel')
                        .setDescription('Channel to send invite tracking messages')
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('remove')
                .setDescription('Remove the invite tracking channel'))
        .addSubcommand(subcommand =>
            subcommand
                .setName('view')
                .setDescription('View current invite tracking settings')),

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
            case 'set':
                await handleSet(interaction);
                break;
            case 'remove':
                await handleRemove(interaction);
                break;
            case 'view':
                await handleView(interaction);
                break;
            default:
                await interaction.reply({
                    content: '❌ Invalid subcommand.',
                    ephemeral: true
                });
        }
    }
};

async function handleSet(interaction) {
    const channel = interaction.options.getChannel('channel');
    
    try {
        // Check if bot has necessary permissions in the channel
        const permissions = channel.permissionsFor(interaction.guild.members.me);
        if (!permissions.has(['SendMessages', 'ViewChannel', 'EmbedLinks'])) {
            return await interaction.reply({
                content: `❌ I don't have the necessary permissions in ${channel}. I need Send Messages, View Channel, and Embed Links permissions.`,
                ephemeral: true
            });
        }

        // Update server configuration
        const success = await updateServerConfig(interaction.guild.id, {
            invite_tracking_channel_id: channel.id
        });

        if (!success) {
            return await interaction.reply({
                content: '❌ Failed to update invite tracking channel. Please try again.',
                ephemeral: true
            });
        }

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('✅ Invite Tracking Channel Set')
            .setDescription(`Invite tracking messages will now be sent to ${channel}`)
            .addFields(
                { name: 'Channel', value: `${channel}`, inline: true },
                { name: 'Channel ID', value: channel.id, inline: true }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Invite tracking channel set to ${channel.name} by ${interaction.user.tag}`);

        // Send a test message to the channel
        const testEmbed = new EmbedBuilder()
            .setColor('#0099ff')
            .setTitle('🔗 Invite Tracking Enabled')
            .setDescription('This channel will now receive invite tracking notifications.')
            .setFooter({ text: 'Invite tracking is now active' })
            .setTimestamp();

        await channel.send({ embeds: [testEmbed] });
    } catch (error) {
        logger.error('Error setting invite tracking channel:', error);
        await interaction.reply({
            content: '❌ Failed to set invite tracking channel. Please try again.',
            ephemeral: true
        });
    }
}

async function handleRemove(interaction) {
    try {
        // Get current configuration
        const config = await getServerConfig(interaction.guild.id);
        
        if (!config || !config.invite_tracking_channel_id) {
            return await interaction.reply({
                content: '❌ No invite tracking channel is currently set.',
                ephemeral: true
            });
        }

        // Remove invite tracking channel
        const success = await updateServerConfig(interaction.guild.id, {
            invite_tracking_channel_id: null
        });

        if (!success) {
            return await interaction.reply({
                content: '❌ Failed to remove invite tracking channel. Please try again.',
                ephemeral: true
            });
        }

        const embed = new EmbedBuilder()
            .setColor('#ff9900')
            .setTitle('🔗 Invite Tracking Disabled')
            .setDescription('Invite tracking channel has been removed. Invite tracking notifications will no longer be sent.')
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Invite tracking channel removed by ${interaction.user.tag}`);
    } catch (error) {
        logger.error('Error removing invite tracking channel:', error);
        await interaction.reply({
            content: '❌ Failed to remove invite tracking channel. Please try again.',
            ephemeral: true
        });
    }
}

async function handleView(interaction) {
    try {
        const config = await getServerConfig(interaction.guild.id);
        
        const embed = new EmbedBuilder()
            .setColor('#0099ff')
            .setTitle('🔗 Invite Tracking Settings')
            .setTimestamp();

        if (config && config.invite_tracking_channel_id) {
            const channel = interaction.guild.channels.cache.get(config.invite_tracking_channel_id);
            
            if (channel) {
                embed.setDescription('Invite tracking is currently enabled.')
                    .addFields(
                        { name: 'Tracking Channel', value: `${channel}`, inline: true },
                        { name: 'Channel ID', value: config.invite_tracking_channel_id, inline: true },
                        { name: 'Status', value: '✅ Active', inline: true }
                    );
            } else {
                embed.setDescription('Invite tracking channel is set but the channel no longer exists.')
                    .addFields(
                        { name: 'Channel ID', value: config.invite_tracking_channel_id, inline: true },
                        { name: 'Status', value: '⚠️ Channel Not Found', inline: true }
                    );
            }
        } else {
            embed.setDescription('Invite tracking is currently disabled.')
                .addFields({ name: 'Status', value: '❌ Disabled', inline: true });
        }

        // Add general invite tracking information
        embed.addFields({
            name: 'What is Invite Tracking?',
            value: 'Invite tracking monitors who joins the server through invites and provides statistics on invite usage and member retention.',
            inline: false
        });

        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error viewing invite tracking settings:', error);
        await interaction.reply({
            content: '❌ Failed to view invite tracking settings.',
            ephemeral: true
        });
    }
}