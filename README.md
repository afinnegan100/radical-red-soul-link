# Radical Red Soul Link

Open `dist/index.html` in a browser. This static app has no installation or build step.

## GitHub Pages

In the GitHub repository, open **Settings → Pages** and choose **GitHub Actions** as the source. Run **Deploy GitHub Pages** from the Actions tab for the first deployment. Changes to `dist/` on `main` deploy automatically after that. The workflow publishes only the static app in `dist/`.

The site URL has its own browser storage. Each player can import their own save, and each browser profile keeps its own encounter box.

Use **Import save** to select your emulator's in-game battery save after saving in Radical Red. The app reads the trainer ID and randomizer settings locally, then derives the abilities and level-up moves for each species.

In **Encounters**, choose a location and species, then enter the catch's ability, held item, nature, and moves. Evolution buttons preview the family's possible abilities and learnsets. The level cap filters level-up and pre-evolution moves.

In **Box & Team**, add up to six caught Pokémon to your team. Each team card shows its moves and six calculated stats. All catches follow the current level cap. Stats use Min Grinding Mode with 31 IVs and 0 EVs in every stat. Open a catch and choose **Evolve** to record a direct evolution. Level-based options unlock at the listed level cap. Confirm the evolved form to keep its team membership, item, nature, and moves and use the new form's abilities.

The encounter box, level cap, and decoded save settings are stored in this browser. Importing a different save updates encounter previews. Recorded catch abilities and other catch details are saved separately.

Use **Export encounters** to download a JSON backup of your catches, team, level cap, and decoded randomizer settings. Use **Import encounters** to restore it in any browser. Import replaces the current encounter box and run settings after confirmation. The JSON does not include the emulator save file.

Use the catch editor to set a nickname or mark a Pokémon Dead. Dead Pokémon stay in the box and are removed from the team.

Species, sprites, move data, and randomizer tables come from [Radical Red Dex](https://github.com/JwowSquared/Radical-Red-Pokedex/tree/488a0918194d567b5f7b02c396118d51fb9c81ce). To regenerate the bundled data from a local checkout of that revision, run `node build-data.cjs <checkout-path>`.
