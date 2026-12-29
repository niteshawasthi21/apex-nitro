# Vertex RS — 3D supercar for Angular + Three.js

An original supercar generated entirely in TypeScript (no downloaded assets), with a reusable `Car3DComponent`.

## Install and run

Needs Node.js 22.22.3+, 24.15+ or 26+.

```bash
npm install
npm start          # http://localhost:4200
npm run build      # production build in dist/
npm test
```

## Add it to your existing Angular app

1. `npm install three` and `npm install -D @types/three` (built against three 0.188, Angular 22).
2. Copy `src/app/car3d/` into your project. Angular 17.3+ APIs are used (signal inputs, `output()`, `@if`, and `afterNextRender`); only Angular 22 has been tested.
3. Use the component in a parent with an explicit height:

```ts
import { Car3DComponent } from './car3d/car3d.component';

@Component({
  imports: [Car3DComponent],
  template: '<div style="height: 100dvh"><app-car-3d (carReady)="onCar($event)" /></div>',
})
```

4. Three.js adds about 600 kB: raise the `initial` budget in `angular.json`, or lazy-load the route.

| Input / output | Purpose |
| --- | --- |
| `showControls` | `false` hides the built-in panel and speedometer |
| `modelUrl` | load a GLB instead of the built-in model |
| `controller` | your `VehicleController` (physics) |
| `carReady` | emits the `CarRig` |

## Layout

```
car3d/
  car3d.component.*     UI
  car3d.service.ts      scene, camera, renderer, loading, loop, resize, cleanup
  studio.ts             environment map, lights, showroom floor, headlight beams
  car-rig.ts            animates wheels/steering/suspension/lights on any compliant model
  car-catalog.ts        selectable cars
  model/                geometry and materials (visual only)
  game/                 vehicle input/state/controller types (no rendering)
```

## Using the car inside the racing game

The component is a showroom. In your game scene use the model and rig directly, so there is one renderer:

```ts
const rig = new CarRig(buildSupercar({ paint: '#0b47b5' }));
scene.add(rig.root);
// every frame
const state = physics.update(dt, input);   // your VehicleController
rig.applyState(state, dt, true);           // true = also move/rotate the car
rig.setBrakeLights(state.braking);
```

Call `disposeObject(rig.root)` (from `dispose.ts`) when you remove it. Copy `createEnvironment()` from `studio.ts`: metallic paint looks black without an environment map.

- **Acceleration, braking, steering, suspension, physics:** implement `VehicleController`. `ShowroomController` is only a rolling-road demo.
- **Collisions:** start from `rig.bounds` (box collider) and `DIMENSIONS` (wheel positions and radii).
- **Speedometer:** `speedKmh(state)`.
- **More cars:** add entries to `CAR_CATALOG`. `DIMENSIONS` currently sets the front/rear wheel roles and fallback radius for every car.

## GLB models

"Export GLB" saves the car (about 4 MB). The canvas tyre bump map is not carried by glTF. To use a file, put it in `public/models/` and set `modelUrl="models/my-car.glb"`.

Naming contract for custom models (+Z forward, +Y up, metres, origin on the ground):

- nodes `wheel_FL`, `wheel_FR`, `wheel_RL`, `wheel_RR` with their origin at the hub, each optionally holding `spin_FL` etc.; optional `chassis`
- materials `CarPaint`, `HeadlightLED`, `TailLightLED`

For Draco or Meshopt compressed files, configure the decoder on the `GLTFLoader` in `car3d.service.ts`.

## Performance

About 130k triangles and 39 meshes for the car. Phones and narrow screens get lower tessellation, a smaller shadow map and no mirrored floor. For a grid of many cars, add simplified LOD models.
