# Third-party 3D component adaptations

## Runek — date-palm frond geometry inspiration

- Source: https://github.com/nullorder/runek
- Upstream component: `packages/components/src/Palm.tsx`
- License: MIT
- Upstream copyright: Copyright (c) 2026 nullorder
- License text: https://github.com/nullorder/runek/blob/main/LICENSE

SARINA independently implements a lightweight date-palm frond mesh in
`src/engine/geometry/datePalmFrond.js`, informed by the upstream component's
arched rachis and paired leaflet construction. The implementation uses SARINA's
existing `MeshBuilder`, instanced plant batches, material pipeline, and LOD.
It does not import Runek packages, physics, world state, player controller,
or runtime dependencies.

The upstream MIT license notice is reproduced below because its component
informed this adaptation:

```text
MIT License

Copyright (c) 2026 nullorder

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

No upstream binary assets or textures are copied.
