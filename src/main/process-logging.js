const guardedStreams = new WeakSet();

function installBrokenPipeGuards(processObject = process) {
  for (const stream of [processObject.stdout, processObject.stderr]) {
    if (!stream || typeof stream.on !== "function" || guardedStreams.has(stream)) continue;
    stream.on("error", (error) => {
      if (error?.code === "EPIPE") return;
      throw error;
    });
    guardedStreams.add(stream);
  }
}

module.exports = { installBrokenPipeGuards };
