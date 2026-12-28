/** Web implementation: the browser's own "Save as PDF". Part of Pro, so only the paid tools import it. */

/** Opens the print window for a page of our own. The frame may not run scripts. */
export async function savePdf(name: string, html: string): Promise<void> {
  document.getElementById('print-page')?.remove();
  const frame = document.createElement('iframe');
  frame.id = 'print-page';
  frame.title = name;
  frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  const loaded = new Promise<void>((resolve) => (frame.onload = () => resolve()));
  frame.srcdoc = html;
  document.body.appendChild(frame);
  await loaded;
  await Promise.all([...frame.contentDocument!.images].map((i) => i.decode().catch(() => undefined)));
  frame.contentWindow!.print();
}
