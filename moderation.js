const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const { isStaff, logModAction } = require('../utils/permissions');
const logger = require('../utils/logger');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('mod')
        .setDescription('Moderation commands')
        .addSubcommand(subcommand =>
            subcommand
                .setName('ban')
                .setDescription('Ban a user from the server')
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('User to ban')
                        .setRequired(true))
                .addStringOption(option =>
                    option.setName('reason')
                        .setDescription('Reason for ban')
                        .setRequired(false))
                .addIntegerOption(option =>
                    option.setName('delete_days')
                        .setDescription('Days of messages to delete (0-7)')
                        .setMinValue(0)
                        .setMaxValue(7)
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('kick')
                .setDescription('Kick a user from the server')
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('User to kick')
                        .setRequired(true))
                .addStringOption(option =>
                    option.setName('reason')
                        .setDescription('Reason for kick')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('timeout')
                .setDescription('Timeout a user')
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('User to timeout')
                        .setRequired(true))
                .addIntegerOption(option =>
                    option.setName('duration')
                        .setDescription('Duration in minutes')
                        .setRequired(true)
                        .setMinValue(1)
                        .setMaxValue(40320))
                .addStringOption(option =>
                    option.setName('reason')
                        .setDescription('Reason for timeout')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('warn')
                .setDescription('Warn a user')
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('User to warn')
                        .setRequired(true))
                .addStringOption(option =>
                    option.setName('reason')
                        .setDescription('Reason for warning')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('unban')
                .setDescription('Unban a user')
                .addStringOption(option =>
                    option.setName('user_id')
                        .setDescription('User ID to unban')
                        .setRequired(true))
                .addStringOption(option =>
                    option.setName('reason')
                        .setDescription('Reason for unban')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('clear')
                .setDescription('Clear messages from a channel')
                .addIntegerOption(option =>
                    option.setName('amount')
                        .setDescription('Number of messages to delete (1-100)')
                        .setRequired(true)
                        .setMinValue(1)
                        .setMaxValue(100))
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('Only delete messages from this user')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('guillotine')
                .setDescription('Remove all roles from a user and trap them in a specified channel')
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('User to guillotine')
                        .setRequired(true))
                .addChannelOption(option =>
                    option.setName('channel')
                        .setDescription('Channel to trap the user in')
                        .setRequired(true))
                .addStringOption(option =>
                    option.setName('reason')
                        .setDescription('Reason for the guillotine')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('history')
                .setDescription('View a user\'s punishment history')
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('User to view history for')
                        .setRequired(true))
                .addIntegerOption(option =>
                    option.setName('limit')
                        .setDescription('Number of entries to show (max 20)')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('history-remove')
                .setDescription('Remove an entry from a user\'s history')
                .addIntegerOption(option =>
                    option.setName('entry_id')
                        .setDescription('ID of the history entry to remove')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('role-add')
                .setDescription('Add a role to a user')
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('User to add role to')
                        .setRequired(true))
                .addRoleOption(option =>
                    option.setName('role')
                        .setDescription('Role to add')
                        .setRequired(true))
                .addStringOption(option =>
                    option.setName('reason')
                        .setDescription('Reason for adding the role')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('role-remove')
                .setDescription('Remove a role from a user')
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('User to remove role from')
                        .setRequired(true))
                .addRoleOption(option =>
                    option.setName('role')
                        .setDescription('Role to remove')
                        .setRequired(true))
                .addStringOption(option =>
                    option.setName('reason')
                        .setDescription('Reason for removing the role')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('untimeout')
                .setDescription('Remove a timeout from a user')
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('User to remove timeout from')
                        .setRequired(true))
                .addStringOption(option =>
                    option.setName('reason')
                        .setDescription('Reason for removing timeout')
                        .setRequired(false))),

    async execute(interaction) {
        try {
            // Check if user is staff
            if (!await isStaff(interaction.member)) {
                return await interaction.reply({ 
                    content: '❌ You do not have permission to use moderation commands.', 
                    ephemeral: true 
                });
            }

            const subcommand = interaction.options.getSubcommand();

            switch (subcommand) {
                case 'ban':
                    await handleBan(interaction);
                    break;
                case 'kick':
                    await handleKick(interaction);
                    break;
                case 'timeout':
                    await handleTimeout(interaction);
                    break;
                case 'warn':
                    await handleWarn(interaction);
                    break;
                case 'unban':
                    await handleUnban(interaction);
                    break;
                case 'clear':
                    await handleClear(interaction);
                    break;
                case 'guillotine':
                    await handleGuillotine(interaction);
                    break;
                case 'history':
                    await handleHistory(interaction);
                    break;
                case 'history-remove':
                    await handleHistoryRemove(interaction);
                    break;
                case 'role-add':
                    await handleRoleAdd(interaction);
                    break;
                case 'role-remove':
                    await handleRoleRemove(interaction);
                    break;
                case 'untimeout':
                    await handleUntimeout(interaction);
                    break;
                default:
                    await interaction.reply({ 
                        content: '❌ Unknown moderation command.', 
                        ephemeral: true 
                    });
            }
        } catch (error) {
            logger.error('Error in moderation command:', error);
            const errorMsg = '❌ An error occurred while executing the moderation command.';
            if (interaction.replied || interaction.deferred) {
                await interaction.followUp({ content: errorMsg, ephemeral: true }).catch(() => {});
            } else {
                await interaction.reply({ content: errorMsg, ephemeral: true }).catch(() => {});
            }
        }
    }
};

