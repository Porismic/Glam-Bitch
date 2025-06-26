const { Events } = require('discord.js');
const logger = require('../utils/logger');

module.exports = {
    name: Events.InteractionCreate,
    async execute(interaction, client) {
        // Handle slash commands
        if (interaction.isChatInputCommand()) {
            await handleSlashCommand(interaction, client);
        }
        
        // Handle button interactions
        if (interaction.isButton()) {
            await handleButtonInteraction(interaction, client);
        }
        
        // Handle select menu interactions
        if (interaction.isStringSelectMenu()) {
            await handleSelectMenuInteraction(interaction, client);
        }
    }
};

async function handleSlashCommand(interaction, client) {
    const command = client.commands.get(interaction.commandName);

    if (!command) {
        logger.warn(`Unknown command executed: ${interaction.commandName} by ${interaction.user.tag}`);
        return await interaction.reply({ 
            content: '❌ Unknown command. Please try again.', 
            ephemeral: true 
        });
    }

    try {
        // Log command usage
        logger.info(`Command executed: ${interaction.commandName} by ${interaction.user.tag} in ${interaction.guild?.name || 'DM'}`);
        
        // Execute the command
        await command.execute(interaction);
    } catch (error) {
        logger.error(`Error executing command ${interaction.commandName}:`, error);
        
        const errorMessage = '❌ There was an error while executing this command. Please try again later.';
        
        if (interaction.replied || interaction.deferred) {
            await interaction.followUp({ content: errorMessage, ephemeral: true });
        } else {
            await interaction.reply({ content: errorMessage, ephemeral: true });
        }
    }
}

async function handleButtonInteraction(interaction, client) {
    try {
        // Log button interaction
        logger.info(`Button clicked: ${interaction.customId} by ${interaction.user.tag}`);
        
        // Handle specific button interactions based on customId
        const buttonId = interaction.customId;
        
        if (buttonId.startsWith('confirm_')) {
            await handleConfirmButton(interaction);
        } else if (buttonId.startsWith('cancel_')) {
            await handleCancelButton(interaction);
        } else if (buttonId.startsWith('marry_accept_')) {
            await handleMarriageAccept(interaction);
        } else if (buttonId.startsWith('marry_decline_')) {
            await handleMarriageDecline(interaction);
        } else if (buttonId.startsWith('adopt_accept_')) {
            await handleAdoptionAccept(interaction);
        } else if (buttonId.startsWith('adopt_decline_')) {
            await handleAdoptionDecline(interaction);
        } else {
            await interaction.reply({ 
                content: '❌ Unknown button interaction.', 
                ephemeral: true 
            });
        }
    } catch (error) {
        logger.error('Error handling button interaction:', error);
        
        if (!interaction.replied && !interaction.deferred) {
            await interaction.reply({ 
                content: '❌ An error occurred while processing the button interaction.', 
                ephemeral: true 
            });
        }
    }
}

async function handleSelectMenuInteraction(interaction, client) {
    try {
        // Log select menu interaction
        logger.info(`Select menu used: ${interaction.customId} by ${interaction.user.tag}, values: ${interaction.values.join(', ')}`);
        
        // Handle specific select menu interactions based on customId
        const menuId = interaction.customId;
        
        if (menuId.startsWith('role_select_')) {
            await handleRoleSelectMenu(interaction);
        } else if (menuId.startsWith('channel_select_')) {
            await handleChannelSelectMenu(interaction);
        } else {
            await interaction.reply({ 
                content: '❌ Unknown select menu interaction.', 
                ephemeral: true 
            });
        }
    } catch (error) {
        logger.error('Error handling select menu interaction:', error);
        
        if (!interaction.replied && !interaction.deferred) {
            await interaction.reply({ 
                content: '❌ An error occurred while processing the select menu interaction.', 
                ephemeral: true 
            });
        }
    }
}

async function handleConfirmButton(interaction) {
    // Extract the action from the button ID
    const action = interaction.customId.replace('confirm_', '');
    
    switch (action) {
        case 'reset_config':
            await interaction.reply({ 
                content: '✅ Configuration has been reset to defaults.', 
                ephemeral: true 
            });
            break;
        case 'clear_autoresponders':
            await interaction.reply({ 
                content: '✅ All autoresponders have been cleared.', 
                ephemeral: true 
            });
            break;
        default:
            await interaction.reply({ 
                content: '✅ Action confirmed.', 
                ephemeral: true 
            });
    }
}

async function handleCancelButton(interaction) {
    await interaction.reply({ 
        content: '❌ Action cancelled.', 
        ephemeral: true 
    });
}

async function handleRoleSelectMenu(interaction) {
    const selectedRoles = interaction.values;
    
    await interaction.reply({ 
        content: `✅ Selected roles: ${selectedRoles.map(id => `<@&${id}>`).join(', ')}`, 
        ephemeral: true 
    });
}

async function handleChannelSelectMenu(interaction) {
    const selectedChannels = interaction.values;
    
    await interaction.reply({ 
        content: `✅ Selected channels: ${selectedChannels.map(id => `<#${id}>`).join(', ')}`, 
        ephemeral: true 
    });
}

