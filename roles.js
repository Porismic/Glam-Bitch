const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { isStaff, logRoleEdit } = require('../utils/permissions');
const logger = require('../utils/logger');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('role')
        .setDescription('Role management commands')
        .addSubcommand(subcommand =>
            subcommand
                .setName('color')
                .setDescription('Change a role\'s color')
                .addRoleOption(option =>
                    option.setName('role')
                        .setDescription('Role to modify')
                        .setRequired(true))
                .addStringOption(option =>
                    option.setName('color')
                        .setDescription('Hex color code (e.g., #FF0000 or FF0000)')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('name')
                .setDescription('Change a role\'s name')
                .addRoleOption(option =>
                    option.setName('role')
                        .setDescription('Role to modify')
                        .setRequired(true))
                .addStringOption(option =>
                    option.setName('name')
                        .setDescription('New name for the role')
                        .setRequired(true)
                        .setMaxLength(100)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('permissions')
                .setDescription('View role permissions')
                .addRoleOption(option =>
                    option.setName('role')
                        .setDescription('Role to view permissions for')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('info')
                .setDescription('Get detailed information about a role')
                .addRoleOption(option =>
                    option.setName('role')
                        .setDescription('Role to get information about')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('members')
                .setDescription('List members with a specific role')
                .addRoleOption(option =>
                    option.setName('role')
                        .setDescription('Role to list members for')
                        .setRequired(true))
                .addBooleanOption(option =>
                    option.setName('show_all')
                        .setDescription('Show all members (default: first 20)')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('create')
                .setDescription('Create a new role')
                .addStringOption(option =>
                    option.setName('name')
                        .setDescription('Name for the new role')
                        .setRequired(true)
                        .setMaxLength(100))
                .addStringOption(option =>
                    option.setName('color')
                        .setDescription('Hex color code (e.g., #FF0000 or FF0000)')
                        .setRequired(false))
                .addBooleanOption(option =>
                    option.setName('mentionable')
                        .setDescription('Whether the role can be mentioned')
                        .setRequired(false))
                .addBooleanOption(option =>
                    option.setName('hoist')
                        .setDescription('Whether to display the role separately')
                        .setRequired(false))),

    async execute(interaction) {
        try {
            // Check if user is staff
            if (!await isStaff(interaction.member)) {
                return await interaction.reply({ 
                    content: '❌ You do not have permission to use role management commands.', 
                    ephemeral: true 
                });
            }

            const subcommand = interaction.options.getSubcommand();

            switch (subcommand) {
                case 'color':
                    await handleColor(interaction);
                    break;
                case 'name':
                    await handleName(interaction);
                    break;
                case 'permissions':
                    await handlePermissions(interaction);
                    break;
                case 'info':
                    await handleInfo(interaction);
                    break;
                case 'members':
                    await handleMembers(interaction);
                    break;
                case 'create':
                    await handleCreate(interaction);
                    break;
                default:
                    await interaction.reply({ 
                        content: '❌ Unknown role command.', 
                        ephemeral: true 
                    });
            }
        } catch (error) {
            logger.error('Error in role command:', error);
            const errorMsg = '❌ An error occurred while executing the role command.';
            if (interaction.replied || interaction.deferred) {
                await interaction.followUp({ content: errorMsg, ephemeral: true }).catch(() => {});
            } else {
                await interaction.reply({ content: errorMsg, ephemeral: true }).catch(() => {});
            }
        }
    }
};

async function handleColor(interaction) {
    const role = interaction.options.getRole('role');
    let color = interaction.options.getString('color');

    try {
        // Check if user can manage this role
        if (role.position >= interaction.member.roles.highest.position && !interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
            return await interaction.reply({ 
                content: '❌ You cannot modify a role equal to or higher than your highest role.', 
                ephemeral: true 
            });
        }

        // Check if bot can manage this role
        if (role.position >= interaction.guild.members.me.roles.highest.position) {
            return await interaction.reply({ 
                content: '❌ I cannot modify this role as it is equal to or higher than my highest role.', 
                ephemeral: true 
            });
        }

        // Validate and clean color
        color = color.replace('#', '');
        if (!/^[0-9A-Fa-f]{6}$/.test(color)) {
            return await interaction.reply({ 
                content: '❌ Invalid color format. Please use a valid hex color (e.g., #FF0000 or FF0000).', 
                ephemeral: true 
            });
        }

        const oldColor = role.hexColor;
        await role.setColor(`#${color}`, `Color changed by ${interaction.user.tag}`);

        await logRoleEdit(interaction.guild.id, role.id, interaction.user.id, {
            action: 'color_change',
            old_color: oldColor,
            new_color: `#${color}`
        });

        const embed = new EmbedBuilder()
            .setColor(`#${color}`)
            .setTitle('Role Color Updated')
            .addFields(
                { name: 'Role', value: `${role}`, inline: true },
                { name: 'Old Color', value: oldColor || 'None', inline: true },
                { name: 'New Color', value: `#${color.toUpperCase()}`, inline: true }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Role color changed: ${role.name} to #${color} by ${interaction.user.tag}`);
    } catch (error) {
        logger.error('Error changing role color:', error);
        await interaction.reply({ 
            content: '❌ Failed to change role color. Check my permissions and role hierarchy.', 
            ephemeral: true 
        });
    }
}

async function handleName(interaction) {
    const role = interaction.options.getRole('role');
    const newName = interaction.options.getString('name');

    try {
        // Check if user can manage this role
        if (role.position >= interaction.member.roles.highest.position && !interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
            return await interaction.reply({ 
                content: '❌ You cannot modify a role equal to or higher than your highest role.', 
                ephemeral: true 
            });
        }

        // Check if bot can manage this role
        if (role.position >= interaction.guild.members.me.roles.highest.position) {
            return await interaction.reply({ 
                content: '❌ I cannot modify this role as it is equal to or higher than my highest role.', 
                ephemeral: true 
            });
        }

        const oldName = role.name;
        await role.setName(newName, `Name changed by ${interaction.user.tag}`);

        await logRoleEdit(interaction.guild.id, role.id, interaction.user.id, {
            action: 'name_change',
            old_name: oldName,
            new_name: newName
        });

        const embed = new EmbedBuilder()
            .setColor(role.hexColor || '#0099ff')
            .setTitle('Role Name Updated')
            .addFields(
                { name: 'Role', value: `${role}`, inline: true },
                { name: 'Old Name', value: oldName, inline: true },
                { name: 'New Name', value: newName, inline: true }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Role name changed: "${oldName}" to "${newName}" by ${interaction.user.tag}`);
    } catch (error) {
        logger.error('Error changing role name:', error);
        await interaction.reply({ 
            content: '❌ Failed to change role name. Check my permissions and role hierarchy.', 
            ephemeral: true 
        });
    }
}

async function handlePermissions(interaction) {
    const role = interaction.options.getRole('role');

    try {
        const permissions = role.permissions.toArray();
        
        const embed = new EmbedBuilder()
            .setColor(role.hexColor || '#0099ff')
            .setTitle(`Role Permissions - ${role.name}`)
            .addFields(
                { name: 'Role', value: `${role}`, inline: true },
                { name: 'Position', value: role.position.toString(), inline: true },
                { name: 'Mentionable', value: role.mentionable ? 'Yes' : 'No', inline: true },
                { name: 'Hoisted', value: role.hoist ? 'Yes' : 'No', inline: true },
                { name: 'Members', value: role.members.size.toString(), inline: true },
                { name: 'Color', value: role.hexColor || 'None', inline: true }
            )
            .setTimestamp();

        if (permissions.length > 0) {
            // Split permissions into chunks for better display
            const permissionChunks = [];
            for (let i = 0; i < permissions.length; i += 10) {
                permissionChunks.push(permissions.slice(i, i + 10));
            }

            permissionChunks.forEach((chunk, index) => {
                embed.addFields({
                    name: index === 0 ? 'Permissions' : '\u200b',
                    value: chunk.map(perm => `• ${perm.replace(/([A-Z])/g, ' $1').trim()}`).join('\n'),
                    inline: false
                });
            });
        } else {
            embed.addFields({ name: 'Permissions', value: 'No special permissions', inline: false });
        }

        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error viewing role permissions:', error);
        await interaction.reply({ 
            content: '❌ Failed to retrieve role permissions.', 
            ephemeral: true 
        });
    }
}

async function handleInfo(interaction) {
    const role = interaction.options.getRole('role');

    try {
        const embed = new EmbedBuilder()
            .setColor(role.hexColor || '#0099ff')
            .setTitle(`Role Information - ${role.name}`)
            .addFields(
                { name: 'Name', value: role.name, inline: true },
                { name: 'ID', value: role.id, inline: true },
                { name: 'Color', value: role.hexColor || 'None', inline: true },
                { name: 'Position', value: role.position.toString(), inline: true },
                { name: 'Members', value: role.members.size.toString(), inline: true },
                { name: 'Mentionable', value: role.mentionable ? 'Yes' : 'No', inline: true },
                { name: 'Hoisted', value: role.hoist ? 'Yes' : 'No', inline: true },
                { name: 'Managed', value: role.managed ? 'Yes (Bot/Integration)' : 'No', inline: true },
                { name: 'Created', value: `<t:${Math.floor(role.createdTimestamp / 1000)}:F>`, inline: true }
            )
            .setTimestamp();

        if (role.icon) {
            embed.setThumbnail(role.iconURL());
            embed.addFields({ name: 'Icon', value: 'Yes', inline: true });
        }

        if (role.unicodeEmoji) {
            embed.addFields({ name: 'Emoji', value: role.unicodeEmoji, inline: true });
        }

        const permissions = role.permissions.toArray();
        if (permissions.length > 0) {
            const permissionsList = permissions.length > 10 ? 
                permissions.slice(0, 10).map(perm => `• ${perm.replace(/([A-Z])/g, ' $1').trim()}`).join('\n') + `\n... and ${permissions.length - 10} more` :
                permissions.map(perm => `• ${perm.replace(/([A-Z])/g, ' $1').trim()}`).join('\n');
            
            embed.addFields({ name: 'Key Permissions', value: permissionsList, inline: false });
        }

        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error getting role info:', error);
        await interaction.reply({ 
            content: '❌ Failed to retrieve role information.', 
            ephemeral: true 
        });
    }
}

async function handleMembers(interaction) {
    const role = interaction.options.getRole('role');
    const showAll = interaction.options.getBoolean('show_all') || false;

    try {
        const members = role.members;
        
        if (members.size === 0) {
            return await interaction.reply({ 
                content: `📝 No members have the role ${role}.`, 
                ephemeral: true 
            });
        }

        const embed = new EmbedBuilder()
            .setColor(role.hexColor || '#0099ff')
            .setTitle(`Members with ${role.name}`)
            .setDescription(`Total members: ${members.size}`)
            .setTimestamp();

        const memberArray = Array.from(members.values());
        const displayLimit = showAll ? memberArray.length : Math.min(20, memberArray.length);
        
        // Sort members by join date
        memberArray.sort((a, b) => a.joinedTimestamp - b.joinedTimestamp);

        const membersToShow = memberArray.slice(0, displayLimit);
        const membersList = membersToShow.map(member => {
            const joinedDate = member.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : 'Unknown';
            return `• ${member.user.tag} (${member.user.id}) - Joined ${joinedDate}`;
        }).join('\n');

        // Split into multiple fields if too long
        if (membersList.length > 1024) {
            const chunks = [];
            let currentChunk = '';
            
            membersToShow.forEach(member => {
                const joinedDate = member.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : 'Unknown';
                const line = `• ${member.user.tag} (${member.user.id}) - Joined ${joinedDate}\n`;
                
                if (currentChunk.length + line.length > 1024) {
                    chunks.push(currentChunk);
                    currentChunk = line;
                } else {
                    currentChunk += line;
                }
            });
            
            if (currentChunk) chunks.push(currentChunk);
            
            chunks.forEach((chunk, index) => {
                embed.addFields({
                    name: index === 0 ? 'Members' : '\u200b',
                    value: chunk,
                    inline: false
                });
            });
        } else {
            embed.addFields({ name: 'Members', value: membersList, inline: false });
        }

        if (!showAll && members.size > 20) {
            embed.setFooter({ text: `Showing first 20 of ${members.size} members. Use show_all: true to see all.` });
        }

        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error listing role members:', error);
        await interaction.reply({ 
            content: '❌ Failed to retrieve role members.', 
            ephemeral: true 
        });
    }
}

async function handleCreate(interaction) {
    const name = interaction.options.getString('name');
    let color = interaction.options.getString('color');
    const mentionable = interaction.options.getBoolean('mentionable') || false;
    const hoist = interaction.options.getBoolean('hoist') || false;

    try {
        // Check if user has manage roles permission
        if (!interaction.member.permissions.has(PermissionFlagsBits.ManageRoles)) {
            return await interaction.reply({ 
                content: '❌ You need the "Manage Roles" permission to create roles.', 
                ephemeral: true 
            });
        }

        const roleOptions = {
            name: name,
            mentionable: mentionable,
            hoist: hoist,
            reason: `Role created by ${interaction.user.tag}`
        };

        // Validate and set color if provided
        if (color) {
            color = color.replace('#', '');
            if (!/^[0-9A-Fa-f]{6}$/.test(color)) {
                return await interaction.reply({ 
                    content: '❌ Invalid color format. Please use a valid hex color (e.g., #FF0000 or FF0000).', 
                    ephemeral: true 
                });
            }
            roleOptions.color = `#${color}`;
        }

        const role = await interaction.guild.roles.create(roleOptions);

        await logRoleEdit(interaction.guild.id, role.id, interaction.user.id, {
            action: 'role_created',
            role_name: name,
            color: color ? `#${color}` : null,
            mentionable: mentionable,
            hoist: hoist
        });

        const embed = new EmbedBuilder()
            .setColor(role.hexColor || '#00ff00')
            .setTitle('Role Created')
            .addFields(
                { name: 'Name', value: name, inline: true },
                { name: 'Role', value: `${role}`, inline: true },
                { name: 'ID', value: role.id, inline: true },
                { name: 'Color', value: role.hexColor || 'None', inline: true },
                { name: 'Mentionable', value: mentionable ? 'Yes' : 'No', inline: true },
                { name: 'Hoisted', value: hoist ? 'Yes' : 'No', inline: true }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Role created: ${name} by ${interaction.user.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error creating role:', error);
        await interaction.reply({ 
            content: '❌ Failed to create role. Check my permissions and role hierarchy.', 
            ephemeral: true 
        });
    }
}
