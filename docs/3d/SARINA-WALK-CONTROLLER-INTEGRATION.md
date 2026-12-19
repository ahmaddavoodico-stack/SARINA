# SARINA Walk Controller Integration Decision

Date: 2026-12-18

## Decision

SARINA keeps its existing farm-native navigation core in `src/engine/nav/firstPerson.js` and does not directly install `three-player-controller` in this iteration.

## Why the open-source controller was not transplanted wholesale

- The library is MIT licensed and its current package release inspected for this review is 0.6.3.
- It requires `three` and the peer dependency `three-mesh-bvh` (>=0.7.8). SARINA currently pins Three.js 0.175.0 and does not declare `three-mesh-bvh` directly.
- Its PlayerController manages movement, collision, camera and mobile controls as a complete subsystem. SARINA already has a React Three Fiber camera lifecycle, a custom farm-boundary navigator, touch gesture rules, and a separate isometric camera. Running both camera owners together would risk input conflicts and camera jumps.
- SARINA has no approved farmer character model/animation asset yet. Enabling a third-person avatar without a suitable model would create a placeholder experience rather than a production-quality farm walk.

## Reused design ideas

- Smooth acceleration/deceleration and controlled movement.
- Walk/run as an explicit locomotion state.
- Mobile-first joystick and clear action controls.
- Collision/boundary checks remain owned by the farm scene and its verified geometry.
- The walking controller remains isolated to the existing walking view; the isometric management view is not replaced.

## Current implementation

- Left virtual joystick moves the farmer viewpoint within the farm boundary.
- A dedicated right-side drag surface controls yaw and pitch; it is positioned inside the farm viewport rather than against the device viewport, and clipped to the scene frame.
- A press-and-hold **Run** button is available on touch devices; Shift enables running on keyboard.
- The walk camera uses a 58° field of view while preserving the 1.65 m eye-height and metre-based farm geometry. The wider view is a presentation choice only; GIS boundaries, tree coordinates, and declared planting distances are not scaled or altered.
- Normal walking remains the default. Running is capped at 1.7x the normal walking speed.
- Existing one-finger look gesture, two-finger pinch/FOV behavior, farm-edge margin, and structure avoidance remain in place.
- Edit mode remains a separate placement/transform workflow and does not hand camera ownership to the walking controller.

## Deferred

Third-person follow camera, character model, foot IK and BVH mesh colliders are deferred until SARINA has a selected/licensed farmer model and a dedicated integration test proving that the package can coexist with the R3F camera lifecycle. Do not add a third farm display mode; first- and third-person are subviews of the existing walking experience only.

## Source

- https://github.com/hh-hang/three-player-controller
- https://github.com/hh-hang/three-player-controller/blob/master/LICENSE
