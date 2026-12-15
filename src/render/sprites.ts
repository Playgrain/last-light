/** A soft round gradient drawn once, then stretched. Much cheaper than a new gradient per light. */
function radial(size: number, stops: [offset: number, color: string][], grain = 0): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const gradient = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  g.fillStyle = gradient;
  g.fillRect(0, 0, size, size);
  if (grain > 0) {
    // A little noise hides the visible steps in large, dark gradients.
    const image = g.getImageData(0, 0, size, size);
    for (let i = 3; i < image.data.length; i += 4) {
      const a = image.data[i]!;
      if (a > 0) image.data[i] = a + (Math.random() - 0.5) * grain;
    }
    g.putImageData(image, 0, 0);
  }
  return c;
}

/** Cut out of the darkness. Stays clear most of the way, then falls off softly. */
export const holeSprite = radial(512, [
  [0, 'rgba(0,0,0,1)'],
  [0.5, 'rgba(0,0,0,0.96)'],
  [0.75, 'rgba(0,0,0,0.7)'],
  [0.92, 'rgba(0,0,0,0.2)'],
  [1, 'rgba(0,0,0,0)'],
], 9);

const glow = (rgb: string) =>
  radial(128, [
    [0, `rgba(${rgb},1)`],
    [0.25, `rgba(${rgb},0.5)`],
    [0.6, `rgba(${rgb},0.13)`],
    [1, `rgba(${rgb},0)`],
  ]);

export const warmGlow = glow('255,178,61');
/** The lantern's wide pool of light: warmer and flatter than the small glows. */
export const lanternGlow = radial(512, [
  [0, 'rgba(255,170,70,1)'],
  [0.3, 'rgba(255,150,50,0.62)'],
  [0.65, 'rgba(240,120,40,0.26)'],
  [1, 'rgba(220,90,40,0)'],
], 6);
export const coreGlow = glow('255,243,220');
export const dangerGlow = glow('255,77,109');
export const mothGlow = glow('255,122,217');
export const snufferGlow = glow('255,176,200');
export const huskGlow = glow('214,92,255');
export const lurkerGlow = glow('255,59,48');
export const fogSprite = glow('58,44,118');

export function stamp(g: CanvasRenderingContext2D, sprite: HTMLCanvasElement, x: number, y: number, radius: number): void {
  g.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
}
