# Motion

How the map moves. The model behind it is in [architecture.md](architecture.md).

- **Camera:** Critically damped 2nd-order spring (`ω₀ = 15.5 rad/s`, `ζ = 1.0`) carrying live wheel/trackpad velocity across pan, focal-point `Ctrl/⌘`+scroll zoom, and `flyTo` transitions (`0` React state re-renders per frame).
- **Transitions:** Container dive morph (`340ms cubic-bezier(0.22, 1, 0.36, 1)`), inner step rise stagger (`24ms` per step), orthogonal edge path draw-in (`320ms`), micro-interactions (`140ms`), and full `prefers-reduced-motion: reduce` support.
