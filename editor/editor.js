const BASE_PATH = "";

const requestedRoute = sessionStorage.getItem("projectRoute");

if (requestedRoute) {
    history.replaceState({}, "", BASE_PATH + requestedRoute);
    sessionStorage.removeItem("projectRoute");
}


const API = "https://oups-our-drama-2nd-edition.onrender.com/api";


function updateProjectURL(p, edit = !document.body.classList.contains("preview")) {
    const slug = createArtistSlug(p);

    history.pushState(
        { projectId: p.id },
        "",
        `${BASE_PATH}/project/${slug}${edit ? "/edit" : ""}`
    );
}

function createArtistSlug(p) {
    const name = String(p.artist_name)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

    return `${name}-${p.id}`;
}



const scroll = document.querySelector("#canvasScroll");
const canvas = new fabric.Canvas("canvas", {
  preserveObjectStacking: true,
  selection: true
});

// DRAWING BRUSHES

const pencilBrush = new fabric.PencilBrush(canvas);
pencilBrush.width = 2;
pencilBrush.color = "#B9A3D6";

const sprayBrush = new fabric.SprayBrush(canvas);
sprayBrush.width = 25;
sprayBrush.density = 20;
sprayBrush.dotWidth = 2;
sprayBrush.color = "#B9A3D6";




// Enable saving custom link properties
fabric.Text.prototype.toObject = (function (originalToObject) {
    return function (propertiesToInclude) {
        return originalToObject.call(
            this,
            propertiesToInclude
        );
    };
})(fabric.Text.prototype.toObject);



let gifAnimation = null;

