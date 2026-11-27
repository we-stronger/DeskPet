const { useTestProfile } = require("./electron-check-profile");

useTestProfile("smoke");
require("../src/main");
