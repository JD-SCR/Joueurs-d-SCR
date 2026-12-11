require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  Partials,
  ActivityType,
  SlashCommandBuilder,
  REST,
  Routes,
} = require('discord.js');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
  ],
  partials: [Partials.Channel, Partials.Message],
});

require('./events')(client);
require('./gts')(client);



const commands = [
    new SlashCommandBuilder()
        .setName('public')
        .setDescription('[DEV] Le serrano est très salé Jonathan'),
    new SlashCommandBuilder()
        .setName('end')
        .setDescription('[DEV] Nous sommes en guerre'),
    new SlashCommandBuilder()
        .setName('refresh')
        .setDescription('[DEV] Reload!!'),
    new SlashCommandBuilder()
        .setName('switch')
        .setDescription('[DEV] Un aviateur qui me vooooole'),
    new SlashCommandBuilder()
        .setName('data')
        .setDescription('[DEV] Aka DeadsLights (commande hyper secrète)'),
    new SlashCommandBuilder()
        .setName('lampadaire')
        .setDescription('[DEV] Juste ouais? Il est exceptionel cet article')
        .addStringOption(option =>
            option
                .setName('texte')
                .setDescription('92 centimes')
                .setRequired(true)
                .setMaxLength(2000)
        )
].map(command => command.toJSON());



const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

(async () => {
    try {
        console.log('booting up');
        await rest.put(
            Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
            { body: commands }
        );
        console.log('jesuisenlignewow');
    } catch (err) {
        console.error(err);
    }
})();



const statuses = [
    'Atlante est le meilleur vidéaste des temps modernes.',
    'Bannez midnight!',
    'Avec du savon.',
    'Oui, peut être.',
    'Sylvain pierre durif ou Teddy riner?',
    'Metro_parisien qui a un casque?! Event de 2026.',
    'MEOW.',
    'Ne dites pas SV-SG devant cedriclenavet..',
    'Gabinou lapinou AZ-5 est le pseudonyme utilisé pour Gab_duf.',
    'Lampadaire s\'est arraché 67 cheveux pour faire ce bot.',
    'Ne laissez pas Plutus aux commandes d\'un réacteur nucléaire...',
    'La légende raconte que marco a un sac de MOS?!',
    'What? -Joe Biden.',
    'A trainee driver is talking, listen and learn.',
    'Toby is listening...',
    'Dovedale > SCR',
    'Si tu vois ça, bien joué, tu existes!'
];

client.once('clientReady', () => {
    console.log(`connectage en tant que monsieur ${client.user.tag}`);

    let index = 0;
    const updatePresence = () => {
        client.user.setPresence({
            activities: [
                {
                    name: statuses[index],
                    type: ActivityType.Custom,
                    url: 'https://www.youtube.com/watch?v=Strcjv5G4OU&t=521s'
                }
            ],
            status: 'online'
        });

        console.log(`CHANNNGEAGEDELASTATUSS : ${statuses[index]}`);

        index = (index + 1) % statuses.length;
    };


    updatePresence();


    setInterval(updatePresence, 1 * 60 * 1000);
});

 


client.login(process.env.DISCORD_TOKEN);