async function handleBan(interaction) {
    const user = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    const deleteDays = interaction.options.getInteger('delete_days') || 0;

    try {
        const member = await interaction.guild.members.fetch(user.id).catch(() => null);
        
        if (member && member.roles.highest.position >= interaction.member.roles.highest.position) {
            return await interaction.reply({ 
                content: '❌ You cannot ban a user with equal or higher roles.', 
                ephemeral: true 
            });
        }

        await interaction.guild.members.ban(user.id, { 
            deleteMessageDays: deleteDays, 
            reason: `${reason} | Banned by ${interaction.user.tag}` 
        });

        await logModAction(interaction.guild.id, user.id, interaction.user.id, 'ban', reason);

        const embed = new EmbedBuilder()
            .setColor('#ff0000')
            .setTitle('User Banned')
            .addFields(
                { name: 'User', value: `${user.tag} (${user.id})`, inline: true },
                { name: 'Moderator', value: `${interaction.user.tag}`, inline: true },
                { name: 'Reason', value: reason, inline: false },
                { name: 'Messages Deleted', value: `${deleteDays} days`, inline: true }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`User ${user.tag} banned by ${interaction.user.tag} for: ${reason}`);
    } catch (error) {
        logger.error('Error banning user:', error);
        await interaction.reply({ 
            content: '❌ Failed to ban user. They may have already left the server or have higher permissions.', 
            ephemeral: true 
        });
    }
}

async function handleKick(interaction) {
    const user = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason') || 'No reason provided';

    try {
        const member = await interaction.guild.members.fetch(user.id);
        
        if (member.roles.highest.position >= interaction.member.roles.highest.position) {
            return await interaction.reply({ 
                content: '❌ You cannot kick a user with equal or higher roles.', 
                ephemeral: true 
            });
        }

        await member.kick(`${reason} | Kicked by ${interaction.user.tag}`);
        await logModAction(interaction.guild.id, user.id, interaction.user.id, 'kick', reason);

        const embed = new EmbedBuilder()
            .setColor('#ff9900')
            .setTitle('User Kicked')
            .addFields(
                { name: 'User', value: `${user.tag} (${user.id})`, inline: true },
                { name: 'Moderator', value: `${interaction.user.tag}`, inline: true },
                { name: 'Reason', value: reason, inline: false }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`User ${user.tag} kicked by ${interaction.user.tag} for: ${reason}`);
    } catch (error) {
        logger.error('Error kicking user:', error);
        await interaction.reply({ 
            content: '❌ Failed to kick user. They may not be in the server or have higher permissions.', 
            ephemeral: true 
        });
    }
}

