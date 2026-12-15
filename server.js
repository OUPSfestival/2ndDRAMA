const express = require('express');
const crypto = require('crypto');
const cors = require('cors');
const { neon } = require('@neondatabase/serverless');
require('dotenv').config();

const path = require('path');
const app = express();

// Allow GitHub Pages to access the API
app.use(cors({
    origin: [
        'https://oupsfestival.github.io',
        'https://2nd.oupsfestival.be'
    ],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    credentials: true
}));

app.use(express.json({ limit: '12mb' }));

app.use(express.urlencoded({ extended: true }));

// Serve all files from the main project folder
app.use(express.static(__dirname));

const sql = neon(process.env.DATABASE_URL);

// CREATE ARTIST ACCESS TOKEN
function createArtistToken(artistId) {
    const payload = Buffer.from(JSON.stringify({
        artistId,
        expires: Date.now() + 24 * 60 * 60 * 1000
    })).toString('base64url');

    const signature = crypto
        .createHmac('sha256', process.env.ARTIST_TOKEN_SECRET)
        .update(payload)
        .digest('base64url');

    return `${payload}.${signature}`;
}

// VERIFY ARTIST ACCESS TOKEN
function verifyArtistToken(token) {
    if (!token || typeof token !== 'string') return null;

    const parts = token.split('.');
    if (parts.length !== 2) return null;

    const [payload, signature] = parts;

    const expected = crypto
        .createHmac('sha256', process.env.ARTIST_TOKEN_SECRET)
        .update(payload)
        .digest();

    let received;

    try {
        received = Buffer.from(signature, 'base64url');
    } catch {
        return null;
    }

    if (
        received.length !== expected.length ||
        !crypto.timingSafeEqual(received, expected)
    ) return null;

    try {
        const data = JSON.parse(
            Buffer.from(payload, 'base64url').toString()
        );

        if (!Number.isSafeInteger(data.artistId)) return null;
        if (data.expires < Date.now()) return null;

        return data.artistId;
    } catch {
        return null;
    }
}

function generateArtistPassword(artist) {
    const id = String(artist.id);

    const initials = artist.artist_name
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .slice(0, 2)
        .toUpperCase();

    return `${id}${initials}_#2`;
}


// CHECK ARTIST CANVAS PERMISSION
function requireArtistCanvasAccess(req, res, next) {
    const authorization = req.headers.authorization || '';
    const token = authorization.startsWith('Bearer ')
        ? authorization.slice(7)
        : null;

    const artistId = verifyArtistToken(token);

    const match = req.params.key.match(/^event-(\d+)$/);

    if (!artistId || !match || Number(match[1]) !== artistId) {
        return res.status(403).json({
            error: 'You cannot edit this artist canvas.'
        });
    }

    next();
}





// MAIN FESTIVAL PAGE
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

function slugify(name) {
    return String(name)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}

async function findArtistBySlug(slug) {
    const match = slug.match(/^(.+)-(\d+)$/);

    if (!match) return null;

    const id = Number(match[2]);

    if (!Number.isSafeInteger(id)) return null;

    const result = await sql`
        SELECT id, artist_name, event_date
        FROM events
        WHERE id = ${id}
    `;

    if (!result.length) return null;

    const artist = result[0];

    if (slugify(artist.artist_name) !== match[1]) {
        return null;
    }

    return artist;
}

// NEW EDITOR PAGE
app.get('/project/:slug/edit', async (req, res) => {
    try {
        const artist = await findArtistBySlug(req.params.slug);

        if (!artist) {
            return res.status(404).send('Artist not found');
        }

        res.sendFile(
            path.join(__dirname, 'editor', 'editor.html')
        );

    } catch (error) {
        console.error(error);
        res.status(500).send('Could not open editor');
    }
});

// PUBLIC ARTIST PAGE
app.get('/project/:slug', async (req, res) => {
    try {
        const artist = await findArtistBySlug(req.params.slug);

        if (!artist) {
            return res.status(404).send('Artist not found');
        }

        res.sendFile(path.join(__dirname, 'editor', 'editor.html'));


    } catch (error) {
        console.error(error);
        res.status(500).send('Could not open artist page');
    }
});


