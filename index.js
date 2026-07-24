const { Client, GatewayIntentBits, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionsBitField } = require('discord.js');
const { Groq } = require('groq-sdk');
require('dotenv').config();

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers
    ]
});

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// ====================== COMANDOS ======================

client.once('ready', async () => {
    console.log(`✅ Bot online: ${client.user.tag} | Hospedado na Discloud`);

    const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);

    await rest.put(Routes.applicationCommands(client.user.id), {
        body: [
            {
                name: 'criar-servidor',
                description: 'Cria servidor completo com IA',
                options: [{ name: 'prompt', description: 'Descreva o servidor', type: 3, required: true }]
            },
            {
                name: 'setup-boas-vindas',
                description: 'Configura sistema de boas-vindas'
            },
            {
                name: 'setup-tickets',
                description: 'Cria painel de tickets'
            }
        ]
    });
});

// ====================== BOAS VINDAS ======================
client.on('guildMemberAdd', async member => {
    const channel = member.guild.channels.cache.find(c => c.name.includes('bem-vindo') || c.name.includes('welcome'));
    if (channel) {
        channel.send({
            embeds: [{
                title: `🎉 Bem-vindo(a), ${member.user.username}!`,
                description: `Seja bem-vindo ao servidor!\nLeia as regras em #regras\nDivirta-se!`,
                color: 0x00ff88,
                thumbnail: { url: member.user.displayAvatarURL() }
            }]
        });
    }
});

// ====================== SETUP BOAS VINDAS ======================
client.on('interactionCreate', async interaction => {
    if (!interaction.isCommand()) return;

    if (interaction.commandName === 'setup-boas-vindas') {
        await interaction.deferReply({ ephemeral: true });

        const rulesChannel = await interaction.guild.channels.create({
            name: '📜-regras',
            type: ChannelType.GuildText,
            permissionOverwrites: [{ id: interaction.guild.id, deny: [PermissionsBitField.Flags.SendMessages] }]
        });

        const welcomeChannel = await interaction.guild.channels.create({
            name: '👋-bem-vindo',
            type: ChannelType.GuildText
        });

        await interaction.editReply(`✅ **Setup de boas-vindas concluído!**\nCanais criados: ${welcomeChannel}, ${rulesChannel}`);
    }

    // ====================== SETUP TICKETS ======================
    if (interaction.commandName === 'setup-tickets') {
        await interaction.deferReply({ ephemeral: true });

        const embed = new EmbedBuilder()
            .setTitle('🎟️ Suporte - Abra um Ticket')
            .setDescription('Clique no botão abaixo para abrir um ticket.\nNossa equipe + IA irá te ajudar!')
            .setColor(0x00b0ff);

        const button = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId('create_ticket')
                .setLabel('Abrir Ticket')
                .setStyle(ButtonStyle.Primary)
                .setEmoji('📩')
        );

        await interaction.channel.send({ embeds: [embed], components: [button] });
        await interaction.editReply('✅ Painel de tickets criado neste canal!');
    }
});

// ====================== TICKETS + IA ======================
client.on('interactionCreate', async interaction => {
    if (!interaction.isButton()) return;

    if (interaction.customId === 'create_ticket') {
        const ticketChannel = await interaction.guild.channels.create({
            name: `ticket-${interaction.user.username}`,
            type: ChannelType.GuildText,
            permissionOverwrites: [
                { id: interaction.guild.id, deny: [PermissionsBitField.Flags.ViewChannel] },
                { id: interaction.user.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages] },
                { id: interaction.client.user.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages] }
            ]
        });

        const closeButton = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId('close_ticket')
                .setLabel('Fechar Ticket')
                .setStyle(ButtonStyle.Danger)
        );

        await ticketChannel.send({
            content: `${interaction.user} | Ticket aberto! Nossa IA está aqui para te ajudar.`,
            components: [closeButton]
        });

        await interaction.reply({ content: `✅ Ticket criado: ${ticketChannel}`, ephemeral: true });
    }

    if (interaction.customId === 'close_ticket') {
        await interaction.channel.delete();
    }
});

// Resposta com IA nos tickets
client.on('messageCreate', async message => {
    if (message.author.bot) return;

    // Detecta se está em um canal de ticket
    if (message.channel.name.startsWith('ticket-')) {
        if (message.content.toLowerCase().includes('fechar')) return;

        await message.channel.sendTyping();

        try {
            const completion = await groq.chat.completions.create({
                messages: [
                    { role: "system", content: "Você é um atendente amigável e útil de Discord. Responda de forma clara e educada." },
                    { role: "user", content: message.content }
                ],
                model: "llama-3.1-70b-versatile",
                temperature: 0.8,
                max_tokens: 600,
            });

            const resposta = completion.choices[0].message.content;
            await message.reply(resposta);
        } catch (e) {
            await message.reply("Desculpe, estou com dificuldade agora. Um humano vai te atender em breve.");
        }
    }
});

client.login(process.env.TOKEN);