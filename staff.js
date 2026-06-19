const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { isStaff } = require('./permissions');
const { dbGet, dbAll, dbRun } = require('./utils/dbUtils');
const { replyError, withErrorHandling } = require('./utils/commandUtils');
const { successEmbed, errorEmbed, infoEmbed } = require('./utils/embedUtils');
const logger = require('./utils/logger');

const VALID_PERMISSIONS = ['ban', 'kick', 'warn', 'clear', 'config', 'autoresponder', 'welcome'];

module.exports = {
    data: new SlashCommandBuilder()
        .setName('staff')
        .setDescription('Manage staff roles and permissions')
        .addSubcommand(subcommand =>
            subcommand
                .setName('add')
                .setDescription('Add a staff role')
                .addRoleOption(option =>
                    option.setName('role')
                        .setDescription('Role to add as staff')
                        .setRequired(true))
                .addStringOption(option =>
                    option.setName('permissions')
                        .setDescription('Comma-separated list of permissions (ban, kick, warn, clear, config)')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('remove')
                .setDescription('Remove a staff role')
                .addRoleOption(option =>
                    option.setName('role')
                        .setDescription('Role to remove from staff')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('list')
                .setDescription('List all staff roles'))
        .addSubcommand(subcommand =>
            subcommand
                .setName('permissions')
                .setDescription('Update permissions for a staff role')
                .addRoleOption(option =>
                    option.setName('role')
                        .setDescription('Staff role to update')
                        .setRequired(true))
                .addStringOption(option =>
                    option.setName('permissions')
                        .setDescription('Comma-separated list of permissions (ban, kick, warn, clear, config)')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('check')
                .setDescription('Check staff permissions for a user')
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('User to check permissions for')
                        .setRequired(true))),

    execute: withErrorHandling('staff', async (interaction) => {
        const hasAdminPerm = interaction.member.permissions.has(PermissionFlagsBits.Administrator);
        const isCurrentlyStaff = await isStaff(interaction.member);

        if (!hasAdminPerm && !isCurrentlyStaff) {
            return await replyError(interaction, '❌ You do not have permission to manage staff roles.');
        }

        const subcommand = interaction.options.getSubcommand();

        switch (subcommand) {
            case 'add':
                await handleAdd(interaction, hasAdminPerm);
                break;
            case 'remove':
                await handleRemove(interaction, hasAdminPerm);
                break;
            case 'list':
                await handleList(interaction);
                break;
            case 'permissions':
                await handlePermissions(interaction, hasAdminPerm);
                break;
            case 'check':
                await handleCheck(interaction);
                break;
            default:
                await replyError(interaction, '❌ Unknown staff command.');
        }
    })
};

function parseAndValidatePermissions(permissionsString) {
    const permissions = permissionsString.split(',').map(p => p.trim().toLowerCase());
    const invalidPerms = permissions.filter(p => !VALID_PERMISSIONS.includes(p));
    return { permissions, invalidPerms };
}

async function handleAdd(interaction, hasAdminPerm) {
    if (!hasAdminPerm) {
        return await replyError(interaction, '❌ Only administrators can add staff roles.');
    }

    const role = interaction.options.getRole('role');
    const permissionsString = interaction.options.getString('permissions') || 'warn,clear';

    try {
        const { permissions, invalidPerms } = parseAndValidatePermissions(permissionsString);

        if (invalidPerms.length > 0) {
            return await replyError(interaction, `❌ Invalid permissions: ${invalidPerms.join(', ')}\nValid permissions: ${VALID_PERMISSIONS.join(', ')}`);
        }

        const existing = await dbGet(`
            SELECT id FROM staff_roles WHERE guild_id = ? AND role_id = ?
        `, [interaction.guild.id, role.id]);

        if (existing) {
            return await replyError(interaction, '❌ This role is already configured as a staff role.');
        }

        await dbRun(`
            INSERT INTO staff_roles (guild_id, role_id, role_name, permissions)
            VALUES (?, ?, ?, ?)
        `, [interaction.guild.id, role.id, role.name, JSON.stringify(permissions)]);

        const embed = successEmbed('Staff Role Added')
            .addFields(
                { name: 'Role', value: `${role}`, inline: true },
                { name: 'Permissions', value: permissions.join(', '), inline: true }
            );

        await interaction.reply({ embeds: [embed] });
        logger.info(`Staff role added: ${role.name} by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error adding staff role:', error);
        await replyError(interaction, '❌ Failed to add staff role.');
    }
}

async function handleRemove(interaction, hasAdminPerm) {
    if (!hasAdminPerm) {
        return await replyError(interaction, '❌ Only administrators can remove staff roles.');
    }

    const role = interaction.options.getRole('role');

    try {
        const staffRole = await dbGet(`
            SELECT * FROM staff_roles WHERE guild_id = ? AND role_id = ?
        `, [interaction.guild.id, role.id]);

        if (!staffRole) {
            return await replyError(interaction, '❌ This role is not configured as a staff role.');
        }

        await dbRun(`
            DELETE FROM staff_roles WHERE guild_id = ? AND role_id = ?
        `, [interaction.guild.id, role.id]);

        const embed = errorEmbed('Staff Role Removed')
            .addFields(
                { name: 'Role', value: `${role}`, inline: true },
                { name: 'Previous Permissions', value: JSON.parse(staffRole.permissions).join(', '), inline: true }
            );

        await interaction.reply({ embeds: [embed] });
        logger.info(`Staff role removed: ${role.name} by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error removing staff role:', error);
        await replyError(interaction, '❌ Failed to remove staff role.');
    }
}

async function handleList(interaction) {
    try {
        const staffRoles = await dbAll(`
            SELECT * FROM staff_roles WHERE guild_id = ? ORDER BY role_name ASC
        `, [interaction.guild.id]);

        if (staffRoles.length === 0) {
            return await interaction.reply({ content: '📝 No staff roles configured for this server.', ephemeral: true });
        }

        const embed = infoEmbed(`Staff Roles - ${interaction.guild.name}`)
            .setDescription(`Total: ${staffRoles.length} staff roles`);

        staffRoles.forEach(staffRole => {
            const role = interaction.guild.roles.cache.get(staffRole.role_id);
            const roleName = role ? role.name : `Deleted Role (${staffRole.role_name})`;
            const permissions = JSON.parse(staffRole.permissions);

            embed.addFields({
                name: `${role ? role : '❌'} ${roleName}`,
                value: `**Permissions:** ${permissions.join(', ')}\n**ID:** ${staffRole.role_id}`,
                inline: false
            });
        });

        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error listing staff roles:', error);
        await replyError(interaction, '❌ Failed to list staff roles.');
    }
}

async function handlePermissions(interaction, hasAdminPerm) {
    if (!hasAdminPerm) {
        return await replyError(interaction, '❌ Only administrators can update staff permissions.');
    }

    const role = interaction.options.getRole('role');
    const permissionsString = interaction.options.getString('permissions');

    try {
        const { permissions, invalidPerms } = parseAndValidatePermissions(permissionsString);

        if (invalidPerms.length > 0) {
            return await replyError(interaction, `❌ Invalid permissions: ${invalidPerms.join(', ')}\nValid permissions: ${VALID_PERMISSIONS.join(', ')}`);
        }

        const staffRole = await dbGet(`
            SELECT * FROM staff_roles WHERE guild_id = ? AND role_id = ?
        `, [interaction.guild.id, role.id]);

        if (!staffRole) {
            return await replyError(interaction, '❌ This role is not configured as a staff role. Use `/staff add` first.');
        }

        await dbRun(`
            UPDATE staff_roles SET permissions = ? WHERE guild_id = ? AND role_id = ?
        `, [JSON.stringify(permissions), interaction.guild.id, role.id]);

        const embed = successEmbed('Staff Permissions Updated')
            .addFields(
                { name: 'Role', value: `${role}`, inline: true },
                { name: 'Old Permissions', value: JSON.parse(staffRole.permissions).join(', '), inline: false },
                { name: 'New Permissions', value: permissions.join(', '), inline: false }
            );

        await interaction.reply({ embeds: [embed] });
        logger.info(`Staff permissions updated for ${role.name} by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error updating staff permissions:', error);
        await replyError(interaction, '❌ Failed to update staff permissions.');
    }
}

async function handleCheck(interaction) {
    const user = interaction.options.getUser('user');
    const member = interaction.guild.members.cache.get(user.id);

    if (!member) {
        return await replyError(interaction, '❌ User is not in this server.');
    }

    try {
        const staffRoles = await dbAll(`
            SELECT * FROM staff_roles WHERE guild_id = ?
        `, [interaction.guild.id]);

        const userStaffRoles = staffRoles.filter(staffRole =>
            member.roles.cache.has(staffRole.role_id)
        );

        const embed = infoEmbed('Staff Permission Check')
            .addFields(
                { name: 'User', value: `${user.tag} (${user.id})`, inline: true },
                { name: 'Administrator', value: member.permissions.has(PermissionFlagsBits.Administrator) ? 'Yes' : 'No', inline: true }
            )
            .setThumbnail(user.displayAvatarURL());

        if (userStaffRoles.length === 0) {
            embed.addFields({ name: 'Staff Status', value: '❌ Not a staff member', inline: false });
        } else {
            embed.addFields({ name: 'Staff Status', value: '✅ Staff member', inline: false });

            const allPermissions = new Set();
            userStaffRoles.forEach(staffRole => {
                const role = interaction.guild.roles.cache.get(staffRole.role_id);
                const permissions = JSON.parse(staffRole.permissions);
                permissions.forEach(perm => allPermissions.add(perm));

                embed.addFields({
                    name: `${role ? role.name : 'Deleted Role'}`,
                    value: permissions.join(', '),
                    inline: true
                });
            });

            embed.addFields({
                name: 'Combined Permissions',
                value: Array.from(allPermissions).join(', ') || 'None',
                inline: false
            });
        }

        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error checking staff permissions:', error);
        await replyError(interaction, '❌ Failed to check staff permissions.');
    }
}
