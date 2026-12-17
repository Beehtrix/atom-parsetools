// readonly.Options is a type reference, not the readonly modifier.
declare namespace readonly {
  interface Options {
    strict: boolean;
  }
}

declare namespace keyof {
  interface Keys {
    id: string;
  }
}

declare namespace unique {
  interface Item {
    code: number;
  }
}

export function configure(
  options: readonly.Options,
  keys: keyof.Keys,
  item: unique.Item
): boolean {
  return options.strict && keys.id.length > 0 && item.code > 0;
}

export const label = "readonly.Options";
export const pattern = /readonly\.Options/;
export const template = `readonly.Options`;

export type Alias = readonly.Options | keyof.Keys | unique.Item;
