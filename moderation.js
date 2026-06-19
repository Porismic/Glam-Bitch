const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const { isStaff, logModAction } = require('./permissions');
const { dbGet, dbAll, dbRun } = require('./utils/dbUtils');
const { requireStaff, replyError, checkRoleHierarchy, withErrorHandling } = require('./utils/commandUtils');
const { modActionEmbed, infoEmbed } = require('./utils/embedUtils');
const logger = require('./utils/logger');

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

    execute: withErrorHandling('moderation', async (interaction) => {
        if (!await requireStaff(interaction, null, '❌ You do not have permission to use moderation commands.')) return;

        const subcommand = interaction.options.getSubcommand();

        switch (subcommand) {
            case 'ban': await handleBan(interaction); break;
            case 'kick': await handleKick(interaction); break;
            case 'timeout': await handleTimeout(interaction); break;
            case 'warn': await handleWarn(interaction); break;
            case 'unban': await handleUnban(interaction); break;
            case 'clear': await handleClear(interaction); break;
            case 'guillotine': await handleGuillotine(interaction); break;
            case 'history': await handleHistory(interaction); break;
            case 'history-remove': await handleHistoryRemove(interaction); break;
            case 'role-add': await handleRoleAdd(interaction); break;
            case 'role-remove': await handleRoleRemove(interaction); break;
            case 'untimeout': await handleUntimeout(interaction); break;
            default: await replyError(interaction, '❌ Unknown moderation command.');
        }
    })
};

async function handleBan(interaction) {
    const user = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    const deleteDays = interaction.options.getInteger('delete_days') || 0;

    try {
        const member = await interaction.guild.members.fetch(user.id).catch(() => null);

        if (member && !await checkRoleHierarchy(interaction, member, 'ban')) return;

        await interaction.guild.members.ban(user.id, {
            deleteMessageDays: deleteDays,
            reason: `${reason} | Banned by ${interaction.user.tag}`
        });

        await logModAction(interaction.guild.id, user.id, interaction.user.id, 'ban', reason);

        const embed = modActionEmbed('ban', {
            targetTag: user.tag, targetId: user.id,
            moderatorTag: interaction.user.tag, reason,
            title: 'User Banned',
            extraFields: [{ name: 'Messages Deleted', value: `${deleteDays} days`, inline: true }]
        });

        await interaction.reply({ embeds: [embed] });
        logger.info(`User ${user.tag} banned by ${interaction.user.tag} for: ${reason}`);
    } catch (error) {
        logger.error('Error banning user:', error);
        await replyError(interaction, '❌ Failed to ban user. They may have already left the server or have higher permissions.');
    }
}

async function handleKick(interaction) {
    const user = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason') || 'No reason provided';

    try {
        const member = await interaction.guild.members.fetch(user.id);

        if (!await checkRoleHierarchy(interaction, member, 'kick')) return;

        await member.kick(`${reason} | Kicked by ${interaction.user.tag}`);
        await logModAction(interaction.guild.id, user.id, interaction.user.id, 'kick', reason);

        const embed = modActionEmbed('kick', {
            targetTag: user.tag, targetId: user.id,
            moderatorTag: interaction.user.tag, reason,
            title: 'User Kicked'
        });

        await interaction.reply({ embeds: [embed] });
        logger.info(`User ${user.tag} kicked by ${interaction.user.tag} for: ${reason}`);
    } catch (error) {
        logger.error('Error kicking user:', error);
        await replyError(interaction, '❌ Failed to kick user. They may not be in the server or have higher permissions.');
    }
}

