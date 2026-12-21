/** Rejects values that JSON serialization would lose, rewrite, or fail to encode. */
export function assertJson(value: unknown): void {
  const ancestors = new Set<object>();
  function visit(item: unknown, path: string): void {
    if (item === null || typeof item === 'string' || typeof item === 'boolean' ||
        (typeof item === 'number' && Number.isFinite(item))) return;
    if (typeof item !== 'object' || ancestors.has(item)) throw new TypeError(`invalid JSON value at ${path}`);
    const array = Array.isArray(item);
    const proto: unknown = Object.getPrototypeOf(item);
    if (array ? proto !== Array.prototype : proto !== Object.prototype && proto !== null) {
      throw new TypeError(`invalid JSON object at ${path}`);
    }

    ancestors.add(item);
    const keys = Reflect.ownKeys(item);
    if (array && keys.length !== item.length + 1) throw new TypeError(`invalid JSON array at ${path}`);
    for (const key of keys) {
      if (array && key === 'length') continue;
      const property = Object.getOwnPropertyDescriptor(item, key);
      if (typeof key !== 'string' || (array && (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= item.length)) ||
          !property?.enumerable || !Object.hasOwn(property, 'value')) {
        throw new TypeError(`invalid JSON property at ${path}.${String(key)}`);
      }
      visit(property.value, `${path}.${key}`);
    }
    ancestors.delete(item);
  }
  visit(value, 'state');
}
