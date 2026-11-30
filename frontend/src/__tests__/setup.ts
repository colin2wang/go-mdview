import { vi } from 'vitest'

// jsdom has no canvas; stub getContext so image/raster helpers log no
// "Not implemented" noise when exercised in tests.
HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as typeof HTMLCanvasElement.prototype.getContext
