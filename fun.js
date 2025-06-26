const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const logger = require('../utils/logger');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('fun')
        .setDescription('Fun commands for entertainment')
        .addSubcommand(subcommand =>
            subcommand
                .setName('8ball')
                .setDescription('Ask the magic 8 ball a question')
                .addStringOption(option =>
                    option.setName('question')
                        .setDescription('Your question for the magic 8 ball')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('choose')
                .setDescription('Let the bot choose between multiple options')
                .addStringOption(option =>
                    option.setName('options')
                        .setDescription('Options separated by commas (e.g., "pizza, pasta, salad")')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('color')
                .setDescription('Generate and display a random color'))
        .addSubcommand(subcommand =>
            subcommand
                .setName('explode')
                .setDescription('Test your chances with a random explosion'))
        .addSubcommand(subcommand =>
            subcommand
                .setName('flip')
                .setDescription('Flip a coin and get heads or tails'))
        .addSubcommand(subcommand =>
            subcommand
                .setName('randomnumber')
                .setDescription('Generate a random number between two values')
                .addIntegerOption(option =>
                    option.setName('min')
                        .setDescription('Minimum value')
                        .setRequired(true))
                .addIntegerOption(option =>
                    option.setName('max')
                        .setDescription('Maximum value')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('roll')
                .setDescription('Roll a random dice')
                .addIntegerOption(option =>
                    option.setName('sides')
                        .setDescription('Number of sides on the dice (default: 6)')
                        .setRequired(false))),

    async execute(interaction) {
        const subcommand = interaction.options.getSubcommand();

        switch (subcommand) {
            case '8ball':
                await handle8Ball(interaction);
                break;
            case 'choose':
                await handleChoose(interaction);
                break;
            case 'color':
                await handleColor(interaction);
                break;
            case 'explode':
                await handleExplode(interaction);
                break;
            case 'flip':
                await handleFlip(interaction);
                break;
            case 'randomnumber':
                await handleRandomNumber(interaction);
                break;
            case 'roll':
                await handleRoll(interaction);
                break;
            default:
                await interaction.reply({
                    content: '❌ Invalid fun command.',
                    ephemeral: true
                });
        }
    }
};

async function handle8Ball(interaction) {
    const question = interaction.options.getString('question');
    
    const responses = [
        // Positive responses
        'It is certain.',
        'It is decidedly so.',
        'Without a doubt.',
        'Yes definitely.',
        'You may rely on it.',
        'As I see it, yes.',
        'Most likely.',
        'Outlook good.',
        'Yes.',
        'Signs point to yes.',
        
        // Neutral responses
        'Reply hazy, try again.',
        'Ask again later.',
        'Better not tell you now.',
        'Cannot predict now.',
        'Concentrate and ask again.',
        
        // Negative responses
        "Don't count on it.",
        'My reply is no.',
        'My sources say no.',
        'Outlook not so good.',
        'Very doubtful.'
    ];

    const randomResponse = responses[Math.floor(Math.random() * responses.length)];
    
    const embed = new EmbedBuilder()
        .setColor('#9932cc')
        .setTitle('🎱 Magic 8 Ball')
        .addFields(
            { name: 'Question', value: question, inline: false },
            { name: 'Answer', value: `*${randomResponse}*`, inline: false }
        )
        .setFooter({ text: `Asked by ${interaction.user.username}` })
        .setTimestamp();

    await interaction.reply({ embeds: [embed] });
}

async function handleChoose(interaction) {
    const optionsString = interaction.options.getString('options');
    const options = optionsString.split(',').map(option => option.trim()).filter(option => option.length > 0);
    
    if (options.length < 2) {
        return await interaction.reply({
            content: '❌ Please provide at least 2 options separated by commas.',
            ephemeral: true
        });
    }

    if (options.length > 20) {
        return await interaction.reply({
            content: '❌ Please provide no more than 20 options.',
            ephemeral: true
        });
    }

    const chosen = options[Math.floor(Math.random() * options.length)];
    
    const embed = new EmbedBuilder()
        .setColor('#ff6347')
        .setTitle('🤔 Choice Maker')
        .addFields(
            { name: 'Options', value: options.join(', '), inline: false },
            { name: 'I Choose', value: `**${chosen}**`, inline: false }
        )
        .setFooter({ text: `Chosen for ${interaction.user.username}` })
        .setTimestamp();

    await interaction.reply({ embeds: [embed] });
}

async function handleColor(interaction) {
    // Generate random hex color
    const randomColor = Math.floor(Math.random() * 16777215).toString(16).padStart(6, '0');
    const hexColor = `#${randomColor}`;
    
    // Convert hex to RGB
    const r = parseInt(randomColor.substr(0, 2), 16);
    const g = parseInt(randomColor.substr(2, 2), 16);
    const b = parseInt(randomColor.substr(4, 2), 16);
    
    // Convert hex to HSL
    const { h, s, l } = hexToHsl(r, g, b);
    
    const embed = new EmbedBuilder()
        .setColor(parseInt(randomColor, 16))
        .setTitle('🎨 Random Color Generator')
        .setDescription(`Here's your random color!`)
        .addFields(
            { name: 'HEX', value: hexColor.toUpperCase(), inline: true },
            { name: 'RGB', value: `rgb(${r}, ${g}, ${b})`, inline: true },
            { name: 'HSL', value: `hsl(${h}, ${s}%, ${l}%)`, inline: true }
        )
        .setFooter({ text: `Generated for ${interaction.user.username}` })
        .setTimestamp();

    await interaction.reply({ embeds: [embed] });
}

async function handleExplode(interaction) {
    const chance = Math.floor(Math.random() * 100) + 1;
    const exploded = chance <= 15; // 15% chance to explode
    
    const embed = new EmbedBuilder()
        .setTitle('💣 Explosion Test')
        .setDescription(`You rolled a **${chance}** out of 100!`)
        .setFooter({ text: `Tested by ${interaction.user.username}` })
        .setTimestamp();

    if (exploded) {
        embed.setColor('#ff0000')
            .addFields({ name: 'Result', value: '💥 **BOOM!** You exploded!', inline: false });
    } else {
        embed.setColor('#00ff00')
            .addFields({ name: 'Result', value: '✅ **Safe!** You survived!', inline: false });
    }

    await interaction.reply({ embeds: [embed] });
}

async function handleFlip(interaction) {
    const result = Math.random() < 0.5 ? 'heads' : 'tails';
    const emoji = result === 'heads' ? '🪙' : '🪙';
    
    const embed = new EmbedBuilder()
        .setColor('#ffd700')
        .setTitle('🪙 Coin Flip')
        .setDescription(`The coin landed on...`)
        .addFields({ name: 'Result', value: `${emoji} **${result.toUpperCase()}**`, inline: false })
        .setFooter({ text: `Flipped by ${interaction.user.username}` })
        .setTimestamp();

    await interaction.reply({ embeds: [embed] });
}

async function handleRandomNumber(interaction) {
    const min = interaction.options.getInteger('min');
    const max = interaction.options.getInteger('max');
    
    if (min >= max) {
        return await interaction.reply({
            content: '❌ The minimum value must be less than the maximum value.',
            ephemeral: true
        });
    }

    if (max - min > 1000000) {
        return await interaction.reply({
            content: '❌ The range is too large. Please use a smaller range.',
            ephemeral: true
        });
    }

    const randomNumber = Math.floor(Math.random() * (max - min + 1)) + min;
    
    const embed = new EmbedBuilder()
        .setColor('#4169e1')
        .setTitle('🎲 Random Number Generator')
        .addFields(
            { name: 'Range', value: `${min} - ${max}`, inline: true },
            { name: 'Result', value: `**${randomNumber}**`, inline: true }
        )
        .setFooter({ text: `Generated for ${interaction.user.username}` })
        .setTimestamp();

    await interaction.reply({ embeds: [embed] });
}

async function handleRoll(interaction) {
    const sides = interaction.options.getInteger('sides') || 6;
    
    if (sides < 2) {
        return await interaction.reply({
            content: '❌ A dice must have at least 2 sides.',
            ephemeral: true
        });
    }

    if (sides > 100) {
        return await interaction.reply({
            content: '❌ Maximum 100 sides allowed.',
            ephemeral: true
        });
    }

    const result = Math.floor(Math.random() * sides) + 1;
    
    // Choose appropriate dice emoji based on result
    let diceEmoji = '🎲';
    if (sides === 6) {
        const diceEmojis = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
        diceEmoji = diceEmojis[result - 1];
    }
    
    const embed = new EmbedBuilder()
        .setColor('#ff4500')
        .setTitle('🎲 Dice Roll')
        .addFields(
            { name: 'Dice Type', value: `D${sides}`, inline: true },
            { name: 'Result', value: `${diceEmoji} **${result}**`, inline: true }
        )
        .setFooter({ text: `Rolled by ${interaction.user.username}` })
        .setTimestamp();

    await interaction.reply({ embeds: [embed] });
}

// Helper function to convert hex to HSL
function hexToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h, s, l = (max + min) / 2;

    if (max === min) {
        h = s = 0; // achromatic
    } else {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

        switch (max) {
            case r: h = (g - b) / d + (g < b ? 6 : 0); break;
            case g: h = (b - r) / d + 2; break;
            case b: h = (r - g) / d + 4; break;
        }
        h /= 6;
    }

    return {
        h: Math.round(h * 360),
        s: Math.round(s * 100),
        l: Math.round(l * 100)
    };
}