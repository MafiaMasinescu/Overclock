import { Application, Graphics } from 'pixi.js';

export const GRID_COLS = 16;
export const GRID_ROWS = 10;
export const CELL_PX = 48;

const GRID_WIDTH = GRID_COLS * CELL_PX;
const GRID_HEIGHT = GRID_ROWS * CELL_PX;
const BACKGROUND = '#0d0a07';
const GRID_LINE_COLOR = 0x2a1d10;

/**
 * Pixi canvas that draws the play grid centred in its host element.
 * Call init() once, destroy() on unmount. destroy() is safe before init() resolves.
 */
export class GridView {
  private app: Application | undefined;
  private readonly grid = new Graphics();
  private observer: ResizeObserver | undefined;
  private disposed = false;

  constructor(private readonly host: HTMLElement) {}

  async init(): Promise<void> {
    const app = new Application();
    await app.init({
      background: BACKGROUND,
      antialias: true,
      autoDensity: true,
      width: Math.max(1, this.host.clientWidth),
      height: Math.max(1, this.host.clientHeight),
    });

    if (this.disposed) {
      app.destroy({ removeView: true }, { children: true });
      return;
    }

    this.app = app;
    app.stage.addChild(this.grid);
    this.host.appendChild(app.canvas);

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(this.host);
    this.resize();
  }

  destroy(): void {
    this.disposed = true;
    this.observer?.disconnect();
    this.observer = undefined;
    this.app?.destroy({ removeView: true }, { children: true });
    this.app = undefined;
  }

  private resize(): void {
    const app = this.app;
    const width = this.host.clientWidth;
    const height = this.host.clientHeight;
    if (!app || width === 0 || height === 0) {
      return;
    }
    app.renderer.resize(width, height);
    this.draw();
  }

  private draw(): void {
    const app = this.app;
    if (!app) {
      return;
    }
    const originX = Math.round((app.screen.width - GRID_WIDTH) / 2);
    const originY = Math.round((app.screen.height - GRID_HEIGHT) / 2);

    this.grid.clear();
    for (let col = 0; col <= GRID_COLS; col++) {
      const x = originX + col * CELL_PX + 0.5;
      this.grid.moveTo(x, originY).lineTo(x, originY + GRID_HEIGHT);
    }
    for (let row = 0; row <= GRID_ROWS; row++) {
      const y = originY + row * CELL_PX + 0.5;
      this.grid.moveTo(originX, y).lineTo(originX + GRID_WIDTH, y);
    }
    this.grid.stroke({ width: 1, color: GRID_LINE_COLOR });
  }
}
