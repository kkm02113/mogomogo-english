export function isOfficialEbsiUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      /^([a-z0-9-]+\.)*ebsi\.co\.kr$/i.test(url.hostname)
    );
  } catch {
    return false;
  }
}
