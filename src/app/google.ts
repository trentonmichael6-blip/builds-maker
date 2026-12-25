// Builds Maker does not use analytics. These do nothing so callers stay unchanged.
export function gaPageView(_path: string, _title?: string) {
  // intentionally does nothing
}
export function gaEvent(_type: string, _params: Record<string, string>) {
  // intentionally does nothing
}
