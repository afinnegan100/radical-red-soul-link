# Radical Red Soul Link

Open `dist/index.html` in a browser. This static app has no installation or build step.

Use **Import save** to select your emulator's in-game battery save after saving in Radical Red. The app reads the trainer ID and randomizer settings locally, then derives the abilities and level-up moves for each species. Choose a location to log a catch and use the evolution buttons to preview its family. The level cap filters level-up and pre-evolution moves. TM, tutor, egg, and event availability depends on game progress.

The encounter box, level cap, and decoded save settings are stored in this browser. Importing a different save applies its randomizer settings to the existing encounter box.

Species, sprites, move data, and randomizer tables come from [Radical Red Dex](https://github.com/JwowSquared/Radical-Red-Pokedex/tree/488a0918194d567b5f7b02c396118d51fb9c81ce). To regenerate the bundled data from a local checkout of that revision, run `node build-data.cjs <checkout-path>`.
