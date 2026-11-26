# Depth Window

Your screen becomes the glass of a diorama. Look around the exhibits, then lean in to open the astrolabe and push its plasma core forward. Use the pointer and scroll wheel to try it without camera permission.

## Run

```sh
npm ci
npm run dev
npm test
npx tsc --noEmit
npm run build
```

Import the repository in Vercel with the Vite preset. The build output is `dist`. On a phone or another machine, use HTTPS for the webcam and motion permissions.

## Controls

- Choose **Start camera** in the welcome dialog or use the camera button in the top bar. Start centered and press **R** to recalibrate. The sliders adjust interpupillary distance and depth gain.
- **Pointer** or **drag** looks around. **Scroll** or **pinch** simulates leaning in and out. **Enable tilt** in Calibration unlocks orientation on supported phones.
- **1–4** switches exhibits, from Particles first to Astrolabe fourth. The depth button shifts foreground objects farther out of the glass.
- Drop a self-contained **.glb** anywhere, or open one in the particle exhibit. Models are sized and centered locally. Draco and Meshopt geometry compression are supported. Embedded textures use native browser image formats.
- **H** hides the HUD. The **5s** button downloads a silent WebM of the 3D canvas where WebM recording is supported.
- Sound starts muted. The audio button enables a spatial drone synthesized in the browser.

## How it works

The glass is a fixed plane at `z = 0`. [Kooima’s generalized perspective projection](https://csc.lsu.edu/~kooima/pdfs/gen-perspective.pdf) constructs the frustum from the viewer’s eye and the screen corners. The room sits behind that plane and selected objects overlap it from in front. Pointer, tilt, and camera all update the same camera.

The webcam path downloads MediaPipe’s WASM and face model, then processes frames on your device. Compatible browsers do face detection in a worker so the render loop can keep moving. Depth is estimated from iris spacing with the IPD setting, an assumed 60° horizontal webcam field of view, and a 32 cm reference display height. Recenter establishes the lateral origin. The result is an approximation, so gain and recalibration matter more than the coordinate readout on a particular display.
