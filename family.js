const { SlashCommandBuilder, EmbedBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const { getDatabase } = require('../database/init');
const { isStaff } = require('../utils/permissions');
const logger = require('../utils/logger');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('family')
        .setDescription('Marriage and family system commands')
        .addSubcommand(subcommand =>
            subcommand
                .setName('marry')
                .setDescription('Marry someone (they must accept)')
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('User to marry')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('divorce')
                .setDescription('Divorce your current partner'))
        .addSubcommand(subcommand =>
            subcommand
                .setName('adopt')
                .setDescription('Adopt someone as your child (they must accept)')
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('User to adopt')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('makeparent')
                .setDescription('Assign a parent to someone')
                .addUserOption(option =>
                    option.setName('child')
                        .setDescription('User who will become the child')
                        .setRequired(true))
                .addUserOption(option =>
                    option.setName('parent')
                        .setDescription('User who will become the parent')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('relationship')
                .setDescription('See the relationship between two people')
                .addUserOption(option =>
                    option.setName('user1')
                        .setDescription('First user')
                        .setRequired(true))
                .addUserOption(option =>
                    option.setName('user2')
                        .setDescription('Second user')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('partner')
                .setDescription('Shows who you are married to')
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('Check someone else\'s partner')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('children')
                .setDescription('Lists your children')
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('Check someone else\'s children')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('siblings')
                .setDescription('Lists your siblings')
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('Check someone else\'s siblings')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('tree')
                .setDescription('Gets the family tree of a user')
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('User to get family tree for')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('bloodline')
                .setDescription('Gets the entire bloodline of a user')
                .addUserOption(option =>
                    option.setName('user')
                        .setDescription('User to get bloodline for')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('runaway')
                .setDescription('Run away from home and remove your parents')),

    async execute(interaction) {
        const subcommand = interaction.options.getSubcommand();

        switch (subcommand) {
            case 'marry':
                await handleMarry(interaction);
                break;
            case 'divorce':
                await handleDivorce(interaction);
                break;
            case 'adopt':
                await handleAdopt(interaction);
                break;
            case 'makeparent':
                await handleMakeParent(interaction);
                break;
            case 'relationship':
                await handleRelationship(interaction);
                break;
            case 'partner':
                await handlePartner(interaction);
                break;
            case 'children':
                await handleChildren(interaction);
                break;
            case 'siblings':
                await handleSiblings(interaction);
                break;
            case 'tree':
                await handleTree(interaction);
                break;
            case 'bloodline':
                await handleBloodline(interaction);
                break;
            case 'runaway':
                await handleRunaway(interaction);
                break;
            default:
                await interaction.reply({
                    content: '❌ Invalid family command.',
                    ephemeral: true
                });
        }
    }
};

async function handleMarry(interaction) {
    const targetUser = interaction.options.getUser('user');
    const db = getDatabase();
    
    if (targetUser.id === interaction.user.id) {
        return await interaction.reply({
            content: '❌ You cannot marry yourself!',
            ephemeral: true
        });
    }

    if (targetUser.bot) {
        return await interaction.reply({
            content: '❌ You cannot marry a bot!',
            ephemeral: true
        });
    }

    try {
        // Check if either user is already married
        const existingMarriage = await new Promise((resolve, reject) => {
            db.get(`
                SELECT * FROM marriages 
                WHERE guild_id = ? AND (user1_id = ? OR user2_id = ? OR user1_id = ? OR user2_id = ?)
            `, [interaction.guild.id, interaction.user.id, interaction.user.id, targetUser.id, targetUser.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (existingMarriage) {
            const marriedUser = existingMarriage.user1_id === interaction.user.id || existingMarriage.user2_id === interaction.user.id 
                ? 'You are' : `${targetUser.username} is`;
            return await interaction.reply({
                content: `❌ ${marriedUser} already married!`,
                ephemeral: true
            });
        }

        // Create marriage proposal buttons
        const acceptButton = new ButtonBuilder()
            .setCustomId(`marry_accept_${interaction.user.id}_${targetUser.id}`)
            .setLabel('Accept 💍')
            .setStyle(ButtonStyle.Success);

        const declineButton = new ButtonBuilder()
            .setCustomId(`marry_decline_${interaction.user.id}_${targetUser.id}`)
            .setLabel('Decline')
            .setStyle(ButtonStyle.Danger);

        const row = new ActionRowBuilder().addComponents(acceptButton, declineButton);

        const embed = new EmbedBuilder()
            .setColor('#ff69b4')
            .setTitle('💍 Marriage Proposal')
            .setDescription(`${targetUser}, ${interaction.user.username} is proposing to you! Do you accept?`)
            .setThumbnail(interaction.user.displayAvatarURL())
            .setTimestamp();

        await interaction.reply({
            content: `${targetUser}`,
            embeds: [embed],
            components: [row]
        });
    } catch (error) {
        logger.error('Error handling marriage proposal:', error);
        await interaction.reply({
            content: '❌ Failed to send marriage proposal.',
            ephemeral: true
        });
    }
}

async function handleDivorce(interaction) {
    const db = getDatabase();
    
    try {
        // Find current marriage
        const marriage = await new Promise((resolve, reject) => {
            db.get(`
                SELECT * FROM marriages 
                WHERE guild_id = ? AND (user1_id = ? OR user2_id = ?)
            `, [interaction.guild.id, interaction.user.id, interaction.user.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (!marriage) {
            return await interaction.reply({
                content: '❌ You are not currently married!',
                ephemeral: true
            });
        }

        // Get partner
        const partnerId = marriage.user1_id === interaction.user.id ? marriage.user2_id : marriage.user1_id;
        const partner = await interaction.client.users.fetch(partnerId).catch(() => null);

        // Delete marriage
        await new Promise((resolve, reject) => {
            db.run(`
                DELETE FROM marriages 
                WHERE guild_id = ? AND id = ?
            `, [interaction.guild.id, marriage.id], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#ff0000')
            .setTitle('💔 Divorce')
            .setDescription(`${interaction.user.username} and ${partner ? partner.username : 'Unknown User'} are now divorced.`)
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`${interaction.user.tag} divorced ${partner?.tag || partnerId} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error handling divorce:', error);
        await interaction.reply({
            content: '❌ Failed to process divorce.',
            ephemeral: true
        });
    }
}

async function handleAdopt(interaction) {
    const targetUser = interaction.options.getUser('user');
    const db = getDatabase();
    
    if (targetUser.id === interaction.user.id) {
        return await interaction.reply({
            content: '❌ You cannot adopt yourself!',
            ephemeral: true
        });
    }

    if (targetUser.bot) {
        return await interaction.reply({
            content: '❌ You cannot adopt a bot!',
            ephemeral: true
        });
    }

    try {
        // Check if target already has parents
        const existingParent = await new Promise((resolve, reject) => {
            db.get(`
                SELECT * FROM family_relationships 
                WHERE guild_id = ? AND user_id = ? AND relationship_type = 'child'
            `, [interaction.guild.id, targetUser.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (existingParent) {
            return await interaction.reply({
                content: `❌ ${targetUser.username} already has a parent!`,
                ephemeral: true
            });
        }

        // Create adoption buttons
        const acceptButton = new ButtonBuilder()
            .setCustomId(`adopt_accept_${interaction.user.id}_${targetUser.id}`)
            .setLabel('Accept 👶')
            .setStyle(ButtonStyle.Success);

        const declineButton = new ButtonBuilder()
            .setCustomId(`adopt_decline_${interaction.user.id}_${targetUser.id}`)
            .setLabel('Decline')
            .setStyle(ButtonStyle.Danger);

        const row = new ActionRowBuilder().addComponents(acceptButton, declineButton);

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('👶 Adoption Request')
            .setDescription(`${targetUser}, ${interaction.user.username} wants to adopt you as their child! Do you accept?`)
            .setThumbnail(interaction.user.displayAvatarURL())
            .setTimestamp();

        await interaction.reply({
            content: `${targetUser}`,
            embeds: [embed],
            components: [row]
        });
    } catch (error) {
        logger.error('Error handling adoption request:', error);
        await interaction.reply({
            content: '❌ Failed to send adoption request.',
            ephemeral: true
        });
    }
}

async function handleMakeParent(interaction) {
    if (!await isStaff(interaction.member)) {
        return await interaction.reply({
            content: '❌ You need to be a staff member to use this command.',
            ephemeral: true
        });
    }

    const child = interaction.options.getUser('child');
    const parent = interaction.options.getUser('parent');
    const db = getDatabase();
    
    if (child.id === parent.id) {
        return await interaction.reply({
            content: '❌ A user cannot be their own parent!',
            ephemeral: true
        });
    }

    try {
        // Check if child already has parents
        const existingParent = await new Promise((resolve, reject) => {
            db.get(`
                SELECT * FROM family_relationships 
                WHERE guild_id = ? AND user_id = ? AND relationship_type = 'child'
            `, [interaction.guild.id, child.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (existingParent) {
            return await interaction.reply({
                content: `❌ ${child.username} already has a parent!`,
                ephemeral: true
            });
        }

        // Create parent-child relationship
        await new Promise((resolve, reject) => {
            db.run(`
                INSERT INTO family_relationships (guild_id, user_id, related_user_id, relationship_type)
                VALUES (?, ?, ?, 'child')
            `, [interaction.guild.id, child.id, parent.id], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        await new Promise((resolve, reject) => {
            db.run(`
                INSERT INTO family_relationships (guild_id, user_id, related_user_id, relationship_type)
                VALUES (?, ?, ?, 'parent')
            `, [interaction.guild.id, parent.id, child.id], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('👨‍👩‍👧‍👦 New Family Member')
            .setDescription(`${parent.username} is now ${child.username}'s parent!`)
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`${interaction.user.tag} made ${parent.tag} parent of ${child.tag} in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error creating parent relationship:', error);
        await interaction.reply({
            content: '❌ Failed to create parent relationship.',
            ephemeral: true
        });
    }
}

async function handlePartner(interaction) {
    const targetUser = interaction.options.getUser('user') || interaction.user;
    const db = getDatabase();
    
    try {
        const marriage = await new Promise((resolve, reject) => {
            db.get(`
                SELECT * FROM marriages 
                WHERE guild_id = ? AND (user1_id = ? OR user2_id = ?)
            `, [interaction.guild.id, targetUser.id, targetUser.id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });

        if (!marriage) {
            const message = targetUser.id === interaction.user.id 
                ? "You are not currently married."
                : `${targetUser.username} is not currently married.`;
            return await interaction.reply({
                content: message,
                ephemeral: true
            });
        }

        const partnerId = marriage.user1_id === targetUser.id ? marriage.user2_id : marriage.user1_id;
        const partner = await interaction.client.users.fetch(partnerId).catch(() => null);
        const marriedDate = new Date(marriage.married_at);

        const embed = new EmbedBuilder()
            .setColor('#ff69b4')
            .setTitle('💍 Marriage Status')
            .setThumbnail(targetUser.displayAvatarURL())
            .addFields(
                { name: 'User', value: targetUser.username, inline: true },
                { name: 'Partner', value: partner ? partner.username : 'Unknown User', inline: true },
                { name: 'Married Since', value: `<t:${Math.floor(marriedDate.getTime() / 1000)}:D>`, inline: true }
            )
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error getting partner info:', error);
        await interaction.reply({
            content: '❌ Failed to get partner information.',
            ephemeral: true
        });
    }
}

async function handleChildren(interaction) {
    const targetUser = interaction.options.getUser('user') || interaction.user;
    const db = getDatabase();
    
    try {
        const children = await new Promise((resolve, reject) => {
            db.all(`
                SELECT related_user_id FROM family_relationships 
                WHERE guild_id = ? AND user_id = ? AND relationship_type = 'parent'
            `, [interaction.guild.id, targetUser.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        if (children.length === 0) {
            const message = targetUser.id === interaction.user.id 
                ? "You don't have any children."
                : `${targetUser.username} doesn't have any children.`;
            return await interaction.reply({
                content: message,
                ephemeral: true
            });
        }

        const embed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('👶 Children')
            .setThumbnail(targetUser.displayAvatarURL())
            .setDescription(`${targetUser.username}'s children:`)
            .setTimestamp();

        let childrenList = '';
        for (const child of children.slice(0, 10)) {
            const childUser = await interaction.client.users.fetch(child.related_user_id).catch(() => null);
            childrenList += `• ${childUser ? childUser.username : 'Unknown User'}\n`;
        }

        embed.addFields({ name: `Children (${children.length})`, value: childrenList || 'None', inline: false });

        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error getting children:', error);
        await interaction.reply({
            content: '❌ Failed to get children information.',
            ephemeral: true
        });
    }
}

async function handleSiblings(interaction) {
    const targetUser = interaction.options.getUser('user') || interaction.user;
    const db = getDatabase();
    
    try {
        // Get user's parents first
        const parents = await new Promise((resolve, reject) => {
            db.all(`
                SELECT related_user_id FROM family_relationships 
                WHERE guild_id = ? AND user_id = ? AND relationship_type = 'child'
            `, [interaction.guild.id, targetUser.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        if (parents.length === 0) {
            const message = targetUser.id === interaction.user.id 
                ? "You don't have any parents, so no siblings."
                : `${targetUser.username} doesn't have any parents, so no siblings.`;
            return await interaction.reply({
                content: message,
                ephemeral: true
            });
        }

        // Get all children of the same parents (siblings)
        const siblings = await new Promise((resolve, reject) => {
            const parentIds = parents.map(p => p.related_user_id);
            const placeholders = parentIds.map(() => '?').join(',');
            
            db.all(`
                SELECT DISTINCT related_user_id FROM family_relationships 
                WHERE guild_id = ? AND user_id IN (${placeholders}) AND relationship_type = 'parent' AND related_user_id != ?
            `, [interaction.guild.id, ...parentIds, targetUser.id], (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });

        if (siblings.length === 0) {
            const message = targetUser.id === interaction.user.id 
                ? "You don't have any siblings."
                : `${targetUser.username} doesn't have any siblings.`;
            return await interaction.reply({
                content: message,
                ephemeral: true
            });
        }

        const embed = new EmbedBuilder()
            .setColor('#0099ff')
            .setTitle('👫 Siblings')
            .setThumbnail(targetUser.displayAvatarURL())
            .setDescription(`${targetUser.username}'s siblings:`)
            .setTimestamp();

        let siblingsList = '';
        for (const sibling of siblings.slice(0, 10)) {
            const siblingUser = await interaction.client.users.fetch(sibling.related_user_id).catch(() => null);
            siblingsList += `• ${siblingUser ? siblingUser.username : 'Unknown User'}\n`;
        }

        embed.addFields({ name: `Siblings (${siblings.length})`, value: siblingsList || 'None', inline: false });

        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error getting siblings:', error);
        await interaction.reply({
            content: '❌ Failed to get siblings information.',
            ephemeral: true
        });
    }
}

async function handleTree(interaction) {
    const targetUser = interaction.options.getUser('user') || interaction.user;
    
    try {
        await interaction.deferReply();
        
        const familyData = await getFamilyData(targetUser.id, interaction.guild.id);
        
        const embed = new EmbedBuilder()
            .setColor('#8B4513')
            .setTitle('🌳 Family Tree')
            .setThumbnail(targetUser.displayAvatarURL())
            .setDescription(`Family tree for ${targetUser.username}`)
            .setTimestamp();

        // Add parents
        if (familyData.parents.length > 0) {
            const parentNames = await Promise.all(
                familyData.parents.map(async (parentId) => {
                    const user = await interaction.client.users.fetch(parentId).catch(() => null);
                    return user ? user.username : 'Unknown User';
                })
            );
            embed.addFields({ name: '👨‍👩 Parents', value: parentNames.join(', '), inline: false });
        }

        // Add partner
        if (familyData.partner) {
            const partner = await interaction.client.users.fetch(familyData.partner).catch(() => null);
            embed.addFields({ name: '💍 Partner', value: partner ? partner.username : 'Unknown User', inline: false });
        }

        // Add children
        if (familyData.children.length > 0) {
            const childNames = await Promise.all(
                familyData.children.slice(0, 10).map(async (childId) => {
                    const user = await interaction.client.users.fetch(childId).catch(() => null);
                    return user ? user.username : 'Unknown User';
                })
            );
            embed.addFields({ 
                name: `👶 Children (${familyData.children.length})`, 
                value: childNames.join(', '), 
                inline: false 
            });
        }

        // Add siblings
        if (familyData.siblings.length > 0) {
            const siblingNames = await Promise.all(
                familyData.siblings.slice(0, 10).map(async (siblingId) => {
                    const user = await interaction.client.users.fetch(siblingId).catch(() => null);
                    return user ? user.username : 'Unknown User';
                })
            );
            embed.addFields({ 
                name: `👫 Siblings (${familyData.siblings.length})`, 
                value: siblingNames.join(', '), 
                inline: false 
            });
        }

        if (familyData.parents.length === 0 && !familyData.partner && familyData.children.length === 0) {
            embed.addFields({ name: 'Family Status', value: 'No family relationships found', inline: false });
        }

        await interaction.editReply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error getting family tree:', error);
        await interaction.editReply({
            content: '❌ Failed to get family tree.'
        });
    }
}

async function handleRunaway(interaction) {
    const db = getDatabase();
    
    try {
        // Remove all parent relationships
        const result = await new Promise((resolve, reject) => {
            db.run(`
                DELETE FROM family_relationships 
                WHERE guild_id = ? AND user_id = ? AND relationship_type = 'child'
            `, [interaction.guild.id, interaction.user.id], function(err) {
                if (err) reject(err);
                else resolve(this.changes);
            });
        });

        // Also remove the parent's relationship to this user
        await new Promise((resolve, reject) => {
            db.run(`
                DELETE FROM family_relationships 
                WHERE guild_id = ? AND related_user_id = ? AND relationship_type = 'parent'
            `, [interaction.guild.id, interaction.user.id], (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        if (result === 0) {
            return await interaction.reply({
                content: '❌ You don\'t have any parents to run away from!',
                ephemeral: true
            });
        }

        const embed = new EmbedBuilder()
            .setColor('#ff6600')
            .setTitle('🏃 Runaway')
            .setDescription(`${interaction.user.username} has run away from home and is now parentless!`)
            .setTimestamp();

        await interaction.reply({ embeds: [embed] });
        logger.info(`${interaction.user.tag} ran away from their parents in ${interaction.guild.name}`);
    } catch (error) {
        logger.error('Error handling runaway:', error);
        await interaction.reply({
            content: '❌ Failed to run away from home.',
            ephemeral: true
        });
    }
}

async function getFamilyData(userId, guildId) {
    const db = getDatabase();
    
    // Get parents
    const parents = await new Promise((resolve, reject) => {
        db.all(`
            SELECT related_user_id FROM family_relationships 
            WHERE guild_id = ? AND user_id = ? AND relationship_type = 'child'
        `, [guildId, userId], (err, rows) => {
            if (err) reject(err);
            else resolve((rows || []).map(row => row.related_user_id));
        });
    });

    // Get partner
    const marriage = await new Promise((resolve, reject) => {
        db.get(`
            SELECT * FROM marriages 
            WHERE guild_id = ? AND (user1_id = ? OR user2_id = ?)
        `, [guildId, userId, userId], (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });

    const partner = marriage ? (marriage.user1_id === userId ? marriage.user2_id : marriage.user1_id) : null;

    // Get children
    const children = await new Promise((resolve, reject) => {
        db.all(`
            SELECT related_user_id FROM family_relationships 
            WHERE guild_id = ? AND user_id = ? AND relationship_type = 'parent'
        `, [guildId, userId], (err, rows) => {
            if (err) reject(err);
            else resolve((rows || []).map(row => row.related_user_id));
        });
    });

    // Get siblings
    let siblings = [];
    if (parents.length > 0) {
        siblings = await new Promise((resolve, reject) => {
            const placeholders = parents.map(() => '?').join(',');
            db.all(`
                SELECT DISTINCT related_user_id FROM family_relationships 
                WHERE guild_id = ? AND user_id IN (${placeholders}) AND relationship_type = 'parent' AND related_user_id != ?
            `, [guildId, ...parents, userId], (err, rows) => {
                if (err) reject(err);
                else resolve((rows || []).map(row => row.related_user_id));
            });
        });
    }

    return { parents, partner, children, siblings };
}

async function handleRelationship(interaction) {
    const user1 = interaction.options.getUser('user1');
    const user2 = interaction.options.getUser('user2');
    
    if (user1.id === user2.id) {
        return await interaction.reply({
            content: '❌ A user cannot have a relationship with themselves!',
            ephemeral: true
        });
    }

    try {
        await interaction.deferReply();
        
        const relationship = await findRelationship(user1.id, user2.id, interaction.guild.id, interaction.client);
        
        const embed = new EmbedBuilder()
            .setColor('#0099ff')
            .setTitle('🔍 Relationship Status')
            .addFields(
                { name: 'User 1', value: user1.username, inline: true },
                { name: 'User 2', value: user2.username, inline: true },
                { name: 'Relationship', value: relationship, inline: false }
            )
            .setTimestamp();

        await interaction.editReply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error finding relationship:', error);
        await interaction.editReply({
            content: '❌ Failed to find relationship.'
        });
    }
}

async function findRelationship(userId1, userId2, guildId, client) {
    const db = getDatabase();
    
    // Check if married
    const marriage = await new Promise((resolve, reject) => {
        db.get(`
            SELECT * FROM marriages 
            WHERE guild_id = ? AND 
            ((user1_id = ? AND user2_id = ?) OR (user1_id = ? AND user2_id = ?))
        `, [guildId, userId1, userId2, userId2, userId1], (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });

    if (marriage) {
        return '💍 Married';
    }

    // Check parent-child relationship
    const parentChild = await new Promise((resolve, reject) => {
        db.get(`
            SELECT * FROM family_relationships 
            WHERE guild_id = ? AND 
            ((user_id = ? AND related_user_id = ? AND relationship_type = 'parent') OR
             (user_id = ? AND related_user_id = ? AND relationship_type = 'child'))
        `, [guildId, userId1, userId2, userId1, userId2], (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });

    if (parentChild) {
        if (parentChild.user_id === userId1) {
            return parentChild.relationship_type === 'parent' ? '👨‍👧‍👦 Parent and Child' : '👶 Child and Parent';
        } else {
            return parentChild.relationship_type === 'parent' ? '👶 Child and Parent' : '👨‍👧‍👦 Parent and Child';
        }
    }

    // Check if siblings
    const user1Parents = await new Promise((resolve, reject) => {
        db.all(`
            SELECT related_user_id FROM family_relationships 
            WHERE guild_id = ? AND user_id = ? AND relationship_type = 'child'
        `, [guildId, userId1], (err, rows) => {
            if (err) reject(err);
            else resolve((rows || []).map(row => row.related_user_id));
        });
    });

    const user2Parents = await new Promise((resolve, reject) => {
        db.all(`
            SELECT related_user_id FROM family_relationships 
            WHERE guild_id = ? AND user_id = ? AND relationship_type = 'child'
        `, [guildId, userId2], (err, rows) => {
            if (err) reject(err);
            else resolve((rows || []).map(row => row.related_user_id));
        });
    });

    // Check if they share any parents (siblings)
    const sharedParents = user1Parents.filter(parent => user2Parents.includes(parent));
    if (sharedParents.length > 0) {
        return '👫 Siblings';
    }

    return '❓ No family relationship found';
}

async function handleBloodline(interaction) {
    const targetUser = interaction.options.getUser('user') || interaction.user;
    
    try {
        await interaction.deferReply();
        
        const bloodline = await getBloodline(targetUser.id, interaction.guild.id, interaction.client);
        
        const embed = new EmbedBuilder()
            .setColor('#8B0000')
            .setTitle('🩸 Bloodline')
            .setThumbnail(targetUser.displayAvatarURL())
            .setDescription(`Complete bloodline for ${targetUser.username}`)
            .setTimestamp();

        // Add generations
        bloodline.forEach((generation, index) => {
            if (generation.length > 0) {
                const generationNames = ['Great-Great-Grandparents', 'Great-Grandparents', 'Grandparents', 'Parents', 'Current', 'Children', 'Grandchildren', 'Great-Grandchildren'];
                const generationName = generationNames[index] || `Generation ${index - 4}`;
                embed.addFields({
                    name: generationName,
                    value: generation.join(', '),
                    inline: false
                });
            }
        });

        if (bloodline.every(gen => gen.length === 0)) {
            embed.addFields({ name: 'Bloodline Status', value: 'No bloodline relationships found', inline: false });
        }

        await interaction.editReply({ embeds: [embed] });
    } catch (error) {
        logger.error('Error getting bloodline:', error);
        await interaction.editReply({
            content: '❌ Failed to get bloodline.'
        });
    }
}

async function getBloodline(userId, guildId, client, visited = new Set(), generation = 4) {
    if (visited.has(userId) || generation < 0 || generation > 8) {
        return Array(9).fill().map(() => []);
    }
    
    visited.add(userId);
    const bloodline = Array(9).fill().map(() => []);
    
    // Add current user
    const currentUser = await client.users.fetch(userId).catch(() => null);
    if (currentUser) {
        bloodline[generation].push(currentUser.username);
    }
    
    // Get family data
    const familyData = await getFamilyData(userId, guildId);
    
    // Get parents' bloodlines
    for (const parentId of familyData.parents) {
        if (!visited.has(parentId)) {
            const parentBloodline = await getBloodline(parentId, guildId, client, new Set(visited), generation - 1);
            for (let i = 0; i < bloodline.length; i++) {
                bloodline[i].push(...parentBloodline[i]);
            }
        }
    }
    
    // Get children's bloodlines
    for (const childId of familyData.children) {
        if (!visited.has(childId)) {
            const childBloodline = await getBloodline(childId, guildId, client, new Set(visited), generation + 1);
            for (let i = 0; i < bloodline.length; i++) {
                bloodline[i].push(...childBloodline[i]);
            }
        }
    }
    
    return bloodline;
}