async function handleTimeout(interaction) {
    const user = interaction.options.getUser('user');
    const duration = interaction.options.getInteger('duration');
    const reason = interaction.options.getString('reason') || 'No reason provided';

    try {
        const member = await interaction.guild.members.fetch(user.id);
        
        if (member.roles.highest.position >= interaction.member.roles.highest.position) {
            return await interaction.reply({ 
                content: '❌ You cannot timeout a user with equal or higher roles.', 
                ephemeral: true 
            });
        }

        const timeoutUntil = new Date(Date.now() + duration * 60 * 1000);
        await member.timeout(timeoutUntil, `${reason} | Timed out by ${interaction.user.tag}`);
        await logModAction(interaction.guild.id, user.id, interaction.user.id, 'timeout', reason, duration);

        const embed = new EmbedBuilder()
            .setColor('#ffff00')
            .setTitle('User Timed Out')
            .addFields(
                { name: 'User', value: `${user.tag} (${user.id})`, inline: true },
                { name: 'Moderator', value: `${interaction.user.tag}`, inline: true },
                { name: 'Duration', value: `${duration} minutes`, inline: true },
                { name: 'Reason', value: reason, inline: false }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`User ${user.tag} timed out by ${interaction.user.tag} for ${duration} minutes: ${reason}`);
    } catch (error) {
        logger.error('Error timing out user:', error);
        await interaction.reply({ 
            content: '❌ Failed to timeout user. They may not be in the server or have higher permissions.', 
            ephemeral: true 
        });
    }
}

async function handleWarn(interaction) {
    const user = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason');

    try {
        await logModAction(interaction.guild.id, user.id, interaction.user.id, 'warn', reason);

        const embed = new EmbedBuilder()
            .setColor('#ffaa00')
            .setTitle('User Warned')
            .addFields(
                { name: 'User', value: `${user.tag} (${user.id})`, inline: true },
                { name: 'Moderator', value: `${interaction.user.tag}`, inline: true },
                { name: 'Reason', value: reason, inline: false }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });

        // Try to DM the user about the warning
        try {
            const dmEmbed = new EmbedBuilder()
                .setColor('#ffaa00')
                .setTitle(`Warning from ${interaction.guild.name}`)
                .setDescription(`You have been warned by ${interaction.user.tag}`)
                .addFields({ name: 'Reason', value: reason })
                .setTimestamp();

            await user.send({ embeds: [dmEmbed] });
        } catch (dmError) {
            logger.warn(`Could not DM warning to ${user.tag}:`, dmError.message);
        }

        logger.info(`User ${user.tag} warned by ${interaction.user.tag} for: ${reason}`);
    } catch (error) {
        logger.error('Error warning user:', error);
        await interaction.reply({ 
            content: '❌ Failed to warn user.', 
            ephemeral: true 
        });
    }
}

async function handleUnban(interaction) {
    const userId = interaction.options.getString('user_id');
    const reason = interaction.options.getString('reason') || 'No reason provided';

    try {
        const ban = await interaction.guild.bans.fetch(userId).catch(() => null);
        
        if (!ban) {
            return await interaction.reply({ 
                content: '❌ User is not banned or user ID is invalid.', 
                ephemeral: true 
            });
        }

        await interaction.guild.members.unban(userId, `${reason} | Unbanned by ${interaction.user.tag}`);
        await logModAction(interaction.guild.id, userId, interaction.user.id, 'unban', reason);

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('User Unbanned')
            .addFields(
                { name: 'User', value: `${ban.user.tag} (${ban.user.id})`, inline: true },
                { name: 'Moderator', value: `${interaction.user.tag}`, inline: true },
                { name: 'Reason', value: reason, inline: false }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`User ${ban.user.tag} unbanned by ${interaction.user.tag} for: ${reason}`);
    } catch (error) {
        logger.error('Error unbanning user:', error);
        await interaction.reply({ 
            content: '❌ Failed to unban user. Check the user ID and try again.', 
            ephemeral: true 
        });
    }
}

