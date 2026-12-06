/**
 * The page's first lines. Nothing of the app is loaded before `enter` has answered: inside the installed app it
 * may first take what the package hands over, or send the page on to the site (lib/app-enter.ts), and the app's
 * own modules read the device's storage as soon as they are loaded.
 */
import { bootFailed, enter } from './lib/app-enter.js';

void enter()
  .catch(() => true)
  .then((show) => {
    // the app is a file of its own: when it does not arrive, the page says so instead of staying empty
    if (show) import('./boot.js').catch(bootFailed);
  });
