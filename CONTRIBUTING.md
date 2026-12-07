# Contributing to ChromaGrid

Thank you for considering contributing to **ChromaGrid**!

## Engineering Principles

1. **Deterministic Color Math Only**: Every pixel transform in `src/core/color/` must be a deterministic $\mathbb{R}^3 \to \mathbb{R}^3$ mapping in Float32 Linear RGB / OKLab without generative redrawing or spatial blur.
2. **Strict Straight-Alpha Preservation**: Any new analysis or grading pass must ignore pixels with `alpha <= 12` (`<= 0.05`) and preserve the original alpha channel byte-for-byte on export.
3. **Zero-Lag Color Feedback**: Slider updates and original-comparison toggles (`Space` / `\`) must remain instant (0ms cut) with zero crossfade delay.
4. **Dual-Mode Compatibility**: Keep browser Web mode (`bun run dev:web`) and `egoist/mygo` desktop mode (`bun run dev`) both working via `src/bridge/hostBridge.ts`.

## Local Development Workflow

```bash
bun install
go mod tidy
bun run generate
bun run test
bun run typecheck
go vet ./...
```

## Pull Request Checklist

- [ ] `bun run test` passes all numerical & engine unit tests (add tests for any new math/color logic).
- [ ] `bun run typecheck` and `bun run build:web` succeed with 0 errors.
- [ ] If Go methods in `main.go` changed, `bun run generate` has been run and `src/mygo.ts` is updated alongside `go vet ./...`.
- [ ] UI changes preserve WCAG AA contrast on neutral dark surfaces (`#0E0E0E` / `#141414`) and include `:focus-visible` & ARIA labels.