async function handleClear(interaction) {
    const amount = interaction.options.getInteger('amount');
    const targetUser = interaction.options.getUser('user');

    try {
        const messages = await interaction.channel.messages.fetch({ limit: amount + 1 });
        let messagesToDelete = messages;

        if (targetUser) {
            messagesToDelete = messages.filter(msg => msg.author.id === targetUser.id);
        }

        // Remove the command message from the collection
        messagesToDelete.delete(interaction.id);

        const deletedMessages = await interaction.channel.bulkDelete(messagesToDelete, true);

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('Messages Cleared')
            .addFields(
                { name: 'Amount', value: `${deletedMessages.size} messages`, inline: true },
                { name: 'Moderator', value: `${interaction.user.tag}`, inline: true }
            );

        if (targetUser) {
            embed.addFields({ name: 'Target User', value: `${targetUser.tag}`, inline: true });
        }

        embed.setTimestamp();

        await interaction.reply({ embeds: [embed], ephemeral: true });
        
        // Log the action
        const reason = targetUser ? `Cleared ${deletedMessages.size} messages from ${targetUser.tag}` : `Cleared ${deletedMessages.size} messages`;
        await logModAction(interaction.guild.id, targetUser?.id || 'bulk', interaction.user.id, 'clear', reason);
        
        logger.info(`${interaction.user.tag} cleared ${deletedMessages.size} messages in ${interaction.channel.name}`);
    } catch (error) {
        logger.error('Error clearing messages:', error);
        await interaction.reply({ 
            content: '❌ Failed to clear messages. Messages may be too old (older than 14 days).', 
            ephemeral: true 
        });
    }
}

