import jsdom from "jsdom";

const { JSDOM } = jsdom;

const parseYMDDate = (dateString) => {
    // 2024-11-22
    const [year, month, day] = dateString.split('-');
    // Use UTC methods to avoid timezone offset
    const date = new Date(Date.UTC(year, month - 1, day));
    //console.log({dateString, year, month, day, date});
    return date;
}

const parse_goweb_cmt_date = (dateString) => {
    const cleanedDate = dateString.replace(/[.]|v|at/g, "").trim();
    const toks = cleanedDate.replace(/ +/g, ' ').split(' ')
    const [day, month, year, time] = toks;
    const [hours, minutes] = time.split(':');

    //console.log({dateString, day, month, year, time, hours, minutes, toks});

    const date = new Date(
        parseInt(year),        // year
        parseInt(month) - 1,   // month, Index starting from 0 (January is 0, December is 11)
        parseInt(day),         // day
        parseInt(hours),       // hours
        parseInt(minutes)      // minutes
    );
    return date;
}

const htmlText = (html) => new JSDOM(html).window.document.body.textContent.trim();

// link -> author; empty when the feed is down
const egfAuthors = async () => {
    const body = await get('https://www.eurogofed.org/feed/');
    if (body == null) return new Map();
    const doc = new JSDOM(body, { contentType: 'text/xml' }).window.document;
    return new Map([...doc.querySelectorAll('item')].map((item) => [
        item.querySelector('link')?.textContent.trim(),
        item.getElementsByTagName('dc:creator')[0]?.textContent.trim(),
    ]));
};