// ARTIST LOGIN
app.post('/api/artist-login', async (req, res) => {
    try {
        const { id, password } = req.body;

        const result = await sql`
            SELECT id, artist_name
            FROM events
            WHERE id = ${id}
        `;

        if (!result.length) {
            return res.status(401).json({
                error: 'Invalid password'
            });
        }

        const artist = result[0];
        const expectedPassword = generateArtistPassword(artist);

        if (password !== expectedPassword) {
            return res.status(401).json({
                error: 'Invalid password'
            });
        }

        const token = createArtistToken(Number(artist.id));

res.json({
    success: true,
    artistId: artist.id,
    token: token
});

    } catch (error) {
        console.error('ARTIST LOGIN ERROR:', error);
        res.status(500).json({
            error: 'Login failed'
        });
    }
});




// API: FIND ARTIST
app.get('/api/artists/by-slug/:slug', async (req, res) => {
    try {
        const artist = await findArtistBySlug(req.params.slug);

        if (!artist) {
            return res.status(404).json({
                error: 'Artist not found'
            });
        }

        res.json(artist);

    } catch (error) {
        console.error(error);
        res.status(500).json({
            error: 'Could not find artist'
        });
    }
});



// Test database connection
app.get('/api/health', async (req, res) => {
    try {
        const result = await sql`SELECT NOW()`;
        res.json({ message: 'OUPS! connected to Neon!', time: result[0].now });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Database connection failed' });
    }
});

// Get all events

// GET ALL EVENTS - OPTIMIZED
app.get('/api/events', async (req, res) => {
    try {
        const events = await sql`
            SELECT
                id,
                artist_name,
                TO_CHAR(event_date, 'YYYY-MM-DD') AS event_date,
                event_time,
                latitude,
                longitude
            FROM events
            ORDER BY event_date, event_time
        `;

        res.setHeader(
            'Cache-Control',
            'public, max-age=15, stale-while-revalidate=30'
        );

        res.json(events);

    } catch (error) {
        console.error('LOAD EVENTS ERROR:', error);

        res.status(500).json({
            error: 'Could not load events'
        });
    }
});


// GET ONE EVENT
app.get('/api/events/:id', async (req, res) => {
    try {
        const result = await sql`
            SELECT * FROM events WHERE id = ${req.params.id}
        `;

        if (!result.length) {
            return res.status(404).json({ error: 'Artist not found' });
        }

        res.json(result[0]);

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Could not load artist' });
    }
});


// REGISTER A NEW EVENT AND CREATE ITS EDITOR PAGE
app.post('/api/events', async (req, res) => {
    try {
        const { artist_name, event_date, event_time, latitude, longitude } = req.body;

        if (
            typeof artist_name !== 'string' ||
            !artist_name.trim() ||
            !/^\d{4}-\d{2}-\d{2}$/.test(event_date) ||
            !/^\d{2}:\d{2}$/.test(event_time) ||
            !Number.isFinite(latitude) ||
            !Number.isFinite(longitude) ||
            latitude < -90 || latitude > 90 ||
            longitude < -180 || longitude > 180
        ) {
            return res.status(400).json({ error: 'Invalid event details' });
        }

        const result = await sql`
            INSERT INTO events
                (artist_name, event_date, event_time, latitude, longitude)
            VALUES
                (${artist_name.trim()}, ${event_date}, ${event_time}, ${latitude}, ${longitude})
            RETURNING *
        `;

        const newEvent = result[0];
        const canvasKey = `event-${newEvent.id}`;

        // Create an empty editor canvas for this event
        await sql`
            INSERT INTO artist_canvases
                (artist_key, canvas_json, updated_at)
            VALUES
                (${canvasKey}, ${JSON.stringify({
                    className: 'Layer',
                    attrs: {},
                    children: []
                })}::jsonb, NOW())
            ON CONFLICT (artist_key) DO NOTHING
        `;

        res.status(201).json({
            ...newEvent,
            canvas_key: canvasKey
        });

    } catch (error) {
        console.error('Event creation error:', error);
        res.status(500).json({ error: 'Could not create event and editor page' });
    }
});



