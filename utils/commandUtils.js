const { isStaff } = require('../permissions');
const logger = require('./logger');

/**
 * Check if the bot has required permissions in a channel
 * @param {TextChannel} channel - The channel to check
 * @param {Guild} guild - The guild
 * @param {string[]} [requiredPerms] - Required permissions
 * @returns {boolean}
 */
function hasBotChannelPerms(channel, guild, requiredPerms = ['SendMessages', 'ViewChannel', 'EmbedLinks']) {
    const permissions = channel.permissionsFor(guild.members.me);
    return permissions.has(requiredPerms);
}

/**
 * Send an ephemeral error reply to an interaction
 * @param {CommandInteraction} interaction - The interaction to reply to
 * @param {string} message - Error message
 */
async function replyError(interaction, message) {
    const payload = { content: message, ephemeral: true };
    if (interaction.replied || interaction.deferred) {
        await interaction.followUp(payload);
    } else {
        await interaction.reply(payload);
    }
}

/**
 * Check staff permission and send denial if not authorized.
 * Returns true if the user IS staff (i.e. authorized), false otherwise.
 * @param {CommandInteraction} interaction - The interaction
 * @param {string} [permission] - Specific permission to check
 * @param {string} [denyMessage] - Custom denial message
 * @returns {Promise<boolean>} - true if authorized
 */
async function requireStaff(interaction, permission = null, denyMessage = null) {
    const authorized = await isStaff(interaction.member, permission);
    if (!authorized) {
        await replyError(
            interaction,
            denyMessage || '❌ You do not have permission to use this command.'
        );
    }
    return authorized;
}

/**
 * Check if target member's highest role is below the executor's.
 * Sends an error reply and returns false if hierarchy check fails.
 * @param {CommandInteraction} interaction - The interaction
 * @param {GuildMember} targetMember - Target member
 * @param {string} action - Action name for error message (e.g., "ban", "kick")
 * @returns {boolean} - true if executor outranks target
 */
async function checkRoleHierarchy(interaction, targetMember, action) {
    if (targetMember.roles.highest.position >= interaction.member.roles.highest.position) {
        await replyError(
            interaction,
            `❌ You cannot ${action} a user with equal or higher roles.`
        );
        return false;
    }
    return true;
}

/**
 * Wrap a command handler with standard error handling
 * @param {string} commandName - Name of the command (for logging)
 * @param {Function} handler - Async handler function (interaction) => Promise<void>
 * @returns {Function} - Wrapped handler
 */
function withErrorHandling(commandName, handler) {
    return async (interaction) => {
        try {
            await handler(interaction);
        } catch (error) {
            logger.error(`Error in ${commandName} command:`, error);
            await replyError(
                interaction,
                `❌ An error occurred while executing the ${commandName} command.`
            );
        }
    };
}

/**
 * Truncate text to a max length, adding ellipsis if needed
 * @param {string} text - The text to truncate
 * @param {number} maxLength - Maximum length (default 1024 for embed fields)
 * @returns {string}
 */
function truncateText(text, maxLength = 1024) {
    if (!text || text.length <= maxLength) return text;
    return text.substring(0, maxLength - 3) + '...';
}

module.exports = {
    hasBotChannelPerms,
    replyError,
    requireStaff,
    checkRoleHierarchy,
    withErrorHandling,
    truncateText
};
