// MotionGuard user-facing copy (Contract E). Owner: Axel (ux-accessibility-designer).
// Plain text only. Set with textContent, never innerHTML. {n}-style placeholders
// are filled by fmt(). Page content is data: [{ heading, paragraphs[], list?[] }].

export const COPY = {
  app: {
    title: 'MotionGuard',
    tagline: 'A private motion detector that runs in your browser.',
    intro:
      'MotionGuard watches your webcam for changes in the picture and keeps a short log of when they happen. Everything is processed on this device.',
    scope:
      'It detects pixel change. It does not recognise faces or people, and it is not a security system.',
    sharedComputer: 'Anyone using this browser profile can open the event library.',
    livePreview: 'Live preview',
  },

  nav: {
    label: 'Main',
    skip: 'Skip to main content',
    app: 'App',
    how: 'How it works',
    resources: 'Resources',
    privacy: 'Privacy',
  },

  buttons: {
    start: 'Start Camera',
    stop: 'Stop Camera',
    demo: 'Demo mode (no camera)',
    stopDemo: 'Stop demo',
    clearZone: 'Clear zone',
    deleteEvent: 'Delete',
    deleteAll: 'Reset app data',
    review: 'Review',
    close: 'Close',
    retry: 'Try again',
    reload: 'Reload page',
    persist: 'Keep my events on this device',
  },

  notice: {
    beforeStart:
      'MotionGuard uses your camera only after you press Start Camera. Video is analysed on this device and never uploaded.',
    permissionHint:
      'Your browser will now ask to use the camera. Choose Allow to continue. You can stop at any time.',
    startDisabled: 'Start Camera becomes available when the detector is ready.',
  },

  status: {
    loading: 'Loading the motion detector…',
    loadingProgress: 'Loading the motion detector… {pct}%',
    ready: 'Detector ready. Press Start Camera to begin.',
    workerRestarting: 'The detector stopped responding. Restarting it…',
    workerRestarted: 'The detector was restarted. Detection continues.',
    workerFailed: 'The detector could not be restarted. Reload the page to try again.',
    cameraOff: 'Camera off.',
    cameraStarting: 'Starting the camera…',
    cameraOn: 'Camera on. Press Escape or Stop Camera to turn it off.',
    demoOn: 'Demo mode is on. This is a made-up scene, not your camera.',
    demoOff: 'Demo mode is off.',
    trackEnded:
      'The camera stopped. It may have been unplugged, or camera access was turned off. Check it, then press Start Camera.',
    stoppedHidden: 'Camera turned off because this tab was hidden.',
    motion: 'Motion detected.',
    eventSaved: 'Event saved on this device.',
    eventSavedNoSnapshot: 'Event saved on this device, without a snapshot.',
    eventDeleted: 'Event deleted.',
    allDeleted: 'All MotionGuard data on this device was deleted.',
    zoneSet: 'Focus Zone set. Motion outside it is ignored.',
    zonePreset: 'Focus Zone: {name}. Motion outside it is ignored.',
    zoneCleared: 'Focus Zone cleared. The whole picture is watched.',
    storageUnavailable:
      'Events cannot be saved in this browser window. Detection still works, but nothing will be kept.',
    storagePersistGranted: 'Your browser will try to keep saved events.',
    storagePersistDenied: 'Your browser did not agree to keep events permanently. They may be cleared if space runs low.',
  },

  indicator: {
    cameraOn: 'Camera on',
    cameraOnLong: 'Camera ON, detecting motion locally',
    demoOn: 'Demo mode (no camera)',
    privacyBadge: 'Processed on this device. Nothing is uploaded.',
    privacyShort: 'On-device only',
    titlePrefix: '● ',
  },

  motion: {
    label: 'Motion',
    idle: 'Idle',
    watching: 'Watching',
    detected: 'Motion detected',
    warmup: 'Learning the scene…',
    // Short values shown after the label: "Motion: Detected".
    values: { idle: 'Idle', watching: 'Watching', detected: 'Detected', warmup: 'Learning the scene…' },
    eventCounter: 'Events this session',
    eventCounterTotal: 'Saved events',
  },

  perf: {
    heading: 'Performance',
    fps: 'Frames per second',
    workerMs: 'Worker time (ms per frame)',
    wasmMemory: 'Wasm memory (MB)',
    liveMats: 'Live Mats (OpenCV objects)',
    help: 'Live Mats and Wasm memory should stay steady. If they keep growing, something is leaking.',
  },

  settings: {
    heading: 'Settings',
    saved: 'Settings are saved on this device.',
    sensitivity: {
      label: 'Sensitivity',
      help: 'Higher catches subtle motion but gives more false alarms from camera noise and changing light. Lower ignores small changes but may miss slow or faint movement.',
      // Shown under the slider while MOG2 is selected (the slider is off).
      mog2Note: 'Sensitivity only applies to frame differencing. Background subtraction (MOG2) adapts on its own.',
    },
    minAreaPct: {
      label: 'Minimum object size (% of the watched area)',
      help: 'Higher ignores small things like leaves or pets, but can miss a person far from the camera. Lower catches more, including noise.',
    },
    cooldownSec: {
      label: 'Cooldown (seconds)',
      help: 'The least time between saved events. Prevents hundreds of near-identical events from one movement. 0 turns it off.',
    },
    triggerFrames: {
      label: 'Frames to confirm',
      help: 'How many frames in a row must show motion before an event starts. Higher avoids one-frame flickers but reacts slightly later.',
    },
    method: {
      label: 'Detection method',
      help: 'Frame differencing compares each frame with a recent one: simple and quick, but a person who stays still fades away. Background subtraction (MOG2) learns the scene: better for slow movement, but needs a few seconds to warm up and uses more processing.',
      diff: 'Frame differencing',
      mog2: 'Background subtraction (MOG2)',
    },
    roi: {
      label: 'Focus Zone',
      help: 'Drag a rectangle on the picture. Motion outside it is ignored. Use it to skip a window, a TV or a busy street.',
      none: 'No zone: the whole picture is watched.',
      active: 'Focus Zone is on.',
      keyboardNote: 'No mouse or touch? Pick a preset from the list instead. It does the same as dragging.',
      presetsLabel: 'Focus Zone preset',
      presets: {
        full: 'Whole picture (no zone)',
        center: 'Center',
        left: 'Left half',
        right: 'Right half',
        top: 'Top half',
        bottom: 'Bottom half',
        custom: 'Custom (drawn on the picture)',
      },
    },
    saveSnapshots: {
      label: 'Save snapshots',
      help: 'Keeps one small photo at the start of each event, on this device only. Turn off to save just the time and size of the motion.',
    },
    stopWhenHidden: {
      label: 'Stop camera when tab is hidden',
      help: 'Turns the camera off when you switch to another tab. Recommended. Browsers also slow down hidden tabs, so detection would be unreliable anyway.',
    },
  },

  timeline: {
    heading: 'Event library',
    description: 'Motion events saved in this browser, newest first.',
    empty: 'No events yet. Start the camera or try demo mode, and events will appear here.',
    where: 'Stored only in this browser. Not uploaded.',
    loadMore: 'Show older events',
    eventLabel: 'Motion at {time}',
    thumbAlt: 'Motion at {time}, {count} region(s)',
    deleteLabel: 'Delete event from {time}',
    noSnapshot: 'No snapshot saved',
    noSnapshotAlt: 'No snapshot for the event at {time}',
    detailsTime: 'Time',
    detailsDuration: 'Duration',
    detailsRegions: 'Regions',
    detailsPeak: 'Peak motion',
    reviewTitle: 'Event at {time}',
    durationSec: '{n} s',
  },

  dialogs: {
    reset: {
      title: 'Reset app data?',
      body: 'This deletes every saved event, snapshot and setting on this device. It cannot be undone.',
      confirm: 'Delete everything',
      cancel: 'Cancel',
    },
    deleteEvent: {
      title: 'Delete this event?',
      body: 'The event and its snapshot will be removed from this device. It cannot be undone.',
      confirm: 'Delete event',
      cancel: 'Cancel',
    },
  },

  toast: {
    eventSaved: 'Event saved',
    eventDeleted: 'Event deleted',
    allDeleted: 'App data reset',
  },

  banner: {
    storageBlocked: 'MotionGuard is open in another tab. Close the other tab, then reload this page.',
    storageVersionChange: 'A newer version of MotionGuard opened in another tab. Reload this page to continue.',
    storageFull:
      'Storage is full, so the oldest events were deleted to make room. You can keep fewer events or turn off snapshots in Settings.',
    storageUnavailable:
      'Events cannot be saved in this browser window (private mode can cause this). Detection still works, but nothing will be kept.',
    cameraUnsupportedUI:
      'This browser cannot show a camera permission prompt here. Try a regular browser window, or use demo mode.',
  },

  // Keyed by cameraErrorCode(). Each: what happened + what to do. `fix` is optional extra steps.
  cameraErrors: {
    NotAllowedError: {
      message: 'Camera access is turned off for this site. Allow the camera in your browser, then press Start Camera.',
      fix: [
        'Chrome or Edge: select the icon left of the address bar, then Site settings, then set Camera to Allow.',
        'Firefox: select the camera icon in the address bar, remove the blocked setting, then try again.',
        'Safari: choose Safari, then Settings for This Website, then set Camera to Allow.',
      ],
    },
    NotFoundError: {
      message: 'No camera was found. Connect a camera, then press Start Camera. You can also try demo mode.',
    },
    NotReadableError: {
      message: 'The camera is being used by another app or tab. Close it, then press Start Camera.',
    },
    OverconstrainedError: {
      message: 'Your camera does not support the needed picture size. Try another camera.',
    },
    SecurityError: {
      message: 'The browser blocked camera use on this page. Open MotionGuard directly in its own tab, then try again.',
    },
    AbortError: {
      message: 'The camera could not start. Press Start Camera to try again.',
    },
    NotSupportedError: {
      message: 'This browser cannot ask for camera access here. Try a regular browser window, or use demo mode.',
    },
    TypeError: {
      message: 'The camera is not available on this page. Open MotionGuard from an https:// address or from localhost.',
    },
    InsecureContext: {
      message: 'The camera only works on a secure page. Open MotionGuard from an https:// address or from localhost.',
    },
    Unknown: {
      message: 'The camera could not start. Press Start Camera to try again.',
    },
  },

  // Keyed by db error code (DOMException name, or 'blocked').
  storageErrors: {
    QuotaExceededError: {
      message: 'Storage is full. Delete some events or turn off snapshots in Settings, then try again.',
    },
    VersionError: {
      message: 'This browser holds data from a newer version of MotionGuard. Reload the page, or use Reset app data.',
    },
    InvalidStateError: {
      message: 'Saved events are not available right now. Reload the page. In private mode, nothing can be saved.',
    },
    UnknownError: {
      message: 'Something went wrong while saving. Reload the page and try again.',
    },
    blocked: {
      message: 'MotionGuard is open in another tab. Close the other tab, then try again.',
    },
    Unknown: {
      message: 'Events could not be saved or read. Reload the page and try again.',
    },
  },

  errors: {
    detectorLoad: 'The motion detector did not load. Reload the page to try again.',
    detectorFailed: 'The detector stopped working. Reload the page to try again.',
    technicalDetails: 'Technical details',
  },

  footer: {
    line: 'MotionGuard is a learning project for CAI 2840 Computer Vision. Not a security system.',
    source: 'Source code',
    sourceUrl: 'https://github.com/jennidivam/MotionGuard-CV-Final',
  },

  pages: {
    how: {
      title: 'How it works',
      lead: 'From webcam to motion event, in plain language.',
      sections: [
        {
          heading: 'The big picture',
          paragraphs: [
            'Your webcam sends a stream of pictures called frames. MotionGuard shrinks each frame, compares it with earlier ones, and finds the areas that changed. If enough of the picture changes for long enough, it saves an event with the time and, if you allow it, a small snapshot.',
            'Everything happens in your browser. There is no server doing the work.',
          ],
        },
        {
          heading: 'The steps, one frame at a time',
          paragraphs: ['OpenCV.js (the OpenCV computer vision library, built for browsers) runs these steps on every frame:'],
          list: [
            'Grayscale: colour is dropped. Motion is a change in brightness, and one channel is cheaper to compare than three.',
            'Blur: a soft blur hides camera noise, so tiny flickers are not mistaken for movement.',
            'Difference: each pixel is compared with the same pixel in a reference. Frame differencing uses a recent frame. Background subtraction (MOG2) uses a learned model of the empty scene.',
            'Threshold: pixels that changed more than the sensitivity limit become white. Everything else becomes black.',
            'Morphology: small white specks are removed and nearby blobs are joined, so one person becomes one shape.',
            'Contours: the outlines of the white shapes are found.',
            'Boxes: shapes smaller than the minimum object size are dropped. The rest get a rectangle drawn around them.',
          ],
        },
        {
          heading: 'What is WebAssembly?',
          paragraphs: [
            'WebAssembly (Wasm) is a compact format that lets browsers run code written in languages like C++ at close to native speed, inside the same safety sandbox as web pages. OpenCV is written in C++, so OpenCV.js ships it as WebAssembly.',
          ],
        },
        {
          heading: 'Why a Web Worker?',
          paragraphs: [
            'Image processing is heavy. If it ran on the main page, buttons and video would stutter. A Web Worker is a separate background thread: the page sends it a frame, the worker finds the boxes and sends them back. The page stays smooth. If the worker stops responding, MotionGuard restarts it automatically.',
          ],
        },
        {
          heading: 'Where events are stored',
          paragraphs: [
            'Events and snapshots are saved in IndexedDB, a database built into your browser. It lives on this device and belongs to this site only. Each event is saved together with its snapshot, so you never get one without the other. You can delete one event, or reset everything.',
          ],
        },
        {
          heading: 'Choosing settings: trade-offs',
          paragraphs: [
            'Sensitivity: higher catches subtle motion but gives more false alarms from noise and lighting. Lower is calmer but may miss slow or faint movement.',
            'Minimum object size: higher ignores leaves and pets but can miss a person far away. Lower catches more but also more noise.',
            'Cooldown and Frames to confirm: these keep one movement from creating dozens of events, at the cost of a slightly later start.',
            'Focus Zone: restricts watching to one rectangle, which is the most effective way to ignore a window or screen.',
          ],
        },
        {
          heading: 'Limitations',
          paragraphs: [
            'MotionGuard sees pixel change, not meaning. It does not know whether something is a person, a pet or a curtain.',
            'Light changes, shadows, reflections and screens can cause false alarms. A person standing very still can be missed, especially with frame differencing.',
            'It only works while this tab is open and the camera is on. It is a learning project, not a security or safety system. Do not rely on it to protect people or property.',
          ],
        },
      ],
    },

    resources: {
      title: 'Resources',
      lead: 'Official documentation behind this project.',
      groups: [
        {
          heading: 'Official documentation',
          links: [
            { label: 'OpenCV.js tutorials (4.13.0)', url: 'https://docs.opencv.org/4.13.0/d5/d10/tutorial_js_root.html', note: 'The image-processing steps used here.' },
            { label: 'WebAssembly', url: 'https://webassembly.org/', note: 'What Wasm is and how it stays safe.' },
            { label: 'MDN: Web Workers API', url: 'https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API', note: 'Running work off the main thread.' },
            { label: 'MDN: IndexedDB API', url: 'https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API', note: 'The in-browser database for events.' },
            { label: 'MDN: getUserMedia()', url: 'https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia', note: 'How the camera is requested.' },
            { label: 'Chrome DevTools: view and edit IndexedDB', url: 'https://developer.chrome.com/docs/devtools/storage/indexeddb', note: 'Inspect what MotionGuard stores.' },
            { label: 'Netlify docs', url: 'https://docs.netlify.com/', note: 'Where this static site is hosted.' },
          ],
        },
        {
          heading: 'Course and project',
          links: [
            { label: 'CAI 2840 Computer Vision final exam guide', url: null, note: 'Course material. No public link.' },
            { label: 'MotionGuard on GitHub', url: 'https://github.com/jennidivam/MotionGuard-CV-Final', note: 'Source code for this project.' },
          ],
        },
      ],
      externalNote: 'Links open other websites. MotionGuard itself never contacts them.',
      newTab: '(opens in a new tab)',
    },

    privacy: {
      title: 'Privacy',
      lead: 'Short version: your camera pictures stay on your device.',
      sections: [
        {
          heading: 'What MotionGuard does',
          paragraphs: [
            'The camera turns on only after you press Start Camera, and the browser asks you first. A visible Camera on indicator shows whenever it is running. Stop Camera turns it off.',
            'Video is processed inside your browser. Nothing is uploaded, and the page is not allowed to contact other servers.',
          ],
        },
        {
          heading: 'What is saved',
          paragraphs: [
            'Events (time, size and place of motion) and optional small snapshots are saved in this browser\'s IndexedDB, on this device only. Your settings are saved there too. Nothing is saved while the camera is off.',
            'This data is not encrypted. Anyone who can open this browser profile can view it.',
          ],
        },
        {
          heading: 'What is not used',
          paragraphs: ['No accounts, analytics, cookies, tracking, web fonts or content from other websites. All code, including OpenCV.js, is served from this site.'],
        },
        {
          heading: 'How to delete your data',
          paragraphs: [
            'Delete one event from the event library, or use Reset app data to remove all events, snapshots and settings.',
            'You can also clear this site\'s data in your browser settings.',
          ],
        },
        {
          heading: 'Please be considerate',
          paragraphs: [
            'Point the camera only at spaces you control, and tell people who may be in view. Do not use MotionGuard to watch people without their knowledge.',
            'MotionGuard is a learning project. It is not a security system and can miss movement or raise false alarms.',
          ],
        },
      ],
    },
  },
};

const CAMERA_FALLBACK = 'Unknown';

// camera error code -> { message, fix? }. Falls back to Unknown.
export function cameraError(code) {
  return COPY.cameraErrors[code] || COPY.cameraErrors[CAMERA_FALLBACK];
}

// storage error code (or err itself) -> { message }. Falls back to Unknown.
export function storageError(codeOrErr) {
  const code = codeOrErr && typeof codeOrErr === 'object' ? codeOrErr.code || codeOrErr.name : codeOrErr;
  return COPY.storageErrors[code] || COPY.storageErrors.Unknown;
}

// fmt('Motion at {time}', { time: '14:32' }) -> 'Motion at 14:32'
export function fmt(template, values = {}) {
  return String(template).replace(/\{(\w+)\}/g, (m, k) => (k in values ? String(values[k]) : m));
}