async function handleGuillotine(interaction) {
    const targetUser = interaction.options.getUser('user');
    const trapChannel = interaction.options.getChannel('channel');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    
    try {
        const member = await interaction.guild.members.fetch(targetUser.id);
        
        if (!member) {
            return await interaction.reply({ 
                content: '❌ User not found in this server.', 
                ephemeral: true 
            });
        }

        // Check if target has higher permissions
        if (member.roles.highest.position >= interaction.member.roles.highest.position) {
            return await interaction.reply({ 
                content: '❌ You cannot guillotine someone with equal or higher permissions.', 
                ephemeral: true 
            });
        }

        // Store current roles for logging
        const currentRoles = member.roles.cache.filter(role => role.id !== interaction.guild.id).map(role => role.name);
        
        // Remove all roles
        await member.roles.set([], `Guillotined by ${interaction.user.tag}: ${reason}`);
        
        // Create or get the trap role for the specific channel
        let trapRole = interaction.guild.roles.cache.find(role => role.name === `Trapped-${trapChannel.name}`);
        if (!trapRole) {
            trapRole = await interaction.guild.roles.create({
                name: `Trapped-${trapChannel.name}`,
                color: '#000000',
                reason: 'Guillotine trap role',
                permissions: []
            });
            
            // Set permissions for the trap channel
            await trapChannel.permissionOverwrites.set([
                {
                    id: interaction.guild.id,
                    deny: ['ViewChannel']
                },
                {
                    id: trapRole.id,
                    allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory']
                }
            ]);
        }
        
        // Add trap role
        await member.roles.add(trapRole, `Guillotined by ${interaction.user.tag}`);
        
        // Log the action
        await logModAction(interaction.guild.id, targetUser.id, interaction.user.id, 'guillotine', `${reason} | Trapped in ${trapChannel.name} | Removed roles: ${currentRoles.join(', ')}`);
        
        const embed = new EmbedBuilder()
            .setColor('#8B0000')
            .setTitle('⚔️ User Guillotined')
            .setThumbnail(targetUser.displayAvatarURL())
            .addFields(
                { name: 'User', value: `${targetUser.tag} (${targetUser.id})`, inline: true },
                { name: 'Moderator', value: interaction.user.tag, inline: true },
                { name: 'Trap Channel', value: trapChannel.toString(), inline: true },
                { name: 'Removed Roles', value: currentRoles.length > 0 ? currentRoles.join(', ') : 'None', inline: false },
                { name: 'Reason', value: reason, inline: false }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        
        // Send DM to user
        try {
            await targetUser.send(`You have been guillotined in **${interaction.guild.name}** and trapped in ${trapChannel}.\n**Reason:** ${reason}`);
        } catch (dmError) {
            logger.warn(`Could not DM guillotine notice to ${targetUser.tag}:`, dmError.message);
        }
        
        logger.info(`${interaction.user.tag} guillotined ${targetUser.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error guillotining user:', error);
        await interaction.reply({ 
            content: '❌ Failed to guillotine user. Please check permissions.', 
            ephemeral: true 
        });
    }
}

async function handleHistory(interaction) {
    const targetUser = interaction.options.getUser('user');
    const limit = Math.min(interaction.options.getInteger('limit') || 10, 20);
    
    try {
        const modLogs = await getModLogs(interaction.guild.id, targetUser.id, limit);
        
        if (modLogs.length === 0) {
            return await interaction.reply({
                content: `📭 No moderation history found for ${targetUser.tag}.`,
                ephemeral: true
            });
        }

        const embed = new EmbedBuilder()
            .setColor('#0099ff')
            .setTitle(`📋 Moderation History - ${targetUser.tag}`)
            .setThumbnail(targetUser.displayAvatarURL())
            .setDescription(`Showing ${modLogs.length} most recent entries`)
            .setTimestamp();

        modLogs.forEach(log => {
            const date = new Date(log.created_at).toLocaleDateString();
            const time = new Date(log.created_at).toLocaleTimeString();
            embed.addFields({
                name: `${log.action_type.toUpperCase()} (ID: ${log.id})`,
                value: `**Date:** ${date} ${time}\n**Moderator:** <@${log.moderator_id}>\n**Reason:** ${log.reason || 'No reason provided'}${log.duration ? `\n**Duration:** ${log.duration} minutes` : ''}`,
                inline: false
            });
        });

        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error getting moderation history:', error);
        await interaction.reply({
            content: '❌ Failed to retrieve moderation history.',
            ephemeral: true
        });
    }
}

async function handleHistoryRemove(interaction) {
    const entryId = interaction.options.getInteger('entry_id');
    const db = getDatabase();
    
    try {
        // Check if entry exists and belongs to this guild
        const entry = await new Promise((resolve, reject) => {
            db.get(`
                SELECT * FROM mod_logs 
                WHERE id = ? AND guild_id = ?
            `, [entryId, interaction.guild.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (!entry) {
            return await interaction.reply({
                content: '❌ Moderation log entry not found.',
                ephemeral: true
            });
        }

        // Delete the entry
        const result = await new Promise((resolve, reject) => {
            db.run(`
                DELETE FROM mod_logs 
                WHERE id = ? AND guild_id = ?
            `, [entryId, interaction.guild.id], function(err) {
                if (err) reject(err);
                else resolve(this.changes);
            });
        });

        if (result > 0) {
            await interaction.reply({
                content: `✅ Removed moderation log entry ${entryId} for <@${entry.user_id}>.`
            });
            logger.info(`${interaction.user.tag} removed mod log entry ${entryId}`);
        } else {
            await interaction.reply({
                content: '❌ Failed to remove moderation log entry.',
                ephemeral: true
            });
        }
    } catch (error) {
        logger.error('Error removing mod log entry:', error);
        await interaction.reply({
            content: '❌ Failed to remove moderation log entry.',
            ephemeral: true
        });
    }
}

async function handleRoleAdd(interaction) {
    const targetUser = interaction.options.getUser('user');
    const role = interaction.options.getRole('role');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    
    try {
        const member = await interaction.guild.members.fetch(targetUser.id);
        
        if (!member) {
            return await interaction.reply({
                content: '❌ User not found in this server.',
                ephemeral: true
            });
        }

        if (member.roles.cache.has(role.id)) {
            return await interaction.reply({
                content: `❌ ${targetUser.tag} already has the role ${role.name}.`,
                ephemeral: true
            });
        }

        // Check role hierarchy
        if (role.position >= interaction.member.roles.highest.position) {
            return await interaction.reply({
                content: '❌ You cannot assign a role equal to or higher than your highest role.',
                ephemeral: true
            });
        }

        await member.roles.add(role, `Role added by ${interaction.user.tag}: ${reason}`);
        
        // Log the action
        await logModAction(interaction.guild.id, targetUser.id, interaction.user.id, 'role_add', `Added role: ${role.name} | Reason: ${reason}`);
        
        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('✅ Role Added')
            .addFields(
                { name: 'User', value: `${targetUser.tag}`, inline: true },
                { name: 'Role', value: `${role}`, inline: true },
                { name: 'Moderator', value: interaction.user.tag, inline: true },
                { name: 'Reason', value: reason, inline: false }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`${interaction.user.tag} added role ${role.name} to ${targetUser.tag}`);
    } catch (error) {
        logger.error('Error adding role:', error);
        await interaction.reply({
            content: '❌ Failed to add role. Please check permissions.',
            ephemeral: true
        });
    }
}

async function handleRoleRemove(interaction) {
    const targetUser = interaction.options.getUser('user');
    const role = interaction.options.getRole('role');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    
    try {
        const member = await interaction.guild.members.fetch(targetUser.id);
        
        if (!member) {
            return await interaction.reply({
                content: '❌ User not found in this server.',
                ephemeral: true
            });
        }

        if (!member.roles.cache.has(role.id)) {
            return await interaction.reply({
                content: `❌ ${targetUser.tag} doesn't have the role ${role.name}.`,
                ephemeral: true
            });
        }

        // Check role hierarchy
        if (role.position >= interaction.member.roles.highest.position) {
            return await interaction.reply({
                content: '❌ You cannot remove a role equal to or higher than your highest role.',
                ephemeral: true
            });
        }

        await member.roles.remove(role, `Role removed by ${interaction.user.tag}: ${reason}`);
        
        // Log the action
        await logModAction(interaction.guild.id, targetUser.id, interaction.user.id, 'role_remove', `Removed role: ${role.name} | Reason: ${reason}`);
        
        const embed = new EmbedBuilder()
            .setColor('#ff9900')
            .setTitle('🗑️ Role Removed')
            .addFields(
                { name: 'User', value: `${targetUser.tag}`, inline: true },
                { name: 'Role', value: `${role}`, inline: true },
                { name: 'Moderator', value: interaction.user.tag, inline: true },
                { name: 'Reason', value: reason, inline: false }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`${interaction.user.tag} removed role ${role.name} from ${targetUser.tag}`);
    } catch (error) {
        logger.error('Error removing role:', error);
        await interaction.reply({
            content: '❌ Failed to remove role. Please check permissions.',
            ephemeral: true
        });
    }
}

