# Nocturnal Garden — Interactive Floral Sanctuary

A dark-luminous, multi-scene interactive floral art experience built with vanilla HTML5 Canvas, WebGL point-clouds, and generative Web Audio — ready to deploy statically on **GitHub Pages**.

## Structure

- `index.html` — Single-page application shell & hash-routed stages (`#entry`, `#canopy`, and 10 realms)
- `css/styles.css` — Pure `#000000` nocturnal editorial styling & responsive glassmorphic navigation
- `scenes/fernhollow.html` — Cleaned interactive WebGL hanging-flower canopy & falling-petal valley
- `js/utils.js` — Shared math, PRNG, noise, and WebGL helpers
- `js/audio.js` — Local generative Web Audio API ambient soundscape (muted by default)
- `js/app.js` — Hash router, transition choreography, and single-active-`requestAnimationFrame` lifecycle manager
- `js/scenes/`
  - `entry.js` — Stage 1: Pure full-bleed ambient home video with warm poetic lines & **Step inside** transition
  - `canopy.js` — Stage 2: Fernhollow canopy loader & sound bridge with floating 10-destination dock
  - `video-realms.js` — Video realms with lazy loading, offscreen pausing & luminous Canvas2D fallbacks:
    - **I · Ethereal Jellyfish** (`#jellyfish`)
    - **II · Butterfly Horizon** (`#butterflies`)
    - **III · Ember Mosaic Bloom** (`#ember`)
    - **IV · Golden Bloom** (`#golden-bloom`)
    - **V · Drifting Currents** (`#currents`)
  - `meadow.js` — **VI · Luminous Meadow** (`#meadow`): interactive glowing flower field with ripples & pollen sparks
  - `starlight.js` — **VII · Starlight Lotus** (`#starlight`): procedural WebGL 3D lotus in a starfield
  - `white-lilies.js` — **VIII · Moonlit White Lilies** (`#white-lilies`): WebGL point-cloud white lilies
  - `lily-pond.js` — **IX · Stargazer Lily Pond** (`#lily-pond`): interactive water lilies with concentric ripples
  - `guardian.js` — **X · The Guardian of Release** (`#guardian`): high-density WebGL lily point-cloud, delicate hair filaments, energetic point-lines, protective halos, bokeh dust field, and smooth live morphing across **Celestial Aura**, **Sovereign Crimson**, and **Lunar Veil**

## Controls

- **Mouse / Touch:** Move to sway light & petals; scroll in the Canopy to wander; tap/click in Meadow, Starlight Lotus, and Lily Pond; drag to orbit in Moonlit Lilies and The Guardian.
- **Double-click / Rebirth Bloom:** Replay the root-to-blossom emergence animation in The Guardian.
- **Keyboard:** `ArrowLeft` / `ArrowRight` step between realms, `Escape` returns to the Canopy, `Enter` enters from home.
- **Audio toggle:** Top-right sound button enables soft locally synthesized chimes and ambient night air.
- **Quality override:** Append `?q=0.5` (lighter) or `?q=1.2` (ultra-dense) to tweak point-cloud density in The Guardian.

## Deploy to GitHub Pages

1. Push this repository to GitHub (`main` branch).
2. Open **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch** → `main` → `/ (root)` and click **Save**.
4. Visit your live GitHub Pages URL. All asset paths are strictly relative (`./`) and hash routing prevents 404s on refresh.