function hasAnimatedGifs() {
    return canvas.getObjects().some(obj => {
        if (obj.type !== "image") return false;

        const src = obj.getSrc?.() || obj.getElement?.()?.src || "";

        return /^data:image\/gif/i.test(src) ||
               /\.gif($|[?#])/i.test(src);
    });
}

function animateGifs() {
    if (!hasAnimatedGifs()) {
        gifAnimation = null;
        return;
    }

    canvas.renderAll();

    gifAnimation = requestAnimationFrame(animateGifs);
}

function startGifAnimation() {
    if (!gifAnimation && hasAnimatedGifs()) {
        animateGifs();
    }
}


canvas.setDimensions({
    width: scroll.clientWidth,
    height: window.innerHeight
});
console.log("CANVAS SIZE:", {
    width: scroll.clientWidth,
    height: window.innerHeight
});


canvas.backgroundColor = "#e8e6dd";
canvas.renderAll();

let projects = [];
let current = null;
let undoStack = [], redoStack = [];
let restoring = false, saveTimer;

function snapshot() {
  if (restoring || document.body.classList.contains("preview")) return;
  if (!current) return;

undoStack.push(JSON.stringify(canvas.toJSON(["link"])));
  if (undoStack.length > 50) undoStack.shift();
  redoStack = [];
current.data = canvas.toJSON(["link"]);
  save();
}

canvas.on("object:added", snapshot);
canvas.on("object:modified", snapshot);
canvas.on("object:removed", snapshot);





function save() {
    if (!current) return;

    clearTimeout(saveTimer);

    const projectKey = current.canvas_key;
const canvasData = canvas.toJSON(["link"]);

    document.querySelector("#status").textContent = "EDITING...";

    saveTimer = setTimeout(async () => {
        try {
            const response = await fetch(`${API}/canvas/${projectKey}`, {
                method: "PUT",
                headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${artistAccessToken}`
         },
                body: JSON.stringify({
                    canvas: canvasData
                })
            });

            if (!response.ok) throw new Error("Save failed");

            if (current?.canvas_key === projectKey) {
            document.querySelector("#status").textContent = "SAVED";
            document.querySelector("#status").style.color = "#35d06a";
            }

        } catch (error) {
            console.error(error);

            if (current?.canvas_key === projectKey) {
                document.querySelector("#status").textContent = "SAVE ERROR!";
            }
        }
    }, 700);
}



function formatCoordinates(latitude, longitude) {
return `${latitude},\n${longitude}`;
}

let projectLoadId = 0;
let canvasLoadQueue = Promise.resolve();



async function loadProject(p, updateURL = true) {
    const loadId = ++projectLoadId;
    current = p;
            // Reset zoom and position when opening a new project
        canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
        canvas.renderAll();

        // Reset mobile touch gestures
        lastDistance = 0;
        lastCenter = null;
        lastTouch = null;



artistAccessToken = sessionStorage.getItem(`artistToken-${p.id}`);

const isPreview = !location.pathname.endsWith("/edit");
const hasAccess = !!artistAccessToken;

if (updateURL) {
    updateProjectURL(p, !isPreview);
}



document.body.classList.toggle("preview", isPreview);

// Toolbar visibility
document.querySelector("#toolbar").style.display =
    (!isPreview && hasAccess) ? "flex" : "none";

// Canvas interaction
canvas.selection = !isPreview && hasAccess;
canvas.skipTargetFind = false;



canvas.isDrawingMode = false;
canvas.discardActiveObject();



    undoStack = [];
    redoStack = [];

    document.querySelector("#status").textContent = "LOADING...";
    

    try {

        console.log("PROJECT:", p.artist_name);
        console.log("ID:", p.id);
        console.log("CANVAS KEY:", p.canvas_key);
const response = await fetch(
    `${API}/canvas/${p.canvas_key}${isPreview ? '?preview=true' : ''}`,
    {
        headers: !isPreview && artistAccessToken
            ? { "Authorization": `Bearer ${artistAccessToken}` }
            : {}
    }
);
        if (!response.ok) {
            throw new Error("Could not load canvas");
        }

        const result = await response.json();
        console.log("RETURNED CANVAS:", result.canvas);
        console.log(
    "OBJECT TYPES:",
    result.canvas?.objects?.map(obj => ({
        type: obj.type,
        text: obj.text,
        src: obj.src
    }))
);


        if (loadId !== projectLoadId) return;

        // Queue canvas loading so two projects cannot
        // overwrite each other while loading.

const loadTask = canvasLoadQueue.catch(() => {}).then(async () => {

    if (loadId !== projectLoadId) return;

    restoring = true;

    try {
        canvas.clear();
        canvas.backgroundColor = "#e8e6dd";

        if (result.canvas) {
    await canvas.loadFromJSON(result.canvas);
}

        canvas.renderAll();

    } finally {
        restoring = false;
    }
});


        canvasLoadQueue = loadTask;

        await loadTask;

        if (loadId !== projectLoadId) return;

        startGifAnimation();




const canEdit = !isPreview && !!artistAccessToken;

canvas.selection = canEdit;

// IMPORTANT: Always detect objects, including in preview
canvas.skipTargetFind = false;

canvas.forEachObject(obj => {
    // Allow clicks to be detected
    obj.evented = true;

    // Only allow selection when editing
    obj.selectable = canEdit;

    // Prevent transformations in preview
    obj.lockMovementX = !canEdit;
    obj.lockMovementY = !canEdit;
    obj.lockRotation = !canEdit;
    obj.lockScalingX = !canEdit;
    obj.lockScalingY = !canEdit;
});





canvas.renderAll();

        const eventText = [
            p.event_date
                ? new Date(p.event_date).toLocaleDateString("en-GB", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                    timeZone: "UTC"
                })
                : "DATE",

            p.event_time || "TIME",

            p.latitude != null && p.longitude != null
                ? formatCoordinates(p.latitude, p.longitude)
                : "LOCATION"

        ].join("   ·   ");

        canvas.renderAll();

undoStack = [JSON.stringify(canvas.toJSON(["link"]))];
        redoStack = [];

const pageName = document.querySelector("#pageName");
if (pageName) pageName.textContent = eventText;

        document.querySelector("#eventDate").textContent =
            p.event_date
                ? new Date(p.event_date).toLocaleDateString("en-GB", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                    timeZone: "UTC"
                })
                : "DATE";

        document.querySelector("#eventTime").textContent =
            p.event_time || "TIME";

        document.querySelector("#eventCoordinates").textContent =
            p.latitude != null && p.longitude != null
                ? formatCoordinates(p.latitude, p.longitude)
                : "hidden";

        document.querySelectorAll(".project").forEach(el =>
            el.classList.toggle("active", el.dataset.id === String(p.id))
        );

        document.querySelector("#status").textContent = "SAVED";
        document.querySelector("#status").style.color = "#35d06a";


    } catch (error) {
        if (loadId !== projectLoadId) return;

        restoring = false;
        console.error(error);

        document.querySelector("#status").textContent = "LOAD ERROR";
    }
}




function renderProjects() {
    const list = document.querySelector("#projects");
    list.innerHTML = "";

    const loggedInArtistId = artistAccessToken
        ? Number(location.pathname.match(/-(\d+)\/edit$/)?.[1])
        : null;

    const visibleProjects = loggedInArtistId
        ? projects.filter(p => Number(p.id) === loggedInArtistId)
        : projects;

    visibleProjects.forEach(p => {
        const row = document.createElement("div");
        row.className = "project-row";

        const el = document.createElement("div");
        el.className = "project";
        el.dataset.id = p.id;
        el.textContent = p.artist_name;

        el.onclick = () => loadProject(p);

        row.append(el);
        list.append(row);
    });
}



async function init() {
    const response = await fetch(`${API}/canvases`);

    if (!response.ok) {
        throw new Error("Could not load projects");
    }

    projects = await response.json();
    projects.sort((a, b) =>
    a.artist_name.localeCompare(b.artist_name)
    );

    renderProjects();

    const match = location.pathname.match(/\/project\/([^/]+)/);
    const slug = match?.[1];

    const id = slug?.match(/-(\d+)$/)?.[1];

    const selected = projects.find(p => String(p.id) === id);

    if (selected) {
        await loadProject(selected, false);
    } else if (projects.length) {
        await loadProject(projects[0]);
    }
}


function addText() {
  const text = new fabric.IText("NEW TEXT", {
    left: 30, top: 30,
    fontSize: 18,
    fill: "#d8ccc0",
    fontFamily: "Arial"
  });
  canvas.add(text);
  canvas.setActiveObject(text);
  canvas.renderAll();
}



document.querySelectorAll("[data-tool]").forEach(button => {
    button.onclick = () => {
        const tool = button.dataset.tool;

        // SELECT
        if (tool === "select") {
            canvas.isDrawingMode = false;
            canvas.selection = true;
            canvas.skipTargetFind = false;
        }

        // PENCIL
        if (tool === "pencil") {
            canvas.selection = false;
            canvas.isDrawingMode = true;
            canvas.freeDrawingBrush = pencilBrush;
        }

        // SPRAY
        if (tool === "spray") {
            canvas.selection = false;
            canvas.isDrawingMode = true;
            canvas.freeDrawingBrush = sprayBrush;
        }

        // TEXT
        if (tool === "text") {
            canvas.isDrawingMode = false;
            canvas.selection = true;
            addText();
        }

        // RECTANGLE
        if (tool === "rect") {
            canvas.isDrawingMode = false;
            canvas.selection = true;
            addRect();
        }

        document.querySelectorAll("[data-tool]")
            .forEach(b => b.classList.remove("active"));

        button.classList.add("active");
    };
});




document.querySelector("#image").onclick = () =>
  document.querySelector("#upload").click();

document.querySelector("#upload").onchange = e => {
  const file = e.target.files[0];
  if (!file) return;

  if (file.size > 2 * 1024 * 1024) {
    alert("Please use images under 2 MB.");
    return;
  }

  const reader = new FileReader();
reader.onload = () => fabric.Image.fromURL(reader.result, img => {
    img.scaleToWidth(Math.min(400, img.width));
img.set({
    left: 100,
    top: 100,
    objectCaching: false
});    canvas.add(img);
    canvas.setActiveObject(img);

    if (file.type === "image/gif") {
        startGifAnimation();
    }
});
  reader.readAsDataURL(file);
  e.target.value = "";
};

document.querySelector("#delete").onclick = () => {
  const obj = canvas.getActiveObject();
  if (obj) canvas.remove(obj);
};

document.querySelector("#colourButton").onclick = () => {
    document.querySelector("#colour").showPicker();
};


document.querySelector("#colour").oninput = e => {
    const colour = e.target.value;

    const obj = canvas.getActiveObject();

    if (!obj) return;

    if (obj.type === "i-text" &&
        obj.selectionStart !== obj.selectionEnd) {

        obj.setSelectionStyles({
            fill: colour
        });

    } else if (obj.type === "path" || obj.type === "line") {

        obj.set("stroke", colour);

    } else if (obj.type === "group") {

        // Recolour all particles in a spray stroke
        obj.getObjects().forEach(child => {
            child.set("fill", colour);
            child.set("stroke", colour);
        });

    } else {

        obj.set("fill", colour);
    }

    canvas.renderAll();
    snapshot();
};




// FONT SIZE DROPDOWN
const sizeInput = document.querySelector("#fontSize");
const sizeOptions = document.querySelector("#fontSizeOptions");

sizeInput.onclick = () => {
    sizeOptions.style.display = "block";
};

sizeOptions.querySelectorAll("div").forEach(option => {
    option.onclick = () => {
        sizeInput.value = option.textContent;
        sizeInput.dispatchEvent(new Event("change"));
        sizeOptions.style.display = "none";
    };
});

document.addEventListener("click", e => {
    if (!e.target.closest(".font-picker")) {
        sizeOptions.style.display = "none";
    }
});

// EXISTING FONT SIZE FUNCTION
document.querySelector("#fontSize").onchange = e => {
    const obj = canvas.getActiveObject();
    const size = Number(e.target.value);

    if (obj?.type === "i-text") {
        obj.set("fontSize", size);
        canvas.renderAll();
        snapshot();
    } else {
        canvas.freeDrawingBrush.width = size;
    }
};

function format(key, value) {
  const obj = canvas.getActiveObject();
  if (!obj || obj.type !== "i-text") return;
  obj.set(key, value);
  canvas.renderAll();
  snapshot();
}

document.querySelector("#bold").onclick = () => {
  const o = canvas.getActiveObject();
  format("fontWeight", o?.fontWeight === "bold" ? "normal" : "bold");
};

document.querySelector("#italic").onclick = () => {
  const o = canvas.getActiveObject();
  format("fontStyle", o?.fontStyle === "italic" ? "normal" : "italic");
};

document.querySelector("#underline").onclick = () => {
  const o = canvas.getActiveObject();
  format("underline", !o?.underline);
};

function restore(data) {
  restoring = true;
  canvas.loadFromJSON(JSON.parse(data), () => {
    restoring = false;
    canvas.renderAll();
    current.data = canvas.toJSON(["link"]);
    save();
  });
}

document.querySelector("#undo").onclick = () => {
  if (undoStack.length < 2) return;
  redoStack.push(undoStack.pop());
  restore(undoStack.at(-1));
};

document.querySelector("#redo").onclick = () => {
  if (!redoStack.length) return;
  const state = redoStack.pop();
  undoStack.push(state);
  restore(state);
};





document.addEventListener("keydown", e => {

 if (document.body.classList.contains("preview")) {
    e.preventDefault();
    return;
  }

  if (e.target.matches("input,textarea") || e.target.isContentEditable) return;

  const key = e.key.toLowerCase();

  if (e.ctrlKey && key === "z") {
    e.preventDefault();
    document.querySelector("#undo").click();
  } else if (e.ctrlKey && key === "y") {
    e.preventDefault();
    document.querySelector("#redo").click();
  } else if (key === "t") addText();
  else if (key === "d") canvas.isDrawingMode = true;
  else if (key === "v") canvas.isDrawingMode = false;
  else if (key === "x" || key === "delete" || key === "backspace")
    document.querySelector("#delete").click();
  else if (e.ctrlKey && e.shiftKey && key === "n") {
    const name = prompt("Project name?");
    if (name) {
    }
  }
});



document.body.classList.toggle(
    "preview",
    !location.pathname.endsWith("/edit")
);

window.addEventListener("popstate", async () => {
    const match = location.pathname.match(/\/project\/([^/]+)/);
    const slug = match?.[1];
    const id = slug?.match(/-(\d+)$/)?.[1];

    const selected = projects.find(p => String(p.id) === id);

    if (selected) {
        await loadProject(selected, false);
    }
});





init().catch(err => {
  document.querySelector("#status").textContent = "LOAD ERROR";
  console.error(err);
});



// OUPS EDITOR PASSWORD

let editorUnlocked = false;
let artistAccessToken = null;

const artistId = location.pathname.match(/-(\d+)\/edit$/)?.[1];

if (artistId) {
    artistAccessToken = sessionStorage.getItem(`artistToken-${artistId}`);
}

const passwordForm = document.getElementById("passwordForm");
const passwordScreen = document.getElementById("passwordScreen");

const isEditorPage = location.pathname.endsWith("/edit");

if (passwordScreen) {
    passwordScreen.style.display = isEditorPage ? "flex" : "none";
}

if (passwordForm) {
    passwordForm.addEventListener("submit", async function(e) {
        e.preventDefault();

        const password = document.getElementById("editorPassword").value;
        const errorElement = document.getElementById("passwordError");

        errorElement.textContent = "Checking...";

        try {
            const id = location.pathname.match(/-(\d+)\/edit$/)?.[1];

            if (!id) throw new Error("Artist ID not found");

            const response = await fetch(`${API}/artist-login`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    id: Number(id),
                    password: password
                })
            });

            const result = await response.json();

            if (!response.ok || !result.token) {
                throw new Error("Wrong password!");
            }

            artistAccessToken = result.token;
            sessionStorage.setItem(
                `artistToken-${id}`,
                artistAccessToken
            );

            editorUnlocked = true;


            passwordScreen.style.display = "none";

            const project = projects.find(
                p => String(p.id) === String(id)
            );

            if (!project) {
                throw new Error("Artist project not found");
            }

            await loadProject(project, false);

            renderProjects();

            document.getElementById("editorPassword").value = "";
            errorElement.textContent = "";



        } catch (error) {
            errorElement.textContent =
                error.message === "Wrong password!"
                    ? "Wrong password!"
                    : "Could not verify password.";

            console.error(error);
        }
    });
}




// ADD LINK
document.querySelector("#linkButton").addEventListener("click", () => {

    const obj = canvas.getActiveObject();

    if (!obj || obj.type !== "i-text") {
        alert("Select a text object first.");
        return;
    }

    const start = obj.selectionStart;
    const end = obj.selectionEnd;

    if (start === end) {
        alert("Highlight the word you want to link first.");
        return;
    }

    const url = prompt("Enter URL:", "https://");

    if (!url) return;

    const validUrl = /^https?:\/\//i.test(url.trim())
        ? url.trim()
        : "https://" + url.trim();

    // Get existing character styles
    const styles = obj.getSelectionStyles(start, end);

    // Apply link and underline to selected characters
    obj.setSelectionStyles({
    link: validUrl,
    underline: true,
    fill: "#90f97b",
    }, start, end);

    obj.dirty = true;

    canvas.renderAll();

    // Save immediately with custom properties
    current.data = canvas.toJSON(["link"]);

    snapshot();

    console.log("LINK APPLIED:", obj.getSelectionStyles(start, end));

});






// OPEN LINK IN PREVIEW
canvas.on("mouse:up", function(opt) {

    if (!document.body.classList.contains("preview")) return;

    const obj = opt.target;

    if (!obj || obj.type !== "i-text") return;

    const pointer = canvas.getPointer(opt.e);

    const localPoint = obj.toLocalPoint(
        new fabric.Point(pointer.x, pointer.y),
        "left",
        "top"
    );

    const index = obj.getSelectionStartFromPointer(opt.e);

    const styles = obj.getSelectionStyles(index, index + 1);

    const url = styles[0] && styles[0].link;

    if (!url) return;

    window.open(url, "_blank", "noopener,noreferrer");

});














// MOBILE PINCH TO ZOOM


let lastDistance = 0;
let lastCenter = null;
let lastTouch = null;

const canvasScroll = document.querySelector("#canvasScroll");

canvasScroll.addEventListener("touchstart", e => {
    if (e.touches.length === 1) {
        lastTouch = {
            x: e.touches[0].clientX,
            y: e.touches[0].clientY
        };

        lastDistance = 0;
        lastCenter = null;
    }

    if (e.touches.length === 2) {
        const t1 = e.touches[0];
        const t2 = e.touches[1];

        lastDistance = Math.hypot(
            t1.clientX - t2.clientX,
            t1.clientY - t2.clientY
        );

        lastCenter = {
            x: (t1.clientX + t2.clientX) / 2,
            y: (t1.clientY + t2.clientY) / 2
        };

        lastTouch = null;
    }
}, { passive: true });

canvasScroll.addEventListener("touchmove", e => {

    // ONE FINGER: PAN
    if (e.touches.length === 1) {
        e.preventDefault();

        const touch = e.touches[0];

        if (!lastTouch) {
            lastTouch = {
                x: touch.clientX,
                y: touch.clientY
            };
            return;
        }

        const deltaX = touch.clientX - lastTouch.x;
        const deltaY = touch.clientY - lastTouch.y;

        const vpt = canvas.viewportTransform;

        vpt[4] += deltaX;
        vpt[5] += deltaY;

        canvas.setViewportTransform(vpt);

        lastTouch = {
            x: touch.clientX,
            y: touch.clientY
        };

        return;
    }

    // TWO FINGERS: PAN + ZOOM
    if (e.touches.length === 2) {
        e.preventDefault();

        const t1 = e.touches[0];
        const t2 = e.touches[1];

        const distance = Math.hypot(
            t1.clientX - t2.clientX,
            t1.clientY - t2.clientY
        );

        const center = {
            x: (t1.clientX + t2.clientX) / 2,
            y: (t1.clientY + t2.clientY) / 2
        };

        if (!lastCenter || !lastDistance) {
            lastCenter = center;
            lastDistance = distance;
            return;
        }

        const deltaX = center.x - lastCenter.x;
        const deltaY = center.y - lastCenter.y;

        const change = distance / lastDistance;

        const rect = canvas.upperCanvasEl.getBoundingClientRect();

        const vpt = canvas.viewportTransform;

        vpt[4] += deltaX;
        vpt[5] += deltaY;

        canvas.setViewportTransform(vpt);

        if (Math.abs(change - 1) >= 0.005) {
            const zoom = Math.min(
                111,
                Math.max(0.05, canvas.getZoom() * Math.pow(change, 0.8))
            );

            const zoomCenter = new fabric.Point(
                center.x - rect.left,
                center.y - rect.top
            );

            canvas.zoomToPoint(zoomCenter, zoom);
        }

        lastDistance = distance;
        lastCenter = center;

        lastTouch = null;
    }

}, { passive: false });

canvasScroll.addEventListener("touchend", e => {
    lastDistance = 0;
    lastCenter = null;
    lastTouch = null;

    // If one finger remains after a two-finger gesture,
    // initialize its position for continued panning.
    if (e.touches.length === 1) {
        lastTouch = {
            x: e.touches[0].clientX,
            y: e.touches[0].clientY
        };
    }
});

 
