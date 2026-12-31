import { createEngine } from "@winai/mde";
import { mdeUI } from "@winai/mde/ui";
const engine = createEngine().use(mdeUI);
export const render = (body, node, theme = "light") =>
  engine.render(body, node, { theme });