async function handleUntimeout(interaction) {
    const targetUser = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    
    try {
        const member = await interaction.guild.members.fetch(targetUser.id);
        
        if (!member) {
            return await interaction.reply({
                content: '❌ User not found in this server.',
                ephemeral: true
            });
        }

        if (!member.isCommunicationDisabled()) {
            return await interaction.reply({
                content: `❌ ${targetUser.tag} is not currently timed out.`,
                ephemeral: true
            });
        }

        await member.timeout(null, `Timeout removed by ${interaction.user.tag}: ${reason}`);
        
        // Log the action
        await logModAction(interaction.guild.id, targetUser.id, interaction.user.id, 'untimeout', reason);
        
        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('🔓 Timeout Removed')
            .setThumbnail(targetUser.displayAvatarURL())
            .addFields(
                { name: 'User', value: `${targetUser.tag} (${targetUser.id})`, inline: true },
                { name: 'Moderator', value: interaction.user.tag, inline: true },
                { name: 'Reason', value: reason, inline: false }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        
        // Send DM to user
        try {
            await targetUser.send(`Your timeout has been removed in **${interaction.guild.name}**.\n**Reason:** ${reason}`);
        } catch (dmError) {
            logger.warn(`Could not DM timeout removal notice to ${targetUser.tag}:`, dmError.message);
        }
        
        logger.info(`${interaction.user.tag} removed timeout from ${targetUser.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error removing timeout:', error);
        await interaction.reply({
            content: '❌ Failed to remove timeout. Please check permissions.',
            ephemeral: true
        });
    }
}
