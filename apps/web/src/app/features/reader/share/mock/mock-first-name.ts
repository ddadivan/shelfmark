/** The first word of a display name; a word that looks like an address or a link gives `''`. */
export function mockFirstName(name: string): string {
  const [word = ''] = name.trim().split(/\s+/u);
  return word.includes('@') || /:\/\/|\.[a-z]{2,}/iu.test(word) ? '' : word.slice(0, 50);
}
