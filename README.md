# Riftbound

Open [the standalone game](dist/index.html) in a modern browser. All graphics, fonts, sound effects and music work offline. Landscape gives the widest view of the arena.

Use WASD or the arrow keys to move. Hold J or the left mouse button to close the distance and chain slashes. Space dashes through attacks. K fires a tracking blast and L casts Eclipse. Escape pauses, C opens the controls and M toggles audio. On touchscreens, use the left stick and tap the skill icons.

Defeat the monsters on each floor, choose a blessing and take down the Ashen King. You gain power, health and mana as you level. If you fall, retry from the start of the current floor with your previous blessings. Reloading the page starts a new run.

## Development

Use Node.js 22.12 or later. Run `npm ci` and `npm run dev` to develop locally. Run `npm run build` to regenerate the portable HTML file. Run `npm test` to check combat rules and progression. With Google Chrome installed, `npm run test:browser` builds the game and plays a complete run using Playwright.

The [art notes](ART.md) list the local assets and their generation prompts. The game uses Cinzel, Inter and Barlow Condensed from Fontsource under the SIL Open Font License.
