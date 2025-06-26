const { SlashCommandBuilder, EmbedBuilder, ChannelType } = require('discord.js');
const { isStaff } = require('../utils/permissions');
const { getDatabase } = require('../database/init');
const { updateServerConfig, getServerConfig } = require('../utils/database');
const logger = require('../utils/logger');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('birthday')
        .setDescription('Birthday system commands')
        .addSubcommand(subcommand =>
            subcommand
                .setName('check')
                .setDescription('Check your birthday or another user\'s birthday')
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('User to check birthday for')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('set')
                .setDescription('Set your birthday')
                .addStringOption(option =>
                    option.setName('date')
                        .setDescription('Your birthday (MM/DD/YYYY or MM/DD)')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('unset')
                .setDescription('Remove your birthday'))
        .addSubcommand(subcommand =>
            subcommand
                .setName('next')
                .setDescription('See upcoming birthdays within 1 week'))
        .addSubcommand(subcommand =>
            subcommand
                .setName('channel')
                .setDescription('Set the birthday announcement channel (Staff only)')
                .addChannelOption(option =>
                    option.setName('channel')
                        .setDescription('Channel for birthday announcements')
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('message')
                .setDescription('Set the birthday message template (Staff only)')
                .addStringOption(option =>
                    option.setName('message')
                        .setDescription('Birthday message ({user} will be replaced with user mention)')
                        .setRequired(false))),

    async execute(interaction) {
        const subcommand = interaction.options.getSubcommand();

        // Check if staff commands
        if (['channel', 'message'].includes(subcommand)) {
            if (!await isStaff(interaction.member)) {
                return await interaction.reply({
                    content: '❌ You need to be a staff member to use this command.',
                    ephemeral: true
                });
            }
        }

        switch (subcommand) {
            case 'check':
                await handleCheck(interaction);
                break;
            case 'set':
                await handleSet(interaction);
                break;
            case 'unset':
                await handleUnset(interaction);
                break;
            case 'next':
                await handleNext(interaction);
                break;
            case 'channel':
                await handleChannel(interaction);
                break;
            case 'message':
                await handleMessage(interaction);
                break;
            default:
                await interaction.reply({
                    content: '❌ Invalid birthday command.',
                    ephemeral: true
                });
        }
    }
};

async function handleCheck(interaction) {
    const targetUser = interaction.options.getUser('user') || interaction.user;
    const db = getDatabase();
    
    try {
        const birthday = await new Promise((resolve, reject) => {
            db.get(`
                SELECT * FROM birthdays 
                WHERE guild_id = ? AND user_id = ?
            `, [interaction.guild.id, targetUser.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (!birthday) {
            const message = targetUser.id === interaction.user.id 
                ? "You haven't set your birthday yet. Use `/birthday set` to set it!"
                : `${targetUser.username} hasn't set their birthday yet.`;
            return await interaction.reply({
                content: message,
                ephemeral: true
            });
        }

        const birthdayDate = new Date(birthday.birthday_date);
        const today = new Date();
        const thisYear = today.getFullYear();
        
        // Calculate next birthday
        const nextBirthday = new Date(thisYear, birthdayDate.getMonth(), birthdayDate.getDate());
        if (nextBirthday < today) {
            nextBirthday.setFullYear(thisYear + 1);
        }
        
        // Calculate days until birthday
        const daysUntil = Math.ceil((nextBirthday - today) / (1000 * 60 * 60 * 24));
        
        // Calculate age if birth year is provided
        let ageText = '';
        if (birthday.birthday_year) {
            const age = thisYear - birthday.birthday_year;
            const nextAge = nextBirthday.getFullYear() - birthday.birthday_year;
            ageText = daysUntil === 0 ? ` (turning ${age})` : ` (turning ${nextAge})`;
        }

        const embed = new EmbedBuilder()
            .setColor('#ff69b4')
            .setTitle(`🎂 ${targetUser.username}'s Birthday`)
            .setThumbnail(targetUser.displayAvatarURL())
            .addFields(
                { 
                    name: 'Birthday', 
                    value: birthdayDate.toLocaleDateString('en-US', { 
                        month: 'long', 
                        day: 'numeric',
                        year: birthday.birthday_year ? 'numeric' : undefined
                    }),
                    inline: true 
                },
                { 
                    name: 'Next Birthday', 
                    value: daysUntil === 0 ? `🎉 Today!${ageText}` : `${daysUntil} days${ageText}`,
                    inline: true 
                }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error checking birthday:', error);
        await interaction.reply({
            content: '❌ Failed to check birthday.',
            ephemeral: true
        });
    }
}

async function handleSet(interaction) {
    const dateString = interaction.options.getString('date');
    const db = getDatabase();
    
    try {
        // Parse the date
        let birthdayDate, birthdayYear = null;
        
        // Try parsing MM/DD/YYYY format first
        const fullDateMatch = dateString.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (fullDateMatch) {
            const month = parseInt(fullDateMatch[1]) - 1; // JavaScript months are 0-indexed
            const day = parseInt(fullDateMatch[2]);
            birthdayYear = parseInt(fullDateMatch[3]);
            birthdayDate = new Date(birthdayYear, month, day);
        } else {
            // Try parsing MM/DD format
            const shortDateMatch = dateString.match(/^(\d{1,2})\/(\d{1,2})$/);
            if (shortDateMatch) {
                const month = parseInt(shortDateMatch[1]) - 1;
                const day = parseInt(shortDateMatch[2]);
                birthdayDate = new Date(2000, month, day); // Use 2000 as default year for validation
            } else {
                return await interaction.reply({
                    content: '❌ Invalid date format. Please use MM/DD or MM/DD/YYYY (e.g., 03/15 or 03/15/1995).',
                    ephemeral: true
                });
            }
        }

        // Validate the date
        if (isNaN(birthdayDate.getTime()) || birthdayDate.getMonth() !== (parseInt(dateString.split('/')[0]) - 1)) {
            return await interaction.reply({
                content: '❌ Invalid date. Please enter a valid date.',
                ephemeral: true
            });
        }

        // Check if year is reasonable
        if (birthdayYear && (birthdayYear < 1900 || birthdayYear > new Date().getFullYear())) {
            return await interaction.reply({
                content: '❌ Invalid birth year. Please enter a year between 1900 and the current year.',
                ephemeral: true
            });
        }

        // Store the birthday
        await new Promise((resolve, reject) => {
            db.run(`
                INSERT OR REPLACE INTO birthdays (guild_id, user_id, birthday_date, birthday_year, updated_at)
                VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
            `, [
                interaction.guild.id, 
                interaction.user.id, 
                birthdayDate.toISOString(),
                birthdayYear
            ], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('🎂 Birthday Set!')
            .setDescription(`Your birthday has been set to ${birthdayDate.toLocaleDateString('en-US', { 
                month: 'long', 
                day: 'numeric',
                year: birthdayYear ? 'numeric' : undefined
            })}`)
            .setFooter({ text: 'You can change it anytime using /birthday set' })
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`${interaction.user.tag} set their birthday in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error setting birthday:', error);
        await interaction.reply({
            content: '❌ Failed to set birthday. Please try again.',
            ephemeral: true
        });
    }
}

async function handleUnset(interaction) {
    const db = getDatabase();
    
    try {
        const result = await new Promise((resolve, reject) => {
            db.run(`
                DELETE FROM birthdays 
                WHERE guild_id = ? AND user_id = ?
            `, [interaction.guild.id, interaction.user.id], function(err) {
                if (err) reject(err);
                else resolve(this.changes);
            });
        });

        if (result === 0) {
            return await interaction.reply({
                content: '❌ You don\'t have a birthday set.',
                ephemeral: true
            });
        }

        await interaction.reply({
            content: '✅ Your birthday has been removed.'
        });
        logger.info(`${interaction.user.tag} removed their birthday in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error removing birthday:', error);
        await interaction.reply({
            content: '❌ Failed to remove birthday.',
            ephemeral: true
        });
    }
}

async function handleNext(interaction) {
    const db = getDatabase();
    
    try {
        const birthdays = await new Promise((resolve, reject) => {
            db.all(`
                SELECT * FROM birthdays 
                WHERE guild_id = ?
                ORDER BY birthday_date ASC
            `, [interaction.guild.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        if (birthdays.length === 0) {
            return await interaction.reply({
                content: '📭 No birthdays have been set in this server yet.',
                ephemeral: true
            });
        }

        const today = new Date();
        const oneWeekFromNow = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
        const upcomingBirthdays = [];

        for (const birthday of birthdays) {
            const birthdayDate = new Date(birthday.birthday_date);
            const thisYear = today.getFullYear();
            
            // Check this year's birthday
            let nextBirthday = new Date(thisYear, birthdayDate.getMonth(), birthdayDate.getDate());
            if (nextBirthday < today) {
                nextBirthday.setFullYear(thisYear + 1);
            }
            
            // If within a week, add to upcoming
            if (nextBirthday <= oneWeekFromNow) {
                const daysUntil = Math.ceil((nextBirthday - today) / (1000 * 60 * 60 * 24));
                upcomingBirthdays.push({
                    userId: birthday.user_id,
                    date: birthdayDate,
                    daysUntil: daysUntil,
                    birthdayYear: birthday.birthday_year
                });
            }
        }

        if (upcomingBirthdays.length === 0) {
            return await interaction.reply({
                content: '📅 No birthdays coming up in the next week.',
                ephemeral: true
            });
        }

        // Sort by days until birthday
        upcomingBirthdays.sort((a, b) => a.daysUntil - b.daysUntil);

        const embed = new EmbedBuilder()
            .setColor('#ff69b4')
            .setTitle('🎂 Upcoming Birthdays')
            .setDescription('Birthdays in the next 7 days')
            .setTimestamp();

        for (const upcoming of upcomingBirthdays.slice(0, 10)) {
            const user = await interaction.client.users.fetch(upcoming.userId).catch(() => null);
            const username = user ? user.username : 'Unknown User';
            
            const dateStr = upcoming.date.toLocaleDateString('en-US', { 
                month: 'long', 
                day: 'numeric' 
            });
            
            let ageStr = '';
            if (upcoming.birthdayYear) {
                const age = new Date().getFullYear() - upcoming.birthdayYear + (upcoming.daysUntil === 0 ? 0 : 1);
                ageStr = ` (turning ${age})`;
            }
            
            const timeStr = upcoming.daysUntil === 0 ? 'Today! 🎉' : 
                            upcoming.daysUntil === 1 ? 'Tomorrow' : 
                            `${upcoming.daysUntil} days`;
            
            embed.addFields({
                name: `${username}${ageStr}`,
                value: `${dateStr} - ${timeStr}`,
                inline: false
            });
        }

        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error getting upcoming birthdays:', error);
        await interaction.reply({
            content: '❌ Failed to get upcoming birthdays.',
            ephemeral: true
        });
    }
}

async function handleChannel(interaction) {
    const channel = interaction.options.getChannel('channel');
    
    try {
        if (channel) {
            // Set birthday channel
            const permissions = channel.permissionsFor(interaction.guild.members.me);
            if (!permissions.has(['SendMessages', 'ViewChannel', 'EmbedLinks'])) {
                return await interaction.reply({
                    content: `❌ I don't have the necessary permissions in ${channel}. I need Send Messages, View Channel, and Embed Links permissions.`,
                    ephemeral: true
                });
            }

            const success = await updateServerConfig(interaction.guild.id, {
                birthday_channel_id: channel.id
            });

            if (!success) {
                return await interaction.reply({
                    content: '❌ Failed to set birthday channel.',
                    ephemeral: true
                });
            }

            await interaction.reply({
                content: `✅ Birthday announcements will now be sent to ${channel}.`
            });
        } else {
            // Remove birthday channel
            const success = await updateServerConfig(interaction.guild.id, {
                birthday_channel_id: null
            });

            if (!success) {
                return await interaction.reply({
                    content: '❌ Failed to remove birthday channel.',
                    ephemeral: true
                });
            }

            await interaction.reply({
                content: '✅ Birthday channel has been removed. Birthday announcements are now disabled.'
            });
        }
    } catch (error) {
        logger.error('Error setting birthday channel:', error);
        await interaction.reply({
            content: '❌ Failed to configure birthday channel.',
            ephemeral: true
        });
    }
}

async function handleMessage(interaction) {
    const message = interaction.options.getString('message');
    
    try {
        if (message) {
            // Set birthday message
            const success = await updateServerConfig(interaction.guild.id, {
                birthday_message: message
            });

            if (!success) {
                return await interaction.reply({
                    content: '❌ Failed to set birthday message.',
                    ephemeral: true
                });
            }

            const embed = new EmbedBuilder()
                .setColor('#00ff00')
                .setTitle('✅ Birthday Message Set')
                .setDescription('New birthday message template:')
                .addFields({ name: 'Template', value: message, inline: false })
                .setFooter({ text: 'Use {user} to mention the birthday person' });

            await interaction.reply({ embeds: [embed] });
        } else {
            // Show current message or reset to default
            const config = await getServerConfig(interaction.guild.id);
            const currentMessage = config?.birthday_message || '🎉 Happy Birthday {user}! 🎂';

            const embed = new EmbedBuilder()
                .setColor('#0099ff')
                .setTitle('🎂 Current Birthday Message')
                .addFields({ name: 'Template', value: currentMessage, inline: false })
                .setFooter({ text: 'Use {user} to mention the birthday person' });

            await interaction.reply({ embeds: [embed] });
        }
    } catch (error) {
        logger.error('Error setting birthday message:', error);
        await interaction.reply({
            content: '❌ Failed to configure birthday message.',
            ephemeral: true
        });
    }
}