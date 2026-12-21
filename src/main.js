import { Client, Events, GatewayIntentBits, Collection } from 'discord.js';

import { setup_periodical_refresh } from './posts.js';
import { setup_periodical_report } from './threads.js';
import { load_dir } from './misc.js';

console.log(`gobot: starting ${(new Date()).toISOString()}`);

const AUTH_TOKEN = process.env.AUTH_TOKEN ?? '';
if (!AUTH_TOKEN) {
    throw Error("no token")
}
//console.log({ AUTH_TOKEN});

global.counter = {};
const incrementCounter = (key, kind) => {
    const k = `${key}-${kind}`;
    global.counter[k] = (global.counter[k] ?? 0) + 1;
}
incrementCounter("counter", "test");

// Create a new client instance
const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent] });
client.commands = new Collection();
const send = async (chid, msg) => {
    const channel = await client.channels.fetch(chid);
    return channel.send(msg);
};

// one bad page or message must not take the bot down
process.on('unhandledRejection', (err) => console.error('unhandled rejection:', err));

async function load_cmds() {
	await load_dir('commands', (command, filePath) => {
        if ('data' in command && 'execute' in command) {
            console.log("registering command " + command.data.name);
            client.commands.set(command.data.name, command);
        } else {
            console.log(`[WARNING] The command at ${filePath} is missing a required "data" or "execute" property.`);
        }
    });
}

async function load_events() {
    await load_dir('events', (event) => {
        console.log("registering event handler " + event.data.name);
        if (event.data.once) {
            client.once(event.data.name, async (...args) => await event.data.execute(...args));
        } else {
            client.on(event.data.name, async (...args) => await event.data.execute(...args));
        }
    });
}

client.once(Events.ClientReady, readyClient => {
    console.log(`Ready! Logged in as ${readyClient.user.tag}`);
    setup_periodical_refresh(send, incrementCounter);
    setup_periodical_report(send, incrementCounter);
});

//client.on(Events.MessageCreate, async interaction => { console.dir(interaction); })
//client.on(Events.ThreadCreate, async interaction => { console.log("ThreadCreate"); console.dir(interaction); })

client.on(Events.InteractionCreate, async interaction => {
    //console.dir(interaction);
    console.log({ user: interaction.user, commandName: interaction.commandName });
    if (!interaction.isChatInputCommand()) return;

    const command = interaction.client.commands.get(interaction.commandName);

    if (!command) {
        console.error(`No command matching ${interaction.commandName} was found.`);
        return;
    }

    try {
        await command.execute(interaction);
    } catch (error) {
        console.error(error);
        if (interaction.replied || interaction.deferred) {
            await interaction.followUp({ content: 'There was an error while executing this command!', ephemeral: true });
        } else {
            await interaction.reply({ content: 'There was an error while executing this command!', ephemeral: true });
        }
    }
});

try {
    await load_cmds();
    await load_events();
    await client.login(AUTH_TOKEN);
    console.log('logged in');
} catch (err) {
    // without a login there is nothing to do: exit, so that whatever runs us starts us again
    console.error('could not start:', err);
    process.exit(1);
}

