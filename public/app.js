
const $ = (id) => document.getElementById(id);

const slider = $("speedSlider");

let currentRun = false;
let currentFrequency = 0;
let commandInProgress = false;
let lastCommandTime = 0;
let commandVersion = 0;
let pollInProgress = false;

const POLL_INTERVAL = 4000;
const COMMAND_SETTLE_TIME = 5000;

function toast(message) {
    const el = $("toast");
    el.textContent = message;
    el.classList.add("show");

    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => {
        el.classList.remove("show");
    }, 3000);
}

function setConnection(online, text) {
    $("connectionDot").className =
        `pulse ${online ? "online" : "offline"}`;

    $("connectionText").textContent = text;
}

function renderRun(run) {
    currentRun = Boolean(run);

    $("runTag").textContent =
        currentRun ? "RUNNING" : "STOPPED";

    $("runTag").className =
        currentRun ? "tag running" : "tag";

    $("statusRing").classList.toggle(
        "running",
        currentRun
    );

    $("stateIcon").textContent =
        currentRun ? "▶" : "Ⅱ";

    $("stateTitle").textContent =
        currentRun ? "Motor running" : "Motor stopped";

    $("stateDescription").textContent =
        currentRun
            ? "Run command is active"
            : "Drive is not running";

    $("powerButton").classList.toggle(
        "is-running",
        currentRun
    );

    $("powerButtonText").textContent =
        currentRun ? "STOP MOTOR" : "START MOTOR";
}

function renderFrequency(hz) {
    currentFrequency = Number(hz);

    $("speedValue").textContent =
        currentFrequency.toFixed(1);

    slider.value = String(currentFrequency);
}

async function api(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        }
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(
            data.error || `Request failed (${response.status})`
        );
    }

    return data;
}

// Read the latest Blynk values.
// Never allow an old response to overwrite a newer command.
async function refresh() {
    if (pollInProgress || commandInProgress) return;

    if (Date.now() - lastCommandTime < COMMAND_SETTLE_TIME) {
        return;
    }

    pollInProgress = true;

    const versionAtStart = commandVersion;

    try {
        const data = await api("/api/status");

        // Ignore stale responses.
        if (versionAtStart !== commandVersion) return;

        // Do not overwrite a slider currently being adjusted.
        const sliderBeingEdited =
            document.activeElement === slider;

        setConnection(true, "Blynk connected");

        renderRun(data.run);

        if (!sliderBeingEdited) {
            renderFrequency(data.frequencyHz);
        }

        slider.min = data.minFrequencyHz;
        slider.max = data.maxFrequencyHz;

        $("minLabel").textContent =
            `${data.minFrequencyHz} Hz`;

        $("maxLabel").textContent =
            `${data.maxFrequencyHz} Hz`;

        $("lastUpdate").textContent =
            new Date(data.updatedAt).toLocaleTimeString();

    } catch (error) {
        setConnection(false, "Cloud connection issue");
        $("lastUpdate").textContent = "Unable to read Blynk";

    } finally {
        pollInProgress = false;
    }
}

// Send one command to the backend.
async function sendControl(payload) {
    if (commandInProgress) return;

    commandInProgress = true;
    commandVersion++;
    lastCommandTime = Date.now();

    $("powerButton").disabled = true;
    $("applySpeed").disabled = true;

    try {
        await api("/api/control", {
            method: "POST",
            body: JSON.stringify(payload)
        });

        if (payload.frequencyHz !== undefined) {
            currentFrequency = Number(payload.frequencyHz);

            $("speedValue").textContent =
                currentFrequency.toFixed(1);

            slider.value = String(currentFrequency);

            toast(
                `Frequency command sent: ${currentFrequency.toFixed(1)} Hz`
            );
        }

        if (payload.run !== undefined) {
            renderRun(Number(payload.run) === 1);

            toast(
                Number(payload.run) === 1
                    ? "Motor RUN command sent."
                    : "Motor STOP command sent."
            );
        }

        $("lastUpdate").textContent = "Command sent to Blynk";

    } catch (error) {
        toast(`Command failed: ${error.message}`);

    } finally {
        commandInProgress = false;

        $("powerButton").disabled = false;
        $("applySpeed").disabled = false;
    }
}

// Update only the displayed slider value while dragging.
slider.addEventListener("input", () => {
    $("speedValue").textContent =
        Number(slider.value).toFixed(1);
});

// Apply the selected frequency to Blynk V1.
$("applySpeed").addEventListener("click", () => {
    const selectedFrequency = Number(slider.value);

    if (!Number.isFinite(selectedFrequency)) {
        toast("Invalid frequency.");
        return;
    }

    sendControl({
        frequencyHz: selectedFrequency
    });
});

// Motor ON/OFF uses Blynk V0.
$("powerButton").addEventListener("click", () => {
    sendControl({
        run: currentRun ? 0 : 1
    });
});

// Initial cloud read.
refresh();

// Periodic refresh, without interrupting slider commands.
setInterval(refresh, POLL_INTERVAL);