async function handleMarriageAccept(interaction) {
    const buttonId = interaction.customId;
    const [, , proposerId, targetId] = buttonId.split('_');
    
    // Only the target user can accept
    if (interaction.user.id !== targetId) {
        return await interaction.reply({
            content: '❌ Only the person being proposed to can respond to this.',
            ephemeral: true
        });
    }

    try {
        const { getDatabase } = require('../database/init');
        const db = getDatabase();

        // Check if either user is already married
        const existingMarriage = await new Promise((resolve, reject) => {
            db.get(`
                SELECT * FROM marriages 
                WHERE guild_id = ? AND (user1_id = ? OR user2_id = ? OR user1_id = ? OR user2_id = ?)
            `, [interaction.guild.id, proposerId, proposerId, targetId, targetId], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (existingMarriage) {
            return await interaction.reply({
                content: '❌ One of you is already married!',
                ephemeral: true
            });
        }

        // Create marriage
        await new Promise((resolve, reject) => {
            db.run(`
                INSERT INTO marriages (guild_id, user1_id, user2_id)
                VALUES (?, ?, ?)
            `, [interaction.guild.id, proposerId, targetId], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        const proposer = await interaction.client.users.fetch(proposerId).catch(() => null);
        const target = await interaction.client.users.fetch(targetId).catch(() => null);

        const { EmbedBuilder } = require('discord.js');
        const embed = new EmbedBuilder()
            .setColor('#ff69b4')
            .setTitle('💍 Marriage Accepted!')
            .setDescription(`${proposer?.username || 'Unknown User'} and ${target?.username || 'Unknown User'} are now married! 🎉`)
            .setTimestamp();

        await interaction.update({ 
            embeds: [embed], 
            components: [] 
        });

        const logger = require('../utils/logger');
        logger.info(`${proposer?.tag || proposerId} married ${target?.tag || targetId} in ${interaction.guild.name}`);
        
    } catch (error) {
        const logger = require('../utils/logger');
        logger.error('Error handling marriage acceptance:', error);
        await interaction.reply({
            content: '❌ Failed to process marriage. Please try again.',
            ephemeral: true
        });
    }
}

async function handleMarriageDecline(interaction) {
    const buttonId = interaction.customId;
    const [, , proposerId, targetId] = buttonId.split('_');
    
    // Only the target user can decline
    if (interaction.user.id !== targetId) {
        return await interaction.reply({
            content: '❌ Only the person being proposed to can respond to this.',
            ephemeral: true
        });
    }

    const proposer = await interaction.client.users.fetch(proposerId).catch(() => null);

    const { EmbedBuilder } = require('discord.js');
    const embed = new EmbedBuilder()
        .setColor('#ff0000')
        .setTitle('💔 Marriage Declined')
        .setDescription(`${interaction.user.username} declined the marriage proposal from ${proposer?.username || 'Unknown User'}.`)
        .setTimestamp();

    await interaction.update({ 
        embeds: [embed], 
        components: [] 
    });
}

async function handleAdoptionAccept(interaction) {
    const buttonId = interaction.customId;
    const [, , parentId, childId] = buttonId.split('_');
    
    // Only the target user (child) can accept
    if (interaction.user.id !== childId) {
        return await interaction.reply({
            content: '❌ Only the person being adopted can respond to this.',
            ephemeral: true
        });
    }

    try {
        const { getDatabase } = require('../database/init');
        const db = getDatabase();

        // Check if child already has parents
        const existingParent = await new Promise((resolve, reject) => {
            db.get(`
                SELECT * FROM family_relationships 
                WHERE guild_id = ? AND user_id = ? AND relationship_type = 'child'
            `, [interaction.guild.id, childId], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (existingParent) {
            return await interaction.reply({
                content: '❌ You already have a parent!',
                ephemeral: true
            });
        }

        // Create parent-child relationship
        await new Promise((resolve, reject) => {
            db.run(`
                INSERT INTO family_relationships (guild_id, user_id, related_user_id, relationship_type)
                VALUES (?, ?, ?, 'child')
            `, [interaction.guild.id, childId, parentId], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        await new Promise((resolve, reject) => {
            db.run(`
                INSERT INTO family_relationships (guild_id, user_id, related_user_id, relationship_type)
                VALUES (?, ?, ?, 'parent')
            `, [interaction.guild.id, parentId, childId], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        const parent = await interaction.client.users.fetch(parentId).catch(() => null);
        const child = await interaction.client.users.fetch(childId).catch(() => null);

        const { EmbedBuilder } = require('discord.js');
        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('👶 Adoption Complete!')
            .setDescription(`${parent?.username || 'Unknown User'} has successfully adopted ${child?.username || 'Unknown User'}! 🎉`)
            .setTimestamp();

        await interaction.update({ 
            embeds: [embed], 
            components: [] 
        });

        const logger = require('../utils/logger');
        logger.info(`${parent?.tag || parentId} adopted ${child?.tag || childId} in ${interaction.guild.name}`);
        
    } catch (error) {
        const logger = require('../utils/logger');
        logger.error('Error handling adoption acceptance:', error);
        await interaction.reply({
            content: '❌ Failed to process adoption. Please try again.',
            ephemeral: true
        });
    }
}

async function handleAdoptionDecline(interaction) {
    const buttonId = interaction.customId;
    const [, , parentId, childId] = buttonId.split('_');
    
    // Only the target user (child) can decline
    if (interaction.user.id !== childId) {
        return await interaction.reply({
            content: '❌ Only the person being adopted can respond to this.',
            ephemeral: true
        });
    }

    const parent = await interaction.client.users.fetch(parentId).catch(() => null);

    const { EmbedBuilder } = require('discord.js');
    const embed = new EmbedBuilder()
        .setColor('#ff0000')
        .setTitle('❌ Adoption Declined')
        .setDescription(`${interaction.user.username} declined the adoption request from ${parent?.username || 'Unknown User'}.`)
        .setTimestamp();

    await interaction.update({ 
        embeds: [embed], 
        components: [] 
    });
}
