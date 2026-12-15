
const API_URL = 'https://oups-our-drama-2nd-edition.onrender.com';

// MAP INITIALIZATION
const map = L.map('map', {
    zoomControl: false,
    doubleClickZoom: false
}).setView([50.8503, 4.3517], 13);

L.control.zoom({
    position: 'bottomright'
}).addTo(map);

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19
}).addTo(map);


// DOM ELEMENTS
const popup = document.getElementById('event-popup');
const form = document.getElementById('event-form');
const cancelButton = document.getElementById('cancel-button');
const unlocatedList = document.getElementById('unlocated-list');

let selectedLocation = null;
let currentEvents = [];

// MARKER LAYER
const markerLayer = L.layerGroup().addTo(map);


// REUSABLE MARKER ICON
const markerIcon = L.divIcon({
    className: 'custom-marker',
    html: '<div>☉</div>',
    iconSize: [22, 22],
    iconAnchor: [11, 11]
});


// ESCAPE HTML
function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[character]);
}


// CREATE ARTIST SLUG
function createArtistSlug(event) {
    const name = String(event.artist_name)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

    return `${name}-${event.id}`;
}


// CREATE EVENT MARKER
function addEventMarker(event) {

    if (event.latitude == null || event.longitude == null) {
        return;
    }

    const marker = L.marker(
        [event.latitude, event.longitude],
        { icon: markerIcon }
    );

    const rawDate = String(event.event_date).slice(0, 10);
    const [year, month, day] = rawDate.split('-');

    const formattedDate = `${day}.${month}.${year}`;
    const formattedTime = String(event.event_time).slice(0, 5);

    const artistSlug = createArtistSlug(event);

    marker.bindPopup(`
        <div class="event-info">
            <div>
                <strong>Date</strong>
                <span>${formattedDate}</span>
            </div>

            <div>
                <strong>Time</strong>
                <span>${formattedTime}</span>
            </div>

            <div>
                <strong>Artist</strong>
                <span>${escapeHTML(event.artist_name)}</span>
            </div>

            <button style="background: #d5bb16; color: #111;"
        onclick="window.location.href='/2ndDRAMA/project/${artistSlug}'">
    Open artist page
</button>
        </div>
    `);

    marker.addTo(markerLayer);
}


// RENDER ALL EVENTS
function renderEvents(events) {

    currentEvents = events;

    markerLayer.clearLayers();

    const locatedEvents = [];
    const unlocatedEvents = [];

    for (const event of events) {

        if (event.latitude == null || event.longitude == null) {
            unlocatedEvents.push(event);
        } else {
            locatedEvents.push(event);
        }
    }

    // Sort artists without coordinates
    unlocatedEvents.sort((a, b) =>
        a.artist_name.localeCompare(b.artist_name)
    );

    // Create artist list efficiently
    const fragment = document.createDocumentFragment();

   for (const event of unlocatedEvents) {

    const item = document.createElement('a');

    item.textContent = event.artist_name;

    item.href = `/2ndDRAMA/project/${createArtistSlug(event)}`;

    item.style.display = "block";
    item.style.color = "white";
    item.style.textDecoration = "none";
    item.style.cursor = "pointer";

    fragment.appendChild(item);
}

    unlocatedList.replaceChildren(fragment);

    // Create map markers
    for (const event of locatedEvents) {
        addEventMarker(event);
    }
}


// LOAD EVENTS
async function loadEvents() {

    try {

        const response = await fetch(`${API_URL}/api/events`);

        if (!response.ok) {
            throw new Error('Could not load events');
        }

        const events = await response.json();

        renderEvents(events);

    } catch (error) {

        console.error('EVENT LOADING ERROR:', error);

        unlocatedList.textContent =
            'Could not load festival events. Please refresh the page.';
    }
}


// MAP DOUBLE CLICK
map.on('dblclick', function(event) {

    selectedLocation = event.latlng;

    popup.classList.remove('hidden');

});


// SAVE NEW EVENT
form.addEventListener('submit', async function(event) {

    event.preventDefault();

    if (!selectedLocation) return;

    const artist = document.getElementById('artist').value.trim();
    const date = document.getElementById('date').value;
    const time = document.getElementById('time').value;

    const saveButton = form.querySelector('button[type="submit"]');

    saveButton.disabled = true;

    try {

        const response = await fetch(`${API_URL}/api/events`, {

            method: 'POST',

            headers: {
                'Content-Type': 'application/json'
            },

            body: JSON.stringify({
                artist_name: artist,
                event_date: date,
                event_time: time,
                latitude: selectedLocation.lat,
                longitude: selectedLocation.lng
            })

        });

        if (!response.ok) {
            throw new Error('Could not save event');
        }

        const savedEvent = await response.json();

        // Update the page without downloading all events again
        renderEvents([
            ...currentEvents,
            savedEvent
        ]);

        popup.classList.add('hidden');

        form.reset();

        selectedLocation = null;

    } catch (error) {

        console.error('SAVE EVENT ERROR:', error);

        alert('Could not save your event. Please try again.');

    } finally {

        saveButton.disabled = false;

    }

});


// CANCEL REGISTRATION
cancelButton.addEventListener('click', function() {

    popup.classList.add('hidden');

    form.reset();

    selectedLocation = null;

});


// INITIAL LOAD
loadEvents();



// INFORMATION MENU

const menuButton = document.getElementById("menu-button");
const infoPanel = document.getElementById("info-panel");

function toggleMenu() {
    const isOpen = !infoPanel.classList.contains("hidden");

    infoPanel.classList.toggle("hidden");

    menuButton.setAttribute("aria-expanded", String(!isOpen));
}

menuButton.addEventListener("click", toggleMenu);

document.addEventListener("keydown", function(event) {
    if (event.key === "Escape") {
        infoPanel.classList.add("hidden");
        menuButton.setAttribute("aria-expanded", "false");
    }
});


window.addEventListener("resize", () => {
    map.invalidateSize();
});

window.addEventListener("orientationchange", () => {
    setTimeout(() => {
        map.invalidateSize();
    }, 300);
});