import { Client, GatewayIntentBits } from "discord.js";
import { logger } from "./utils/logger";
import { loadCommands } from "./commands";
import { setupEvents } from "./events";

export async function createBot() {
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildModeration,
    ],
  });

  // Load commands and events
  await loadCommands(client);
  setupEvents(client);

  return client;
}
