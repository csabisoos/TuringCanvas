/** Lets the user choose a file. null: nothing was chosen. Rejects if it cannot be read. */
export function pickTextFile(accept: string): Promise<{ name: string; text: string } | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.oncancel = (): void => {
      resolve(null);
    };
    input.onchange = (): void => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      file.text().then((text) => {
        resolve({ name: file.name, text });
      }, reject);
    };
    input.click();
  });
}

export function download(
  fileName: string,
  content: Blob | string,
  type = 'text/plain;charset=utf-8',
): void {
  const url = URL.createObjectURL(
    typeof content === 'string' ? new Blob([content], { type }) : content,
  );
  const link = document.createElement('a');
  link.href = url;
  // Characters that some system does not allow in a file name.
  link.download = fileName.replace(/[\\/:*?"<>|]/g, '-');
  link.click();
  // At once would be too early for some browsers.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
}
