import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const DEFAULT_CHANNEL_ID = process.env.DEFAULT_CHANNEL_ID ?? '';
const CHANNEL_OVERRIDE = JSON.parse(process.env.CHANNEL_OVERRIDE ?? '{}');

console.log({ DEFAULT_CHANNEL_ID, CHANNEL_OVERRIDE });

if (!DEFAULT_CHANNEL_ID) {
    throw Error("no default channel id, bad config")
}

// key ~ goweb, kind ~ posts
export const route = (key, kind) => (CHANNEL_OVERRIDE[key] ?? {})[kind] ?? DEFAULT_CHANNEL_ID;

for (const [key, kind] of [
    ['goweb', 'posts'],
    ['goweb', 'comments'],
    ['omg', 'posts'],
    ['egf', 'posts'],
    ['k2ss', 'posts'],
    ['threads', 'hourly'],
    ['threads', 'daily'],
    ['threads', 'weekly'],
]) {
    console.log(`route test: will route '${key}' '${kind}' to '${route(key, kind)}'`);
}


const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


export async function load_dir(dir, callback) {
    const foldersPath = path.join(__dirname, dir);
    const subfolders = fs.readdirSync(foldersPath);

    for (const folder of subfolders) {
        const commandsPath = path.join(foldersPath, folder);
        const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));
        for (const file of commandFiles) {
            const filePath = path.join(commandsPath, file);
            const mod = await import(filePath);

            callback(mod, filePath);
        }
    }
}
