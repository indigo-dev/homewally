declare module 'virtual:wapps-bundled-catalog' {
  const catalog: unknown;
  export default catalog;
}

declare module 'virtual:wapps-bundled-archives' {
  const archives: Record<string, () => Promise<{ default: string }>>;
  export default archives;
}
