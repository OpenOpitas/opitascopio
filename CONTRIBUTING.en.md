# How to take part

[Español](CONTRIBUTING.md)

Thank you for being here. You do not need to know how to code to help.

## What helps most

1. **Try it with your microscope** and tell us how it went, using the [“Mi microscopio” form](https://github.com/openopitas/opitascopio/issues/new/choose). A failure is just as useful.
2. **3D-printable adapters** for your microscope model.
3. **Translating** the app or the documentation.
4. **Labelling slides** or correcting the names of structures.
5. **Code**: bugs, performance, accessibility.

You can write issues and pull requests in English or Spanish.

## When something fails

The app can record what happened, which is worth more than any description:

1. Open it with the QR code and accept the recording.
2. When something goes wrong, tap **“Esto salió mal”**.
3. When you finish, press **“Guardar resultados”** on the computer.

> [!WARNING]
> That file contains images of your slide. **Do not upload it** if a label, a name or any patient data can be seen. When in doubt, describe it in words.

## Changing the code

You need Node.js 20 or later. There are no dependencies and no build step.

```
npm start     # http://localhost:5190
npm test      # must pass before you propose a change
```

1. Read the [technical guide](AGENTS.md) (in Spanish): a map of the code and its rules.
2. Make a branch with one small change and a single purpose.
3. Check what the table in [docs/pruebas.md](docs/pruebas.md) asks for. If you touch the engine, use three seeds or more.
4. In the pull request, say what you really tested, what you only simulated and what you could not check.
5. Add your name to [AUTORES.md](AUTORES.md) if you wish.

### House rules

- **Plain Spanish** in the interface, comments and names. No jargon on screen.
- **No dependencies.** If you think one is needed, open a proposal first.
- **A misplaced photo without a warning is the worst possible bug.** If the image does not allow a decision, ask or flag it.
- **Be truthful about testing**, always separating simulated from real.
- Credit belongs to people and communities: do not add automatic tool signatures to commits or files.

## Licensing of contributions

Your contributions are released under the project's [Apache 2.0 license](LICENSE), as described in its section 5. Only contribute what you have the right to share. New source files start with this line:

```
Opitascopio, © 2026 OpenOpitas y colaboradores. SPDX-License-Identifier: Apache-2.0
```

By taking part you agree to the [code of conduct](CODE_OF_CONDUCT.md).
