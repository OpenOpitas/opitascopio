<div align="center">

<img src="src/app/icono-192.png" width="112" alt="Opitascopio logo: a magnifying glass over cells">

# Opitascopio

**Your phone and a microscope, turned into a histology slide scanner.**

An open project by [OpenOpitas](https://github.com/openopitas) · [Español](README.md)

[![Apache 2.0 license](https://img.shields.io/badge/license-Apache%202.0-40308c)](LICENSE)
[![Tests](https://github.com/openopitas/opitascopio/actions/workflows/pruebas.yml/badge.svg)](https://github.com/openopitas/opitascopio/actions/workflows/pruebas.yml)
![No dependencies](https://img.shields.io/badge/dependencies-none-0b7350)

</div>

## Install it on your phone

<a href="https://openopitas.github.io/opitascopio/"><img src="docs/imagenes/instalar.png" width="300" align="right" alt="Sheet with the QR code to install Opitascopio"></a>

1. **On your phone, open <https://openopitas.github.io/opitascopio/>.** On a computer, point your phone camera at the code.
2. **Follow the three steps on the screen.** It recognises your phone and shows what to tap. The app is in Spanish.
3. **Open it from its icon,** like any other app.

It is free, needs no account or app store, and then works offline. You do not have to download anything from this GitHub page.

**Already have it?** The app announces new versions on its main screen. How to update, and how to keep the project alive over the years: [continuity guide (Spanish)](docs/continuidad.md).

<br clear="right">

## What it is

Slide scanners cost thousands of dollars. Opitascopio does something similar with what a lab or classroom already has: rest your phone on the eyepiece, move the slide by hand, and the app takes the photos, stitches them and gives you one large image to explore, measure and annotate.

<div align="center">
<img src="docs/imagenes/escanear.jpg" width="230" alt="Scanning screen: the frame points to the next spot">
<img src="docs/imagenes/visor.jpg" width="230" alt="Viewer: the stitched slide, with scale and magnifications">
<img src="docs/imagenes/laminas.jpg" width="230" alt="List of saved slides">

<sub>Pictures made with the simulated microscope that ships with the project.</sub>
</div>

> [!IMPORTANT]
> This is for **studying and teaching**. It is not validated for diagnosis and it is not a medical device.

The app, the code and its comments are in Spanish. Translating the interface is one of the [contributions we would love](CONTRIBUTING.en.md).

## What it does

- **Tracks the slide from the image alone.** No motors or sensors, so almost any microscope works.
- **Takes each photo by itself** once the picture is still and sharp, and suggests where to go next.
- **Corrects a tilted phone.** It learns how the camera sits on the eyepiece and straightens every image.
- **Stitches properly:** position, rotation, lens, shading, brightness and colour, measured between neighbouring photos.
- **Handles large slides.** Tested on a computer with thousands of photos: taking the last one costs almost the same as taking the first.
- **Looks after your work.** It saves each photo on the spot, tells you if one did not fit, has a recycle bin and makes backups.
- **Helps you study:** a viewer with magnifications, ruler, labels, quizzes, and export to PNG, TIFF and data.
- **Exports the whole slide at full size,** without losing anything, for QuPath or ImageJ.
- **Shares a slide as a single HTML file,** with zoom and labels, that opens offline.
- **Also builds slides from a video** recorded with the regular camera.
- **Stays private.** No accounts or ads, and nothing goes to the internet. Your slides stay on the phone; if you agree to record a test, that recording stays on your phone or your computer, depending on how you open the app.

## What you need

| | |
|---|---|
| Phone | iPhone with iOS 16.4 or later, or Android with Chrome. **We recommend iPhone:** it is the most tested |
| Microscope | Any transmitted-light microscope, 4× to 100×. Oil immersion at 100× still needs real testing |
| Adapter | One that holds the phone on the eyepiece. It works without one if you hold the phone very steady |
| Computer | **Not needed.** Only if you prefer to serve the app from yours: Windows or Mac, on the same Wi-Fi |

## Getting started

**Phone only.** This is the easiest way: [install it on your phone](#install-it-on-your-phone). The page only delivers the app: your photos and slides never leave the phone. Save a backup now and then from **Ajustes → Copiar todo**, because browsers may clear their data.

**Windows computer, nothing to install.** Download `Opitascopio-…-Windows.zip` from [Releases](https://github.com/openopitas/opitascopio/releases), extract it, double-click **Iniciar prueba** and scan the code with your phone.

**From source.** You only need [Node.js](https://nodejs.org) 20 or later. There is nothing to build and there are no dependencies.

```
git clone https://github.com/openopitas/opitascopio.git
cd opitascopio
npm run telefono     # open the app for use on your phone
npm start            # this computer only, with a simulated microscope
npm test             # automated tests
```

Your browser will warn that the connection is not private. That is expected: your own computer creates the certificate, because phones only lend the camera to `https` pages.

## How well it works

It has been used on real phones, one iPhone and one Android. The figures below come from **simulated tests**, where the right answer is known:

| Test | Result |
|---|---|
| 28 difficult situations, with 3 random seeds, as with a phone | 84 of 84 passed, no misplaced photo |
| Typical mismatch between the stitched slide and the true one | under 1 pixel, for 640-pixel photos |
| Hand-held phone, tilted and shaking | 16 to 22 photos in 30 to 40 seconds |
| Slide built from a 24-second hand-held video | 13 photos in a single canvas |

The phone-only version has been used on one iPhone and one Android. Version 1.2.0 has been used on an iPhone with a 232-photo slide. The fixes in 1.2.1, straightening huge slides and scanning from a video have been checked on a computer: they **still need trying on real phones**.

Details, and what is **not** proven, are in [docs/pruebas.md](docs/pruebas.md) (in Spanish).

## Limits

- **Measurements in microns are approximate.** Calibrating with a stage micrometer is not possible yet.
- Many browsers, such as Safari, do not allow focus control, so the app sometimes asks you to turn the fine focus knob.
- It has been tested with few microscopes. Yours may behave differently: [tell us](CONTRIBUTING.en.md).
- With hundreds of photos, the overall shape of the slide is slightly distorted: about 0.6% with a thousand. No seams are visible, and the app can straighten it if the phone stayed fixed.
- Fluorescence, phase contrast, polarisation and stereo microscopes are out of scope.

## Taking part

What we need most is **different microscopes**: tell us how it went with yours, even if it failed. Printable adapters, translations, slide labels and code are welcome too. Start with [CONTRIBUTING.en.md](CONTRIBUTING.en.md).

## Credits and license

Opitascopio is a project by **[OpenOpitas](https://github.com/openopitas)**, an open community for open source research and development. The people behind it are listed in [AUTORES.md](AUTORES.md).

It is released under the [Apache 2.0 license](LICENSE): you may use, study, change and share it, including in your own products. In return, any copy or modified version you distribute must include the license, keep the OpenOpitas credits found in [NOTICE](NOTICE) and state what you changed.

To cite it in a class or publication, see [CITATION.cff](CITATION.cff).
