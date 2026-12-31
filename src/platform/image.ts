import textFont from '../ui/theme/fonts/STIXTwoText.woff?url';
import italicFont from '../ui/theme/fonts/STIXTwoText-Italic.woff?url';
import mathFont from '../ui/theme/fonts/STIXTwoMath.woff?url';
import noteFont from '../ui/theme/fonts/PTSans.woff?url';

const LONGEST_SIDE = 8192;

/** The fonts of a drawing inside of CSS, because a picture cannot load them. */
export async function fontFaces(): Promise<string> {
  const faces = await Promise.all(
    [
      ['STIX Two Text', textFont, 'font-weight:400 700'],
      ['STIX Two Text', italicFont, 'font-weight:400 700;font-style:italic'],
      ['STIX Two Math', mathFont, ''],
      ['PT Sans', noteFont, ''],
    ].map(async ([family, url, more]) => {
      const blob = await (await fetch(url)).blob();
      return `@font-face{font-family:'${family}';src:url(${await dataUrl(blob)});${more}}`;
    }),
  );
  return faces.join('');
}

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (): void => {
      resolve(reader.result as string);
    };
    reader.onerror = (): void => {
      reject(new Error('The font cannot be read'));
    };
    reader.readAsDataURL(blob);
  });
}

/** Smaller than asked for if the browser could not draw it so large. */
export async function svgToPng(
  svg: string,
  scale: number,
): Promise<{ png: Blob; isSmaller: boolean }> {
  // The browser waits only for fonts that a text names first. Without this, a text that needs the
  // second one for a single letter is missing completely.
  const ready = svg.replace(
    /<\/svg>$/,
    `<text visibility="hidden" font-family="'STIX Two Math'">□</text></svg>`,
  );
  const url = URL.createObjectURL(new Blob([ready], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const fitting = Math.min(scale, LONGEST_SIDE / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * fitting);
    canvas.height = Math.round(image.height * fitting);
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
    const png = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/png');
    });
    if (!png) throw new Error('The picture cannot be drawn');
    return { png, isSmaller: fitting < scale };
  } finally {
    URL.revokeObjectURL(url);
  }
}
