const { EmbedBuilder } = require('discord.js');

/**
 * Create a success embed with consistent styling
 * @param {string} title - Embed title
 * @param {string} [description] - Optional description
 * @returns {EmbedBuilder}
 */
function successEmbed(title, description) {
    const embed = new EmbedBuilder()
        .setColor('#00ff00')
        .setTitle(title)
        .setTimestamp();
    if (description) embed.setDescription(description);
    return embed;
}

/**
 * Create an error embed with consistent styling
 * @param {string} title - Embed title
 * @param {string} [description] - Optional description
 * @returns {EmbedBuilder}
 */
function errorEmbed(title, description) {
    const embed = new EmbedBuilder()
        .setColor('#ff0000')
        .setTitle(title)
        .setTimestamp();
    if (description) embed.setDescription(description);
    return embed;
}

/**
 * Create an info embed with consistent styling
 * @param {string} title - Embed title
 * @param {string} [description] - Optional description
 * @returns {EmbedBuilder}
 */
function infoEmbed(title, description) {
    const embed = new EmbedBuilder()
        .setColor('#0099ff')
        .setTitle(title)
        .setTimestamp();
    if (description) embed.setDescription(description);
    return embed;
}

/**
 * Create a warning embed with consistent styling
 * @param {string} title - Embed title
 * @param {string} [description] - Optional description
 * @returns {EmbedBuilder}
 */
function warnEmbed(title, description) {
    const embed = new EmbedBuilder()
        .setColor('#ff9900')
        .setTitle(title)
        .setTimestamp();
    if (description) embed.setDescription(description);
    return embed;
}

/**
 * Map of moderation action types to colors
 */
const MOD_ACTION_COLORS = {
    ban: '#ff0000',
    kick: '#ff9900',
    timeout: '#ffff00',
    warn: '#ffaa00',
    unban: '#00ff00',
    clear: '#0099ff',
    guillotine: '#8B0000',
    role_add: '#00ff00',
    role_remove: '#ff9900',
    untimeout: '#00ff00'
};

/**
 * Create a moderation action embed
 * @param {string} action - Action type (ban, kick, timeout, etc.)
 * @param {object} options - Embed options
 * @param {string} options.targetTag - Target user's tag
 * @param {string} options.targetId - Target user's ID
 * @param {string} options.moderatorTag - Moderator's tag
 * @param {string} options.reason - Reason for action
 * @param {string} [options.title] - Custom title override
 * @param {Array} [options.extraFields] - Additional embed fields
 * @returns {EmbedBuilder}
 */
function modActionEmbed(action, { targetTag, targetId, moderatorTag, reason, title, extraFields = [] }) {
    const embed = new EmbedBuilder()
        .setColor(MOD_ACTION_COLORS[action] || '#0099ff')
        .setTitle(title || `User ${action.charAt(0).toUpperCase() + action.slice(1)}${action.endsWith('e') ? 'd' : 'ed'}`)
        .addFields(
            { name: 'User', value: `${targetTag} (${targetId})`, inline: true },
            { name: 'Moderator', value: moderatorTag, inline: true }
        )
        .setTimestamp();

    if (reason) {
        embed.addFields({ name: 'Reason', value: reason, inline: false });
    }

    for (const field of extraFields) {
        embed.addFields(field);
    }

    return embed;
}

module.exports = {
    successEmbed,
    errorEmbed,
    infoEmbed,
    warnEmbed,
    modActionEmbed,
    MOD_ACTION_COLORS
};
