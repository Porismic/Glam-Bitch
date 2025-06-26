# Discord Bot - Replit Configuration

## Overview

This is a comprehensive Discord bot built with Discord.js v14 and SQLite, designed to provide moderation, utility, leveling, and engagement features for Discord servers. The bot uses a modern TypeScript/JavaScript hybrid architecture with slash commands and includes advanced features like giveaways, autoresponders, invite tracking, and user leveling systems.

## System Architecture

### Frontend Architecture
- **Discord.js v14**: Primary library for Discord API interactions
- **Slash Commands**: Modern Discord interaction system using ApplicationCommandManager
- **Component Interactions**: Button and select menu interactions for enhanced UX
- **Embeds**: Rich message formatting for improved visual presentation

### Backend Architecture
- **Node.js Runtime**: JavaScript runtime environment
- **Event-Driven Architecture**: Discord.js event system for handling various Discord events
- **Command Pattern**: Modular command structure with separate files for different command categories
- **Middleware Pattern**: Permission checking and rate limiting through utility functions

### Data Storage Solution
- **SQLite Database**: Lightweight, file-based database for persistent storage
- **Database Schema**: Comprehensive tables for server configuration, user levels, giveaways, autoresponders, and moderation logs
- **Connection Pooling**: Single database connection managed through initialization module

## Key Components

### Command System
- **Slash Commands**: Modern Discord command interface with type validation
- **Command Categories**: Organized into basic, fun, utility, moderation, configuration, and level commands
- **Permission System**: Role-based and permission-based access control
- **Rate Limiting**: Built-in protection against command spam

### Event Handlers
- **Ready Event**: Bot initialization and status setting
- **Message Events**: XP tracking, autoresponders, and mention handling
- **Member Events**: Welcome messages, boost tracking, and role assignments
- **Interaction Events**: Command execution and button/menu interactions

### Database Features
- **User Leveling**: XP and level tracking with configurable role rewards
- **Server Configuration**: Customizable bot behavior per server
- **Giveaway System**: Complete giveaway management with participant tracking
- **Moderation Logging**: Action tracking and audit trails

### Utility Systems
- **Logging**: Comprehensive logging system with different log levels
- **Permission Checking**: Advanced permission validation for commands
- **Rate Limiting**: User-based rate limiting to prevent abuse

## Data Flow

1. **Discord Events** → Event handlers process incoming Discord events
2. **Command Processing** → Slash commands are validated and executed
3. **Database Operations** → Data is stored/retrieved from SQLite database
4. **Response Generation** → Bot generates appropriate responses and embeds
5. **Discord API** → Responses are sent back through Discord.js

## External Dependencies

- **discord.js**: Discord API wrapper and interaction handling
- **sqlite3**: SQLite database driver for data persistence
- **dotenv**: Environment variable management for configuration
- **Node.js**: JavaScript runtime environment

## Deployment Strategy

- **Replit Environment**: Configured for Replit hosting with automatic dependency installation
- **Environment Variables**: Secure configuration through .env file
- **Auto-restart**: Replit's built-in process management
- **Database Persistence**: SQLite file stored in project directory

The bot initializes with `npm install discord.js dotenv sqlite3 && node index.js` command and maintains persistent storage through local SQLite database.

## Changelog

- June 26, 2025. Major feature expansion - Added advanced features:
  - **Boost Message System**: Customizable boost welcome messages with placeholders
  - **Sticky Messages**: Auto-reposting messages with configurable intervals
  - **Enhanced Invite Tracking**: Leaderboards, statistics, and analytics with join/leave tracking
  - **Statistics Dashboard**: Server analytics with join/leave graphs and retention metrics
  - **Emoji Management**: Bulk emoji stealing from other servers with rate limiting
  - **Advanced Moderation**: Guillotine system, enhanced history management, role management
  - **Fun Commands**: 8ball, choose, color generator, explode, coin flip, random numbers, dice rolling
  - **Birthday System**: Birthday tracking with announcements and upcoming birthday alerts
  - **Marriage & Family System**: Complete relationship simulation with marriages, adoptions, family trees, and bloodlines
  - **Event Handling**: Boost detection, sticky message management, button interactions for family system
- June 26, 2025. Initial setup

## User Preferences

Preferred communication style: Simple, everyday language.