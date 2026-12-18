# Treasurer logo reveal

Open `index.html` directly in a browser. This standalone preview needs no server or external assets. The replay button restarts the animation; reduced-motion preferences show the completed logo immediately.

`logo-reveal.svg` is the animated asset for use with an HTML `<img>` element. Its drawing paths come from the original PDF-compatible Illustrator file. The final artwork is the matching `logo_treasurur1.png` export supplied alongside that file, embedded in the SVG to preserve the wordmark and colors. This is a hybrid SVG, not a fully vectorized wordmark. `logo.png` is the static fallback.

```html
<img src="logo-reveal.svg" alt="Treasurer SGCU" width="240">
```

The outline draws first, followed by the original filled artwork. The animation plays once and retains the final logo. This preview does not modify the main website.

## Continuous stroke version

Open `centerline.html`; `logo-centerline.svg` is the embeddable asset. Each emblem stroke is now drawn as an independent line with crisp, flat ends, without cutting out intersections for future strokes. After the strokes arrive, a short 350 ms transition settles the emblem onto its exact Illustrator geometry. The coin backing fades in only as the ring begins drawing, so the underlying emblem is not pre-cut into a circle. The currency S and its vertical bar are separate original vector shapes, with separate reveal masks. The wordmark retains the original embedded PNG and reveals left to right.

The sequence lasts about 5.8 seconds. Replay, mobile sizing, and reduced motion are supported. Rebuild with `python3 tools/preview/logo-reveal/build-smooth.py` from the repository root; this uses only the Python standard library and the original extracted `logo-reveal.svg`.

The latest contour refinement removes mask blur, uses precise vector rendering and mitered corners, and constrains the spire to the original external silhouette. Visible emblem and ring strokes use flat caps at both ends. Moving stroke ends remain unclipped; no internal holes for future strokes are introduced. The original currency artwork retains its own contours.

Earlier versions remain available:

- `index.html`: original outline reveal.
- `centerline-v1.html`: initial centerline masks.
- `centerline-v2.html`: detailed masks before fixing intersection cutouts.
- `centerline-v3.html`: continuous version before sharpening the contours.
- `centerline-v4.html`: sharper contours with rounded stroke ends.

The matching archived SVGs use the same version suffixes.

## Startup screen integration

The main website and `theme-trial.html` use the same inline SVG (`web/partials/app-loader-logo.html`) and completion helper (`web/js/core/app.loader-motion.js`). Both themes draw the same rounded strokes. Dark mode uses a white emblem on charcoal with the standard loader title. When data and authentication are ready, the current drawing freezes and dissolves into the finished logo over 420 ms. A 600 ms fallback prevents stalled animations from blocking entry. Reduced motion, background tabs, and completed animations settle immediately.

Run `python3 tools/preview/logo-reveal/build-theme-trial.py` to regenerate both the production partial and matching preview. Its source drawing is the legacy `loading.html` preview. `build-smooth.py` regenerates that legacy drawing and standalone assets; run `build-theme-trial.py` afterward to update production.

`loading.html`, `loading-before-outward.html`, and `theme-trial-rounded-before.html` retain earlier drawing studies. `theme-trial.html` is the current production preview and supports `?theme=dark&slow=1`, theme switching, pause/resume, replay, and simulated readiness. Preview controls do not connect to live data and are not included in the website.
