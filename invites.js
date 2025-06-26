const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { isStaff } = require('../utils/permissions');
const { getDatabase } = require('../database/init');
const logger = require('../utils/logger');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('invites')
        .setDescription('View invite leaderboard and statistics')
        .addSubcommand(subcommand =>
            subcommand
                .setName('leaderboard')
                .setDescription('Show top 100 inviters')
                .addIntegerOption(option =>
                    option.setName('limit')
                        .setDescription('Number of users to show (max 100)')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('user')
                .setDescription('Check invite stats for a specific user')
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('User to check invite stats for')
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
            case 'leaderboard':
                await handleLeaderboard(interaction);
                break;
            case 'user':
                await handleUser(interaction);
                break;
            default:
                await interaction.reply({
                    content: '❌ Invalid subcommand.',
                    ephemeral: true
                });
        }
    }
};

async function handleLeaderboard(interaction) {
    const limit = Math.min(interaction.options.getInteger('limit') || 20, 100);
    const db = getDatabase();
    
    try {
        await interaction.deferReply();

        const inviteStats = await new Promise((resolve, reject) => {
            db.all(`
                SELECT 
                    user_id,
                    COUNT(CASE WHEN left_at IS NULL THEN 1 END) as current_invites,
                    COUNT(*) as total_invites,
                    COUNT(CASE WHEN left_at IS NOT NULL THEN 1 END) as left_invites
                FROM invite_tracking 
                WHERE guild_id = ? AND inviter_id IS NOT NULL
                GROUP BY user_id 
                ORDER BY current_invites DESC, total_invites DESC
                LIMIT ?
            `, [interaction.guild.id, limit], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        if (inviteStats.length === 0) {
            return await interaction.editReply({
                content: '📭 No invite data found for this server.'
            });
        }

        const embed = new EmbedBuilder()
            .setColor('#0099ff')
            .setTitle('🏆 Invite Leaderboard')
            .setDescription(`Top ${inviteStats.length} inviters in ${interaction.guild.name}`)
            .setTimestamp();

        let leaderboardText = '';
        
        for (let i = 0; i < Math.min(inviteStats.length, 10); i++) {
            const stat = inviteStats[i];
            const user = await interaction.client.users.fetch(stat.user_id).catch(() => null);
            const username = user ? user.username : `Unknown User (${stat.user_id})`;
            
            const medals = ['🥇', '🥈', '🥉'];
            const medal = i < 3 ? medals[i] : `${i + 1}.`;
            
            leaderboardText += `${medal} **${username}** - ${stat.current_invites} active (${stat.total_invites} total, ${stat.left_invites} left)\n`;
        }

        embed.addFields({ name: 'Rankings', value: leaderboardText, inline: false });

        if (inviteStats.length > 10) {
            let additionalText = '';
            for (let i = 10; i < Math.min(inviteStats.length, 20); i++) {
                const stat = inviteStats[i];
                const user = await interaction.client.users.fetch(stat.user_id).catch(() => null);
                const username = user ? user.username : `Unknown User`;
                additionalText += `${i + 1}. ${username} - ${stat.current_invites} (${stat.total_invites})\n`;
            }
            if (additionalText) {
                embed.addFields({ name: 'More Rankings', value: additionalText, inline: false });
            }
        }

        // Add server statistics
        const totalStats = await new Promise((resolve, reject) => {
            db.get(`
                SELECT 
                    COUNT(*) as total_joins,
                    COUNT(CASE WHEN left_at IS NULL THEN 1 END) as current_members,
                    COUNT(CASE WHEN inviter_id IS NOT NULL THEN 1 END) as invited_joins
                FROM invite_tracking 
                WHERE guild_id = ?
            `, [interaction.guild.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (totalStats) {
            embed.addFields({
                name: 'Server Statistics',
                value: `**Total Joins:** ${totalStats.total_joins}\n**Current Members:** ${totalStats.current_members}\n**Invited Joins:** ${totalStats.invited_joins}`,
                inline: true
            });
        }

        await interaction.editReply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error generating invite leaderboard:', error);
        await interaction.editReply({
            content: '❌ Failed to generate invite leaderboard.'
        });
    }
}

async function handleUser(interaction) {
    const user = interaction.options.getUser('user') || interaction.user;
    const db = getDatabase();
    
    try {
        await interaction.deferReply();

        // Get user's invite statistics
        const userStats = await new Promise((resolve, reject) => {
            db.get(`
                SELECT 
                    COUNT(CASE WHEN left_at IS NULL THEN 1 END) as current_invites,
                    COUNT(*) as total_invites,
                    COUNT(CASE WHEN left_at IS NOT NULL THEN 1 END) as left_invites
                FROM invite_tracking 
                WHERE guild_id = ? AND inviter_id = ?
            `, [interaction.guild.id, user.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        // Get user's recent invites
        const recentInvites = await new Promise((resolve, reject) => {
            db.all(`
                SELECT user_id, joined_at, left_at, invite_code
                FROM invite_tracking 
                WHERE guild_id = ? AND inviter_id = ?
                ORDER BY joined_at DESC
                LIMIT 10
            `, [interaction.guild.id, user.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        // Get user's rank
        const rank = await new Promise((resolve, reject) => {
            db.get(`
                SELECT COUNT(*) + 1 as rank
                FROM (
                    SELECT inviter_id, COUNT(CASE WHEN left_at IS NULL THEN 1 END) as current_invites
                    FROM invite_tracking 
                    WHERE guild_id = ? AND inviter_id IS NOT NULL
                    GROUP BY inviter_id
                    HAVING current_invites > (
                        SELECT COUNT(CASE WHEN left_at IS NULL THEN 1 END)
                        FROM invite_tracking 
                        WHERE guild_id = ? AND inviter_id = ?
                    )
                )
            `, [interaction.guild.id, interaction.guild.id, user.id], (err, row) => {
                if (err) reject(err);
                else resolve(row?.rank || 1);
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#0099ff')
            .setTitle(`📊 Invite Statistics - ${user.username}`)
            .setThumbnail(user.displayAvatarURL())
            .addFields(
                { name: 'Current Invites', value: `${userStats.current_invites || 0}`, inline: true },
                { name: 'Total Invites', value: `${userStats.total_invites || 0}`, inline: true },
                { name: 'Left Members', value: `${userStats.left_invites || 0}`, inline: true },
                { name: 'Leaderboard Rank', value: `#${rank}`, inline: true }
            )
            .setTimestamp();

        if (recentInvites.length > 0) {
            let recentText = '';
            for (let i = 0; i < Math.min(recentInvites.length, 5); i++) {
                const invite = recentInvites[i];
                const invitedUser = await interaction.client.users.fetch(invite.user_id).catch(() => null);
                const username = invitedUser ? invitedUser.username : 'Unknown User';
                const status = invite.left_at ? '❌ Left' : '✅ Active';
                const joinedDate = new Date(invite.joined_at).toLocaleDateString();
                recentText += `${username} - ${status} (${joinedDate})\n`;
            }
            embed.addFields({ name: 'Recent Invites', value: recentText, inline: false });
        }

        await interaction.editReply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error getting user invite stats:', error);
        await interaction.editReply({
            content: '❌ Failed to get invite statistics.'
        });
    }
}