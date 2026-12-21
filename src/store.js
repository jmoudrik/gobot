import { DatabaseSync } from 'node:sqlite';

// The bot's memory, in the working directory
const db = new DatabaseSync('gobot.db');

db.exec(`
    PRAGMA journal_mode = WAL;

    -- the last seen state of each thing on a site
    CREATE TABLE IF NOT EXISTS feed_items (
        site TEXT NOT NULL,
        kind TEXT NOT NULL,
        id TEXT NOT NULL,
        data TEXT NOT NULL,
        PRIMARY KEY (site, kind, id)
    );

    -- what happened in the threads
    CREATE TABLE IF NOT EXISTS thread_rows (
        channel_id TEXT NOT NULL,
        saved_at INTEGER NOT NULL,
        data TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS thread_rows_channel ON thread_rows (channel_id);
    CREATE INDEX IF NOT EXISTS thread_rows_saved ON thread_rows (saved_at);
`);

const stmts = {
    items: db.prepare('SELECT id, data FROM feed_items WHERE site = ? AND kind = ?'),
    saveItem: db.prepare('INSERT OR REPLACE INTO feed_items (site, kind, id, data) VALUES (?, ?, ?, ?)'),
    addRow: db.prepare('INSERT INTO thread_rows (channel_id, saved_at, data) VALUES (?, ?, ?)'),
    rows: db.prepare('SELECT data FROM thread_rows WHERE channel_id = ? ORDER BY rowid'),
    recent: db.prepare('SELECT DISTINCT channel_id FROM thread_rows WHERE saved_at >= ?'),
};

// id -> item as it was last time
export const load_items = (site, kind) =>
    new Map(stmts.items.all(site, kind).map(({ id, data }) => [id, JSON.parse(data)]));

export const save_items = (site, kind, items) => {
    db.exec('BEGIN');
    try {
        for (const item of items) {
            stmts.saveItem.run(site, kind, String(item.id), JSON.stringify(item));
        }
        db.exec('COMMIT');
    } catch (err) {
        db.exec('ROLLBACK');
        throw err;
    }
};

export const push_thread_row = (channelId, row) => {
    console.log('PUSH channel=', channelId, ' event=', row.event ?? 'no event');
    stmts.addRow.run(channelId, Date.now(), JSON.stringify(row));
};

export const read_thread_rows = (channelId) =>
    stmts.rows.all(channelId).map(({ data }) => JSON.parse(data));

// channels where something happened since then (ms)
export const list_recent_channels = (since) =>
    stmts.recent.all(since).map(({ channel_id }) => channel_id);
