# Night Shift · TheAnalysts

An interactive 3D investigation into overnight stock market returns, built for the ADA data story.

[Play Night Shift](https://theanalysts-night-shift.vercel.app/)

## Run locally

From the `Night Shift` folder, start a local server with Python 3:

```sh
python3 -m http.server 8769 --bind 127.0.0.1 --directory web
```

Open [localhost:8769](http://127.0.0.1:8769/) and click **Start**. If port 8769 is already in use, choose another port in the command and URL. On Windows, use `py -3` in place of `python3` if needed.

The web build is included. Use the local server so the browser can load the 3D models and PDF files over HTTP.

## Project layout

```text
Night Shift/
├── blender/
│   └── Bureau-Enquete-Interactif.blend   Editable scene
├── src/
│   ├── room.js                           Cameras, interactions, lighting and loading
│   ├── pdf-reader.js                     PDF pages and selectable text
│   └── dossier-digits.json               Geometry outlines for the 3D numbers
├── web/
│   ├── index.html                        Entry screen and navigation
│   ├── styles.css                        Interface styles
│   ├── engine.js                         Generated browser bundle
│   ├── dossiers/                        PDFs used by the investigation
│   └── media/                           Models, lightmaps and scene configuration
├── package.json
└── package-lock.json
```

## Make changes

- **Dossiers** — replace a PDF in `web/dossiers/` under the same filename. Export with a text layer to keep the document selectable.
- **Reading order** — reorder the IDs in `dossierOrder` in `web/media/geometry.js`. Numbering starts at zero.
- **Interface** — edit `web/index.html` and `web/styles.css`.
- **Interactions** — edit `src/`. With Node.js 22.13+ installed, run `npm ci` followed by `npm run build` from the project root. The build regenerates `web/engine.js`.
- **3D scene** — open the scene in Blender 4.5 or later. The web scene uses separate GLB exports in `web/media/` and precomputed lighting. Changes to the Blender file require new exports to appear on the site. Update the associated lightmaps and `geometry.js` if you change lighting, camera positions or clickable objects.

The contents of `web/` are the static site and can be served by a static host.

## Credits

Data story by TheAnalysts. The 3D models for the metal office desk, desk lamp, drawer cabinet and wall-mounted fluorescent fixture are from Poly Haven (CC0). The browser experience uses Three.js and PDF.js.
