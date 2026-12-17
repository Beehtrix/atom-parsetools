declare namespace keyof {
  interface Keys {
    id: string;
  }
}

declare namespace readonly {
  interface Options {
    strict: boolean;
  }
}

declare namespace unique {
  interface Item {
    code: number;
  }
}

declare const opts: readonly.Options;
declare const keys: keyof.Keys;
declare const item: unique.Item;
