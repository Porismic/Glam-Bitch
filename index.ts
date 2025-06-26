import { Client, Collection, REST, Routes } from "discord.js";
import { SlashCommand, ExtendedClient } from "../types";
import { logger } from "../utils/logger";

// Import command modules
import { basicCommands } from "./basic";
import { moderationCommands } from "./moderation";
import { funCommands } from "./fun";
import { utilityCommands } from "./utility";
import { giveawayCommands } from "./giveaway";
import { levelCommands } from "./levels";
import { messageCommands } from "./messages";
import { configCommands } from "./config";

export async function loadCommands(client: Client): Promise<void> {
  const extendedClient = client as ExtendedClient;
  extendedClient.commands = new Collection();

  // Combine all commands
  const allCommands: SlashCommand[] = [
    ...basicCommands,
    ...moderationCommands,
    ...funCommands,
    ...utilityCommands,
    ...giveawayCommands,
    ...levelCommands,
    ...messageCommands,
    ...configCommands,
  ];

  // Add commands to client collection
  for (const command of allCommands) {
    extendedClient.commands.set(command.data.name, command);
  }

  // Register slash commands with Discord
  await registerSlashCommands(allCommands);
  
  logger.success(`Loaded ${allCommands.length} commands`);
}

async function registerSlashCommands(commands: SlashCommand[]): Promise<void> {
  const token = process.env.DISCORD_TOKEN;
  const clientId = process.env.DISCORD_CLIENT_ID;

  if (!token || !clientId) {
    logger.error("DISCORD_TOKEN and DISCORD_CLIENT_ID environment variables are required");
    return;
  }

  const rest = new REST().setToken(token);

  try {
    logger.info("Started refreshing application (/) commands.");

    const commandData = commands.map(command => command.data.toJSON());

    await rest.put(
      Routes.applicationCommands(clientId),
      { body: commandData }
    );

    logger.success("Successfully reloaded application (/) commands.");
  } catch (error) {
    logger.error("Error registering slash commands:", error);
  }
}
