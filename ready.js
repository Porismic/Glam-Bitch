const { Events, ActivityType } = require('discord.js');
const { REST, Routes } = require('discord.js');
const fs = require('fs');
const path = require('path');
const logger = require('../utils/logger');

module.exports = {
    name: Events.ClientReady,
    once: true,
    async execute(client) {
        try {
            logger.info(`Bot is ready! Logged in as ${client.user.tag}`);
            
            // Set bot status
            client.user.setActivity('Managing the server', { type: ActivityType.Watching });
            
            // Register slash commands
            await registerSlashCommands(client);
            
            // Initialize invite cache for tracking
            await initializeInviteCache(client);
            
            logger.info('Bot initialization completed successfully');
        } catch (error) {
            logger.error('Error during bot ready event:', error);
        }
    }
};

async function registerSlashCommands(client) {
    try {
        const commands = [];
        const commandsPath = path.join(__dirname, '..', 'commands');
        const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));

        for (const file of commandFiles) {
            const filePath = path.join(commandsPath, file);
            const command = require(filePath);
            if ('data' in command && 'execute' in command) {
                commands.push(command.data.toJSON());
            }
        }

        const rest = new REST().setToken(client.config.token);

        logger.info(`Started refreshing ${commands.length} application (/) commands.`);

        // Register commands globally or for specific guild
        const data = await rest.put(
            Routes.applicationGuildCommands(client.user.id, client.config.serverId),
            { body: commands }
        );

        logger.info(`Successfully reloaded ${data.length} application (/) commands for guild ${client.config.serverId}.`);
    } catch (error) {
        logger.error('Error registering slash commands:', error);
    }
}

async function initializeInviteCache(client) {
    try {
        const guild = client.guilds.cache.get(client.config.serverId);
        if (!guild) {
            logger.warn(`Bot is not in the configured server: ${client.config.serverId}`);
            return;
        }

        // Cache current invites
        const invites = await guild.invites.fetch();
        client.inviteCache = new Map();
        
        invites.forEach(invite => {
            client.inviteCache.set(invite.code, {
                uses: invite.uses,
                inviterId: invite.inviterId,
                maxUses: invite.maxUses,
                createdAt: invite.createdAt
            });
        });

        logger.info(`Cached ${invites.size} invites for invite tracking`);
    } catch (error) {
        logger.error('Error initializing invite cache:', error);
        client.inviteCache = new Map(); // Initialize empty cache
    }
}
