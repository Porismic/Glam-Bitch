const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { isStaff } = require('../utils/permissions');
const { getDatabase } = require('../database/init');
const logger = require('../utils/logger');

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

    async execute(interaction) {
        try {
            // Check if user has administrator permission or is already staff
            const hasAdminPerm = interaction.member.permissions.has(PermissionFlagsBits.Administrator);
            const isCurrentlyStaff = await isStaff(interaction.member);

            if (!hasAdminPerm && !isCurrentlyStaff) {
                return await interaction.reply({ 
                    content: '❌ You do not have permission to manage staff roles.', 
                    ephemeral: true 
                });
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
                    await interaction.reply({ 
                        content: '❌ Unknown staff command.', 
                        ephemeral: true 
                    });
            }
        } catch (error) {
            logger.error('Error in staff command:', error);
            const errorMsg = '❌ An error occurred while managing staff roles.';
            if (interaction.replied || interaction.deferred) {
                await interaction.followUp({ content: errorMsg, ephemeral: true }).catch(() => {});
            } else {
                await interaction.reply({ content: errorMsg, ephemeral: true }).catch(() => {});
            }
        }
    }
};

async function handleAdd(interaction, hasAdminPerm) {
    if (!hasAdminPerm) {
        return await interaction.reply({ 
            content: '❌ Only administrators can add staff roles.', 
            ephemeral: true 
        });
    }

    const role = interaction.options.getRole('role');
    const permissionsString = interaction.options.getString('permissions') || 'warn,clear';
    const db = getDatabase();

    try {
        // Validate permissions
        const validPermissions = ['ban', 'kick', 'warn', 'clear', 'config', 'autoresponder', 'welcome'];
        const permissions = permissionsString.split(',').map(p => p.trim().toLowerCase());
        const invalidPerms = permissions.filter(p => !validPermissions.includes(p));

        if (invalidPerms.length > 0) {
            return await interaction.reply({ 
                content: `❌ Invalid permissions: ${invalidPerms.join(', ')}\nValid permissions: ${validPermissions.join(', ')}`, 
                ephemeral: true 
            });
        }

        // Check if role already exists
        const existing = await new Promise((resolve, reject) => {
            db.get(`
                SELECT id FROM staff_roles WHERE guild_id = ? AND role_id = ?
            `, [interaction.guild.id, role.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (existing) {
            return await interaction.reply({ 
                content: '❌ This role is already configured as a staff role.', 
                ephemeral: true 
            });
        }

        await new Promise((resolve, reject) => {
            db.run(`
                INSERT INTO staff_roles (guild_id, role_id, role_name, permissions)
                VALUES (?, ?, ?, ?)
            `, [interaction.guild.id, role.id, role.name, JSON.stringify(permissions)], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('Staff Role Added')
            .addFields(
                { name: 'Role', value: `${role}`, inline: true },
                { name: 'Permissions', value: permissions.join(', '), inline: true }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Staff role added: ${role.name} by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error adding staff role:', error);
        await interaction.reply({ 
            content: '❌ Failed to add staff role.', 
            ephemeral: true 
        });
    }
}

async function handleRemove(interaction, hasAdminPerm) {
    if (!hasAdminPerm) {
        return await interaction.reply({ 
            content: '❌ Only administrators can remove staff roles.', 
            ephemeral: true 
        });
    }

    const role = interaction.options.getRole('role');
    const db = getDatabase();

    try {
        const staffRole = await new Promise((resolve, reject) => {
            db.get(`
                SELECT * FROM staff_roles WHERE guild_id = ? AND role_id = ?
            `, [interaction.guild.id, role.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (!staffRole) {
            return await interaction.reply({ 
                content: '❌ This role is not configured as a staff role.', 
                ephemeral: true 
            });
        }

        await new Promise((resolve, reject) => {
            db.run(`
                DELETE FROM staff_roles WHERE guild_id = ? AND role_id = ?
            `, [interaction.guild.id, role.id], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#ff0000')
            .setTitle('Staff Role Removed')
            .addFields(
                { name: 'Role', value: `${role}`, inline: true },
                { name: 'Previous Permissions', value: JSON.parse(staffRole.permissions).join(', '), inline: true }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Staff role removed: ${role.name} by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error removing staff role:', error);
        await interaction.reply({ 
            content: '❌ Failed to remove staff role.', 
            ephemeral: true 
        });
    }
}

async function handleList(interaction) {
    const db = getDatabase();

    try {
        const staffRoles = await new Promise((resolve, reject) => {
            db.all(`
                SELECT * FROM staff_roles WHERE guild_id = ? ORDER BY role_name ASC
            `, [interaction.guild.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        if (staffRoles.length === 0) {
            return await interaction.reply({ 
                content: '📝 No staff roles configured for this server.', 
                ephemeral: true 
            });
        }

        const embed = new EmbedBuilder()
            .setColor('#0099ff')
            .setTitle(`Staff Roles - ${interaction.guild.name}`)
            .setDescription(`Total: ${staffRoles.length} staff roles`)
            .setTimestamp();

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
        await interaction.reply({ 
            content: '❌ Failed to list staff roles.', 
            ephemeral: true 
        });
    }
}

async function handlePermissions(interaction, hasAdminPerm) {
    if (!hasAdminPerm) {
        return await interaction.reply({ 
            content: '❌ Only administrators can update staff permissions.', 
            ephemeral: true 
        });
    }

    const role = interaction.options.getRole('role');
    const permissionsString = interaction.options.getString('permissions');
    const db = getDatabase();

    try {
        // Validate permissions
        const validPermissions = ['ban', 'kick', 'warn', 'clear', 'config', 'autoresponder', 'welcome'];
        const permissions = permissionsString.split(',').map(p => p.trim().toLowerCase());
        const invalidPerms = permissions.filter(p => !validPermissions.includes(p));

        if (invalidPerms.length > 0) {
            return await interaction.reply({ 
                content: `❌ Invalid permissions: ${invalidPerms.join(', ')}\nValid permissions: ${validPermissions.join(', ')}`, 
                ephemeral: true 
            });
        }

        const staffRole = await new Promise((resolve, reject) => {
            db.get(`
                SELECT * FROM staff_roles WHERE guild_id = ? AND role_id = ?
            `, [interaction.guild.id, role.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (!staffRole) {
            return await interaction.reply({ 
                content: '❌ This role is not configured as a staff role. Use `/staff add` first.', 
                ephemeral: true 
            });
        }

        await new Promise((resolve, reject) => {
            db.run(`
                UPDATE staff_roles SET permissions = ? WHERE guild_id = ? AND role_id = ?
            `, [JSON.stringify(permissions), interaction.guild.id, role.id], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('Staff Permissions Updated')
            .addFields(
                { name: 'Role', value: `${role}`, inline: true },
                { name: 'Old Permissions', value: JSON.parse(staffRole.permissions).join(', '), inline: false },
                { name: 'New Permissions', value: permissions.join(', '), inline: false }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Staff permissions updated for ${role.name} by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error updating staff permissions:', error);
        await interaction.reply({ 
            content: '❌ Failed to update staff permissions.', 
            ephemeral: true 
        });
    }
}

async function handleCheck(interaction) {
    const user = interaction.options.getUser('user');
    const member = interaction.guild.members.cache.get(user.id);
    const db = getDatabase();

    if (!member) {
        return await interaction.reply({ 
            content: '❌ User is not in this server.', 
            ephemeral: true 
        });
    }

    try {
        const staffRoles = await new Promise((resolve, reject) => {
            db.all(`
                SELECT * FROM staff_roles WHERE guild_id = ?
            `, [interaction.guild.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        const userStaffRoles = staffRoles.filter(staffRole => 
            member.roles.cache.has(staffRole.role_id)
        );

        const embed = new EmbedBuilder()
            .setColor('#0099ff')
            .setTitle('Staff Permission Check')
            .addFields(
                { name: 'User', value: `${user.tag} (${user.id})`, inline: true },
                { name: 'Administrator', value: member.permissions.has(PermissionFlagsBits.Administrator) ? 'Yes' : 'No', inline: true }
            )
            .setThumbnail(user.displayAvatarURL())
            .setTimestamp();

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
        await interaction.reply({ 
            content: '❌ Failed to check staff permissions.', 
            ephemeral: true 
        });
    }
}
