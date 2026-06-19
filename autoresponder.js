const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { dbGet, dbAll, dbRun } = require('./utils/dbUtils');
const { requireStaff, replyError, withErrorHandling, truncateText } = require('./utils/commandUtils');
const { successEmbed, errorEmbed, infoEmbed } = require('./utils/embedUtils');
const logger = require('./utils/logger');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('autoresponder')
        .setDescription('Manage autoresponders')
        .addSubcommand(subcommand =>
            subcommand
                .setName('add')
                .setDescription('Add a new autoresponder')
                .addStringOption(option =>
                    option.setName('trigger')
                        .setDescription('Text that triggers the response')
                        .setRequired(true)
                        .setMaxLength(100))
                .addStringOption(option =>
                    option.setName('response')
                        .setDescription('Response message')
                        .setRequired(true)
                        .setMaxLength(2000))
                .addStringOption(option =>
                    option.setName('type')
                        .setDescription('How the trigger should match')
                        .setRequired(false)
                        .addChoices(
                            { name: 'Contains', value: 'contains' },
                            { name: 'Exact Match', value: 'exact' },
                            { name: 'Starts With', value: 'starts' },
                            { name: 'Ends With', value: 'ends' }
                        )))
        .addSubcommand(subcommand =>
            subcommand
                .setName('remove')
                .setDescription('Remove an autoresponder')
                .addIntegerOption(option =>
                    option.setName('id')
                        .setDescription('ID of the autoresponder to remove')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('list')
                .setDescription('List all autoresponders'))
        .addSubcommand(subcommand =>
            subcommand
                .setName('toggle')
                .setDescription('Enable or disable an autoresponder')
                .addIntegerOption(option =>
                    option.setName('id')
                        .setDescription('ID of the autoresponder to toggle')
                        .setRequired(true))
                .addBooleanOption(option =>
                    option.setName('enabled')
                        .setDescription('Enable or disable the autoresponder')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('edit')
                .setDescription('Edit an existing autoresponder')
                .addIntegerOption(option =>
                    option.setName('id')
                        .setDescription('ID of the autoresponder to edit')
                        .setRequired(true))
                .addStringOption(option =>
                    option.setName('trigger')
                        .setDescription('New trigger text')
                        .setRequired(false)
                        .setMaxLength(100))
                .addStringOption(option =>
                    option.setName('response')
                        .setDescription('New response message')
                        .setRequired(false)
                        .setMaxLength(2000))
                .addStringOption(option =>
                    option.setName('type')
                        .setDescription('New trigger type')
                        .setRequired(false)
                        .addChoices(
                            { name: 'Contains', value: 'contains' },
                            { name: 'Exact Match', value: 'exact' },
                            { name: 'Starts With', value: 'starts' },
                            { name: 'Ends With', value: 'ends' }
                        ))),

    execute: withErrorHandling('autoresponder', async (interaction) => {
        if (!await requireStaff(interaction, null, '❌ You do not have permission to manage autoresponders.')) return;

        const subcommand = interaction.options.getSubcommand();

        switch (subcommand) {
            case 'add':
                await handleAdd(interaction);
                break;
            case 'remove':
                await handleRemove(interaction);
                break;
            case 'list':
                await handleList(interaction);
                break;
            case 'toggle':
                await handleToggle(interaction);
                break;
            case 'edit':
                await handleEdit(interaction);
                break;
            default:
                await replyError(interaction, '❌ Unknown autoresponder command.');
        }
    })
};

async function handleAdd(interaction) {
    const trigger = interaction.options.getString('trigger');
    const response = interaction.options.getString('response');
    const type = interaction.options.getString('type') || 'contains';

    try {
        const existing = await dbGet(`
            SELECT id FROM autoresponders 
            WHERE guild_id = ? AND LOWER(trigger_text) = LOWER(?)
        `, [interaction.guild.id, trigger]);

        if (existing) {
            return await replyError(interaction, '❌ An autoresponder with that trigger already exists.');
        }

        const result = await dbRun(`
            INSERT INTO autoresponders (guild_id, trigger_text, response_text, trigger_type, created_by)
            VALUES (?, ?, ?, ?, ?)
        `, [interaction.guild.id, trigger, response, type, interaction.user.id]);

        const embed = successEmbed('Autoresponder Added')
            .addFields(
                { name: 'ID', value: result.lastID.toString(), inline: true },
                { name: 'Trigger', value: trigger, inline: true },
                { name: 'Type', value: type.charAt(0).toUpperCase() + type.slice(1), inline: true },
                { name: 'Response', value: truncateText(response), inline: false }
            );

        await interaction.reply({ embeds: [embed] });
        logger.info(`Autoresponder added by ${interaction.user.tag}: "${trigger}" -> "${response}"`);
    } catch (error) {
        logger.error('Error adding autoresponder:', error);
        await replyError(interaction, '❌ Failed to add autoresponder.');
    }
}

async function handleRemove(interaction) {
    const id = interaction.options.getInteger('id');

    try {
        const autoresponder = await dbGet(`
            SELECT * FROM autoresponders WHERE id = ? AND guild_id = ?
        `, [id, interaction.guild.id]);

        if (!autoresponder) {
            return await replyError(interaction, '❌ Autoresponder not found.');
        }

        await dbRun(`
            DELETE FROM autoresponders WHERE id = ? AND guild_id = ?
        `, [id, interaction.guild.id]);

        const embed = errorEmbed('Autoresponder Removed')
            .addFields(
                { name: 'ID', value: id.toString(), inline: true },
                { name: 'Trigger', value: autoresponder.trigger_text, inline: true },
                { name: 'Type', value: autoresponder.trigger_type.charAt(0).toUpperCase() + autoresponder.trigger_type.slice(1), inline: true }
            );

        await interaction.reply({ embeds: [embed] });
        logger.info(`Autoresponder removed by ${interaction.user.tag}: ID ${id}`);
    } catch (error) {
        logger.error('Error removing autoresponder:', error);
        await replyError(interaction, '❌ Failed to remove autoresponder.');
    }
}

async function handleList(interaction) {
    try {
        const autoresponders = await dbAll(`
            SELECT * FROM autoresponders WHERE guild_id = ? ORDER BY id ASC
        `, [interaction.guild.id]);

        if (autoresponders.length === 0) {
            return await interaction.reply({ content: '📝 No autoresponders configured for this server.', ephemeral: true });
        }

        const embed = infoEmbed(`Autoresponders - ${interaction.guild.name}`)
            .setDescription(`Total: ${autoresponders.length} autoresponders`);

        const chunks = [];
        for (let i = 0; i < autoresponders.length; i += 10) {
            chunks.push(autoresponders.slice(i, i + 10));
        }

        chunks[0].forEach(ar => {
            const status = ar.enabled ? '✅' : '❌';
            const trigger = truncateText(ar.trigger_text, 50);
            const response = truncateText(ar.response_text, 100);

            embed.addFields({
                name: `${status} ID: ${ar.id} | ${ar.trigger_type.charAt(0).toUpperCase() + ar.trigger_type.slice(1)}`,
                value: `**Trigger:** ${trigger}\n**Response:** ${response}`,
                inline: false
            });
        });

        if (chunks.length > 1) {
            embed.setFooter({ text: `Page 1 of ${chunks.length} | Use /autoresponder list to refresh` });
        }

        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error listing autoresponders:', error);
        await replyError(interaction, '❌ Failed to list autoresponders.');
    }
}

async function handleToggle(interaction) {
    const id = interaction.options.getInteger('id');
    const enabled = interaction.options.getBoolean('enabled');

    try {
        const autoresponder = await dbGet(`
            SELECT * FROM autoresponders WHERE id = ? AND guild_id = ?
        `, [id, interaction.guild.id]);

        if (!autoresponder) {
            return await replyError(interaction, '❌ Autoresponder not found.');
        }

        await dbRun(`
            UPDATE autoresponders SET enabled = ?, updated_at = CURRENT_TIMESTAMP 
            WHERE id = ? AND guild_id = ?
        `, [enabled ? 1 : 0, id, interaction.guild.id]);

        const embed = new EmbedBuilder()
            .setColor(enabled ? '#00ff00' : '#ff9900')
            .setTitle('Autoresponder Updated')
            .addFields(
                { name: 'ID', value: id.toString(), inline: true },
                { name: 'Trigger', value: autoresponder.trigger_text, inline: true },
                { name: 'Status', value: enabled ? 'Enabled' : 'Disabled', inline: true }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Autoresponder ${enabled ? 'enabled' : 'disabled'} by ${interaction.user.tag}: ID ${id}`);
    } catch (error) {
        logger.error('Error toggling autoresponder:', error);
        await replyError(interaction, '❌ Failed to toggle autoresponder.');
    }
}

async function handleEdit(interaction) {
    const id = interaction.options.getInteger('id');
    const newTrigger = interaction.options.getString('trigger');
    const newResponse = interaction.options.getString('response');
    const newType = interaction.options.getString('type');

    try {
        const autoresponder = await dbGet(`
            SELECT * FROM autoresponders WHERE id = ? AND guild_id = ?
        `, [id, interaction.guild.id]);

        if (!autoresponder) {
            return await replyError(interaction, '❌ Autoresponder not found.');
        }

        if (!newTrigger && !newResponse && !newType) {
            return await replyError(interaction, '❌ You must specify at least one field to edit.');
        }

        if (newTrigger && newTrigger.toLowerCase() !== autoresponder.trigger_text.toLowerCase()) {
            const existing = await dbGet(`
                SELECT id FROM autoresponders 
                WHERE guild_id = ? AND LOWER(trigger_text) = LOWER(?) AND id != ?
            `, [interaction.guild.id, newTrigger, id]);

            if (existing) {
                return await replyError(interaction, '❌ An autoresponder with that trigger already exists.');
            }
        }

        const updates = [];
        const values = [];

        if (newTrigger) { updates.push('trigger_text = ?'); values.push(newTrigger); }
        if (newResponse) { updates.push('response_text = ?'); values.push(newResponse); }
        if (newType) { updates.push('trigger_type = ?'); values.push(newType); }

        updates.push('updated_at = CURRENT_TIMESTAMP');
        values.push(id, interaction.guild.id);

        await dbRun(`
            UPDATE autoresponders SET ${updates.join(', ')} 
            WHERE id = ? AND guild_id = ?
        `, values);

        const embed = successEmbed('Autoresponder Updated')
            .addFields(
                { name: 'ID', value: id.toString(), inline: true },
                { name: 'Old Trigger', value: autoresponder.trigger_text, inline: true },
                { name: 'New Trigger', value: newTrigger || autoresponder.trigger_text, inline: true }
            );

        if (newType) {
            embed.addFields({ name: 'New Type', value: newType.charAt(0).toUpperCase() + newType.slice(1), inline: true });
        }

        if (newResponse) {
            embed.addFields({ name: 'New Response', value: truncateText(newResponse), inline: false });
        }

        await interaction.reply({ embeds: [embed] });
        logger.info(`Autoresponder edited by ${interaction.user.tag}: ID ${id}`);
    } catch (error) {
        logger.error('Error editing autoresponder:', error);
        await replyError(interaction, '❌ Failed to edit autoresponder.');
    }
}
