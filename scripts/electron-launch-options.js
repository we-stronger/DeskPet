function buildElectronArgs({ appArgs }) {
  if (appArgs[0] === "--e2e-ux") return ["scripts/e2e-user-experience.js", ...appArgs.slice(1)];
  if (appArgs.some((arg) => /^--smoke-(test|focus-center|focus-immersive|immersive)$/.test(arg))) {
    return ["scripts/smoke.js", ...appArgs];
  }
  return [".", ...appArgs];
}

module.exports = {
  buildElectronArgs,
};
