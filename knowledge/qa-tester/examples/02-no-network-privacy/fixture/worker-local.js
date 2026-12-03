// Classic worker that never touches the network.
self.onmessage = (e) => postMessage(e.data * 2);
