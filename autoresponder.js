const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { isStaff } = require('../utils/permissions');
const { getDatabase } = require('../database/init');
const logger = require('../utils/logger');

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

    async execute(interaction) {
        try {
            // Check if user is staff
            if (!await isStaff(interaction.member)) {
                return await interaction.reply({ 
                    content: '❌ You do not have permission to manage autoresponders.', 
                    ephemeral: true 
                });
            }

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
                    await interaction.reply({ 
                        content: '❌ Unknown autoresponder command.', 
                        ephemeral: true 
                    });
            }
        } catch (error) {
            logger.error('Error in autoresponder command:', error);
            const errorMsg = '❌ An error occurred while managing autoresponders.';
            if (interaction.replied || interaction.deferred) {
                await interaction.followUp({ content: errorMsg, ephemeral: true }).catch(() => {});
            } else {
                await interaction.reply({ content: errorMsg, ephemeral: true }).catch(() => {});
            }
        }
    }
};

async function handleAdd(interaction) {
    const trigger = interaction.options.getString('trigger');
    const response = interaction.options.getString('response');
    const type = interaction.options.getString('type') || 'contains';
    const db = getDatabase();

    try {
        // Check if trigger already exists
        const existing = await new Promise((resolve, reject) => {
            db.get(`
                SELECT id FROM autoresponders 
                WHERE guild_id = ? AND LOWER(trigger_text) = LOWER(?)
            `, [interaction.guild.id, trigger], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (existing) {
            return await interaction.reply({ 
                content: '❌ An autoresponder with that trigger already exists.', 
                ephemeral: true 
            });
        }

        const result = await new Promise((resolve, reject) => {
            db.run(`
                INSERT INTO autoresponders (guild_id, trigger_text, response_text, trigger_type, created_by)
                VALUES (?, ?, ?, ?, ?)
            `, [interaction.guild.id, trigger, response, type, interaction.user.id], function(err) {
                if (err) reject(err);
                else resolve({ id: this.lastID });
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('Autoresponder Added')
            .addFields(
                { name: 'ID', value: result.id.toString(), inline: true },
                { name: 'Trigger', value: trigger, inline: true },
                { name: 'Type', value: type.charAt(0).toUpperCase() + type.slice(1), inline: true },
                { name: 'Response', value: response.length > 1024 ? response.substring(0, 1021) + '...' : response, inline: false }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Autoresponder added by ${interaction.user.tag}: "${trigger}" -> "${response}"`);
    } catch (error) {
        logger.error('Error adding autoresponder:', error);
        await interaction.reply({ 
            content: '❌ Failed to add autoresponder.', 
            ephemeral: true 
        });
    }
}

async function handleRemove(interaction) {
    const id = interaction.options.getInteger('id');
    const db = getDatabase();

    try {
        const autoresponder = await new Promise((resolve, reject) => {
            db.get(`
                SELECT * FROM autoresponders WHERE id = ? AND guild_id = ?
            `, [id, interaction.guild.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (!autoresponder) {
            return await interaction.reply({ 
                content: '❌ Autoresponder not found.', 
                ephemeral: true 
            });
        }

        await new Promise((resolve, reject) => {
            db.run(`
                DELETE FROM autoresponders WHERE id = ? AND guild_id = ?
            `, [id, interaction.guild.id], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#ff0000')
            .setTitle('Autoresponder Removed')
            .addFields(
                { name: 'ID', value: id.toString(), inline: true },
                { name: 'Trigger', value: autoresponder.trigger_text, inline: true },
                { name: 'Type', value: autoresponder.trigger_type.charAt(0).toUpperCase() + autoresponder.trigger_type.slice(1), inline: true }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Autoresponder removed by ${interaction.user.tag}: ID ${id}`);
    } catch (error) {
        logger.error('Error removing autoresponder:', error);
        await interaction.reply({ 
            content: '❌ Failed to remove autoresponder.', 
            ephemeral: true 
        });
    }
}

async function handleList(interaction) {
    const db = getDatabase();

    try {
        const autoresponders = await new Promise((resolve, reject) => {
            db.all(`
                SELECT * FROM autoresponders WHERE guild_id = ? ORDER BY id ASC
            `, [interaction.guild.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        if (autoresponders.length === 0) {
            return await interaction.reply({ 
                content: '📝 No autoresponders configured for this server.', 
                ephemeral: true 
            });
        }

        const embed = new EmbedBuilder()
            .setColor('#0099ff')
            .setTitle(`Autoresponders - ${interaction.guild.name}`)
            .setDescription(`Total: ${autoresponders.length} autoresponders`)
            .setTimestamp();

        // Split into chunks of 10 for better readability
        const chunks = [];
        for (let i = 0; i < autoresponders.length; i += 10) {
            chunks.push(autoresponders.slice(i, i + 10));
        }

        const currentChunk = chunks[0];
        
        currentChunk.forEach(ar => {
            const status = ar.enabled ? '✅' : '❌';
            const trigger = ar.trigger_text.length > 50 ? ar.trigger_text.substring(0, 47) + '...' : ar.trigger_text;
            const response = ar.response_text.length > 100 ? ar.response_text.substring(0, 97) + '...' : ar.response_text;
            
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
        await interaction.reply({ 
            content: '❌ Failed to list autoresponders.', 
            ephemeral: true 
        });
    }
}

async function handleToggle(interaction) {
    const id = interaction.options.getInteger('id');
    const enabled = interaction.options.getBoolean('enabled');
    const db = getDatabase();

    try {
        const autoresponder = await new Promise((resolve, reject) => {
            db.get(`
                SELECT * FROM autoresponders WHERE id = ? AND guild_id = ?
            `, [id, interaction.guild.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (!autoresponder) {
            return await interaction.reply({ 
                content: '❌ Autoresponder not found.', 
                ephemeral: true 
            });
        }

        await new Promise((resolve, reject) => {
            db.run(`
                UPDATE autoresponders SET enabled = ?, updated_at = CURRENT_TIMESTAMP 
                WHERE id = ? AND guild_id = ?
            `, [enabled ? 1 : 0, id, interaction.guild.id], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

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
        await interaction.reply({ 
            content: '❌ Failed to toggle autoresponder.', 
            ephemeral: true 
        });
    }
}

async function handleEdit(interaction) {
    const id = interaction.options.getInteger('id');
    const newTrigger = interaction.options.getString('trigger');
    const newResponse = interaction.options.getString('response');
    const newType = interaction.options.getString('type');
    const db = getDatabase();

    try {
        const autoresponder = await new Promise((resolve, reject) => {
            db.get(`
                SELECT * FROM autoresponders WHERE id = ? AND guild_id = ?
            `, [id, interaction.guild.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (!autoresponder) {
            return await interaction.reply({ 
                content: '❌ Autoresponder not found.', 
                ephemeral: true 
            });
        }

        if (!newTrigger && !newResponse && !newType) {
            return await interaction.reply({ 
                content: '❌ You must specify at least one field to edit.', 
                ephemeral: true 
            });
        }

        // Check if new trigger conflicts with existing ones
        if (newTrigger && newTrigger.toLowerCase() !== autoresponder.trigger_text.toLowerCase()) {
            const existing = await new Promise((resolve, reject) => {
                db.get(`
                    SELECT id FROM autoresponders 
                    WHERE guild_id = ? AND LOWER(trigger_text) = LOWER(?) AND id != ?
                `, [interaction.guild.id, newTrigger, id], (err, row) => {
                    if (err) reject(err);
                    else resolve(row);
                });
            });

            if (existing) {
                return await interaction.reply({ 
                    content: '❌ An autoresponder with that trigger already exists.', 
                    ephemeral: true 
                });
            }
        }

        const updates = [];
        const values = [];

        if (newTrigger) {
            updates.push('trigger_text = ?');
            values.push(newTrigger);
        }
        if (newResponse) {
            updates.push('response_text = ?');
            values.push(newResponse);
        }
        if (newType) {
            updates.push('trigger_type = ?');
            values.push(newType);
        }

        updates.push('updated_at = CURRENT_TIMESTAMP');
        values.push(id, interaction.guild.id);

        await new Promise((resolve, reject) => {
            db.run(`
                UPDATE autoresponders SET ${updates.join(', ')} 
                WHERE id = ? AND guild_id = ?
            `, values, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('Autoresponder Updated')
            .addFields(
                { name: 'ID', value: id.toString(), inline: true },
                { name: 'Old Trigger', value: autoresponder.trigger_text, inline: true },
                { name: 'New Trigger', value: newTrigger || autoresponder.trigger_text, inline: true }
            );

        if (newType) {
            embed.addFields({ 
                name: 'New Type', 
                value: newType.charAt(0).toUpperCase() + newType.slice(1), 
                inline: true 
            });
        }

        if (newResponse) {
            embed.addFields({ 
                name: 'New Response', 
                value: newResponse.length > 1024 ? newResponse.substring(0, 1021) + '...' : newResponse, 
                inline: false 
            });
        }

        embed.setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`Autoresponder edited by ${interaction.user.tag}: ID ${id}`);
    } catch (error) {
        logger.error('Error editing autoresponder:', error);
        await interaction.reply({ 
            content: '❌ Failed to edit autoresponder.', 
            ephemeral: true 
        });
    }
}
