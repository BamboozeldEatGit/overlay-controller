export interface VmixInput {
  key: string;
  number: number;
  type: string;
  title: string;
  state: string;
}

export interface VmixState {
  inputs: VmixInput[];
  activeInputKey: string | null;
}

function parseXml(xml: string): VmixState {
  const inputs: VmixInput[] = [];
  let activeInputKey: string | null = null;

  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, "text/xml");

  const inputElements = doc.querySelectorAll("inputs > input");
  inputElements.forEach((el) => {
    const key = el.getAttribute("key");
    if (!key) return;
    inputs.push({
      key,
      number: parseInt(el.getAttribute("number") ?? "0", 10) || 0,
      type: el.getAttribute("type") ?? "",
      title: el.getAttribute("title") ?? "",
      state: el.getAttribute("state") ?? "",
    });
  });

  const activeEl = doc.querySelector("active");
  if (activeEl?.textContent) {
    const activeNumber = activeEl.textContent.trim();
    const match = inputs.find((i) => String(i.number) === activeNumber);
    if (match) activeInputKey = match.key;
  }

  const previewEl = doc.querySelector("preview");
  if (!activeInputKey && previewEl?.textContent) {
    const previewNumber = previewEl.textContent.trim();
    const match = inputs.find((i) => String(i.number) === previewNumber);
    if (match) activeInputKey = match.key;
  }

  return { inputs, activeInputKey };
}

export async function fetchVmixState(): Promise<VmixState> {
  const res = await fetch("/api/vmix");
  if (!res.ok) throw new Error("vMix API not available");
  const text = await res.text();
  return parseXml(text);
}
