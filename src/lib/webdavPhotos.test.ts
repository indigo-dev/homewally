import { describe, expect, it } from 'vitest';
import { parseWebDavImageList } from './webdavPhotos';

describe('WebDAV photo folder listing', () => {
  it('extracts image files and ignores directories and non-image files', () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
      <d:multistatus xmlns:d="DAV:">
        <d:response><d:href>/remote.php/dav/files/anna/Familie/</d:href></d:response>
        <d:response><d:href>/remote.php/dav/files/anna/Familie/Urlaub%202026.jpg</d:href></d:response>
        <d:response><d:href>/remote.php/dav/files/anna/Familie/notes.txt</d:href></d:response>
        <d:response><d:href>/remote.php/dav/files/anna/Familie/Garten.webp</d:href></d:response>
      </d:multistatus>`;

    const list = parseWebDavImageList(xml, 'https://cloud.example.de/remote.php/dav/files/anna/Familie/');
    expect(list).toEqual([
      {
        href: '/remote.php/dav/files/anna/Familie/Urlaub%202026.jpg',
        url: 'https://cloud.example.de/remote.php/dav/files/anna/Familie/Urlaub%202026.jpg',
        name: 'Urlaub 2026.jpg',
      },
      {
        href: '/remote.php/dav/files/anna/Familie/Garten.webp',
        url: 'https://cloud.example.de/remote.php/dav/files/anna/Familie/Garten.webp',
        name: 'Garten.webp',
      },
    ]);
  });
});
