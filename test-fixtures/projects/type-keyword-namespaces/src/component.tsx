declare namespace readonly {
  interface Options {
    strict: boolean;
  }
}

export function Panel(props: { options: readonly.Options }) {
  return <div>readonly.Options</div>;
}
