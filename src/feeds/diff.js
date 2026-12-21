import { getCurrent } from './get.js';
import { load_items, save_items } from '../store.js';

function isOlderThan(date, diff) {
    try {

        const parsedDate = new Date(date);
        const age = new Date() - parsedDate;
        return age > diff;
    }
    catch (e) {
        console.log(e);
        return true;
    }
}

const goweb_posts_diff = async (olds, news, threshold) => {
    const ret = [];
    for (const n of news) {
        const flags = [];

        const o = olds.get(String(n.id));
        if (!o) {
            if (isOlderThan(n.updated, threshold)) {
                flags.push('new-but-old');
            } else {
                console.log(`diff: new current thing: '${n.id}': '${n.title}'`);
                flags.push('new');
            }
        } else {
            if (o['comment-count'] != n['comment-count']) {
                flags.push('comments');
            }
            if (o.updated != n.updated) {
                console.log(`${o.id}: updated: ${o.updated} -> ${n.updated}`);
                flags.push('updated');
            }
        }

        if (flags.length != 0) {
            ret.push({ ...n, flags: flags });
        }
    }
    return ret;
};

// 24 hours/day * 60 minutes/hour * 60 seconds/minute * 1000 milliseconds/second
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const sites = {
    // the threshold means
    // "we publish article (we have not seen already), if it is newer than this"
    // this is used only for dev purposes,
    // e.g. "after restart, and memory clean, how many articles do we show"
    // in prod, we check every 5 min, so anything new is safely within this limit
    'goweb': {
        comments: {
            // X days
            threshold: 1 * ONE_DAY_MS,
            diff: goweb_posts_diff,
        },
        posts: {
            threshold: 1 * ONE_DAY_MS,
            diff: goweb_posts_diff,
        }
    },
    'egf': {
        posts: {
            threshold: 1 * ONE_DAY_MS,
            diff: goweb_posts_diff,
        }
    },
    'omg': {
        posts: {
            threshold: 1 * ONE_DAY_MS,
            diff: goweb_posts_diff,
        }
    },
    'k2ss': {
        posts: {
            // 2 days because it has 1-day precision (so it might be yesterday's midnight); also tz
            threshold: 1 * ONE_DAY_MS,
            diff: goweb_posts_diff,
        }
    }
}

export async function check(key) {
    const site = sites[key];
    const current = await getCurrent(key);

    const ret = {};
    for (const kind of ['posts', 'comments']) {
        if (site[kind] == undefined) continue;
        const content = current[kind];
        if (content == undefined) continue;
        const { threshold, diff } = site[kind];
        const olds = load_items(key, kind);
        // what changed?
        const delta = await diff(olds, content, threshold)
        ret[kind] = delta;

        if (content.length != 0) {
            const allFlags = delta.flatMap((d) => d.flags);
            const flagCounter = allFlags.reduce((acc, flag) => {
                acc[flag] = (acc[flag] ?? 0) + 1;
                return acc;
            }, {});
            console.log(`${(new Date()).toISOString()}: check ${key}: got ${content.length} ${kind} (of which ${delta.length} not in memory)\n\tdelta flags: ${JSON.stringify(flagCounter)}`);
            save_items(key, kind, content);
        }
    }

    return ret;
}
