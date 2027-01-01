/** Writes to the clipboard when the browser exposes one (it does not over plain HTTP). */
export async function writeClipboard(text: string): Promise<void> {
  const host: { clipboard?: Clipboard } = navigator;
  await host.clipboard?.writeText(text);
}
