# SV Draft Picker

A turn-based draft tool for building Pokémon Scarlet/Violet teams with a friend. Each turn you're offered random Pokémon and pick one, until both teams are full.

**Play:** https://mohg1526.github.io/sv-draft-picker/

## Modes
- Classic, Region Wheel, Type Wheel (each player has their own wheel, repeats optional)
- Secret Abilities (random abilities shown in a private window)
- Ability Swap (take an ability from the Pokémon you passed on)
- Mystery Box: the Pokémon stays hidden until you pick; the clue is its types, the game it first appeared in (DLC Pokémon count as the main game), both, or only its base stats (Stat Line)
- Stat Budget, rerolls, and filters for legendaries, paradox Pokémon, evolution stage and more

## Online play
One player clicks **Host online game** and gets a 5-letter code. The other opens the same page, types the code under "Joining a friend's online game?" and clicks **Join**. Both of you see every spin and every set of options, but not which Pokémon the other picks, until **Reveal teams** at the end.

The connection uses [PeerJS](https://peerjs.com/) to introduce the two browsers; after that they talk directly. Nothing is stored on a server.

## Data
Pokémon, stats and abilities come from [PokeAPI](https://pokeapi.co/). `tools/build_data.py` rebuilds `data.js` from PokeAPI's CSV tables. Pokémon is © Nintendo, Game Freak and The Pokémon Company; this is a free fan tool and isn't affiliated with them.
