const { SlashCommandBuilder, EmbedBuilder, AttachmentBuilder } = require('discord.js');
const { isStaff } = require('../utils/permissions');
const { getDatabase } = require('../database/init');
const logger = require('../utils/logger');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('stats')
        .setDescription('View server statistics and analytics')
        .addSubcommand(subcommand =>
            subcommand
                .setName('joins')
                .setDescription('View join statistics')
                .addStringOption(option =>
                    option.setName('period')
                        .setDescription('Time period to analyze')
                        .addChoices(
                            { name: 'Last 24 hours', value: '24h' },
                            { name: 'Last 7 days', value: '7d' },
                            { name: 'Last 30 days', value: '30d' },
                            { name: 'Last 90 days', value: '90d' },
                            { name: 'All time', value: 'all' }
                        )
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('leaves')
                .setDescription('View leave statistics')
                .addStringOption(option =>
                    option.setName('period')
                        .setDescription('Time period to analyze')
                        .addChoices(
                            { name: 'Last 24 hours', value: '24h' },
                            { name: 'Last 7 days', value: '7d' },
                            { name: 'Last 30 days', value: '30d' },
                            { name: 'Last 90 days', value: '90d' },
                            { name: 'All time', value: 'all' }
                        )
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('graph')
                .setDescription('View server join/leave stats on a graph')
                .addStringOption(option =>
                    option.setName('period')
                        .setDescription('Time period for the graph')
                        .addChoices(
                            { name: 'Last 7 days', value: '7d' },
                            { name: 'Last 30 days', value: '30d' },
                            { name: 'Last 90 days', value: '90d' }
                        )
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
            case 'joins':
                await handleJoins(interaction);
                break;
            case 'leaves':
                await handleLeaves(interaction);
                break;
            case 'graph':
                await handleGraph(interaction);
                break;
            default:
                await interaction.reply({
                    content: '❌ Invalid subcommand.',
                    ephemeral: true
                });
        }
    }
};

async function handleJoins(interaction) {
    const period = interaction.options.getString('period') || '7d';
    const db = getDatabase();
    
    try {
        await interaction.deferReply();

        const { whereClause, timeRange } = getPeriodFilter(period);
        
        // Get join statistics
        const joinStats = await new Promise((resolve, reject) => {
            db.get(`
                SELECT 
                    COUNT(*) as total_joins,
                    COUNT(CASE WHEN inviter_id IS NOT NULL THEN 1 END) as invited_joins,
                    COUNT(CASE WHEN inviter_id IS NULL THEN 1 END) as direct_joins,
                    COUNT(DISTINCT inviter_id) as unique_inviters
                FROM invite_tracking 
                WHERE guild_id = ? ${whereClause}
            `, [interaction.guild.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        // Get daily breakdown
        const dailyJoins = await new Promise((resolve, reject) => {
            db.all(`
                SELECT 
                    DATE(joined_at) as date,
                    COUNT(*) as joins
                FROM invite_tracking 
                WHERE guild_id = ? ${whereClause}
                GROUP BY DATE(joined_at)
                ORDER BY date DESC
                LIMIT 30
            `, [interaction.guild.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        // Get top inviters for this period
        const topInviters = await new Promise((resolve, reject) => {
            db.all(`
                SELECT 
                    inviter_id,
                    COUNT(*) as invites
                FROM invite_tracking 
                WHERE guild_id = ? AND inviter_id IS NOT NULL ${whereClause}
                GROUP BY inviter_id
                ORDER BY invites DESC
                LIMIT 5
            `, [interaction.guild.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle(`📈 Join Statistics - ${timeRange}`)
            .setDescription(`Member join analytics for ${interaction.guild.name}`)
            .addFields(
                { name: 'Total Joins', value: `${joinStats.total_joins || 0}`, inline: true },
                { name: 'Invited Joins', value: `${joinStats.invited_joins || 0}`, inline: true },
                { name: 'Direct Joins', value: `${joinStats.direct_joins || 0}`, inline: true },
                { name: 'Unique Inviters', value: `${joinStats.unique_inviters || 0}`, inline: true }
            )
            .setTimestamp();

        if (dailyJoins.length > 0) {
            let dailyText = '';
            dailyJoins.slice(0, 10).forEach(day => {
                const date = new Date(day.date).toLocaleDateString();
                dailyText += `${date}: ${day.joins} joins\n`;
            });
            embed.addFields({ name: 'Recent Daily Activity', value: dailyText || 'No data', inline: false });
        }

        if (topInviters.length > 0) {
            let inviterText = '';
            for (const inviter of topInviters) {
                const user = await interaction.client.users.fetch(inviter.inviter_id).catch(() => null);
                const username = user ? user.username : 'Unknown User';
                inviterText += `${username}: ${inviter.invites} invites\n`;
            }
            embed.addFields({ name: 'Top Inviters This Period', value: inviterText, inline: false });
        }

        await interaction.editReply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error generating join statistics:', error);
        await interaction.editReply({
            content: '❌ Failed to generate join statistics.'
        });
    }
}

async function handleLeaves(interaction) {
    const period = interaction.options.getString('period') || '7d';
    const db = getDatabase();
    
    try {
        await interaction.deferReply();

        const { whereClause, timeRange } = getPeriodFilter(period, 'left_at');
        
        // Get leave statistics
        const leaveStats = await new Promise((resolve, reject) => {
            db.get(`
                SELECT 
                    COUNT(*) as total_leaves,
                    COUNT(CASE WHEN inviter_id IS NOT NULL THEN 1 END) as invited_leaves,
                    AVG((julianday(left_at) - julianday(joined_at)) * 24 * 60) as avg_stay_minutes
                FROM invite_tracking 
                WHERE guild_id = ? AND left_at IS NOT NULL ${whereClause}
            `, [interaction.guild.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        // Get daily breakdown
        const dailyLeaves = await new Promise((resolve, reject) => {
            db.all(`
                SELECT 
                    DATE(left_at) as date,
                    COUNT(*) as leaves
                FROM invite_tracking 
                WHERE guild_id = ? AND left_at IS NOT NULL ${whereClause}
                GROUP BY DATE(left_at)
                ORDER BY date DESC
                LIMIT 30
            `, [interaction.guild.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        // Calculate retention rate
        const retentionStats = await new Promise((resolve, reject) => {
            db.get(`
                SELECT 
                    COUNT(*) as total_joined,
                    COUNT(CASE WHEN left_at IS NULL THEN 1 END) as still_here
                FROM invite_tracking 
                WHERE guild_id = ? AND joined_at >= datetime('now', '-30 days')
            `, [interaction.guild.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        const retentionRate = retentionStats.total_joined > 0 
            ? ((retentionStats.still_here / retentionStats.total_joined) * 100).toFixed(1)
            : '0';

        const avgStayTime = leaveStats.avg_stay_minutes 
            ? formatDuration(leaveStats.avg_stay_minutes)
            : 'N/A';

        const embed = new EmbedBuilder()
            .setColor('#ff0000')
            .setTitle(`📉 Leave Statistics - ${timeRange}`)
            .setDescription(`Member leave analytics for ${interaction.guild.name}`)
            .addFields(
                { name: 'Total Leaves', value: `${leaveStats.total_leaves || 0}`, inline: true },
                { name: 'Invited Member Leaves', value: `${leaveStats.invited_leaves || 0}`, inline: true },
                { name: 'Average Stay Time', value: avgStayTime, inline: true },
                { name: '30-Day Retention Rate', value: `${retentionRate}%`, inline: true }
            )
            .setTimestamp();

        if (dailyLeaves.length > 0) {
            let dailyText = '';
            dailyLeaves.slice(0, 10).forEach(day => {
                const date = new Date(day.date).toLocaleDateString();
                dailyText += `${date}: ${day.leaves} leaves\n`;
            });
            embed.addFields({ name: 'Recent Daily Activity', value: dailyText || 'No data', inline: false });
        }

        await interaction.editReply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error generating leave statistics:', error);
        await interaction.editReply({
            content: '❌ Failed to generate leave statistics.'
        });
    }
}

async function handleGraph(interaction) {
    const period = interaction.options.getString('period') || '30d';
    
    try {
        await interaction.deferReply();

        // For now, provide a text-based graph representation
        // In a full implementation, you would generate an actual image chart
        const db = getDatabase();
        const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
        
        const dailyStats = await new Promise((resolve, reject) => {
            db.all(`
                SELECT 
                    DATE(joined_at) as date,
                    COUNT(*) as joins,
                    (SELECT COUNT(*) FROM invite_tracking i2 
                     WHERE i2.guild_id = ? AND DATE(i2.left_at) = DATE(i1.joined_at)) as leaves
                FROM invite_tracking i1
                WHERE guild_id = ? AND joined_at >= datetime('now', '-${days} days')
                GROUP BY DATE(joined_at)
                ORDER BY date ASC
            `, [interaction.guild.id, interaction.guild.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#0099ff')
            .setTitle(`📊 Server Activity Graph - Last ${days} Days`)
            .setDescription(`Join/Leave activity for ${interaction.guild.name}`)
            .setTimestamp();

        if (dailyStats.length > 0) {
            let graphText = '```\nDate       | Joins | Leaves | Net\n';
            graphText += '-----------|-------|--------|----\n';
            
            dailyStats.forEach(day => {
                const date = new Date(day.date).toLocaleDateString('en-US', { month: '2-digit', day: '2-digit' });
                const joins = String(day.joins).padStart(5);
                const leaves = String(day.leaves).padStart(6);
                const net = String(day.joins - day.leaves).padStart(3);
                graphText += `${date}   |${joins} |${leaves} |${net}\n`;
            });
            
            graphText += '```';
            embed.addFields({ name: 'Activity Data', value: graphText, inline: false });

            // Calculate totals
            const totalJoins = dailyStats.reduce((sum, day) => sum + day.joins, 0);
            const totalLeaves = dailyStats.reduce((sum, day) => sum + day.leaves, 0);
            const netGrowth = totalJoins - totalLeaves;

            embed.addFields(
                { name: 'Total Joins', value: `${totalJoins}`, inline: true },
                { name: 'Total Leaves', value: `${totalLeaves}`, inline: true },
                { name: 'Net Growth', value: `${netGrowth > 0 ? '+' : ''}${netGrowth}`, inline: true }
            );
        } else {
            embed.addFields({ name: 'No Data', value: 'No activity data available for the selected period.', inline: false });
        }

        embed.addFields({
            name: 'Note',
            value: 'This is a text-based representation. For visual charts, consider using external analytics tools.',
            inline: false
        });

        await interaction.editReply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error generating activity graph:', error);
        await interaction.editReply({
            content: '❌ Failed to generate activity graph.'
        });
    }
}

function getPeriodFilter(period, dateColumn = 'joined_at') {
    switch (period) {
        case '24h':
            return {
                whereClause: `AND ${dateColumn} >= datetime('now', '-1 day')`,
                timeRange: 'Last 24 Hours'
            };
        case '7d':
            return {
                whereClause: `AND ${dateColumn} >= datetime('now', '-7 days')`,
                timeRange: 'Last 7 Days'
            };
        case '30d':
            return {
                whereClause: `AND ${dateColumn} >= datetime('now', '-30 days')`,
                timeRange: 'Last 30 Days'
            };
        case '90d':
            return {
                whereClause: `AND ${dateColumn} >= datetime('now', '-90 days')`,
                timeRange: 'Last 90 Days'
            };
        case 'all':
        default:
            return {
                whereClause: '',
                timeRange: 'All Time'
            };
    }
}

function formatDuration(minutes) {
    if (minutes < 60) {
        return `${Math.round(minutes)} minutes`;
    } else if (minutes < 1440) {
        return `${Math.round(minutes / 60)} hours`;
    } else {
        return `${Math.round(minutes / 1440)} days`;
    }
}