// GET ALL ARTIST EDITOR PAGES
app.get('/api/canvases', async (req, res) => {
    try {
        const pages = await sql`
            SELECT
                e.id,
                e.artist_name,
                e.event_date,
                e.event_time,
                e.latitude,
                e.longitude,
                'event-' || e.id AS canvas_key
            FROM events e
            ORDER BY e.event_date, e.event_time
        `;

        res.json(pages);

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Could not load editor pages' });
    }
});




// LOAD AN ARTIST CANVAS
app.get('/api/canvas/:key', (req, res, next) => {
    if (req.query.preview === 'true') {
        return next();
    }

    requireArtistCanvasAccess(req, res, next);
}, async (req, res) => {    try {
        const key = req.params.key;

        if (!/^event-\d+$/.test(key)) {
            return res.status(400).json({ error: 'Invalid canvas key' });
        }

        const result = await sql`
            SELECT canvas_json
            FROM artist_canvases
            WHERE artist_key = ${key}
        `;

        res.json({
            canvas: result.length ? result[0].canvas_json : null
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Could not load canvas' });
    }
});

// SAVE AN ARTIST CANVAS PROTECTED 
app.put('/api/canvas/:key', requireArtistCanvasAccess, async (req, res) => {
    try {
        const key = req.params.key;
        const canvas = req.body.canvas;

        if (!/^event-\d+$/.test(key)) {
            return res.status(400).json({ error: 'Invalid canvas key' });
        }

        if (!canvas || typeof canvas !== 'object' || Array.isArray(canvas)) {
            return res.status(400).json({ error: 'Invalid canvas data' });
        }

        await sql`
            INSERT INTO artist_canvases
                (artist_key, canvas_json, updated_at)
            VALUES
                (${key}, ${JSON.stringify(canvas)}::jsonb, NOW())
            ON CONFLICT (artist_key)
            DO UPDATE SET
                canvas_json = EXCLUDED.canvas_json,
                updated_at = NOW()
        `;

        res.json({ message: 'Canvas saved!' });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Could not save canvas' });
    }
});


// UPDATE EVENT DETAILS

app.put('/api/events/:id', async (req, res) => {
    try {
        const id = Number(req.params.id);
        const { artist_name, event_date, event_time, latitude, longitude } = req.body;

        const noCoordinates = latitude === null && longitude === null;

        if (
            !Number.isInteger(id) ||
            typeof artist_name !== 'string' ||
            !artist_name.trim() ||
            !/^\d{4}-\d{2}-\d{2}$/.test(event_date) ||
            !/^\d{2}:\d{2}$/.test(event_time) ||
            (!noCoordinates && (
                !Number.isFinite(latitude) ||
                !Number.isFinite(longitude) ||
                latitude < -90 || latitude > 90 ||
                longitude < -180 || longitude > 180
            ))
        ) {
            return res.status(400).json({ error: 'Invalid event details' });
        }

        const result = await sql`
            UPDATE events
            SET
                artist_name = ${artist_name.trim()},
                event_date = ${event_date},
                event_time = ${event_time},
                latitude = ${noCoordinates ? null : latitude},
                longitude = ${noCoordinates ? null : longitude}
            WHERE id = ${id}
            RETURNING *
        `;

        if (!result.length) {
            return res.status(404).json({ error: 'Event not found' });
        }

        res.json(result[0]);

    } catch (error) {
        console.error('UPDATE EVENT ERROR:', error);
        res.status(500).json({ error: 'Could not update event' });
    }
});


// DELETE EVENT AND ITS ARTIST CANVAS
app.delete('/api/events/:id', async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id)) {
            return res.status(400).json({ error: 'Invalid ID' });
        }

        // Delete the event
        const result = await sql`
            DELETE FROM events
            WHERE id = ${id}
            RETURNING id
        `;

        if (!result.length) {
            return res.status(404).json({ error: 'Event not found' });
        }

        // Delete its artist canvas
        await sql`
            DELETE FROM artist_canvases
            WHERE artist_key = ${'event-' + id}
        `;

        res.json({ message: 'Event deleted!' });

    } catch (error) {
        console.error('DELETE EVENT ERROR:', error);
        res.status(500).json({ error: error.message });
    }
});

// Start server
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`OUPS! running on port ${PORT}`);
});