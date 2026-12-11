import pkg from "../../package.json";

/**
 * The app's version from `package.json` (spec M67), raised by the pre-commit hook at every commit.
 * Server only: importing it into client code would ship all of `package.json` to the browser.
 */
export const APP_VERSION: string = pkg.version;