const sites = {
    'goweb': {
        'url': "https://goweb.cz",
        'parse': async (body) => {
            const dom = new JSDOM(body);
            const doc = dom.window.document;
            const posts = [];
            const comments = [];

            for (const post of doc.querySelectorAll('article')) {
                const p = {};
                p['id'] = post.id;

                const a = post.querySelector('a.fusion-rollover-link');
                p['link'] = a.href;
                p['title'] = a.textContent;

                p['autor'] = post.querySelector('span.vcard span.fn').textContent;
                p['updated'] = post.querySelector('span.updated').textContent;
                p['img'] = post.querySelector('div.fusion-image-wrapper img').src;
                p['txt'] = post.querySelector('div.fusion-post-content-container').textContent;

                p['updated-nice'] = post.querySelector('span.updated').nextElementSibling.textContent;
                p['comment-count'] = post.querySelector('span.fusion-comments').textContent;
                p['comment-link'] = post.querySelector('span.fusion-comments a').href;
                posts.push(p);
            }

            const lis = doc.querySelectorAll('div.decent-comments li')

            for (const li of lis) {
                const c = {
                    avatarpic: li.querySelector('.comment-avatar img')?.src,
                    autor: li.querySelector('.comment-author')?.textContent,
                    'updated-nice': li.querySelector('.comment-date')?.textContent?.trim(),
                    link: li.querySelector('.comment-link a')?.href,
                    article: li.querySelector('.comment-link a')?.textContent,
                    comment: li.querySelector('.comment-excerpt')?.textContent?.trim(),
                };

                const toks = c.link?.split('#');
                c['id'] = toks[toks.length - 1];
                c['updated'] = parse_goweb_cmt_date(c['updated-nice']).toISOString();
                comments.push(c);
            }

            return { posts, comments };
        }
    },
    'k2ss': {
        'url': "https://gotoeveryone.k2ss.info/api/titles/",
        'parse': async (body) => {
            const data = JSON.parse(body);
            const posts = [];

            for (const row of data) {
                const { htmlFileModified, countryName, countryCode, htmlFileName, htmlFileHolding, nameEnglish } = row;
                const suffix = htmlFileHolding ? '/' + htmlFileHolding : '';

                const link= `https://gotoeveryone.k2ss.info/news/${countryCode}/${htmlFileName}${suffix}`;
                const p = {
                    link, 
                    id:link + htmlFileModified,
                    updated: parseYMDDate(htmlFileModified).toISOString(),
                    'updated-nice': htmlFileModified,
                    title: countryName + ': ' + nameEnglish,
                    raw: row
                }
                posts.push(p);
            }

            return { posts };
        }
    },
    'egf': {
        // the site is a wordpress; its api does not say who wrote the post, the rss does
        'url': "https://www.eurogofed.org/wp-json/wp/v2/posts?per_page=10&_embed=wp:featuredmedia,wp:term",
        'parse': async (body) => {
            const authors = await egfAuthors();
            const posts = JSON.parse(body).map((row) => {
                const media = row._embedded?.['wp:featuredmedia']?.[0];
                const updated = new Date(row.date_gmt + 'Z');
                return {
                    id: String(row.id),
                    link: row.link,
                    title: htmlText(row.title.rendered),
                    autor: authors.get(row.link) ?? 'EGF',
                    kat: row._embedded?.['wp:term']?.flat()
                        .filter((t) => t.taxonomy == 'category').map((t) => htmlText(t.name)).join(', ') || 'News',
                    img: media?.media_details?.sizes?.large?.source_url ?? media?.source_url,
                    updated: updated.toISOString(),
                    'updated-nice': updated.toLocaleString('cs-CZ', {
                        timeZone: 'Europe/Prague', dateStyle: 'medium', timeStyle: 'short'
                    }),
                    txt: htmlText(row.excerpt.rendered).replace(/\s*Read more…$/, ''),
                };
            });
            return { posts };
        }
    },
    'omg': {
        'url': "https://www.youtube.com/feeds/videos.xml?channel_id=UCFKXfTNcD0ezAcOzwwWIv8w",
        'parse': async (body) => {
            const dom = new JSDOM(body);
            const doc = dom.window.document;
            const posts = [];

            for (const post of doc.querySelectorAll('entry')) {
                const p = {};
                p['id'] = post.querySelector('id')?.textContent;

                p['link'] = post.querySelector('link').href;
                p['title'] = post.querySelector('title')?.textContent;

                p['autor'] = post.querySelector('author name')?.textContent;

                p['updated'] = post.querySelector('published')?.textContent;
                p['img'] = post.querySelector('media:thumbnail')?.url;
                p['txt'] = post.querySelector('media:description')?.textContent;

                p['updated-nice'] = p['updated'];
                //p['comment-count'] = post.querySelector('span.fusion-comments').textContent;
                //p['comment-link'] = post.querySelector('span.fusion-comments a').href;
                posts.push(p);
            }

            return { posts };
        }
    },
    'egd': {
        'url': "https://www.europeangodatabase.eu/EGD/Find_Tournament.php",
        'genPayload': () => {
            return {
                method: 'POST',
                body: 'orderBy=orderBy%3DTournament_Date%2CTournament_Code&viewStart=viewStart%3D0&orderDir=&ricerca=1&tournament_code=&date_from=01%2F01%2F2024&date_to=25%2F01%2F2024&tournament_description=&country_code=CZ&city=*&filter=All',

                headers: {
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
                    'Referer': 'https://www.europeangodatabase.eu/EGD/Find_Tournament.php',
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'Origin': 'https://www.europeangodatabase.eu',
                    'DNT': '1',
                    'Pragma': 'no-cache',
                    'Cache-Control': 'no-cache'
                }
            };
        },
        'parse': async (body) => {
            const dom = new JSDOM(body);
            const doc = dom.window.document;
            const posts = [];

            const newTournaments = doc.querySelectorAll('table[bordercolor="#396B95"] tr:not(:first-child)');
            for (const tr of newTournaments) {
                console.dir(tr.querySelectorAll('td'))
                const ss = [...tr.children].map((t) => t.textContent);

                console.log(tr.textContent)
                console.log(ss)
                /*
                const p = {};
                p['id'] = post.querySelector('id')?.textContent;

                p['link'] = post.querySelector('link').href;
                p['title'] = post.querySelector('title')?.textContent;

                p['autor'] = post.querySelector('author name')?.textContent;

                p['updated'] = post.querySelector('published')?.textContent;
                p['img'] = post.querySelector('media:thumbnail')?.url;
                p['txt'] = post.querySelector('media:description')?.textContent;

                p['updated-nice'] = p['updated'];
                //p['comment-count'] = post.querySelector('span.fusion-comments').textContent;
                //p['comment-link'] = post.querySelector('span.fusion-comments a').href;
                posts.push(p);
                */
            }

            return { posts };
        }
    },
};

// Common User-Agents for web browsers
const USER_AGENTS = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Edge/120.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
];

export async function get(url, payload = {}) {
    // Merge default options with provided payload
    const options = {
        ...payload,
        headers: {
            ...payload.headers,
            'User-Agent': USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)]
        },
        // AbortSignal with timeout
        signal: AbortSignal.timeout(10000) // 10 second timeout
    };

    const now = (new Date()).toISOString();
    try {
        console.log(`${now} node:fetch ${url} ${JSON.stringify(options)}`);
        const ret = await fetch(url, options);
        if (ret.status !== 200) {
            return null;
        }
        const body = await ret.text();
        return body;
    } catch (error) {
        if (error.name === 'TimeoutError') {
            console.error(`${now} Request timeout for ${url}`);
        } else {
            console.error(`${now} Fetch error for ${url}:`, error);
        }
        return null;
    }
}

export async function getCurrent(key, overrides = {}) {
    const { url, parse, genPayload } = { ...sites[key], ...overrides };
    const payload = genPayload ? genPayload() : undefined;

    const body = await get(url, payload);

    if (body == null) {
        return []
    }

    return await parse(body)

}
