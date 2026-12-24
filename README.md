# Toybox Bastion

A 3D tower defense game on a tabletop toy diorama, with a hero you steer yourself. Built with Vite, TypeScript, Three.js and Tailwind CSS. All models, textures, effects and sounds are generated in code.

```sh
npm install
npm run dev      # also reachable from a phone on the same network
npm run build    # type-check and bundle into dist/
```

| | Desktop | Touch |
|---|---|---|
| Move hero | WASD or arrow keys | Joystick, bottom left |
| Hero abilities | Q, E | Large round buttons |
| Meteor Strike, Global Freeze | 1, 2 | Small round buttons |
| Build, upgrade, sell | Click a pad or tower | Tap a pad or tower |
| Pause | Esc | Pause button |

Design decisions and how to connect real accounts and payments are in [NOTES.md](NOTES.md).