async function handleTimeout(interaction) {
    const user = interaction.options.getUser('user');
    const duration = interaction.options.getInteger('duration');
    const reason = interaction.options.getString('reason') || 'No reason provided';

    try {
        const member = await interaction.guild.members.fetch(user.id);

        if (!await checkRoleHierarchy(interaction, member, 'timeout')) return;

        const timeoutUntil = new Date(Date.now() + duration * 60 * 1000);
        await member.timeout(timeoutUntil, `${reason} | Timed out by ${interaction.user.tag}`);
        await logModAction(interaction.guild.id, user.id, interaction.user.id, 'timeout', reason, duration);

        const embed = modActionEmbed('timeout', {
            targetTag: user.tag, targetId: user.id,
            moderatorTag: interaction.user.tag, reason,
            title: 'User Timed Out',
            extraFields: [{ name: 'Duration', value: `${duration} minutes`, inline: true }]
        });

        await interaction.reply({ embeds: [embed] });
        logger.info(`User ${user.tag} timed out by ${interaction.user.tag} for ${duration} minutes: ${reason}`);
    } catch (error) {
        logger.error('Error timing out user:', error);
        await replyError(interaction, '❌ Failed to timeout user. They may not be in the server or have higher permissions.');
    }
}

async function handleWarn(interaction) {
    const user = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason');

    try {
        await logModAction(interaction.guild.id, user.id, interaction.user.id, 'warn', reason);

        const embed = modActionEmbed('warn', {
            targetTag: user.tag, targetId: user.id,
            moderatorTag: interaction.user.tag, reason,
            title: 'User Warned'
        });

        await interaction.reply({ embeds: [embed] });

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
        await replyError(interaction, '❌ Failed to warn user.');
    }
}

async function handleUnban(interaction) {
    const userId = interaction.options.getString('user_id');
    const reason = interaction.options.getString('reason') || 'No reason provided';

    try {
        const ban = await interaction.guild.bans.fetch(userId).catch(() => null);

        if (!ban) {
            return await replyError(interaction, '❌ User is not banned or user ID is invalid.');
        }

        await interaction.guild.members.unban(userId, `${reason} | Unbanned by ${interaction.user.tag}`);
        await logModAction(interaction.guild.id, userId, interaction.user.id, 'unban', reason);

        const embed = modActionEmbed('unban', {
            targetTag: ban.user.tag, targetId: ban.user.id,
            moderatorTag: interaction.user.tag, reason,
            title: 'User Unbanned'
        });

        await interaction.reply({ embeds: [embed] });
        logger.info(`User ${ban.user.tag} unbanned by ${interaction.user.tag} for: ${reason}`);
    } catch (error) {
        logger.error('Error unbanning user:', error);
        await replyError(interaction, '❌ Failed to unban user. Check the user ID and try again.');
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

        messagesToDelete.delete(interaction.id);
        const deletedMessages = await interaction.channel.bulkDelete(messagesToDelete, true);

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('Messages Cleared')
            .addFields(
                { name: 'Amount', value: `${deletedMessages.size} messages`, inline: true },
                { name: 'Moderator', value: `${interaction.user.tag}`, inline: true }
            )
            .setTimestamp();

        if (targetUser) {
            embed.addFields({ name: 'Target User', value: `${targetUser.tag}`, inline: true });
        }

        await interaction.reply({ embeds: [embed], ephemeral: true });

        const reason = targetUser ? `Cleared ${deletedMessages.size} messages from ${targetUser.tag}` : `Cleared ${deletedMessages.size} messages`;
        await logModAction(interaction.guild.id, targetUser?.id || 'bulk', interaction.user.id, 'clear', reason);
        logger.info(`${interaction.user.tag} cleared ${deletedMessages.size} messages in ${interaction.channel.name}`);
    } catch (error) {
        logger.error('Error clearing messages:', error);
        await replyError(interaction, '❌ Failed to clear messages. Messages may be too old (older than 14 days).');
    }
}

