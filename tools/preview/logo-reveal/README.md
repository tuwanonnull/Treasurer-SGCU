# Treasurer logo previews

Open `compare.html` to replay both drawings together. `index.html` shows the outline reveal and `centerline.html` shows the production stroke reveal. The latter uses `logo-centerline.svg`, a symbolic link to `web/partials/app-loader-logo.html`.

For the complete startup screen, open `theme-trial.html` from a server rooted at the repository so the website styles and completion script resolve. Add `?theme=dark&slow=1` to inspect the dark drawing. The preview supports pause, replay, theme switching, and simulated readiness.

## Rebuilding the drawings

From the repository root, run the following commands in order.

```sh
python3 tools/preview/logo-reveal/build-smooth.py
python3 tools/preview/logo-reveal/build-theme-trial.py
```

The first script reads the Illustrator paths and embedded artwork in `logo-reveal.svg` and updates the drawing in `loading.html` and the standalone web assets. The second reads that drawing to generate the production partial and matching startup preview.
