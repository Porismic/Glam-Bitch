const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { isStaff } = require('../utils/permissions');
const logger = require('../utils/logger');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('emoji')
        .setDescription('Emoji management commands')
        .addSubcommand(subcommand =>
            subcommand
                .setName('steal-bulk')
                .setDescription('Mass clone emojis from other guilds')
                .addStringOption(option =>
                    option.setName('source_guild_id')
                        .setDescription('ID of the guild to steal emojis from')
                        .setRequired(true))
                .addIntegerOption(option =>
                    option.setName('limit')
                        .setDescription('Maximum number of emojis to steal (default: 20)')
                        .setRequired(false)
                        .setMinValue(1)
                        .setMaxValue(50))
                .addBooleanOption(option =>
                    option.setName('animated_only')
                        .setDescription('Only steal animated emojis')
                        .setRequired(false))
                .addBooleanOption(option =>
                    option.setName('static_only')
                        .setDescription('Only steal static emojis')
                        .setRequired(false))),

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
            case 'steal-bulk':
                await handleStealBulk(interaction);
                break;
            default:
                await interaction.reply({
                    content: '❌ Invalid emoji command.',
                    ephemeral: true
                });
        }
    }
};

async function handleStealBulk(interaction) {
    const sourceGuildId = interaction.options.getString('source_guild_id');
    const limit = interaction.options.getInteger('limit') || 20;
    const animatedOnly = interaction.options.getBoolean('animated_only') || false;
    const staticOnly = interaction.options.getBoolean('static_only') || false;
    
    try {
        await interaction.deferReply();

        // Check if bot has manage emojis permission
        if (!interaction.guild.members.me.permissions.has(PermissionFlagsBits.ManageGuildExpressions)) {
            return await interaction.editReply({
                content: '❌ I need the "Manage Expressions" permission to add emojis.'
            });
        }

        // Get source guild
        const sourceGuild = interaction.client.guilds.cache.get(sourceGuildId);
        if (!sourceGuild) {
            return await interaction.editReply({
                content: '❌ I cannot access the source guild. Make sure the bot is in that server and the guild ID is correct.'
            });
        }

        // Fetch source guild emojis
        await sourceGuild.emojis.fetch();
        let sourceEmojis = [...sourceGuild.emojis.cache.values()];

        // Filter by type if specified
        if (animatedOnly && staticOnly) {
            return await interaction.editReply({
                content: '❌ You cannot specify both animated_only and static_only options.'
            });
        }

        if (animatedOnly) {
            sourceEmojis = sourceEmojis.filter(emoji => emoji.animated);
        } else if (staticOnly) {
            sourceEmojis = sourceEmojis.filter(emoji => !emoji.animated);
        }

        if (sourceEmojis.length === 0) {
            return await interaction.editReply({
                content: '❌ No emojis found in the source guild matching your criteria.'
            });
        }

        // Check current emoji slots
        const currentEmojis = await interaction.guild.emojis.fetch();
        const staticEmojis = currentEmojis.filter(emoji => !emoji.animated).size;
        const animatedEmojis = currentEmojis.filter(emoji => emoji.animated).size;
        
        // Discord emoji limits (can be higher with boosts)
        const maxStatic = getMaxEmojis(interaction.guild.premiumTier, false);
        const maxAnimated = getMaxEmojis(interaction.guild.premiumTier, true);

        // Limit emojis to steal based on available slots
        const availableStatic = maxStatic - staticEmojis;
        const availableAnimated = maxAnimated - animatedEmojis;

        const emojisToSteal = [];
        let staticCount = 0;
        let animatedCount = 0;

        for (const emoji of sourceEmojis) {
            if (emojisToSteal.length >= limit) break;

            if (emoji.animated && animatedCount < availableAnimated) {
                emojisToSteal.push(emoji);
                animatedCount++;
            } else if (!emoji.animated && staticCount < availableStatic) {
                emojisToSteal.push(emoji);
                staticCount++;
            }
        }

        if (emojisToSteal.length === 0) {
            return await interaction.editReply({
                content: '❌ No emoji slots available. Your server has reached the emoji limit.'
            });
        }

        // Start stealing emojis
        const results = {
            success: [],
            failed: [],
            skipped: []
        };

        const progressEmbed = new EmbedBuilder()
            .setColor('#ffff00')
            .setTitle('🔄 Stealing Emojis...')
            .setDescription(`Processing ${emojisToSteal.length} emojis...`)
            .addFields(
                { name: 'Status', value: 'Starting...', inline: true },
                { name: 'Progress', value: `0/${emojisToSteal.length}`, inline: true }
            );

        await interaction.editReply({ embeds: [progressEmbed] });

        for (let i = 0; i < emojisToSteal.length; i++) {
            const emoji = emojisToSteal[i];
            
            try {
                // Check if emoji with same name already exists
                const existingEmoji = interaction.guild.emojis.cache.find(e => e.name === emoji.name);
                if (existingEmoji) {
                    results.skipped.push(`${emoji.name} (already exists)`);
                    continue;
                }

                // Download and add emoji
                const newEmoji = await interaction.guild.emojis.create({
                    attachment: emoji.url,
                    name: emoji.name,
                    reason: `Bulk emoji steal by ${interaction.user.tag} from ${sourceGuild.name}`
                });

                results.success.push(`${newEmoji.animated ? 'a:' : ''}${newEmoji.name}`);
                
                // Update progress every 5 emojis or on last emoji
                if ((i + 1) % 5 === 0 || i === emojisToSteal.length - 1) {
                    progressEmbed.setFields(
                        { name: 'Status', value: 'Processing...', inline: true },
                        { name: 'Progress', value: `${i + 1}/${emojisToSteal.length}`, inline: true },
                        { name: 'Success', value: `${results.success.length}`, inline: true },
                        { name: 'Failed', value: `${results.failed.length}`, inline: true }
                    );
                    await interaction.editReply({ embeds: [progressEmbed] });
                }

                // Rate limiting delay
                await new Promise(resolve => setTimeout(resolve, 1000));
                
            } catch (error) {
                logger.error(`Failed to steal emoji ${emoji.name}:`, error);
                results.failed.push(`${emoji.name} (${error.message.substring(0, 50)})`);
            }
        }

        // Final results
        const finalEmbed = new EmbedBuilder()
            .setColor(results.success.length > 0 ? '#00ff00' : '#ff0000')
            .setTitle('🎭 Emoji Stealing Complete')
            .setDescription(`Attempted to steal ${emojisToSteal.length} emojis from **${sourceGuild.name}**`)
            .addFields(
                { name: `✅ Successfully Added (${results.success.length})`, value: results.success.length > 0 ? results.success.slice(0, 10).join(', ') + (results.success.length > 10 ? '...' : '') : 'None', inline: false }
            );

        if (results.failed.length > 0) {
            finalEmbed.addFields({
                name: `❌ Failed (${results.failed.length})`,
                value: results.failed.slice(0, 5).join('\n') + (results.failed.length > 5 ? '\n...' : ''),
                inline: false
            });
        }

        if (results.skipped.length > 0) {
            finalEmbed.addFields({
                name: `⏭️ Skipped (${results.skipped.length})`,
                value: results.skipped.slice(0, 5).join('\n') + (results.skipped.length > 5 ? '\n...' : ''),
                inline: false
            });
        }

        finalEmbed.addFields(
            { name: 'Source Guild', value: sourceGuild.name, inline: true },
            { name: 'Requested By', value: interaction.user.tag, inline: true }
        );

        await interaction.editReply({ embeds: [finalEmbed] });
        
        logger.info(`${interaction.user.tag} bulk stole ${results.success.length} emojis from ${sourceGuild.name} to ${interaction.guild.name}`);
        
    } catch (error) {
        logger.error('Error in bulk emoji steal:', error);
        await interaction.editReply({
            content: '❌ An error occurred while stealing emojis. Please try again.'
        });
    }
}

function getMaxEmojis(premiumTier, animated = false) {
    // Discord emoji limits based on server boost level
    const limits = {
        0: { static: 50, animated: 50 },    // No boosts
        1: { static: 100, animated: 100 },  // Level 1 (2 boosts)
        2: { static: 150, animated: 150 },  // Level 2 (7 boosts)
        3: { static: 250, animated: 250 }   // Level 3 (14 boosts)
    };
    
    const tierLimits = limits[premiumTier] || limits[0];
    return animated ? tierLimits.animated : tierLimits.static;
}