async function handleGuillotine(interaction) {
    const targetUser = interaction.options.getUser('user');
    const trapChannel = interaction.options.getChannel('channel');
    const reason = interaction.options.getString('reason') || 'No reason provided';

    try {
        const member = await interaction.guild.members.fetch(targetUser.id);

        if (!member) {
            return await replyError(interaction, '❌ User not found in this server.');
        }

        if (!await checkRoleHierarchy(interaction, member, 'guillotine')) return;

        const currentRoles = member.roles.cache.filter(role => role.id !== interaction.guild.id).map(role => role.name);
        await member.roles.set([], `Guillotined by ${interaction.user.tag}: ${reason}`);

        let trapRole = interaction.guild.roles.cache.find(role => role.name === `Trapped-${trapChannel.name}`);
        if (!trapRole) {
            trapRole = await interaction.guild.roles.create({
                name: `Trapped-${trapChannel.name}`,
                color: '#000000',
                reason: 'Guillotine trap role',
                permissions: []
            });

            await trapChannel.permissionOverwrites.set([
                { id: interaction.guild.id, deny: ['ViewChannel'] },
                { id: trapRole.id, allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory'] }
            ]);
        }

        await member.roles.add(trapRole, `Guillotined by ${interaction.user.tag}`);
        await logModAction(interaction.guild.id, targetUser.id, interaction.user.id, 'guillotine', `${reason} | Trapped in ${trapChannel.name} | Removed roles: ${currentRoles.join(', ')}`);

        const embed = modActionEmbed('guillotine', {
            targetTag: targetUser.tag, targetId: targetUser.id,
            moderatorTag: interaction.user.tag, reason,
            title: '⚔️ User Guillotined',
            extraFields: [
                { name: 'Trap Channel', value: trapChannel.toString(), inline: true },
                { name: 'Removed Roles', value: currentRoles.length > 0 ? currentRoles.join(', ') : 'None', inline: false }
            ]
        }).setThumbnail(targetUser.displayAvatarURL());

        await interaction.reply({ embeds: [embed] });

        try {
            await targetUser.send(`You have been guillotined in **${interaction.guild.name}** and trapped in ${trapChannel}.\n**Reason:** ${reason}`);
        } catch (error) {
            // User might have DMs disabled
        }

        logger.info(`${interaction.user.tag} guillotined ${targetUser.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error guillotining user:', error);
        await replyError(interaction, '❌ Failed to guillotine user. Please check permissions.');
    }
}

async function handleHistory(interaction) {
    const targetUser = interaction.options.getUser('user');
    const limit = Math.min(interaction.options.getInteger('limit') || 10, 20);

    try {
        const modLogs = await dbAll(`
            SELECT * FROM mod_logs 
            WHERE guild_id = ? AND user_id = ? 
            ORDER BY created_at DESC 
            LIMIT ?
        `, [interaction.guild.id, targetUser.id, limit]);

        if (modLogs.length === 0) {
            return await interaction.reply({ content: `📭 No moderation history found for ${targetUser.tag}.`, ephemeral: true });
        }

        const embed = infoEmbed(`📋 Moderation History - ${targetUser.tag}`)
            .setThumbnail(targetUser.displayAvatarURL())
            .setDescription(`Showing ${modLogs.length} most recent entries`);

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
        await replyError(interaction, '❌ Failed to retrieve moderation history.');
    }
}

async function handleHistoryRemove(interaction) {
    const entryId = interaction.options.getInteger('entry_id');

    try {
        const entry = await dbGet(`
            SELECT * FROM mod_logs WHERE id = ? AND guild_id = ?
        `, [entryId, interaction.guild.id]);

        if (!entry) {
            return await replyError(interaction, '❌ Moderation log entry not found.');
        }

        const result = await dbRun(`
            DELETE FROM mod_logs WHERE id = ? AND guild_id = ?
        `, [entryId, interaction.guild.id]);

        if (result.changes > 0) {
            await interaction.reply({ content: `✅ Removed moderation log entry ${entryId} for <@${entry.user_id}>.` });
            logger.info(`${interaction.user.tag} removed mod log entry ${entryId}`);
        } else {
            await replyError(interaction, '❌ Failed to remove moderation log entry.');
        }
    } catch (error) {
        logger.error('Error removing mod log entry:', error);
        await replyError(interaction, '❌ Failed to remove moderation log entry.');
    }
}

async function handleRoleAdd(interaction) {
    const targetUser = interaction.options.getUser('user');
    const role = interaction.options.getRole('role');
    const reason = interaction.options.getString('reason') || 'No reason provided';

    try {
        const member = await interaction.guild.members.fetch(targetUser.id);

        if (!member) {
            return await replyError(interaction, '❌ User not found in this server.');
        }

        if (member.roles.cache.has(role.id)) {
            return await replyError(interaction, `❌ ${targetUser.tag} already has the role ${role.name}.`);
        }

        if (role.position >= interaction.member.roles.highest.position) {
            return await replyError(interaction, '❌ You cannot assign a role equal to or higher than your highest role.');
        }

        await member.roles.add(role, `Role added by ${interaction.user.tag}: ${reason}`);
        await logModAction(interaction.guild.id, targetUser.id, interaction.user.id, 'role_add', `Added role: ${role.name} | Reason: ${reason}`);

        const embed = modActionEmbed('role_add', {
            targetTag: targetUser.tag, targetId: targetUser.id,
            moderatorTag: interaction.user.tag, reason,
            title: '✅ Role Added',
            extraFields: [{ name: 'Role', value: `${role}`, inline: true }]
        });

        await interaction.reply({ embeds: [embed] });
        logger.info(`${interaction.user.tag} added role ${role.name} to ${targetUser.tag}`);
    } catch (error) {
        logger.error('Error adding role:', error);
        await replyError(interaction, '❌ Failed to add role. Please check permissions.');
    }
}

async function handleRoleRemove(interaction) {
    const targetUser = interaction.options.getUser('user');
    const role = interaction.options.getRole('role');
    const reason = interaction.options.getString('reason') || 'No reason provided';

    try {
        const member = await interaction.guild.members.fetch(targetUser.id);

        if (!member) {
            return await replyError(interaction, '❌ User not found in this server.');
        }

        if (!member.roles.cache.has(role.id)) {
            return await replyError(interaction, `❌ ${targetUser.tag} doesn't have the role ${role.name}.`);
        }

        if (role.position >= interaction.member.roles.highest.position) {
            return await replyError(interaction, '❌ You cannot remove a role equal to or higher than your highest role.');
        }

        await member.roles.remove(role, `Role removed by ${interaction.user.tag}: ${reason}`);
        await logModAction(interaction.guild.id, targetUser.id, interaction.user.id, 'role_remove', `Removed role: ${role.name} | Reason: ${reason}`);

        const embed = modActionEmbed('role_remove', {
            targetTag: targetUser.tag, targetId: targetUser.id,
            moderatorTag: interaction.user.tag, reason,
            title: '🗑️ Role Removed',
            extraFields: [{ name: 'Role', value: `${role}`, inline: true }]
        });

        await interaction.reply({ embeds: [embed] });
        logger.info(`${interaction.user.tag} removed role ${role.name} from ${targetUser.tag}`);
    } catch (error) {
        logger.error('Error removing role:', error);
        await replyError(interaction, '❌ Failed to remove role. Please check permissions.');
    }
}

async function handleUntimeout(interaction) {
    const targetUser = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason') || 'No reason provided';

    try {
        const member = await interaction.guild.members.fetch(targetUser.id);

        if (!member) {
            return await replyError(interaction, '❌ User not found in this server.');
        }

        if (!member.isCommunicationDisabled()) {
            return await replyError(interaction, `❌ ${targetUser.tag} is not currently timed out.`);
        }

        await member.timeout(null, `Timeout removed by ${interaction.user.tag}: ${reason}`);
        await logModAction(interaction.guild.id, targetUser.id, interaction.user.id, 'untimeout', reason);

        const embed = modActionEmbed('untimeout', {
            targetTag: targetUser.tag, targetId: targetUser.id,
            moderatorTag: interaction.user.tag, reason,
            title: '🔓 Timeout Removed'
        }).setThumbnail(targetUser.displayAvatarURL());

        await interaction.reply({ embeds: [embed] });

        try {
            await targetUser.send(`Your timeout has been removed in **${interaction.guild.name}**.\n**Reason:** ${reason}`);
        } catch (error) {
            // User might have DMs disabled
        }

        logger.info(`${interaction.user.tag} removed timeout from ${targetUser.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error removing timeout:', error);
        await replyError(interaction, '❌ Failed to remove timeout. Please check permissions.');
    }
}
