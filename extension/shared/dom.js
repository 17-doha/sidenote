export const byId = (id) => document.getElementById(id);

/** Creates an element. `cls` sets the class; null and false children are skipped. */
export function el(tag, props = {}, ...kids) {
  const { cls, ...rest } = props;
  const e = Object.assign(document.createElement(tag), rest);
  if (cls) e.className = cls;
  e.append(...kids.filter((k) => k != null && k !== false));
  return e;
}
