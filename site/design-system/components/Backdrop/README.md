# Backdrop

The coloured field glass needs behind it: a blurred mesh of the four `backdrop-*` colours on `ground`.

- Provide: a container with class `lg-backdrop`; put glass inside it. The mesh is a pseudo-element, so the container clips it.
- Use it in the hero, in a bento panel and in the closing panel. Not page-wide.
- To retune a panel, override one or two `--backdrop-*` variables on it so one colour dominates.
- A photo or video can replace the mesh only with a scrim that keeps glass text at 4.5:1.
