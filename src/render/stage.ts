import { QUALITY, VIEW } from '../config.ts';

/** Sizes the stage to the window, adding bars when the window is too narrow or too wide. */
export class Stage {
  /** Visible world width, in units. */
  viewWidth = 1280;
  /** Canvas pixels per unit. */
  scale = 1;
  /** CSS pixels per unit. */
  cssScale = 1;
  left = 0;
  top = 0;
  /** Most canvas pixels per CSS pixel. Lowered when frames run slow. */
  private maxRatio: number = QUALITY.levels[0]!.pixelRatio;
  readonly canvas: HTMLCanvasElement;
  private readonly element: HTMLElement;

  constructor(element: HTMLElement, canvas: HTMLCanvasElement) {
    this.element = element;
    this.canvas = canvas;
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  setMaxRatio(ratio: number): void {
    this.maxRatio = ratio;
    this.resize();
  }

  private resize(): void {
    const aspect = innerWidth / Math.max(1, innerHeight);
    this.viewWidth = Math.max(VIEW.minWidth, Math.min(VIEW.maxWidth, VIEW.height * aspect));
    this.cssScale = Math.min(innerWidth / this.viewWidth, innerHeight / VIEW.height);
    const width = this.viewWidth * this.cssScale;
    const height = VIEW.height * this.cssScale;
    this.left = (innerWidth - width) / 2;
    this.top = (innerHeight - height) / 2;

    const style = this.element.style;
    style.left = `${this.left}px`;
    style.top = `${this.top}px`;
    style.width = `${width}px`;
    style.height = `${height}px`;
    style.setProperty('--u', `${this.cssScale}px`);

    const ratio = Math.min(this.maxRatio, devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.round(width * ratio));
    this.canvas.height = Math.max(1, Math.round(height * ratio));
    this.scale = this.canvas.width / this.viewWidth;
  }
}
