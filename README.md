# Water Treatment Plant 3D Model

This webpage first presents the complete water treatment plant flow diagram.
Click the highlighted first unit to open the detailed 3D working model for:

- river bed and river flow
- intake well with screen openings
- sloped RCC gravity intake pipe
- jack well with pump platform
- turbine pump and rising main

## How To Run

1. Install Node.js from <https://nodejs.org/> if it is not installed.
2. Double-click `START-WATER-TREATMENT-MODEL.bat`.
3. Open this URL in Chrome or Edge:

   ```text
   http://127.0.0.1:5173
   ```

Keep the black command window open while presenting. Close it or press `Ctrl + C` to stop the server.

## Manual PowerShell Method

Open PowerShell in this folder:

   ```powershell
   cd "C:\Users\ABCD\Documents\Codex\2026-05-15\i-have-a-friend-who-is"
   ```

Start the webpage:

   ```powershell
   node server.js
   ```

   If you prefer npm, use `npm.cmd start` in PowerShell.

## Important

The page uses Three.js from a CDN, so the computer should have internet access when opening the webpage. If the competition venue has weak internet, download Three.js locally before the event or tell me and I can convert the project to use local library files.

## Where To Change Dimensions

Open `main.js` and edit the `dims` object near the top:

```js
const dims = {
  riverWidth: 75,
  modelRiverWidth: 30,
  intakeWellDia: 4,
  intakeWellDepth: 6.5,
  intakePipeDia: 0.8,
  jackWellDia: 7.95,
  jackWellDepth: 17.5,
  risingMainDia: 1.2,
};
```

The model is scaled for presentation, not real-world 1:1 drawing output.
