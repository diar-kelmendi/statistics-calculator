// Një herë në ditë fshin shënimet e vjetra të kufirit (Netlify Blobs nuk i fshin vetë).
import { getStore } from '@netlify/blobs';

export const config = { schedule: '@daily' };

const DAY = 24 * 60 * 60 * 1000;

export default async () => {
    const store = getStore({ name: 'ai-limit', consistency: 'strong' });
    const old = Date.now() - DAY;

    // used/<koha>-...: koha është në emër.
    const { blobs: used } = await store.list({ prefix: 'used/' });
    const expired = used.map(blob => blob.key).filter(key => parseInt(key.slice(5), 10) < old);

    // visitor/<shenja>: koha e pyetjes së fundit është në përmbajtje.
    const { blobs: visitors } = await store.list({ prefix: 'visitor/' });
    for (const { key } of visitors) {
        if (Number(await store.get(key)) < old) expired.push(key);
    }

    for (const key of expired) await store.delete(key);
    console.log(`U fshinë ${expired.length} shënime.`);
};
